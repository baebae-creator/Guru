import type { Dataset, Fresh13D, Guru, OverlapStock, Stock } from '../types';
import raw from './gurus_13f.json';
import rawForm4 from './form4_gurus.json';
import { koName } from './ko';
import { quarterLabel, type Lang } from '../lib/i18n';

const base = raw as unknown as Dataset;

/**
 * 13F 데이터셋에 Form 4(내부자) 구루를 합친다.
 * - 젠슨 황(jensen)은 NVIDIA 13F(nvidia)에 Form 4 정보를 붙여 한 사람으로 보여 준다.
 * - 나머지는 별도 구루로 추가하고, 13F 뒤 순위를 붙인다.
 */
function mergeGurus(): Guru[] {
  const out: Guru[] = base.gurus.map((g) => ({ ...g, kind: g.kind ?? '13f' }));
  const f4 = ((rawForm4 as unknown as { gurus?: Guru[] }).gurus ?? []).slice();
  f4.sort((a, b) => (b.totalValue ?? 0) - (a.totalValue ?? 0));
  let rank = Math.max(0, ...out.map((g) => g.rank || 0));
  for (const f of f4) {
    const target =
      f.id === 'jensen'
        ? out.find((g) => g.id === 'nvidia')
        : out.find((g) => g.id === f.id);
    if (target) {
      target.form4 = f.form4;
      if (f.form4) {
        target.note = [target.note, f.note].filter(Boolean).join(' ');
      }
      continue;
    }
    out.push({ ...f, rank: ++rank });
  }
  return out;
}

const mergedGurus = mergeGurus();

export const data: Dataset = {
  ...base,
  gurus: mergedGurus,
  guruCount: mergedGurus.length,
  form4Count: (rawForm4 as unknown as { gurus?: Guru[] }).gurus?.length ?? 0,
  form4Source: 'SEC EDGAR Form 4',
};

/** SEC 원문은 28자에서 잘리고 대문자·중복 공백이 많아 화면용 이름으로 다듬는다. */
const NAME_MAP: Record<string, string> = {
  'APPLE INC': 'Apple',
  'ALPHABET INC': 'Alphabet',
  'AMAZON COM INC': 'Amazon',
  'AMERICAN EXPRESS CO': 'American Express',
  'MICRON TECHNOLOGY INC': 'Micron Technology',
  'META PLATFORMS INC': 'Meta Platforms',
  'COCA COLA CO': 'Coca-Cola',
  'NVIDIA CORPORATION': 'Nvidia',
  'MICROSOFT CORP': 'Microsoft',
  'ADVANCED MICRO DEVICES INC': 'Advanced Micro Devices',
  'SANDISK CORP': 'SanDisk',
  'TESLA INC': 'Tesla',
  'MOODYS CORP': "Moody's",
  'CHEVRON CORPORATION': 'Chevron',
  'VISA INC': 'Visa',
  'GE AEROSPACE': 'GE Aerospace',
  'OCCIDENTAL PETE CORP': 'Occidental Petroleum',
  'TAIWAN SEMICONDUCTOR MANUFAC': 'Taiwan Semiconductor',
  'CHUBB LIMITED': 'Chubb',
  'KRAFT HEINZ CO': 'Kraft Heinz',
  'SPDR GOLD TR': 'SPDR Gold Trust',
  'S&P GLOBAL INC': 'S&P Global',
  'DELTA AIR LINES INC': 'Delta Air Lines',
  'INTEL CORP': 'Intel',
  'DAVITA INC': 'DaVita',
  'LAM RESEARCH CORP': 'Lam Research',
  'VANECK ETF TRUST': 'Van Eck ETF',
  'SPACE EXPLORATION TECHN CORP': 'SpaceX',
  'BROADCOM INC': 'Broadcom',
  'APPLIED MATLS INC': 'Applied Materials',
  'BANK OF AMER CORP': 'Bank of America',
  'ISHARES TR': 'iShares',
  'INVESCO QQQ TR': 'Invesco QQQ',
  'Invesco Qqq Trust Series 1 - US ETP': 'Invesco QQQ',
  'Ishares Russell 2000 Etf - US ETP': 'iShares Russell 2000',
  'STATE STR SPDR S&P 500 ETF T': 'SPDR S&P 500 ETF',
  'SEAGATE TECHNOLOGY HLDNGS PL': 'Seagate Technology',
  'CANADIAN PACIFIC KANSAS CITY': 'Canadian Pacific Kansas City',
  'CREDO TECHNOLOGY GROUP HOLDI': 'Credo Technology',
  'INTERCONTINENTAL EXCHANGE IN': 'Intercontinental Exchange',
  'INTERACTIVE BROKERS GROUP IN': 'Interactive Brokers',
  'LIVE NATION ENTERTAINMENT IN': 'Live Nation',
  'JEFFERIES FINANCIAL GROUP IN': 'Jefferies Financial',
  'BERKSHIRE HATHAWAY INC DEL': 'Berkshire Hathaway',
  'CHARLES SCHWAB CORP (THE)': 'Charles Schwab',
  'UNITEDHEALTH GROUP INC': 'UnitedHealth Group',
  'AUTOZONE INC': 'AutoZone',
  'MERCADOLIBRE INC': 'MercadoLibre',
  'UNITEDHEALTH GROUP': 'UnitedHealth Group',
};

const SUFFIX = /\s+(INC|INCORPORATED|CORP|CORPORATION|CO|COMPANY|LTD|LIMITED|PLC|NV|SA|AG|TR|TRUST|HLDNGS|HOLDINGS|GROUP|DEL|DEL\.)$/;

/** 종목 이름을 화면에 쓰기 좋게 다듬는다(공시 원문 이름은 대문자 축약이 많다). */
export function issuerName(input: string): string {
  const collapsed = input.replace(/\s+/g, ' ').trim();
  const mapped = NAME_MAP[collapsed];
  if (mapped) return mapped;
  let t = collapsed.replace(/\s+-\s+US(E[TP])?$/i, '');
  t = t.replace(SUFFIX, '').replace(SUFFIX, '');
  if (t.length < 3) t = collapsed;
  return t
    .split(' ')
    .map((w) => (w.length > 2 && w === w.toUpperCase() ? w.charAt(0) + w.slice(1).toLowerCase() : w))
    .join(' ')
    .replace(/[.,]$/, '');
}

export const compactName = (s: string) => issuerName(s);

export function num(v: number | null | undefined): string {
  if (v == null) return '—';
  return v.toLocaleString('en-US');
}


export function money(v: number | null | undefined): string {
  if (v == null) return '—';
  if (v >= 1e9) return `$${(v / 1e9).toFixed(1)}B`;
  if (v >= 1e6) return `$${(v / 1e6).toFixed(0)}M`;
  if (v >= 1e3) return `$${(v / 1e3).toFixed(0)}K`;
  return `$${v.toFixed(0)}`;
}

export function pctText(v: number | null | undefined, digits = 1): string {
  if (v == null) return '—';
  const s = v.toFixed(digits).replace(/\.0$/, '');
  return `${v > 0 ? '+' : ''}${s}%`;
}

/** 주식 수 변동률. 3배가 넘으면 배수로 보여 준다(+5,451% 같은 표기를 피한다). */
export function deltaText(delta: number | null | undefined): string {
  if (delta == null || Math.abs(delta) < 0.005) return '';
  if (delta >= 3) return ` ×${(delta + 1).toFixed(0)}`;
  const pct = delta * 100;
  return ` ${pct > 0 ? '+' : ''}${pct.toFixed(0)}%`;
}

export function weightText(w: number): string {
  const p = w * 100;
  if (p >= 10) return `${p.toFixed(1)}%`;
  if (p >= 1) return `${p.toFixed(1)}%`;
  return `${p.toFixed(2)}%`;
}

export const guruById = (id: string): Guru | undefined => data.gurus.find((g) => g.id === id);

/** 원형 아바타 머리글자에 쓰는 영어 이름. */
export const guruNameEn = (id: string): string => {
  const g = guruById(id);
  return g?.nameEn ?? g?.nameKo ?? '?';
};

/** 이번 분기 구루 13F 전체의 매수·매도·유지 금액. */
export function flowTotals(): { bought: number; sold: number; held: number; buys: number; sells: number } {
  let bought = 0;
  let sold = 0;
  let held = 0;
  let buys = 0;
  let sells = 0;
  for (const g of data.gurus) {
    for (const h of g.holdings) {
      if (h.change === 'new' || h.change === 'increase') {
        bought += h.value;
        buys += 1;
      } else if (h.change === 'decrease') {
        sold += h.value;
        sells += 1;
      } else {
        held += h.value;
      }
    }
  }
  return { bought, sold, held, buys, sells };
}

export const rankedGurus = (): Guru[] => [...data.gurus].sort((a, b) => a.rank - b.rank);

/** 구루 컨센서스(Overlap) 랭킹. 데이터가 없으면 종목 목록에서 보유 구루 수 순으로 만든다. */
export function overlapStocks(): OverlapStock[] {
  if (data.overlap && data.overlap.length) return data.overlap;
  return [...data.stocks]
    .sort((a, b) => b.holderCount - a.holderCount || b.totalValue - a.totalValue)
    .slice(0, 60)
    .map((s) => ({
      cusip: s.cusip,
      issuer: s.issuer,
      ticker: s.ticker,
      titleOfClass: s.titleOfClass,
      holderCount: s.holderCount,
      buyerCount: s.buyers,
      newBuyerCount: s.newBuyers ?? 0,
      sellerCount: s.sellers,
      totalValue: s.totalValue,
      totalValueLabel: s.totalValueLabel,
      holders: s.holders.slice(0, 16),
    }));
}

/** FRESH 13D 피드(공시 본문 파싱). 구버전 데이터는 bulk 로 대체한다. */
export function fresh13dList(): Fresh13D[] {
  if (data.fresh13d && data.fresh13d.length) return data.fresh13d;
  return (data.bulk ?? []) as unknown as Fresh13D[];
}

export const fresh13dForGuru = (guruId: string): Fresh13D[] =>
  fresh13dList().filter((f) => f.guruId === guruId);

/** 13D/13G 원문에 지분율이 5% 미만으로 신고됐는지 표시하는 글자. */
export function freshPct(f: Fresh13D): string {
  if (f.percent != null) return `${f.percent}%`;
  if (f.below5) return '<5%';
  return '—';
}

/** ISO 날짜에서 오늘까지 지난 날 수(미래·빈 값은 null). */
export function daysSince(iso?: string | null): number | null {
  if (!iso) return null;
  const t = new Date(`${iso}T00:00:00Z`).getTime();
  if (!Number.isFinite(t)) return null;
  const diff = Math.floor((Date.now() - t) / 86_400_000);
  return diff >= 0 ? diff : 0;
}

/** 달러 단가 표기($123.45). */
export function usd(v: number | null | undefined): string {
  if (v == null || !Number.isFinite(v)) return '—';
  if (Math.abs(v) >= 1000) return `$${v.toLocaleString('en-US', { maximumFractionDigits: 2 })}`;
  if (Math.abs(v) >= 1) return `$${v.toFixed(2)}`;
  return `$${v.toFixed(4)}`;
}

/** 분기 말일 표기: 2026-09-30 → '26 Q3' */
export function quarterShort(iso: string): string {
  const [y, m] = iso.split('-');
  const q = Math.floor((Number(m) - 1) / 3) + 1;
  return `'${y.slice(2)} Q${q}`;
}

/**
 * 종목의 구루 예상 평단가(금액 가중평균)와 커버리지(보고 금액 중 추정이 있는 비율).
 */
export function stockEstAvg(s: Stock): { avg: number | null; coverage: number } {
  let num = 0;
  let den = 0;
  let all = 0;
  for (const h of s.holders) {
    all += h.value;
    if (h.estAvg != null && h.estAvg > 0 && Number.isFinite(h.estAvg)) {
      num += h.estAvg * h.value;
      den += h.value;
    }
  }
  return { avg: den > 0 ? num / den : null, coverage: all > 0 ? den / all : 0 };
}

/**
 * 종목의 분기별 기관 보유 비중 합계(추적 구루들의 포트폴리오 내 비중 합).
 * 각 구루의 holdings[].trend(분기 정렬)를 종목 CUSIP 으로 모은다.
 */
export function stockWeightTrend(s: Stock): { d: string; w: number; n: number }[] {
  const qd = data.quarterDates ?? [];
  if (!qd.length) return [];
  const out = qd.map((d) => ({ d, w: 0, n: 0 }));
  for (const h of s.holders) {
    const g = guruById(h.guruId);
    if (!g || !g.quarters || !g.holdings) continue;
    const hh = g.holdings.find((x) => x.cusip === s.cusip && !x.option);
    if (!hh || !hh.trend) continue;
    g.quarters.forEach((d, qi) => {
      const v = hh.trend?.[qi];
      const idx = out.findIndex((x) => x.d === d);
      if (v != null && idx >= 0) {
        out[idx].w += v;
        if (v > 0) out[idx].n += 1;
      }
    });
  }
  return out;
}

/** 보유 구루가 많은 종목. 같은 회사의 복수 상장(예: GOOGL·GOOG)은 하나로 묶는다. */
export function topByHolders(n = 5): Stock[] {
  const seen = new Set<string>();
  const out: Stock[] = [];
  const sorted = [...data.stocks].sort(
    (a, b) => b.holderCount - a.holderCount || b.totalValue - a.totalValue,
  );
  for (const s of sorted) {
    const key = issuerName(s.issuer).toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(s);
    if (out.length >= n) break;
  }
  return out;
}

export function searchStocks(q: string, limit = 20): Stock[] {
  const s = q.trim().toLowerCase();
  if (!s) return [];
  const scored: { s: Stock; score: number }[] = [];
  for (const st of data.stocks) {
    const tick = (st.ticker ?? '').toLowerCase();
    const name = st.issuer.toLowerCase();
    const ko = (koName(st.ticker) ?? '').toLowerCase();
    let score = -1;
    if (tick === s) score = 100;
    else if (ko && ko === s) score = 98;
    else if (tick.startsWith(s)) score = 80;
    else if (ko && ko.startsWith(s)) score = 78;
    else if (name.startsWith(s)) score = 70;
    else if (name.split(/\s+/).some((w) => w.startsWith(s))) score = 50;
    else if (ko && ko.includes(s)) score = 48;
    else if ((st.ticker ?? '').toLowerCase().includes(s)) score = 30;
    if (score > 0) scored.push({ s: st, score });
  }
  scored.sort((a, b) => b.score - a.score || b.s.totalValue - a.s.totalValue);
  return scored.slice(0, limit).map((x) => x.s);
}

export const stockByCusip = (cusip: string): Stock | undefined => {
  const s = data.stocks.find((x) => x.cusip === cusip);
  if (!s) return undefined;
  // 화면은 비중 순으로 보여 준다.
  return { ...s, holders: [...s.holders].sort((a, b) => b.weight - a.weight) };
};

export function latestLabel(lang: Lang = 'en'): string {
  return quarterLabel(lang, data.latestReportDate);
}

/** 화면에 쓰는 구루 이름(영어 UI 에서는 영어 이름). */
export const guruName = (g: Guru | undefined, lang: Lang): string =>
  !g ? '—' : lang === 'en' ? g.nameEn || g.nameKo : g.nameKo || g.nameEn;

export function reportLabel(d: string | null | undefined): string {
  if (!d) return '—';
  const [y, m] = d.split('-');
  return `${y}.${m}`;
}

/**
 * CUSIP → 티커. 관심 종목은 앱에서 CUSIP 으로 저장되므로,
 * 푸시 서버(관심 종목 ±5% 급등락 감시)에 넘길 때 티커로 바꾼다.
 */
let tickerIndex: Map<string, string> | null = null;
export function tickerForCusip(cusip: string): string | undefined {
  if (!tickerIndex) {
    const idx = new Map<string, string>();
    for (const s of data.stocks) if (s.ticker) idx.set(s.cusip, s.ticker);
    for (const g of data.gurus) {
      for (const h of g.holdings) if (h.ticker && !idx.has(h.cusip)) idx.set(h.cusip, h.ticker);
    }
    tickerIndex = idx;
  }
  return tickerIndex.get(cusip);
}
