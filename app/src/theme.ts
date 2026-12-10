/**
 * GuruFollow 디자인 토큰.
 * 경제신문·프라이빗뱅크 보고서 톤: 상아색 종이, 먹색 글자, 짙은 남색 강조, 금색 랭킹 숫자.
 * 둥근 알약·둥근 카드 금지. 모서리 2px, 1px 가는 구분선, 명조체 포인트.
 */
export const C = {
  paper: '#F7F5F0',
  paperDeep: '#EFEBE2',
  paperLine: '#E2DCCF',
  ink: '#111317',
  inkSoft: '#3A3D42',
  inkMute: 'rgba(17,19,23,0.56)',
  inkFaint: 'rgba(17,19,23,0.40)',
  rule: 'rgba(17,19,23,0.13)',
  ruleStrong: 'rgba(17,19,23,0.34)',
  navy: '#13294B',
  navySoft: 'rgba(19,41,75,0.10)',
  gold: '#9C7A3C',
  white: '#FFFFFF',
  down: '#7A3B34',
} as const;

/** 번들에 넣은 명조체(Noto Serif KR 서브셋) */
export const F = {
  serif: 'GuruSerif',
  serifBold: 'GuruSerifBold',
} as const;

export const S = {
  screenX: 20,
  radius: 2,
  rule: 1,
} as const;

export const T = {
  display: { fontFamily: F.serifBold, fontSize: 30, lineHeight: 38, letterSpacing: -0.4, color: C.ink },
  h1: { fontFamily: F.serifBold, fontSize: 23, lineHeight: 30, letterSpacing: -0.3, color: C.ink },
  h2: { fontFamily: F.serifBold, fontSize: 17, lineHeight: 23, letterSpacing: -0.2, color: C.ink },
  h3: { fontFamily: F.serifBold, fontSize: 15, lineHeight: 21, letterSpacing: -0.1, color: C.ink },
  num: { fontFamily: F.serifBold, fontSize: 21, lineHeight: 25, letterSpacing: -0.3, color: C.ink },
  numSm: { fontFamily: F.serifBold, fontSize: 16, lineHeight: 20, letterSpacing: -0.2, color: C.ink },
  body: { fontSize: 14, lineHeight: 21, color: C.ink },
  bodySm: { fontSize: 13, lineHeight: 19, color: C.inkSoft },
  meta: { fontSize: 12, lineHeight: 17, color: C.inkMute },
  micro: { fontSize: 10.5, lineHeight: 14, letterSpacing: 0.9, color: C.inkFaint },
} as const;
