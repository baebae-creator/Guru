// 구루팔로우 — 푸시 알림 워커 (Supabase Edge Function · Deno)
//
// scripts/check_alerts.py 와 같은 규칙으로 동작한다. 한쪽 규칙을 바꾸면 다른 쪽도 같이 바꿀 것.
//
//   · 새 13F-HR: 직전 분기와 비교해 매수(신규·확대) / 매도(축소·전량) 알림
//   · 새 13D·13G: 대량지분 공시 알림
//   · 관심 종목: Yahoo Finance 전일 종가 대비 ±5% 알림
//   · Expo Push API 로 발송하고 sent_alerts 로 중복 발송을 막는다
//
// 알림 타이밍(한국 시간 KST 기준)
//   · ±5% 급등락·13D/13G 는 감지 즉시 보낸다(방해금지 시간에도).
//   · 구루 매수·매도 공시가 00:00~08:00 에 뜨면, alert_quiet_hours 가 켜진 구독자는 그 자리에서
//     깨우지 않고 alert_queue 에 쌓아 두었다가 08:00 모닝 요약 한 통으로 보낸다.
//   · 08:00 모닝 요약(alert_morning_digest)은 대기열을 한 통으로 묶고, 대기열이 없지만 밤사이
//     즉시 알림이 있었으면 그 건수를 요약해 준다. 아무 일도 없었으면 보내지 않는다.
//   · 모닝 요약을 끈 구독자는 대기열을 08:00 에 한 건씩 따로 받는다(밤에는 조용).
//
// worker는 15분마다 돈다(pg_cron: scripts/schedule_alerts.py). 08시대·09시대에 한 번씩만 발송한다.
//
// 배포
//   supabase functions deploy check-alerts --no-verify-jwt
//   supabase secrets set EXPO_ACCESS_TOKEN=... (선택)
//   SUPABASE_URL·SUPABASE_SERVICE_ROLE_KEY 는 Edge Function 에 자동 주입된다.
// 로컬 실행
//   deno run --allow-net --allow-env supabase/functions/check-alerts/index.ts --dry-run
//
// 무료 구독자는 '구루 신규 매수' 알림만 받는다(앱의 무료/Pro 정책과 동일).

const PRICE_THRESHOLD = 5.0;
const FILING_WINDOW_DAYS = 5;
const BULK_WINDOW_DAYS = 3;

// 알림 타이밍(한국 시간)
const KST_OFFSET_MS = 9 * 3600_000;
/** 모닝 요약 발송 시간대(08:00~08:59 KST). */
const DIGEST_HOUR = 8;
/** 08시대 worker 실행이 실패했을 때 한 번 더 잡는 시간대. */
const DIGEST_CATCHUP_HOUR = 9;
/** 방해금지 종료 시각 — 이 시간부터는 낮으로 본다. */
const QUIET_END_HOUR = 8;
/** 밤사이 즉시 알림이 몇 건 있었는지 세는 구간(시간). */
const OVERNIGHT_HOURS = 14;

const SEC_UA = Deno.env.get("GURU_UA") ?? "GuruFollow alerts (contact: qkdehdeld@gmail.com)";
const SUPABASE_URL = (Deno.env.get("SUPABASE_URL") ?? "").replace(/\/+$/, "");
const SERVICE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
const EXPO_TOKEN = Deno.env.get("EXPO_ACCESS_TOKEN") ?? "";

/** app/src/data/gurus_13f.json 의 cik 와 같게 유지한다. */
const GURUS: Record<string, { ko: string; cik: string }> = {
  simons: { ko: "짐 사이먼스", cik: "0001037389" },
  soros: { ko: "조지 소로스", cik: "0001029160" },
  druckenmiller: { ko: "스탠리 드러켄밀러", cik: "0001536411" },
  cohen: { ko: "스티븐 코헨", cik: "0001603466" },
  tudor: { ko: "폴 튜더 존스", cik: "0000923093" },
  tepper: { ko: "데이비드 테퍼", cik: "0001656456" },
  loeb: { ko: "댄 로브", cik: "0001040273" },
  buffett: { ko: "워런 버핏", cik: "0001067983" },
  griffin: { ko: "켄 그리핀", cik: "0001423053" },
  klarman: { ko: "세스 클라만", cik: "0001061768" },
  ackman: { ko: "빌 애크먼", cik: "0001336528" },
  dalio: { ko: "레이 달리오", cik: "0001350694" },
  laffont: { ko: "필립 라퐁", cik: "0001135730" },
  englander: { ko: "이지 잉글랜더", cik: "0001273087" },
  coleman: { ko: "체이스 콜먼", cik: "0001167483" },
  mandel: { ko: "스티브 맨델", cik: "0001061165" },
  halvorsen: { ko: "올레 할보르센", cik: "0001103804" },
  lilu: { ko: "리루", cik: "0001709323" },
  hohn: { ko: "크리스 혼", cik: "0001647251" },
  gates: { ko: "빌 게이츠", cik: "0001166559" },
  son: { ko: "손정의", cik: "0001065521" },
  thiel: { ko: "피터 틸", cik: "0001562087" },
  baron: { ko: "론 바론", cik: "0001017918" },
  nvidia: { ko: "젠슨 황", cik: "0001045810" },
  alphabet: { ko: "순다르 피차이", cik: "0001652044" },
  nps: { ko: "국민연금", cik: "0001608046" },
  pif: { ko: "사우디 국부펀드", cik: "0001767640" },
  nbim: { ko: "노르웨이 국부펀드", cik: "0001374170" },
  ark: { ko: "캐시 우드", cik: "0001697748" },
  oaktree: { ko: "하워드 막스", cik: "0000949509" },
};

// ---------------------------------------------------------------------------
// 타입
// ---------------------------------------------------------------------------
interface Sub {
  device_id: string;
  expo_push_token: string;
  follows: string[] | null;
  watch_tickers: string[] | null;
  alert_guru_buy: boolean;
  alert_guru_sell: boolean;
  alert_price_move: boolean;
  alert_bulk_filing: boolean;
  /** 아침 8시 모닝 요약 */
  alert_morning_digest: boolean;
  /** 야간 방해금지 00:00~08:00 */
  alert_quiet_hours: boolean;
  is_pro: boolean;
}

interface QueuedAlert {
  device_id: string;
  alert_key: string;
  kind: string;
  title: string;
  body: string;
  data: Record<string, string> | null;
}

interface FilingRow {
  form: string;
  filingDate: string;
  reportDate: string;
  accession: string;
}

interface Position {
  cusip: string;
  issuer: string;
  option: string;
  value: number;
  shares: number;
}

type ChangeKind = "new" | "increase" | "decrease" | "soldOut";

interface Change {
  cusip: string;
  issuer: string;
  kind: ChangeKind;
  weight: number;
  prevWeight: number;
  delta: number | null;
  value: number;
}

interface Alert {
  kind: "guru_buy" | "guru_sell" | "bulk_filing" | "price_move";
  title: string;
  body: string;
  data: Record<string, string>;
  flag: keyof Pick<Sub, "alert_guru_buy" | "alert_guru_sell" | "alert_price_move" | "alert_bulk_filing">;
  subject: string;
  dedupe: string;
  followers: Sub[];
}

// ---------------------------------------------------------------------------
// HTTP
// ---------------------------------------------------------------------------
async function jfetch(url: string, init: RequestInit = {}, retries = 2): Promise<unknown> {
  let last = "";
  for (let i = 0; i <= retries; i++) {
    try {
      const res = await fetch(url, init);
      const text = await res.text();
      if (!res.ok) {
        last = `${res.status} ${text.slice(0, 200)}`;
        if (res.status < 500) break;
      } else {
        return text ? JSON.parse(text) : null;
      }
    } catch (e) {
      last = String(e);
    }
    await new Promise((r) => setTimeout(r, 1200 * (i + 1)));
  }
  throw new Error(`${url} 실패: ${last}`);
}

const supaHeaders = (prefer?: string) => {
  const h: Record<string, string> = { apikey: SERVICE_KEY, Authorization: `Bearer ${SERVICE_KEY}` };
  if (prefer) h.Prefer = prefer;
  return h;
};

async function loadSubs(): Promise<Sub[]> {
  if (!SUPABASE_URL || !SERVICE_KEY) return [];
  return (await jfetch(
    `${SUPABASE_URL}/rest/v1/push_subscriptions?select=*&order=updated_at.desc&limit=5000`,
    { headers: supaHeaders() },
  )) as Sub[];
}

async function loadSentKeys(): Promise<Set<string>> {
  if (!SUPABASE_URL || !SERVICE_KEY) return new Set();
  const since = new Date(Date.now() - 10 * 864e5).toISOString(); // 13F 관찰 기간(5일)보다 넉넉히
  const rows = (await jfetch(
    `${SUPABASE_URL}/rest/v1/sent_alerts?select=alert_key&sent_at=gte.${encodeURIComponent(since)}`,
    { headers: supaHeaders() },
  )) as { alert_key: string }[];
  return new Set(rows.map((r) => r.alert_key));
}

async function markSent(rows: unknown[]) {
  if (!rows.length || !SUPABASE_URL || !SERVICE_KEY) return;
  await jfetch(`${SUPABASE_URL}/rest/v1/sent_alerts`, {
    method: "POST",
    headers: { ...supaHeaders("resolution=ignore-duplicates,return=minimal"), "Content-Type": "application/json" },
    body: JSON.stringify(rows),
  });
}

// ---------------------------------------------------------------------------
// 알림 타이밍(한국 시간) · 모닝 요약 대기열
// ---------------------------------------------------------------------------
/** 지금 한국 시간의 시(0~23)와 날짜(YYYY-MM-DD). */
export function kstClock(now = new Date()): { hour: number; date: string } {
  const t = new Date(now.getTime() + KST_OFFSET_MS);
  return { hour: t.getUTCHours(), date: t.toISOString().slice(0, 10) };
}

/** 방해금지 시간(00:00~08:00 KST)인지. */
function inQuietHours(now = new Date()): boolean {
  return kstClock(now).hour < QUIET_END_HOUR;
}

/**
 * 밤에 뜬 알림을 아침 모닝 요약으로 미룰지.
 *  · 미루는 것: 구루 매수·매도 공시(일반 공시) — 방해금지를 켠 구독자만
 *  · 그대로 보내는 것: ±5% 급등락·13D/13G(바로 알림)
 */
export function shouldHold(kind: Alert["kind"], quietHours: boolean, quiet: boolean): boolean {
  if (!quiet || !quietHours) return false;
  return kind === "guru_buy" || kind === "guru_sell";
}

/** 기다리던 알림을 대기열에 쌓는다(같은 기기·같은 알림 키는 한 번만). */
async function queueAlerts(rows: QueuedAlert[]) {
  if (!rows.length || !SUPABASE_URL || !SERVICE_KEY) return;
  await jfetch(`${SUPABASE_URL}/rest/v1/alert_queue?on_conflict=device_id,alert_key`, {
    method: "POST",
    headers: { ...supaHeaders("resolution=ignore-duplicates,return=minimal"), "Content-Type": "application/json" },
    body: JSON.stringify(rows),
  });
}

interface QueueRow {
  id: number;
  kind: string;
  title: string;
  body: string;
}

async function loadQueue(deviceId: string): Promise<QueueRow[]> {
  if (!SUPABASE_URL || !SERVICE_KEY) return [];
  // 하루 넘게 남은 줄(발송 실패·토큰 만료)은 어제 일이라 요약하지 않는다.
  const since = new Date(Date.now() - 24 * 3600_000).toISOString();
  return (await jfetch(
    `${SUPABASE_URL}/rest/v1/alert_queue?select=id,kind,title,body&device_id=eq.${encodeURIComponent(deviceId)}&created_at=gte.${encodeURIComponent(since)}&order=created_at.asc&limit=50`,
    { headers: supaHeaders() },
  )) as QueueRow[];
}

async function clearQueue(deviceId: string, ids: number[]) {
  if (!ids.length || !SUPABASE_URL || !SERVICE_KEY) return;
  await jfetch(
    `${SUPABASE_URL}/rest/v1/alert_queue?device_id=eq.${encodeURIComponent(deviceId)}&id=in.(${ids.join(",")})`,
    { method: "DELETE", headers: supaHeaders("return=minimal") },
  );
}

/** 밤사이 이미 보낸 알림(즉시 발송된 급등락·13D 등) 건수. 모닝 요약 문구에 쓴다. */
async function overnightCounts(deviceId: string): Promise<Record<string, number>> {
  if (!SUPABASE_URL || !SERVICE_KEY) return {};
  const since = new Date(Date.now() - OVERNIGHT_HOURS * 3600_000).toISOString();
  const rows = (await jfetch(
    `${SUPABASE_URL}/rest/v1/sent_alerts?select=kind&device_id=eq.${encodeURIComponent(deviceId)}&sent_at=gte.${encodeURIComponent(since)}&kind=in.(guru_buy,guru_sell,price_move,bulk_filing)`,
    { headers: supaHeaders() },
  )) as { kind: string }[];
  const out: Record<string, number> = {};
  for (const r of rows) out[r.kind] = (out[r.kind] ?? 0) + 1;
  return out;
}

const KIND_KO: Record<string, string> = {
  guru_buy: "구루 매수",
  guru_sell: "구루 매도",
  price_move: "급등락",
  bulk_filing: "대량지분",
};

/**
 * 모닝 요약 한 통을 만든다. 보낼 내용이 없으면 null(빈 알림을 보내지 않는다).
 *  · 대기열이 있으면 그 제목들을 묶고,
 *  · 대기열이 없지만 밤사이 즉시 알림이 있었으면 건수만 요약한다.
 */
export function digestContent(
  items: QueueRow[],
  counts: Record<string, number>,
): { title: string; body: string } | null {
  if (items.length) {
    const n = items.length;
    const names = items.slice(0, 3).map((i) => i.title).join(" · ");
    return { title: `모닝 요약 · 밤사이 ${n}건`, body: n > 3 ? `${names} 외 ${n - 3}건` : names };
  }
  const parts = Object.entries(counts)
    .filter(([, n]) => n > 0)
    .map(([k, n]) => `${KIND_KO[k] ?? k} ${n}건`);
  if (!parts.length) return null;
  return { title: "모닝 요약", body: `밤사이 ${parts.join(" · ")}이 있었어요. 앱에서 확인해 보세요.` };
}

// ---------------------------------------------------------------------------
// SEC
// ---------------------------------------------------------------------------
async function secJson(url: string): Promise<any> {
  return await jfetch(url, { headers: { "User-Agent": SEC_UA, Accept: "application/json" } });
}

async function list13f(cik: string): Promise<FilingRow[]> {
  const d = await secJson(`https://data.sec.gov/submissions/CIK${cik}.json`);
  const f = d.filings.recent;
  const rows: FilingRow[] = [];
  for (let i = 0; i < f.form.length; i++) {
    if (!String(f.form[i]).startsWith("13F-HR")) continue;
    rows.push({
      form: f.form[i],
      filingDate: f.filingDate[i],
      reportDate: f.reportDate[i] ?? "",
      accession: f.accessionNumber[i],
    });
  }
  rows.sort((a, b) =>
    a.reportDate === b.reportDate
      ? b.filingDate.localeCompare(a.filingDate)
      : b.reportDate.localeCompare(a.reportDate)
  );
  return rows;
}

const stripNs = (tag: string) => tag.split("}").pop() ?? tag;

/** 13F-HR information table XML 을 positions 로 파싱(같은 CUSIP·콜/풋 합산). */
async function positionsFor(cik: string, accession: string): Promise<Map<string, Position>> {
  const acc = accession.replace(/-/g, "");
  const base = `https://www.sec.gov/Archives/edgar/data/${Number(cik)}/${acc}`;
  const idx = await secJson(`${base}/index.json`);
  const names: string[] = (idx.directory.item as { name: string }[])
    .map((i) => i.name)
    .filter((n) => n.toLowerCase().endsWith(".xml") && n !== "primary_doc.xml");

  const out = new Map<string, Position>();
  for (const name of names) {
    const raw = await jfetch(`${base}/${name}`, { headers: { "User-Agent": SEC_UA } }) as string;
    const text = typeof raw === "string" ? raw : "";
    if (!text.includes("informationTable")) continue;
    const blocks = text.match(/<infoTable>[\s\S]*?<\/infoTable>/g) ?? [];
    for (const block of blocks) {
      const grab = (tag: string) => {
        const m = block.match(new RegExp(`<${tag}>([\\s\\S]*?)</${tag}>`));
        return m ? m[1].replace(/<!\[CDATA\[|\]\]>/g, "").trim() : "";
      };
      const cusip = grab("cusip") || (() => {
        // 접두어(ns1: 등)가 붙은 경우
        const m = block.match(/<[a-z0-9]*:?cusip[^>]*>([\s\S]*?)<\/[a-z0-9]*:?cusip>/i);
        return m ? m[1].trim() : "";
      })();
      if (!cusip) continue;
      const shares = Number(grab("sshPrnamt")) || 0;
      const value = Number(grab("value")) || 0;
      const option = grab("putCall");
      const key = `${cusip}|${option}`;
      const cur = out.get(key);
      if (cur) {
        cur.shares += shares;
        cur.value += value;
      } else {
        out.set(key, { cusip, issuer: grab("nameOfIssuer"), option, value, shares });
      }
    }
    if (out.size) break;
  }
  return out;
}

// ---------------------------------------------------------------------------
// 문구
// ---------------------------------------------------------------------------
function issuerName(raw: string): string {
  let t = (raw ?? "").replace(/\s+/g, " ").trim();
  for (const s of [" INC", " INCORPORATED", " CORP", " CORPORATION", " CO", " LTD", " PLC", " NV", " SA", " AG", " TR"]) {
    if (t.endsWith(s)) {
      t = t.slice(0, -s.length);
      break;
    }
  }
  if (t.length < 3) t = raw ?? "";
  return t === t.toUpperCase() ? t.replace(/\b\w/g, (c) => c.toUpperCase()) : t;
}

const pctText = (v: number) => (v >= 3 ? `×${Math.round(v + 1)}` : `${v > 0 ? "+" : ""}${Math.round(v * 100)}%`);

function label(c: Change): string {
  const name = issuerName(c.issuer);
  if (c.kind === "new") return `${name} 신규 ${(c.weight * 100).toFixed(1)}%`;
  if (c.kind === "soldOut") return `${name} 전량 매도`;
  // 주식수 변동(매매 규모)을 앞세우고, 비중은 참고로 뒤에 붙인다.
  return `${name} ${pctText(c.delta ?? 0)} (비중 ${(c.weight * 100).toFixed(1)}%)`;
}

function diffFilings(cur: Map<string, Position>, prev: Map<string, Position>): { buys: Change[]; sells: Change[] } {
  const total = [...cur.values()].reduce((a, p) => a + p.value, 0) || 1;
  const totalPrev = [...prev.values()].reduce((a, p) => a + p.value, 0) || 1;
  const buys: Change[] = [];
  const sells: Change[] = [];

  for (const [key, p] of cur) {
    const old = prev.get(key);
    const weight = p.value / total;
    if (!old) {
      if (weight >= 0.005) {
        buys.push({ ...p, kind: "new", weight, prevWeight: 0, delta: null, value: p.value });
      }
      continue;
    }
    if (old.shares <= 0) continue;
    const ratio = p.shares / old.shares - 1;
    const prevWeight = old.value / totalPrev;
    if (ratio >= 0.05 && weight >= 0.002) {
      buys.push({ ...p, kind: "increase", weight, prevWeight, delta: ratio, value: p.value });
    } else if (ratio <= -0.05 && prevWeight >= 0.002) {
      sells.push({ ...p, kind: "decrease", weight, prevWeight, delta: ratio, value: p.value });
    }
  }
  for (const [key, p] of prev) {
    if (cur.has(key) || p.shares <= 0) continue;
    const prevWeight = p.value / totalPrev;
    if (prevWeight < 0.002) continue;
    sells.push({ ...p, kind: "soldOut", weight: 0, prevWeight, delta: -1, value: 0 });
  }
  buys.sort((a, b) => b.value - a.value);
  sells.sort((a, b) => b.prevWeight - a.prevWeight);
  return { buys, sells };
}

function filingAlerts(gid: string, ko: string, diff: { buys: Change[]; sells: Change[] }, followers: Sub[], accession: string): Alert[] {
  const out: Alert[] = [];
  if (diff.buys.length) {
    const body = diff.buys.slice(0, 2).map(label).join(" · ") +
      (diff.buys.length > 2 ? ` 외 ${diff.buys.length - 2}건` : "");
    out.push({
      kind: "guru_buy", title: `${ko} 매수`, body,
      data: { guru: gid, type: "buy" }, flag: "alert_guru_buy", subject: gid,
      dedupe: `13f:${gid}:${accession}:buy`, followers,
    });
  }
  if (diff.sells.length) {
    const body = diff.sells.slice(0, 2).map(label).join(" · ") +
      (diff.sells.length > 2 ? ` 외 ${diff.sells.length - 2}건` : "");
    out.push({
      kind: "guru_sell", title: `${ko} 매도`, body,
      data: { guru: gid, type: "sell" }, flag: "alert_guru_sell", subject: gid,
      dedupe: `13f:${gid}:${accession}:sell`, followers,
    });
  }
  return out;
}

// ---------------------------------------------------------------------------
// 가격
// ---------------------------------------------------------------------------
interface Quote { ticker: string; price: number; prev: number; pct: number }

async function quote(ticker: string): Promise<Quote | null> {
  try {
    const j = await jfetch(
      `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(ticker)}?range=1d&interval=15m`,
      { headers: { "User-Agent": SEC_UA } },
      1,
    ) as any;
    const meta = j.chart.result[0].meta;
    const price = Number(meta.regularMarketPrice);
    const prev = Number(meta.chartPreviousClose ?? meta.previousClose);
    if (!price || !prev) return null;
    return { ticker, price, prev, pct: (price / prev - 1) * 100 };
  } catch (e) {
    console.warn(`[price] ${ticker} 조회 실패`, e);
    return null;
  }
}

function priceAlert(q: Quote): Alert {
  const up = q.pct >= 0;
  return {
    kind: "price_move",
    title: `${q.ticker} ${up ? "📈" : "📉"} ${q.pct > 0 ? "+" : ""}${q.pct.toFixed(1)}%`,
    body: `주가가 ${Math.abs(q.pct).toFixed(1)}% ${up ? "올랐어요" : "떨어졌어요"} ($${q.price.toFixed(2)})`,
    data: { ticker: q.ticker, type: "price" },
    flag: "alert_price_move",
    subject: q.ticker,
    dedupe: `px:${q.ticker}:${new Date().toISOString().slice(0, 10)}:${up ? "up" : "down"}`,
    followers: [],
  };
}

// ---------------------------------------------------------------------------
// 실행
// ---------------------------------------------------------------------------
interface Msg {
  to: string;
  title: string;
  body: string;
  sound: string;
  data: unknown;
  channelId: string;
}

/** Expo Push 로 보낸다(100건 단위). 반환하는 티켓은 msgs 와 같은 순서·길이다. */
async function sendPush(msgs: Msg[]): Promise<{ tickets: any[] }> {
  let tickets: any[] = [];
  for (let i = 0; i < msgs.length; i += 100) {
    const chunk = msgs.slice(i, i + 100);
    const headers: Record<string, string> = { "Content-Type": "application/json" };
    if (EXPO_TOKEN) headers.Authorization = `Bearer ${EXPO_TOKEN}`;
    try {
      const res = await jfetch("https://exp.host/--/api/v2/push/send", {
        method: "POST", headers, body: JSON.stringify(chunk),
      }, 1) as any;
      const data = Array.isArray(res?.data) ? res.data : [];
      tickets = tickets.concat(data);
      if (data.length !== chunk.length) {
        console.warn("[push] 티켓 수 불일치", data.length, chunk.length, JSON.stringify(res?.errors ?? null));
        tickets = tickets.concat(chunk.slice(data.length).map(() => ({ status: "error" })));
      }
    } catch (e) {
      console.error("Expo 발송 실패", e);
      tickets = tickets.concat(chunk.map(() => ({ status: "error" })));
    }
  }
  return { tickets };
}

function daysAgo(iso: string): number {
  const d = new Date(`${iso}T00:00:00Z`).getTime();
  if (Number.isNaN(d)) return 1e9;
  return Math.floor((Date.now() - d) / 864e5);
}

export async function run(
  opts: { dryRun?: boolean; only?: "all" | "filings" | "price"; digest?: boolean } = {},
) {
  const dryRun = !!opts.dryRun;
  const only = opts.only ?? "all";
  const subs = await loadSubs();
  const seen = await loadSentKeys();
  const jobs: Alert[] = [];
  const globalMarks: unknown[] = [];

  if (only !== "price" && subs.length) {
    const followed = new Map<string, Sub[]>();
    for (const s of subs) for (const g of s.follows ?? []) {
      if (!followed.has(g)) followed.set(g, []);
      followed.get(g)!.push(s);
    }

    for (const [gid, followers] of followed) {
      const guru = GURUS[gid];
      if (!guru) continue;
      try {
        const rows = await list13f(guru.cik);
        if (!rows.length) continue;
        const newest = rows[0];
        const seenKey = `13f:${gid}:${newest.accession}`;
        if (seen.has(seenKey) || daysAgo(newest.filingDate) > FILING_WINDOW_DAYS) continue;
        const prev = rows.slice(1).find((r) => r.reportDate !== newest.reportDate);
        const cur = await positionsFor(guru.cik, newest.accession);
        const before = prev ? await positionsFor(guru.cik, prev.accession) : new Map<string, Position>();
        const diff = diffFilings(cur, before);
        jobs.push(...filingAlerts(gid, guru.ko, diff, followers, newest.accession));
        seen.add(seenKey);
        globalMarks.push({ alert_key: seenKey, kind: "filing_seen", subject: gid });
      } catch (e) {
        console.warn(`[13F] ${gid}`, e);
      }

      const wantBulk = followers.some((f) => f.alert_bulk_filing);
      if (!wantBulk) continue;
      try {
        const d = await secJson(`https://data.sec.gov/submissions/CIK${guru.cik}.json`);
        const rec = d.filings.recent;
        for (let i = 0; i < rec.form.length; i++) {
          const form: string = rec.form[i];
          if (!(form.startsWith("13D") || form.startsWith("13G"))) continue;
          const filed: string = rec.filingDate[i];
          if (daysAgo(filed) > BULK_WINDOW_DAYS) continue;
          const acc: string = rec.accessionNumber[i];
          const seenKey = `bulk:${acc}`;
          if (seen.has(seenKey)) continue;
          seen.add(seenKey);
          const label13 = form.startsWith("13D") ? "13D" : "13G";
          jobs.push({
            kind: "bulk_filing",
            title: `${guru.ko} ${label13} 공시`,
            body: `${label13} 대량지분 공시가 새로 접수됐어요 (${filed})`,
            data: { guru: gid, type: "bulk", accession: acc },
            flag: "alert_bulk_filing",
            subject: gid,
            dedupe: `bulk:${acc}:${label13}`,
            followers,
          });
          globalMarks.push({ alert_key: seenKey, kind: "bulk_seen", subject: gid });
        }
      } catch (e) {
        console.warn(`[13D/G] ${gid}`, e);
      }
    }
  }

  if (only !== "filings" && subs.length) {
    const byTicker = new Map<string, Sub[]>();
    for (const s of subs) {
      if (!s.alert_price_move) continue;
      for (const t of s.watch_tickers ?? []) {
        const k = t.toUpperCase();
        if (!byTicker.has(k)) byTicker.set(k, []);
        byTicker.get(k)!.push(s);
      }
    }
    for (const [ticker, followers] of byTicker) {
      const q = await quote(ticker);
      if (!q || Math.abs(q.pct) < PRICE_THRESHOLD) continue;
      jobs.push({ ...priceAlert(q), followers });
    }
  }

  // 구독자별 메시지 + 중복 방지 키
  const messages: Msg[] = [];
  const marks: unknown[] = [];
  const queued: QueuedAlert[] = [];
  const quiet = inQuietHours();

  for (const job of jobs) {
    const followers = job.followers ?? [];
    for (const sub of followers) {
      if (!(sub as any)[job.flag]) continue;
      if (!sub.is_pro && job.kind !== "guru_buy") continue; // 무료는 매수 알림만
      const key = `${job.dedupe}:${sub.device_id}`;
      if (seen.has(key)) continue;
      seen.add(key);

      // 밤(00:00~08:00 KST)에 뜬 구루 매수·매도 공시는 깨우지 않고 아침으로 모은다.
      // 급등락·13D/13G 는 '바로 알림'이라 방해금지 시간에도 즉시 보낸다.
      if (shouldHold(job.kind, sub.alert_quiet_hours, quiet)) {
        queued.push({
          device_id: sub.device_id, alert_key: key, kind: job.kind,
          title: job.title, body: job.body, data: job.data,
        });
        marks.push({ alert_key: key, kind: job.kind, subject: job.subject, device_id: sub.device_id });
        continue;
      }

      if (sub.expo_push_token) {
        messages.push({
          to: sub.expo_push_token, title: job.title, body: job.body,
          sound: "default", data: job.data, channelId: "alerts",
        });
      }
      marks.push({ alert_key: key, kind: job.kind, subject: job.subject, device_id: sub.device_id });
    }
  }

  // ----- 모닝 요약(08시대, 08시대 실행이 실패했으면 09시대에 한 번 더) -----
  const clock = kstClock();
  const digestWindow = clock.hour === DIGEST_HOUR || clock.hour === DIGEST_CATCHUP_HOUR;
  const wantDigest = only !== "price" && (digestWindow || opts.digest === true);

  interface DigestPlan { sub: Sub; key: string; title: string; body: string; items: QueueRow[] }
  interface FlushPlan { sub: Sub; items: QueueRow[] }
  const digestPlans: DigestPlan[] = [];
  const flushPlans: FlushPlan[] = [];

  if (wantDigest && subs.length) {
    for (const sub of subs) {
      if (!sub.expo_push_token) continue;

      // 모닝 요약을 끈 구독자: 08:00 이 되면 기다리던 알림을 하나씩 풀어 보낸다.
      if (!sub.alert_morning_digest) {
        if (!digestWindow) continue;
        try {
          const items = await loadQueue(sub.device_id);
          if (items.length) flushPlans.push({ sub, items });
        } catch (e) {
          console.warn(`[digest] ${sub.device_id}`, e);
        }
        continue;
      }

      const key = `digest:${sub.device_id}:${clock.date}`;
      if (seen.has(key)) continue;
      let items: QueueRow[] = [];
      let counts: Record<string, number> = {};
      try {
        items = await loadQueue(sub.device_id);
        if (!items.length) counts = await overnightCounts(sub.device_id);
      } catch (e) {
        console.warn(`[digest] ${sub.device_id}`, e);
        continue; // 다음 실행에서 다시 시도
      }
      const content = digestContent(items, counts);
      if (!content) {
        // 아무 일도 없었으면 빈 알림을 보내지 않고, 오늘은 다시 시도하지 않는다.
        seen.add(key);
        marks.push({ alert_key: key, kind: "digest_empty", subject: null, device_id: sub.device_id });
        continue;
      }
      digestPlans.push({ sub, key, title: content.title, body: content.body, items });
    }
  }

  if (dryRun) {
    return {
      sent: 0, dryRun: true, jobs: jobs.length, quietHours: quiet, kstHour: clock.hour,
      queued: queued.length,
      preview: messages.slice(0, 20),
      digestPreview: digestPlans.map((p) => ({ to: p.sub.expo_push_token, title: p.title, body: p.body })),
      flushPreview: flushPlans.map((p) => ({ to: p.sub.expo_push_token, items: p.items.slice(0, 5).map((i) => i.title) })),
    };
  }

  // 대기열은 발송과 별개로 먼저 쌓아 둔다(발송이 실패해도 아침에 모아 보낸다).
  try {
    await queueAlerts(queued);
  } catch (e) {
    console.error("대기열 저장 실패", e);
  }

  const dead = new Set<string>();
  if (messages.length) {
    const { tickets } = await sendPush(messages);
    messages.forEach((m, i) => {
      const t = tickets[i];
      if (t?.status === "error" && JSON.stringify(t).includes("DeviceNotRegistered")) dead.add(m.to);
    });
  }

  // 모닝 요약 — 티켓이 ok 인 건만 '오늘 발송 완료'로 기록하고 대기열을 비운다.
  let digests = 0;
  for (const plan of digestPlans) {
    const { tickets } = await sendPush([{
      to: plan.sub.expo_push_token, title: plan.title, body: plan.body,
      sound: "default", data: { type: "digest" }, channelId: "alerts",
    }]);
    const t = tickets[0];
    if (t?.status === "error" && JSON.stringify(t).includes("DeviceNotRegistered")) {
      dead.add(plan.sub.expo_push_token);
      continue;
    }
    if (t?.status !== "ok") {
      console.warn("[digest] 발송 실패", JSON.stringify(t)?.slice(0, 200));
      continue;
    }
    digests++;
    marks.push({ alert_key: plan.key, kind: "digest", subject: null, device_id: plan.sub.device_id });
    try {
      await clearQueue(plan.sub.device_id, plan.items.map((i) => i.id));
    } catch (e) {
      console.warn("[digest] 대기열 비우기 실패", e);
    }
  }

  // 모닝 요약을 끈 구독자 — 기다리던 알림을 한 건씩 따로 보낸다.
  let flushed = 0;
  for (const plan of flushPlans) {
    const batch: Msg[] = plan.items.map((i) => ({
      to: plan.sub.expo_push_token, title: i.title, body: i.body,
      sound: "default", data: { type: i.kind }, channelId: "alerts",
    }));
    const { tickets } = await sendPush(batch);
    const okIds: number[] = [];
    batch.forEach((_, i) => {
      const t = tickets[i];
      if (t?.status === "error" && JSON.stringify(t).includes("DeviceNotRegistered")) dead.add(batch[i].to);
      else if (t?.status === "ok") okIds.push(plan.items[i].id);
    });
    if (okIds.length) {
      flushed += okIds.length;
      try {
        await clearQueue(plan.sub.device_id, okIds);
      } catch (e) {
        console.warn("[digest] 대기열 비우기 실패", e);
      }
    }
  }

  // 만료 토큰 정리
  if (dead.size && SUPABASE_URL) {
    for (const sub of subs) {
      if (!dead.has(sub.expo_push_token)) continue;
      await jfetch(`${SUPABASE_URL}/rest/v1/push_subscriptions?device_id=eq.${encodeURIComponent(sub.device_id)}`, {
        method: "DELETE", headers: supaHeaders("return=minimal"),
      }).catch(() => {});
    }
  }
  const deadDevices = new Set(subs.filter((s) => dead.has(s.expo_push_token)).map((s) => s.device_id));
  await markSent([
    ...globalMarks,
    ...marks.filter((m) => !deadDevices.has((m as { device_id: string }).device_id)),
  ]);
  return {
    sent: messages.length,
    queued: queued.length,
    digests,
    flushed,
    deadTokens: dead.size,
    jobs: jobs.length,
  };
}

// Edge Functions 런타임에서는 이 파일 자체가 엔트리라 import.meta.main 이 true 다.
// 그대로 두면 Deno.serve 에 닿지 못하고 요청이 150초 뒤 IDLE_TIMEOUT 으로 끊긴다.
// 배포(인자 없음)는 serve 로, 로컬 실행은 인자를 줄 때(--dry-run)만 스크립트로 돈다.
if (import.meta.main && Deno.args.length > 0) {
  const dryRun = Deno.args.includes("--dry-run");
  const digest = Deno.args.includes("--digest");
  run({ dryRun, digest }).then((r) => console.log(JSON.stringify(r, null, 1))).catch((e) => {
    console.error(e);
    Deno.exit(1);
  });
} else {
  Deno.serve(async (req) => {
    // Supabase 스케줄러(pg_cron)나 수동 호출로 실행. 간단한 공유 시크릿으로 막을 수 있다.
    const secret = Deno.env.get("ALERTS_TRIGGER_SECRET");
    const url = new URL(req.url);
    if (secret) {
      if (url.searchParams.get("key") !== secret) {
        return new Response(JSON.stringify({ error: "forbidden" }), { status: 403 });
      }
    }
    try {
      // ?digest=1 로 부르면 시각과 상관없이 모닝 요약을 한 번 만든다(시험용).
      const result = await run({ digest: url.searchParams.get("digest") === "1" });
      return new Response(JSON.stringify(result), { headers: { "Content-Type": "application/json" } });
    } catch (e) {
      return new Response(JSON.stringify({ error: String(e) }), { status: 500 });
    }
  });
}
