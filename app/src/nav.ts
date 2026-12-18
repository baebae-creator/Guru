export type Tab = 'radar' | 'ranking' | 'search' | 'settings';

export type Route =
  | { name: Tab }
  | { name: 'guru'; id: string }
  | { name: 'stock'; cusip?: string; symbol?: string; label?: string }
  /** 의회 거래 트래커: 의원 목록 */
  | { name: 'congressList' }
  /** 의원 한 명의 공시 상세 */
  | { name: 'congress'; id: string }
  /** 구루 컨센서스(Overlap) 랭킹 */
  | { name: 'overlap' }
  /** FRESH 13D: 13D/13G 공시 피드 */
  | { name: 'fresh13d' }
  /** MACRO PULSE: 주요 경제 지표 요약 */
  | { name: 'macro' };

export const isTab = (r: Route): r is { name: Tab } =>
  r.name === 'radar' || r.name === 'ranking' || r.name === 'search' || r.name === 'settings';
