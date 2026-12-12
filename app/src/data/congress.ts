import raw from './congress.json';
import type { CongressData, CongressMember, CongressTrade } from '../types';

/**
 * 미 의회 거래 공시(STOCK Act PTR) 데이터.
 * `scripts/fetch_congress_trades.py` 가 하원 Clerk PTR PDF 와 상원 eFD PTR HTML 을 파싱해 만든다.
 * 금액은 공시된 구간(예: $1,001–$15,000)만 있으므로 합계는 중간값 기준 추정이다.
 */
export const congress = raw as unknown as CongressData;

/** 거래액(중간값 합) 큰 순. */
export const congressMembers: CongressMember[] = [...congress.members].sort((a, b) => b.volume - a.volume);

export const memberById = (id: string): CongressMember | undefined =>
  congress.members.find((m) => m.id === id.toLowerCase());

/** 최근 공시 순 거래. `equities` 면 티커가 있는 주식·옵션 거래만. */
export function recentCongressTrades(limit = 8, equities = false): CongressTrade[] {
  const list = equities ? congress.trades.filter((t) => !!t.t) : congress.trades;
  return list.slice(0, limit);
}

export const tradesByMember = (id: string): CongressTrade[] =>
  congress.trades.filter((t) => t.m === id.toLowerCase());

export const congressTradesForTicker = (ticker?: string | null): CongressTrade[] => {
  if (!ticker) return [];
  const t = ticker.toUpperCase();
  return congress.trades.filter((x) => (x.t ?? '').toUpperCase() === t);
};

/** 이 종목을 거래한 의원 수. */
export const congressHolderCount = (ticker?: string | null): number =>
  new Set(congressTradesForTicker(ticker).map((t) => t.m)).size;

/** 공시 자산 종류. ST=주식, OP=옵션, GS=국채/지방채, 기타=펀드·LLC. */
export type AssetKind = 'stock' | 'option' | 'bond' | 'fund' | 'other';

export function assetKind(t: CongressTrade): AssetKind {
  const at = (t.at ?? '').toUpperCase();
  const name = (t.a ?? '').toUpperCase();
  if (t.t) return at === 'OP' ? 'option' : 'stock';
  if (at === 'OP') return 'option';
  if (at === 'GS' || /BOND|NOTE|BILL|MUNI|REVENUE|GO |TREAS|MATURI|COUPON|%.*DUE/.test(name)) return 'bond';
  if (at === 'MF' || at === 'ET' || /FUND|TRUST|ETF|LLC|LP\b|PARTNER/.test(name)) return 'fund';
  return at === 'ST' ? 'stock' : 'other';
}

/** 금액 구간 표기: $1,001–$15,000 (양쪽 언어 공통). */
export function amountRange(lo: number, hi: number): string {
  const fmt = (v: number) => `$${v.toLocaleString('en-US')}`;
  return lo === hi ? fmt(lo) : `${fmt(lo)}–${fmt(hi)}`;
}

/** 거래액 합계를 읽기 좋게(추정). */
export function volumeText(v: number): string {
  if (v >= 1e9) return `$${(v / 1e9).toFixed(1)}B`;
  if (v >= 1e6) return `$${(v / 1e6).toFixed(1)}M`;
  if (v >= 1e3) return `$${(v / 1e3).toFixed(0)}K`;
  return `$${v.toFixed(0)}`;
}

/** 정당 약자와 색. */
export function partyOf(m: CongressMember): { code: string; color: string } {
  const code = (m.party || 'I').toUpperCase().slice(0, 1);
  if (code === 'D') return { code, color: '#3B82F6' };
  if (code === 'R') return { code, color: '#EF4444' };
  return { code: 'I', color: '#A78BFA' };
}
