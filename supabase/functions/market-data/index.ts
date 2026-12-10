// 구루팔로우 — 시세·차트·종목 검색 프록시 (Supabase Edge Function · Deno)
//
// 앱은 Yahoo Finance 를 직접 부르지 않고 이 함수를 거친다.
//   GET ?action=chart&symbol=NVDA&range=1mo&interval=1d
//   GET ?action=quotes&symbols=NVDA,MSTR,005930.KS
//   GET ?action=search&q=삼성전자
//
// - Yahoo 는 한국어 질의를 받지 않는다("Invalid Search Query"). 그래서 한글은
//   koSymbols.ts 사전(삼성전자→005930.KS 등)으로 먼저 찾고, 영문·티커는 Yahoo Search 로 넘긴다.
// - 시세는 query1 → query2 순서로 재시도하고, 짧게 메모리 캐시한다.
// - 공개 읽기 전용이라 JWT 검증을 끄고 배포한다(verify_jwt=false). 쓰기·비밀 값 없음.
//
// 배포: supabase functions deploy market-data --no-verify-jwt --project-ref kjoorysxugzmvzivpvef

import { KO_ENTRIES, type KoEntry } from "./koSymbols.ts";

const YAHOO_HOSTS = ["https://query1.finance.yahoo.com", "https://query2.finance.yahoo.com"];
const UA =
  "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0 Safari/537.36";

const ALLOWED_RANGES = new Set(["1d", "5d", "1mo", "3mo", "6mo", "1y", "2y", "5y", "10y", "ytd", "max"]);
const ALLOWED_INTERVALS = new Set(["1m", "2m", "5m", "15m", "30m", "60m", "90m", "1d", "5d", "1wk", "1mo", "3mo"]);
const SYMBOL_RE = /^[A-Za-z0-9.^=-]{1,24}$/;

const CORS: Record<string, string> = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, OPTIONS",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

const cache = new Map<string, { at: number; data: unknown }>();
const TTL = { chart: 30_000, quote: 30_000, search: 180_000, treasury: 600_000 };

function cached<T>(key: string, ttl: number, load: () => Promise<T>): Promise<T> {
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < ttl) return Promise.resolve(hit.data as T);
  return load().then((data) => {
    if (cache.size > 600) cache.clear();
    cache.set(key, { at: Date.now(), data });
    return data;
  });
}

async function yahoo(path: string): Promise<any> {
  let lastErr: unknown = null;
  for (const host of YAHOO_HOSTS) {
    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        const res = await fetch(host + path, {
          headers: { "User-Agent": UA, Accept: "application/json" },
          signal: AbortSignal.timeout(9_000),
        });
        if (!res.ok) {
          lastErr = new Error(`yahoo ${res.status}`);
          if (res.status === 404) throw lastErr;
          continue;
        }
        return await res.json();
      } catch (e) {
        lastErr = e;
      }
    }
  }
  throw lastErr ?? new Error("yahoo request failed");
}

interface Point {
  t: number;
  c: number;
  v?: number;
}

function normalizeChart(json: any, range: string, interval: string) {
  const result = json?.chart?.result?.[0];
  if (!result) {
    const msg = json?.chart?.error?.description ?? "no chart data";
    throw new Error(msg);
  }
  const m = result.meta ?? {};
  const stamps: number[] = result.timestamp ?? [];
  const quote = result.indicators?.quote?.[0] ?? {};
  const closes: (number | null)[] = quote.close ?? [];
  const volumes: (number | null)[] = quote.volume ?? [];
  const points: Point[] = [];
  for (let i = 0; i < stamps.length; i++) {
    const c = closes[i];
    if (typeof c !== "number" || !Number.isFinite(c)) continue;
    const p: Point = { t: stamps[i], c: Math.round(c * 10000) / 10000 };
    const v = volumes[i];
    if (typeof v === "number") p.v = v;
    points.push(p);
  }
  // Yahoo chart meta 는 시장별로 0(미제공)이나 기간과 다른 regularMarketChange 를 준다.
  // 등락은 항상 '현재가 − 전일 종가'로 계산해 화면의 가격과 %가 어긋나지 않게 한다.
  const nz = (v: unknown) => (typeof v === "number" && Number.isFinite(v) && v !== 0 ? v : null);
  const price = nz(m.regularMarketPrice) ?? points.at(-1)?.c ?? null;
  const prevClose =
    nz(m.previousClose) ??
    nz(m.chartPreviousClose) ??
    (points.length > 1 ? points[points.length - 2].c : null);
  const change = price != null && prevClose != null ? price - prevClose : null;
  const changePercent =
    change != null && prevClose ? (change / prevClose) * 100 : nz(m.regularMarketChangePercent);

  return {
    symbol: m.symbol ?? "",
    name: m.longName ?? m.shortName ?? m.symbol ?? "",
    shortName: m.shortName ?? "",
    currency: m.currency ?? "USD",
    exchange: m.exchangeName ?? "",
    exchangeName: m.fullExchangeName ?? m.exchangeName ?? "",
    instrumentType: m.instrumentType ?? "EQUITY",
    price,
    prevClose,
    change: change == null ? null : Math.round(change * 10000) / 10000,
    changePercent: changePercent == null ? null : Math.round(changePercent * 1000) / 1000,
    marketTime: m.regularMarketTime ?? null,
    timezone: m.exchangeTimezoneName ?? "America/New_York",
    dayHigh: nz(m.regularMarketDayHigh),
    dayLow: nz(m.regularMarketDayLow),
    high52: nz(m.fiftyTwoWeekHigh),
    low52: nz(m.fiftyTwoWeekLow),
    volume: nz(m.regularMarketVolume),
    range,
    interval,
    points,
    source: "Yahoo Finance",
  };
}

async function dailyMeta(symbol: string) {
  return cached(`meta:${symbol}`, TTL.quote, async () => {
    const path =
      `/v8/finance/chart/${encodeURIComponent(symbol)}?range=1d&interval=1d` +
      `&includePrePost=false&lang=en-US&region=US`;
    return normalizeChart(await yahoo(path), "1d", "1d");
  });
}

async function chart(symbol: string, range: string, interval: string) {
  if (!SYMBOL_RE.test(symbol)) throw new Error("invalid symbol");
  if (!ALLOWED_RANGES.has(range)) range = "1mo";
  if (!ALLOWED_INTERVALS.has(interval)) interval = "1d";
  const path =
    `/v8/finance/chart/${encodeURIComponent(symbol)}?range=${range}&interval=${interval}` +
    `&includePrePost=false&events=div,split&lang=en-US&region=US`;
  const json = await yahoo(path);
  const out = normalizeChart(json, range, interval);
  // 기간 차트의 chartPreviousClose 는 '기간 시작 전' 종가라서 전일 대비와 다르다.
  // 등락률·전일 종가·당일 고저는 1일 차트 메타로 덮어쓴다.
  if (range !== "1d") {
    try {
      const d = await dailyMeta(symbol);
      out.price = d.price;
      out.prevClose = d.prevClose;
      out.change = d.change;
      out.changePercent = d.changePercent;
      out.marketTime = d.marketTime ?? out.marketTime;
      out.dayHigh = d.dayHigh;
      out.dayLow = d.dayLow;
      out.high52 = d.high52 ?? out.high52;
      out.low52 = d.low52 ?? out.low52;
      out.volume = d.volume ?? out.volume;
    } catch {
      // 1일 메타를 못 받아도 기간 차트는 그대로 보여 준다.
    }
  }
  return out;
}

type Hit = {
  symbol: string;
  name: string;
  nameKo?: string;
  exchange: string;
  exchangeName: string;
  type: string;
  sector?: string;
};

function isHangul(s: string) {
  return /[가-힣]/.test(s);
}

function norm(s: string) {
  return s.toLowerCase().replace(/\s+/g, "");
}

function koMatches(query: string): Hit[] {
  const q = norm(query);
  if (!q) return [];
  const scored: { e: KoEntry; score: number }[] = [];
  for (const e of KO_ENTRIES) {
    let best = -1;
    if (norm(e.s) === q) best = 120;
    for (const alias of e.ko) {
      const a = norm(alias);
      const reverseMin = isHangul(a) ? 2 : 4; // 'MS'가 'samsung'에 걸리는 것을 막는다.
      if (a === q) best = Math.max(best, 110);
      else if (q.length >= 1 && a.startsWith(q)) best = Math.max(best, 90 - (a.length - q.length));
      else if (q.length >= 2 && a.includes(q)) best = Math.max(best, 70);
      else if (q.length >= 2 && q.includes(a) && a.length >= reverseMin) best = Math.max(best, 65);
    }
    if (norm(e.en) === q) best = Math.max(best, 100);
    else if (norm(e.en).startsWith(q) && q.length >= 3) best = Math.max(best, 55);
    if (best > 0) scored.push({ e, score: best });
  }
  scored.sort((a, b) => b.score - a.score);
  return scored.slice(0, 12).map(({ e }) => ({
    symbol: e.s,
    name: e.en,
    nameKo: e.ko[0],
    exchange: e.s.includes(".KS") || e.s.includes(".KQ") ? "KRX" : "US",
    exchangeName: e.s.includes(".KS") ? "Korea (KOSPI)" : e.s.includes(".KQ") ? "Korea (KOSDAQ)" : "US",
    type: e.type,
    sector: e.sector,
  }));
}

async function search(query: string) {
  const q = query.trim().slice(0, 48);
  if (!q) return { query: q, results: [] as Hit[] };

  const ko = koMatches(q);
  const hits: Hit[] = [...ko];
  const seen = new Set(hits.map((h) => h.symbol.toUpperCase()));

  // 한글은 Yahoo 가 거부하므로 사전에 없으면 영문 결과 없음.
  if (!isHangul(q)) {
    const path =
      `/v1/finance/search?q=${encodeURIComponent(q)}&quotesCount=14&newsCount=0&listsCount=0` +
      `&enableFuzzyQuery=true&quotesQueryId=tss_match_phrase_query&lang=en-US&region=US`;
    try {
      const json = await yahoo(path);
      for (const r of json?.quotes ?? []) {
        const type = String(r.quoteType ?? "");
        if (!["EQUITY", "ETF", "INDEX", "MUTUALFUND", "CRYPTOCURRENCY"].includes(type)) continue;
        const symbol = String(r.symbol ?? "");
        if (!symbol || seen.has(symbol.toUpperCase())) continue;
        seen.add(symbol.toUpperCase());
        hits.push({
          symbol,
          name: r.longname ?? r.shortname ?? symbol,
          exchange: r.exchange ?? "",
          exchangeName: r.exchDisp ?? r.exchange ?? "",
          type,
          sector: r.sectorDisp ?? r.sector ?? undefined,
        });
        if (hits.length >= 16) break;
      }
    } catch {
      // Yahoo 검색이 막혀도 사전 결과는 돌려준다.
    }
  }
  return { query: q, results: hits.slice(0, 16) };
}

/**
 * BTC·ETH 상장사·기관 트레저리 보유량 (CoinGecko 공개 API).
 * 10분 캐시. 알트코인은 공식 집계가 없어 앱에서 '공시 없음'으로 안내한다.
 */
async function treasury(coin: string) {
  if (!["bitcoin", "ethereum"].includes(coin)) throw new Error("unsupported coin");
  const res = await fetch(`https://api.coingecko.com/api/v3/companies/public_treasury/${coin}`, {
    headers: { "User-Agent": UA, Accept: "application/json" },
    signal: AbortSignal.timeout(9_000),
  });
  if (!res.ok) throw new Error(`coingecko ${res.status}`);
  const json = await res.json();
  const companies = (json.companies ?? []).slice(0, 14).map((c: any) => ({
    name: String(c.name ?? ""),
    symbol: String(c.symbol ?? "").replace(/\.US$/i, ""),
    country: String(c.country ?? ""),
    holdings: Number(c.total_holdings ?? 0),
    entryValueUsd: Number(c.total_entry_value_usd ?? 0),
    currentValueUsd: Number(c.total_current_value_usd ?? 0),
    pctSupply: Number(c.percentage_of_total_supply ?? 0),
  }));
  return {
    coin,
    totalHoldings: Number(json.total_holdings ?? 0),
    totalValueUsd: Number(json.total_value_usd ?? 0),
    companies,
    source: "CoinGecko",
    fetchedAt: new Date().toISOString(),
  };
}

async function quotes(symbolsRaw: string) {
  const symbols = symbolsRaw
    .split(",")
    .map((s) => s.trim())
    .filter((s) => SYMBOL_RE.test(s))
    .slice(0, 24);
  const out: Record<string, unknown> = {};
  await Promise.all(
    symbols.map(async (symbol) => {
      try {
        out[symbol] = await cached(`q:${symbol}`, TTL.quote, () => chart(symbol, "1d", "1d"));
      } catch {
        out[symbol] = null;
      }
    }),
  );
  return { quotes: out };
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  const url = new URL(req.url);
  const action = url.searchParams.get("action") ?? "chart";
  try {
    let data: unknown;
    if (action === "chart") {
      const symbol = (url.searchParams.get("symbol") ?? "").trim();
      const range = url.searchParams.get("range") ?? "1mo";
      const interval = url.searchParams.get("interval") ?? "1d";
      data = await cached(`c:${symbol}:${range}:${interval}`, TTL.chart, () => chart(symbol, range, interval));
    } else if (action === "quotes") {
      data = await quotes(url.searchParams.get("symbols") ?? "");
    } else if (action === "treasury") {
      const coin = (url.searchParams.get("coin") ?? "bitcoin").toLowerCase();
      data = await cached(`t:${coin}`, TTL.treasury, () => treasury(coin));
    } else if (action === "search") {
      const q = url.searchParams.get("q") ?? "";
      data = await cached(`s:${norm(q)}`, TTL.search, () => search(q));
    } else {
      return new Response(JSON.stringify({ error: "unknown action" }), {
        status: 400,
        headers: { ...CORS, "Content-Type": "application/json" },
      });
    }
    return new Response(JSON.stringify(data), {
      headers: {
        ...CORS,
        "Content-Type": "application/json; charset=utf-8",
        "Cache-Control": action === "search" ? "public, max-age=120" : "public, max-age=20",
      },
    });
  } catch (e) {
    return new Response(JSON.stringify({ error: String(e instanceof Error ? e.message : e) }), {
      status: 502,
      headers: { ...CORS, "Content-Type": "application/json; charset=utf-8" },
    });
  }
});
