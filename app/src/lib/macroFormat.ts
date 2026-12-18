/**
 * 거시 지표(Macro Pulse) 표기·계산 유틸 — 화면·테스트가 함께 쓰는 순수 함수 모음.
 * RN 의존성이 없어 node 테스트(scripts/test-macro.mjs)에서 그대로 transpile 해 검증한다.
 */

export type MacroKind =
  | 'index'
  | 'yield'
  | 'spread'
  | 'vix'
  | 'dxy'
  | 'fx'
  | 'usd';

/** Yahoo ^TNX·^FVX·^TYX 는 실제 응답이 4.971(퍼센트) 로 온다(2026-12 확인).
 *  혹시 42.5 처럼 10배 스케일로 오면 4.25 로 되돌린다. */
export function normalizeYield(v: number | null | undefined): number | null {
  if (v == null || !Number.isFinite(v)) return null;
  return Math.abs(v) > 20 ? v / 10 : v;
}

export function spreadPct(tenY: number | null | undefined, twoY: number | null | undefined): number | null {
  const a = normalizeYield(tenY);
  const b = normalizeYield(twoY);
  if (a == null || b == null) return null;
  return Math.round((a - b) * 100) / 100;
}

export function spreadBp(tenY: number | null | undefined, twoY: number | null | undefined): number | null {
  const pct = spreadPct(tenY, twoY);
  return pct == null ? null : Math.round(pct * 100);
}

/** D-Day: 기준일(로컬 자정)에서 대상일(YYYY-MM-DD)까지 남은 일수. 지났으면 음수. */
export function dDay(iso: string, now: Date = new Date()): number {
  const [y, m, d] = iso.split('-').map(Number);
  if (!y || !m || !d) return NaN;
  const target = new Date(y, m - 1, d).getTime();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  return Math.round((target - today) / 86_400_000);
}

export function dDayText(n: number): string {
  if (!Number.isFinite(n)) return '—';
  if (n === 0) return 'D-DAY';
  return n > 0 ? `D-${n}` : `D+${-n}`;
}

function fixed(v: number, digits: number): string {
  return v.toLocaleString('en-US', { minimumFractionDigits: digits, maximumFractionDigits: digits });
}

/** 값 표기 — 종류별 소수 자릿수·단위. */
export function fmtValue(kind: MacroKind, v: number | null | undefined): string {
  if (v == null || !Number.isFinite(v)) return '—';
  switch (kind) {
    case 'yield':
      return `${fixed(normalizeYield(v) ?? v, 2)}%`;
    case 'vix':
      return fixed(v, 2);
    case 'dxy':
      return fixed(v, 3);
    case 'fx':
      return fixed(v, 2);
    case 'usd':
      return `$${fixed(v, 2)}`;
    case 'index':
    default:
      return fixed(v, 2);
  }
}

/** 포인트 변동(지수·VIX·달러인덱스 등). 부호 포함. */
export function fmtChange(kind: MacroKind, ch: number | null | undefined): string {
  if (ch == null || !Number.isFinite(ch)) return '—';
  const sign = ch > 0 ? '+' : ch < 0 ? '−' : '';
  const a = Math.abs(ch);
  if (kind === 'fx') return `${sign}${fixed(a, 2)}`;
  if (kind === 'yield') return fmtBp(ch * 100);
  if (kind === 'dxy') return `${sign}${fixed(a, 3)}`;
  if (kind === 'usd') return `${sign}$${fixed(a, 2)}`;
  return `${sign}${fixed(a, 2)}`;
}

/** 금리 변동 bp. 예: 0.076 → '+7.6bp' */
export function fmtBp(bp: number | null | undefined): string {
  if (bp == null || !Number.isFinite(bp)) return '—';
  const sign = bp > 0 ? '+' : bp < 0 ? '−' : '';
  const a = Math.abs(bp);
  return `${sign}${a >= 100 ? fixed(a, 0) : fixed(a, 1)}bp`;
}

/** 장단기 금리차: 퍼센트포인트(0.26) → '+26bp' */
export function fmtSpread(pct: number | null | undefined): string {
  if (pct == null || !Number.isFinite(pct)) return '—';
  const sign = pct > 0 ? '+' : pct < 0 ? '−' : '';
  return `${sign}${Math.round(Math.abs(pct) * 100)}bp`;
}

/** 등락률(%) — 부호 포함, 소수 둘째 자리. */
export function fmtPct(v: number | null | undefined): string {
  if (v == null || !Number.isFinite(v)) return '—';
  const sign = v > 0 ? '+' : v < 0 ? '−' : '';
  return `${sign}${Math.abs(v).toFixed(2)}%`;
}

/** CPI 기준월 '2026-11' → 'Nov 2026' / '2026년 11월' */
export function periodLabel(period: string | null | undefined, lang: 'en' | 'ko'): string {
  if (!period) return '—';
  const [y, m] = period.split('-').map(Number);
  if (!y || !m) return period;
  if (lang === 'ko') return `${y}년 ${m}월`;
  const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  return `${MON[m - 1]} ${y}`;
}

/** FOMC 라벨 'Jan 26–27, 2027' → 한국어 '2027.1.26–27' */
export function fomcLabel(lang: 'en' | 'ko', startIso: string, endIso: string, fallback?: string): string {
  if (lang === 'en') return fallback ?? `${startIso} ~ ${endIso}`;
  const [sy, sm, sd] = startIso.split('-').map(Number);
  const [, em, ed] = endIso.split('-').map(Number);
  if (!sy || !sm || !sd) return fallback ?? startIso;
  if (em === sm && ed && ed !== sd) return `${sy}.${sm}.${sd}–${ed}`;
  return `${sy}.${sm}.${sd}`;
}
