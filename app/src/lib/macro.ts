/**
 * 거시 지표(Macro Pulse) 데이터 계층.
 *
 * - 시세: 기존 market-data Edge Function(Yahoo Finance 프록시)의 action=quotes 로
 *   지수·금리·변동성·환율·원자재·크립토를 병렬 조회한다(한 번의 요청, 일부 실패해도 나머지는 표시).
 * - 정책 데이터: app/src/data/macro.json (기준금리·CPI·미 2년물·FOMC 일정).
 *   매일 06:30 KST SEC 동기화 파이프라인(scripts/fetch_macro.py)이 갱신한다.
 * - 60초 메모리 캐시 + 진행 중 요청 공유. 홈 스트립과 상세 화면이 같은 캐시를 쓴다.
 */
import rawMacro from '../data/macro.json';
import { loadQuotes } from './market';
import { normalizeYield } from './macroFormat';
import type { MacroKind } from './macroFormat';

export type MacroId =
  | 'sp500'
  | 'nasdaq'
  | 'dow'
  | 'kospi'
  | 'kosdaq'
  | 'us10y'
  | 'us2y'
  | 'spread'
  | 'vix'
  | 'dxy'
  | 'usdkrw'
  | 'btc'
  | 'eth'
  | 'gold'
  | 'wti';

export type MacroSection = 'indices' | 'rates' | 'commodities';

export interface MacroIndicator {
  id: MacroId;
  section: MacroSection;
  kind: MacroKind;
  /** Yahoo 시세 심볼(실시간 quote). 파생 지표(US 2Y·스프레드)는 없다. */
  symbol?: string;
  /** 카드 탭 시 Stock 차트 화면에 넘길 심볼(없으면 차트 없음). */
  chartSymbol?: string;
  /** 홈 상단 티커 스트립에 노출할 지표인지. */
  strip?: boolean;
  labelKey: string;
  shortKey: string;
  descKey: string;
}

export const MACRO_INDICATORS: MacroIndicator[] = [
  // ① 주요 지수
  { id: 'sp500', section: 'indices', kind: 'index', symbol: '^GSPC', strip: true, labelKey: 'macro.i.sp500', shortKey: 'macro.s.sp500', descKey: 'macro.d.sp500' },
  { id: 'nasdaq', section: 'indices', kind: 'index', symbol: '^IXIC', strip: true, labelKey: 'macro.i.nasdaq', shortKey: 'macro.s.nasdaq', descKey: 'macro.d.nasdaq' },
  { id: 'dow', section: 'indices', kind: 'index', symbol: '^DJI', labelKey: 'macro.i.dow', shortKey: 'macro.s.dow', descKey: 'macro.d.dow' },
  { id: 'kospi', section: 'indices', kind: 'index', symbol: '^KS11', labelKey: 'macro.i.kospi', shortKey: 'macro.s.kospi', descKey: 'macro.d.kospi' },
  { id: 'kosdaq', section: 'indices', kind: 'index', symbol: '^KQ11', labelKey: 'macro.i.kosdaq', shortKey: 'macro.s.kosdaq', descKey: 'macro.d.kosdaq' },
  // ② 금리·환율·변동성
  { id: 'us10y', section: 'rates', kind: 'yield', symbol: '^TNX', strip: true, labelKey: 'macro.i.us10y', shortKey: 'macro.s.us10y', descKey: 'macro.d.us10y' },
  { id: 'us2y', section: 'rates', kind: 'yield', labelKey: 'macro.i.us2y', shortKey: 'macro.s.us2y', descKey: 'macro.d.us2y' },
  { id: 'spread', section: 'rates', kind: 'spread', chartSymbol: '^TNX', labelKey: 'macro.i.spread', shortKey: 'macro.s.spread', descKey: 'macro.d.spread' },
  { id: 'vix', section: 'rates', kind: 'vix', symbol: '^VIX', strip: true, labelKey: 'macro.i.vix', shortKey: 'macro.s.vix', descKey: 'macro.d.vix' },
  { id: 'dxy', section: 'rates', kind: 'dxy', symbol: 'DX-Y.NYB', strip: true, labelKey: 'macro.i.dxy', shortKey: 'macro.s.dxy', descKey: 'macro.d.dxy' },
  { id: 'usdkrw', section: 'rates', kind: 'fx', symbol: 'KRW=X', strip: true, labelKey: 'macro.i.usdkrw', shortKey: 'macro.s.usdkrw', descKey: 'macro.d.usdkrw' },
  // ③ 원자재·크립토
  { id: 'btc', section: 'commodities', kind: 'usd', symbol: 'BTC-USD', strip: true, labelKey: 'macro.i.btc', shortKey: 'macro.s.btc', descKey: 'macro.d.btc' },
  { id: 'eth', section: 'commodities', kind: 'usd', symbol: 'ETH-USD', labelKey: 'macro.i.eth', shortKey: 'macro.s.eth', descKey: 'macro.d.eth' },
  { id: 'gold', section: 'commodities', kind: 'usd', symbol: 'GC=F', strip: true, labelKey: 'macro.i.gold', shortKey: 'macro.s.gold', descKey: 'macro.d.gold' },
  { id: 'wti', section: 'commodities', kind: 'usd', symbol: 'CL=F', strip: true, labelKey: 'macro.i.wti', shortKey: 'macro.s.wti', descKey: 'macro.d.wti' },
];

export const MACRO_BY_ID: Record<MacroId, MacroIndicator> = MACRO_INDICATORS.reduce(
  (acc, it) => {
    acc[it.id] = it;
    return acc;
  },
  {} as Record<MacroId, MacroIndicator>,
);

export const STRIP_INDICATORS = MACRO_INDICATORS.filter((i) => i.strip);

export interface FomcMeeting {
  start: string;
  end: string;
  label: string;
  sep: boolean;
}

export interface MacroData {
  updatedAt: string;
  fedFunds: { lower: number; upper: number; effectiveDate: string; asOfDate?: string; source: string; url?: string } | null;
  cpi: { yoyPct: number; momPct: number | null; period: string; index?: number; baseIndex?: number; source: string; url?: string } | null;
  treasury2y: { yieldPct: number; prevYieldPct: number | null; changeBp: number | null; date: string; source: string; url?: string } | null;
  fomc: FomcMeeting[];
  fomcSource?: string;
}

/** 번들에 들어 있는 거시 정책 스냅샷(매일 06:30 KST 파이프라인이 갱신). */
export const MACRO_DATA = rawMacro as unknown as MacroData;

export interface MacroQuote {
  id: MacroId;
  price: number | null;
  prevClose: number | null;
  change: number | null;
  changePct: number | null;
  currency: string;
}

export interface MacroSnapshot {
  at: number;
  quotes: Record<MacroId, MacroQuote>;
  us2y: { yieldPct: number | null; prevYieldPct: number | null; changeBp: number | null; date: string | null; live: boolean };
  spread: { pct: number | null; bp: number | null; inverted: boolean };
}

const TTL = 60_000;
let cache: { at: number; data: MacroSnapshot } | null = null;
let inflight: Promise<MacroSnapshot> | null = null;

/** FRED DGS2 최근값(전일 대비 bp 포함). 네이티브에서는 직접, 웹(CORS 차단)에서는 null → macro.json 값 사용. */
async function fetchFred2y(): Promise<{ yieldPct: number; prevYieldPct: number | null; changeBp: number | null; date: string } | null> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 6000);
  try {
    const since = new Date(Date.now() - 45 * 86_400_000).toISOString().slice(0, 10);
    const res = await fetch(`https://fred.stlouisfed.org/graph/fredgraph.csv?id=DGS2&cosd=${since}`, { signal: ctrl.signal });
    if (!res.ok) return null;
    const text = await res.text();
    const rows = text
      .trim()
      .split(/\r?\n/)
      .slice(1)
      .map((l) => l.split(','))
      .filter((r) => r.length >= 2 && r[1] && r[1] !== '.' && Number.isFinite(Number(r[1])));
    if (!rows.length) return null;
    const last = rows[rows.length - 1];
    const prev = rows.length >= 2 ? rows[rows.length - 2] : null;
    const v = Number(last[1]);
    const pv = prev ? Number(prev[1]) : null;
    return {
      date: last[0],
      yieldPct: v,
      prevYieldPct: pv,
      changeBp: pv != null ? Math.round((v - pv) * 1000) / 10 : null,
    };
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

function emptyQuote(id: MacroId): MacroQuote {
  return { id, price: null, prevClose: null, change: null, changePct: null, currency: 'USD' };
}

/** 지수·금리·원자재·크립토 시세 + 거시 정책 스냅샷. 60초 캐시, 부분 실패해도 나머지는 표시. */
export async function loadMacro(force = false): Promise<MacroSnapshot> {
  if (!force && cache && Date.now() - cache.at < TTL) return cache.data;
  if (inflight) return inflight;
  inflight = (async () => {
    const symbols = MACRO_INDICATORS.map((i) => i.symbol).filter(Boolean) as string[];
    const [qmap, fred2y] = await Promise.all([loadQuotes(symbols), fetchFred2y()]);

    const quotes = {} as Record<MacroId, MacroQuote>;
    for (const it of MACRO_INDICATORS) {
      if (!it.symbol) continue;
      const q = qmap[it.symbol];
      if (!q) {
        quotes[it.id] = emptyQuote(it.id);
        continue;
      }
      if (it.kind === 'yield') {
        // ^TNX 등은 응답 단위가 퍼센트(4.971%). 10배 스케일(42.5)이면 되돌린다.
        const price = normalizeYield(q.price);
        const prevClose = normalizeYield(q.prevClose);
        const change = price != null && prevClose != null ? Math.round((price - prevClose) * 10000) / 10000 : null;
        const changePct = change != null && prevClose ? (change / prevClose) * 100 : q.changePercent ?? null;
        quotes[it.id] = { id: it.id, price, prevClose, change, changePct, currency: q.currency ?? 'USD' };
      } else {
        quotes[it.id] = {
          id: it.id,
          price: q.price ?? null,
          prevClose: q.prevClose ?? null,
          change: q.change ?? null,
          changePct: q.changePercent ?? null,
          currency: q.currency ?? 'USD',
        };
      }
    }

    // US 2Y: FRED 실시간(네이티브) → 실패 시 macro.json 스냅샷.
    const base2y = MACRO_DATA.treasury2y;
    const us2y = fred2y
      ? { ...fred2y, live: true }
      : base2y
        ? { yieldPct: base2y.yieldPct, prevYieldPct: base2y.prevYieldPct, changeBp: base2y.changeBp, date: base2y.date, live: false }
        : { yieldPct: null, prevYieldPct: null, changeBp: null, date: null, live: false };
    quotes.us2y = {
      id: 'us2y',
      price: us2y.yieldPct,
      prevClose: us2y.prevYieldPct,
      change: us2y.changeBp != null ? us2y.changeBp / 100 : null,
      changePct: null,
      currency: 'USD',
    };

    // 장단기 금리차(10Y − 2Y): 10Y는 실시간 ^TNX, 2Y는 FRED.
    const tenY = quotes.us10y?.price ?? null;
    const twoY = us2y.yieldPct;
    const spreadPct = tenY != null && twoY != null ? Math.round((tenY - twoY) * 100) / 100 : null;
    const spreadBp = spreadPct == null ? null : Math.round(spreadPct * 100);
    quotes.spread = {
      id: 'spread',
      price: spreadPct,
      prevClose: null,
      change: null,
      changePct: null,
      currency: 'USD',
    };

    const data: MacroSnapshot = {
      at: Date.now(),
      quotes,
      us2y,
      spread: { pct: spreadPct, bp: spreadBp, inverted: spreadPct != null && spreadPct < 0 },
    };
    cache = { at: Date.now(), data };
    return data;
  })().finally(() => {
    inflight = null;
  });
  return inflight;
}

/** 테스트·강제 새로고침용 캐시 비우기. */
export function clearMacroCache(): void {
  cache = null;
  inflight = null;
}
