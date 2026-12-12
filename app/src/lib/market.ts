/**
 * 시세·차트·종목 검색 클라이언트.
 *
 * 데이터는 Supabase Edge Function `market-data`(Yahoo Finance 프록시)에서 받는다.
 * - 모바일에서 Yahoo 를 직접 부르면 User-Agent·CORS·429 로 막히는 경우가 있어 서버를 거친다.
 * - EXPO_PUBLIC_SUPABASE_URL 이 없는 개발 환경에서는 Yahoo 직접 호출로 한 번 더 시도한다.
 * - 30초 메모리 캐시 + 진행 중 요청 공유로 탭을 빠르게 오가도 호출이 늘지 않는다.
 */

import type { Forecast } from '../types';

export type ChartRange = '1D' | '1W' | '1M' | '3M' | '1Y' | '5Y';

export const RANGES: { key: ChartRange; range: string; interval: string; label: string }[] = [
  { key: '1D', range: '1d', interval: '5m', label: '1일' },
  { key: '1W', range: '5d', interval: '30m', label: '1주' },
  { key: '1M', range: '1mo', interval: '1d', label: '1개월' },
  { key: '3M', range: '3mo', interval: '1d', label: '3개월' },
  { key: '1Y', range: '1y', interval: '1wk', label: '1년' },
  { key: '5Y', range: '5y', interval: '1mo', label: '5년' },
];

export interface ChartPoint {
  t: number;
  c: number;
  v?: number;
}

export interface MarketChart {
  symbol: string;
  name: string;
  shortName?: string;
  currency: string;
  exchange: string;
  exchangeName: string;
  instrumentType: string;
  price: number | null;
  prevClose: number | null;
  change: number | null;
  changePercent: number | null;
  marketTime: number | null;
  timezone: string;
  dayHigh: number | null;
  dayLow: number | null;
  high52: number | null;
  low52: number | null;
  volume: number | null;
  range: string;
  interval: string;
  points: ChartPoint[];
  source: string;
}

export interface MarketHit {
  symbol: string;
  name: string;
  nameKo?: string;
  exchange: string;
  exchangeName: string;
  type: string;
  sector?: string;
}

export interface TreasuryCompany {
  name: string;
  symbol: string;
  country: string;
  holdings: number;
  entryValueUsd: number;
  currentValueUsd: number;
  pctSupply: number;
}

export interface Treasury {
  coin: 'bitcoin' | 'ethereum';
  totalHoldings: number;
  totalValueUsd: number;
  companies: TreasuryCompany[];
  source: string;
  fetchedAt: string;
}

const SUPABASE_URL = (process.env.EXPO_PUBLIC_SUPABASE_URL ?? '').replace(/\/+$/, '');
const SUPABASE_ANON = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY ?? '';
const FN = `${SUPABASE_URL}/functions/v1/market-data`;

const CACHE_TTL = 30_000;
const cache = new Map<string, { at: number; data: unknown }>();
const inflight = new Map<string, Promise<unknown>>();

async function getJson(url: string, timeoutMs = 9000): Promise<any> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      headers: SUPABASE_ANON
        ? { apikey: SUPABASE_ANON, Authorization: `Bearer ${SUPABASE_ANON}` }
        : undefined,
      signal: ctrl.signal,
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return await res.json();
  } finally {
    clearTimeout(timer);
  }
}

async function cachedJson<T>(key: string, load: () => Promise<T>, ttl = CACHE_TTL): Promise<T> {
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < ttl) return hit.data as T;
  const running = inflight.get(key);
  if (running) return running as Promise<T>;
  const p = load()
    .then((data) => {
      cache.set(key, { at: Date.now(), data });
      return data;
    })
    .finally(() => inflight.delete(key));
  inflight.set(key, p);
  return p;
}

function directYahoo(path: string): Promise<any> {
  return getJson(`https://query1.finance.yahoo.com${path}`);
}

function q(params: Record<string, string>): string {
  return Object.entries(params)
    .map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(v)}`)
    .join('&');
}

/** 종목 차트. 실패하면 null 을 돌려주고 화면은 '시세를 불러오지 못했습니다'를 보여 준다. */
export async function loadChart(symbol: string, range: ChartRange = '1M'): Promise<MarketChart | null> {
  const spec = RANGES.find((r) => r.key === range) ?? RANGES[2];
  const key = `chart:${symbol}:${spec.range}:${spec.interval}`;
  return cachedJson(key, async () => {
    const path = `/v8/finance/chart/${encodeURIComponent(symbol)}?${q({
      range: spec.range,
      interval: spec.interval,
      includePrePost: 'false',
      lang: 'en-US',
      region: 'US',
    })}`;
    try {
      if (SUPABASE_URL) return (await getJson(`${FN}?${q({ action: 'chart', symbol, range: spec.range, interval: spec.interval })}`)) as MarketChart;
      return normalizeDirect(await directYahoo(path), spec.range, spec.interval);
    } catch {
      try {
        return normalizeDirect(await directYahoo(path), spec.range, spec.interval);
      } catch {
        return null;
      }
    }
  }, 20_000);
}

/** 검색. 한글·영문·티커 모두 서버 사전 + Yahoo Search 로 찾는다. */
export async function searchMarket(query: string): Promise<MarketHit[]> {
  const text = query.trim();
  if (!text) return [];
  const key = `search:${text.toLowerCase()}`;
  return cachedJson(key, async () => {
    try {
      if (!SUPABASE_URL) return [];
      const json = await getJson(`${FN}?${q({ action: 'search', q: text })}`);
      return Array.isArray(json?.results) ? (json.results as MarketHit[]) : [];
    } catch {
      return [];
    }
  }, 120_000);
}

/** 검색 결과 목록에 붙일 현재가(선택). 실패한 종목은 빠진다. */
export async function loadQuotes(symbols: string[]): Promise<Record<string, MarketChart | null>> {
  const list = symbols.filter(Boolean).slice(0, 16);
  if (!list.length) return {};
  const key = `quotes:${list.join(',')}`;
  return cachedJson(key, async () => {
    try {
      if (!SUPABASE_URL) return {};
      const json = await getJson(`${FN}?${q({ action: 'quotes', symbols: list.join(',') })}`);
      return (json?.quotes ?? {}) as Record<string, MarketChart | null>;
    } catch {
      return {};
    }
  }, 30_000);
}

/** BTC·ETH 상장사·기관 트레저리(CoinGecko). 10분 캐시. */
export async function loadTreasury(coin: 'bitcoin' | 'ethereum'): Promise<Treasury | null> {
  return cachedJson(`treasury:${coin}`, async () => {
    try {
      if (!SUPABASE_URL) return null;
      return (await getJson(`${FN}?${q({ action: 'treasury', coin })}`)) as Treasury;
    } catch {
      return null;
    }
  }, 600_000);
}

/**
 * 애널리스트 목표주가 컨센서스(공개 데이터).
 * 서버(market-data `action=forecast`)가 Nasdaq → Yahoo 순으로 수집한다.
 * 서버가 없거나 실패하면 Nasdaq 공개 API 를 직접 부른다(네이티브. 브라우저는 CORS 로 막힌다).
 */
export async function loadForecast(symbol: string): Promise<Forecast | null> {
  const key = `forecast:${symbol.toUpperCase()}`;
  return cachedJson(key, async () => {
    try {
      if (SUPABASE_URL) {
        const json = (await getJson(`${FN}?${q({ action: 'forecast', symbol })}`)) as Forecast;
        if (json && (json.targetMean != null || json.targetLow != null || json.targetHigh != null)) return json;
      }
    } catch {
      // 서버가 막히면 아래 직접 호출로 넘어간다.
    }
    try {
      const json = await getJson(`https://api.nasdaq.com/api/analyst/${encodeURIComponent(symbol)}/targetprice`);
      return normalizeNasdaqForecast(json, symbol);
    } catch {
      return null;
    }
  }, 600_000);
}

/** Nasdaq 공개 컨센서스 응답을 앱 타입으로. 커버리지가 없으면 null. */
function normalizeNasdaqForecast(json: any, symbol: string): Forecast | null {
  const c = json?.data?.consensusOverview;
  if (!c) return null;
  const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : null);
  const low = num(c.lowPriceTarget);
  const mean = num(c.priceTarget);
  const high = num(c.highPriceTarget);
  if (low == null && mean == null && high == null) return null;
  const buys = num(c.buy);
  const holds = num(c.hold);
  const sells = num(c.sell);
  const scenarios: Forecast['scenarios'] = [];
  if (low != null) scenarios.push({ key: 'bear', price: low, upsidePct: null });
  if (mean != null) scenarios.push({ key: 'base', price: mean, upsidePct: null });
  if (high != null) scenarios.push({ key: 'bull', price: high, upsidePct: null });
  const rating =
    buys == null || holds == null || sells == null
      ? null
      : buys > holds + sells
        ? 'Buy'
        : sells > buys
          ? 'Sell'
          : 'Hold';
  return {
    symbol: String(json?.data?.symbol ?? symbol).toUpperCase(),
    name: null,
    currency: 'USD',
    price: null,
    asOf: null,
    targetLow: low,
    targetMean: mean,
    targetHigh: high,
    upsidePct: null,
    analysts: buys != null || holds != null || sells != null ? (buys ?? 0) + (holds ?? 0) + (sells ?? 0) : null,
    buys,
    holds,
    sells,
    rating,
    scenarios,
    source: 'Nasdaq analyst consensus',
    fetchedAt: new Date().toISOString(),
    note: null,
  };
}

/** 프록시 없이 Yahoo 를 직접 부를 때 같은 모양으로 맞춘다(웹 개발용). */
function normalizeDirect(json: any, range: string, interval: string): MarketChart {
  const r = json?.chart?.result?.[0];
  if (!r) throw new Error('no chart');
  const m = r.meta ?? {};
  const stamps: number[] = r.timestamp ?? [];
  const closes: (number | null)[] = r.indicators?.quote?.[0]?.close ?? [];
  const volumes: (number | null)[] = r.indicators?.quote?.[0]?.volume ?? [];
  const points: ChartPoint[] = [];
  for (let i = 0; i < stamps.length; i++) {
    const c = closes[i];
    if (typeof c !== 'number' || !Number.isFinite(c)) continue;
    points.push({ t: stamps[i], c, v: volumes[i] ?? undefined });
  }
  const price = m.regularMarketPrice ?? points.at(-1)?.c ?? null;
  const prevClose = m.previousClose ?? m.chartPreviousClose ?? null;
  const change = m.regularMarketChange ?? (price != null && prevClose != null ? price - prevClose : null);
  const changePercent =
    m.regularMarketChangePercent ?? (change != null && prevClose ? (change / prevClose) * 100 : null);
  return {
    symbol: m.symbol ?? '',
    name: m.longName ?? m.shortName ?? m.symbol ?? '',
    shortName: m.shortName ?? '',
    currency: m.currency ?? 'USD',
    exchange: m.exchangeName ?? '',
    exchangeName: m.fullExchangeName ?? m.exchangeName ?? '',
    instrumentType: m.instrumentType ?? 'EQUITY',
    price,
    prevClose,
    change,
    changePercent,
    marketTime: m.regularMarketTime ?? null,
    timezone: m.exchangeTimezoneName ?? 'America/New_York',
    dayHigh: m.regularMarketDayHigh ?? null,
    dayLow: m.regularMarketDayLow ?? null,
    high52: m.fiftyTwoWeekHigh ?? null,
    low52: m.fiftyTwoWeekLow ?? null,
    volume: m.regularMarketVolume ?? null,
    range,
    interval,
    points,
    source: 'Yahoo Finance',
  };
}

/* ── 표기 ─────────────────────────────────────────────────────────────── */

export const isKrw = (currency?: string | null) => (currency ?? '').toUpperCase() === 'KRW';

/** 코인처럼 1달러 미만인 값은 유효 숫자가 보이도록 소수 자릿수를 늘린다. */
function priceDigits(v: number): number {
  const a = Math.abs(v);
  if (a >= 1000) return 0;
  if (a >= 100) return 2;
  if (a >= 1) return 2;
  if (a >= 0.01) return 4;
  return 6;
}

export function priceText(v: number | null | undefined, currency?: string | null): string {
  if (v == null || Number.isNaN(v)) return '—';
  const digits = priceDigits(v);
  if (isKrw(currency)) {
    return `₩${v.toLocaleString('en-US', { minimumFractionDigits: digits, maximumFractionDigits: digits })}`;
  }
  return `$${v.toLocaleString('en-US', { minimumFractionDigits: digits, maximumFractionDigits: digits })}`;
}

export function amountText(v: number | null | undefined, currency?: string | null): string {
  if (v == null || Number.isNaN(v)) return '—';
  const sign = v > 0 ? '+' : v < 0 ? '−' : '';
  const abs = Math.abs(v);
  const digits = priceDigits(abs);
  if (isKrw(currency)) return `${sign}₩${abs.toLocaleString('en-US', { maximumFractionDigits: 0 })}`;
  return `${sign}$${abs.toLocaleString('en-US', { minimumFractionDigits: digits, maximumFractionDigits: digits })}`;
}

export function percentText(v: number | null | undefined): string {
  if (v == null || Number.isNaN(v)) return '—';
  return `${v > 0 ? '+' : v < 0 ? '−' : ''}${Math.abs(v).toFixed(2)}%`;
}

export function rangeText(v: number, currency?: string | null): string {
  if (isKrw(currency)) return v.toLocaleString('ko-KR');
  return v.toLocaleString('en-US', { maximumFractionDigits: 2 });
}

/** 축 라벨: 기간에 따라 시:분 / 월.일 / 연.월 */
export function axisDate(t: number, range: ChartRange): string {
  const d = new Date(t * 1000);
  const mm = d.getMonth() + 1;
  const dd = d.getDate();
  if (range === '1D') return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
  if (range === '1W') return `${mm}.${dd}`;
  if (range === '1Y' || range === '5Y') return `${String(d.getFullYear()).slice(2)}.${mm}`;
  return `${mm}.${dd}`;
}

export function pointDate(t: number): string {
  const d = new Date(t * 1000);
  const mm = d.getMonth() + 1;
  const dd = d.getDate();
  const hh = String(d.getHours()).padStart(2, '0');
  const mi = String(d.getMinutes()).padStart(2, '0');
  return `${d.getFullYear()}.${String(mm).padStart(2, '0')}.${String(dd).padStart(2, '0')} ${hh}:${mi}`;
}

export function marketTimeText(t: number | null | undefined): string {
  if (!t) return '';
  const d = new Date(t * 1000);
  return `${d.getMonth() + 1}.${d.getDate()} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}
