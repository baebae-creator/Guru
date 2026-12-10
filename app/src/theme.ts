/**
 * GuruFollow 디자인 토큰 — 다크 핀테크 톤.
 * 밤색 바탕(#0B0D12) 위에 살짝 떠오른 카드(#141720), 얇은 보더, 초록·빨강·앰버 포인트.
 * 둥근 카드(16)와 알약(999), 시스템 산세리프 + tabular 숫자. 명조체는 쓰지 않는다.
 */
export const C = {
  bg: '#0B0D12',
  bgDeep: '#07080C',
  surface: '#141720',
  surfaceAlt: '#1A1E29',
  surfaceHi: '#232936',
  border: 'rgba(255,255,255,0.08)',
  borderStrong: 'rgba(255,255,255,0.16)',

  text: '#F5F7FA',
  textSub: '#8B93A7',
  textFaint: '#5C6478',

  green: '#22C55E',
  greenBright: '#4ADE80',
  greenBg: 'rgba(34,197,94,0.14)',
  greenLine: 'rgba(34,197,94,0.45)',
  red: '#EF4444',
  redBright: '#F87171',
  redBg: 'rgba(239,68,68,0.14)',
  amber: '#F59E0B',
  amberBg: 'rgba(245,158,11,0.14)',
  purple: '#8B5CF6',
  purpleBg: 'rgba(139,92,246,0.16)',
  blue: '#3B82F6',
  blueBg: 'rgba(59,130,246,0.16)',
  cyan: '#06B6D4',
  pink: '#EC4899',
  teal: '#14B8A6',
  lime: '#84CC16',
  slate: '#64748B',

  white: '#FFFFFF',
  scrim: 'rgba(3,5,9,0.74)',
  navBg: 'rgba(11,13,18,0.97)',
} as const;

export const S = {
  screenX: 18,
  radius: 16,
  radiusSm: 12,
  pill: 999,
  rule: 1,
} as const;

export const T = {
  display: { fontSize: 27, lineHeight: 35, letterSpacing: -0.7, fontWeight: '700' as const, color: C.text },
  h1: { fontSize: 22, lineHeight: 28, letterSpacing: -0.4, fontWeight: '700' as const, color: C.text },
  h2: { fontSize: 17, lineHeight: 22, letterSpacing: -0.2, fontWeight: '700' as const, color: C.text },
  h3: { fontSize: 15, lineHeight: 20, letterSpacing: -0.1, fontWeight: '600' as const, color: C.text },
  numLg: {
    fontSize: 28,
    lineHeight: 33,
    letterSpacing: -0.6,
    fontWeight: '700' as const,
    color: C.text,
    fontVariant: ['tabular-nums' as const],
  },
  num: {
    fontSize: 21,
    lineHeight: 26,
    letterSpacing: -0.3,
    fontWeight: '700' as const,
    color: C.text,
    fontVariant: ['tabular-nums' as const],
  },
  numSm: {
    fontSize: 16,
    lineHeight: 21,
    letterSpacing: -0.2,
    fontWeight: '700' as const,
    color: C.text,
    fontVariant: ['tabular-nums' as const],
  },
  body: { fontSize: 14, lineHeight: 21, color: C.text },
  bodySm: { fontSize: 13, lineHeight: 19, color: C.textSub },
  meta: { fontSize: 12, lineHeight: 17, color: C.textSub },
  micro: { fontSize: 10.5, lineHeight: 14, letterSpacing: 1.1, fontWeight: '600' as const, color: C.textSub },
  tag: { fontSize: 11, lineHeight: 15, fontWeight: '600' as const, color: C.textSub },
} as const;

/** 섹터 색. 도넛·범례·종목 배지가 같은 색을 쓴다. */
export const SECTOR_COLORS: Record<string, string> = {
  Technology: '#3B82F6',
  Semiconductors: '#8B5CF6',
  Financials: '#22C55E',
  Healthcare: '#EF4444',
  'Consumer Discretionary': '#F59E0B',
  'Consumer Staples': '#EAB308',
  Energy: '#F97316',
  Industrials: '#14B8A6',
  Communication: '#EC4899',
  Materials: '#94A3B8',
  'Real Estate': '#84CC16',
  Utilities: '#06B6D4',
  'Index / ETF': '#64748B',
  Crypto: '#F7931A',
  Other: '#475569',
};
