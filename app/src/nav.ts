export type Tab = 'radar' | 'ranking' | 'search' | 'settings';

export type Route =
  | { name: Tab }
  | { name: 'guru'; id: string }
  | { name: 'stock'; cusip?: string; symbol?: string; label?: string }
  /** 의회 거래 트래커: 의원 목록 */
  | { name: 'congressList' }
  /** 의원 한 명의 공시 상세 */
  | { name: 'congress'; id: string };

export const isTab = (r: Route): r is { name: Tab } =>
  r.name === 'radar' || r.name === 'ranking' || r.name === 'search' || r.name === 'settings';
