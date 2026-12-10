export type Tab = 'radar' | 'ranking' | 'search' | 'settings';

export type Route =
  | { name: Tab }
  | { name: 'guru'; id: string }
  | { name: 'stock'; cusip?: string; symbol?: string; label?: string };

export const isTab = (r: Route): r is { name: Tab } =>
  r.name === 'radar' || r.name === 'ranking' || r.name === 'search' || r.name === 'settings';
