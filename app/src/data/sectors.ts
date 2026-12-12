/**
 * 13F 보유 종목의 섹터 분류.
 * SEC 13F에는 섹터 코드가 없으므로 티커 기준 표를 쓰고, 표에 없으면 회사명 키워드로 보정한다.
 * 도넛 차트·종목 배지 색이 모두 이 분류를 따른다.
 */
import { SECTOR_COLORS } from '../theme';
import type { Lang } from '../lib/i18n';

const MAP: Record<string, string> = {
  // 정보기술
  AAPL: 'Technology',
  MSFT: 'Technology',
  CRM: 'Technology',
  VRSN: 'Technology',
  ORCL: 'Technology',
  NOW: 'Technology',
  ADBE: 'Technology',
  IBM: 'Technology',
  HUT: 'Technology',
  CBRS: 'Technology',
  // 반도체
  NVDA: 'Semiconductors',
  AMD: 'Semiconductors',
  MU: 'Semiconductors',
  INTC: 'Semiconductors',
  AVGO: 'Semiconductors',
  TSM: 'Semiconductors',
  LRCX: 'Semiconductors',
  AMAT: 'Semiconductors',
  SNDK: 'Semiconductors',
  SKHY: 'Semiconductors',
  ASML: 'Semiconductors',
  N07059210: 'Semiconductors',
  G25457105: 'Semiconductors',
  KLAC: 'Semiconductors',
  QCOM: 'Semiconductors',
  TXN: 'Semiconductors',
  // 커뮤니케이션
  GOOGL: 'Communication',
  GOOG: 'Communication',
  META: 'Communication',
  SIRI: 'Communication',
  'WBD*': 'Communication',
  WBD: 'Communication',
  NYT: 'Communication',
  LLYVK: 'Communication',
  NFLX: 'Communication',
  DIS: 'Communication',
  // 경기소비재
  AMZN: 'Consumer Discretionary',
  TSLA: 'Consumer Discretionary',
  QSR: 'Consumer Discretionary',
  CVNA: 'Consumer Discretionary',
  SE: 'Consumer Discretionary',
  CPNG: 'Consumer Discretionary',
  MELI: 'Consumer Discretionary',
  PDD: 'Consumer Discretionary',
  SHOP: 'Consumer Discretionary',
  UBER: 'Consumer Discretionary',
  LEN: 'Consumer Discretionary',
  ABNB: 'Consumer Discretionary',
  // 필수소비재
  KO: 'Consumer Staples',
  KHC: 'Consumer Staples',
  KR: 'Consumer Staples',
  PG: 'Consumer Staples',
  PEP: 'Consumer Staples',
  COST: 'Consumer Staples',
  // 금융
  AXP: 'Financials',
  'BRK-B': 'Financials',
  'BRK.B': 'Financials',
  'BRK-A': 'Financials',
  BAC: 'Financials',
  JPM: 'Financials',
  V: 'Financials',
  MA: 'Financials',
  SPGI: 'Financials',
  MCO: 'Financials',
  ICE: 'Financials',
  MSCI: 'Financials',
  XYZ: 'Financials',
  ALLY: 'Financials',
  K7X: 'Financials',
  G6683N103: 'Financials',
  H1467J104: 'Financials',
  BRK: 'Financials',
  // 헬스케어
  UNH: 'Healthcare',
  DVA: 'Healthcare',
  UTHR: 'Healthcare',
  NTRA: 'Healthcare',
  ADPT: 'Healthcare',
  TMO: 'Healthcare',
  DHR: 'Healthcare',
  LLY: 'Healthcare',
  // 에너지
  CVX: 'Energy',
  OXY: 'Energy',
  XOM: 'Energy',
  // 산업재
  GE: 'Industrials',
  GEV: 'Industrials',
  HONA: 'Industrials',
  BA: 'Industrials',
  DAL: 'Industrials',
  CP: 'Industrials',
  CNI: 'Industrials',
  FTV: 'Industrials',
  APD: 'Materials',
  SHW: 'Materials',
  MLM: 'Materials',
  N3168P101: 'Industrials',
  G29183103: 'Industrials',
  SPCX: 'Industrials',
  // 부동산·유틸리티
  EQIX: 'Real Estate',
  HHH: 'Real Estate',
  CEG: 'Utilities',
  // 지수·ETF
  SPY: 'Index / ETF',
  XLF: 'Index / ETF',
  EEM: 'Index / ETF',
  EWY: 'Index / ETF',
  HUM: 'Healthcare',
  CPAY: 'Financials',
  LPLA: 'Financials',
  KKR: 'Financials',
  COF: 'Financials',
  SCHW: 'Financials',
  UNM: 'Financials',
  MCD: 'Consumer Discretionary',
  TSCO: 'Consumer Discretionary',
  NKE: 'Consumer Discretionary',
  W: 'Consumer Discretionary',
  ETSY: 'Consumer Discretionary',
  BABA: 'Consumer Discretionary',
  EXEL: 'Healthcare',
  MCK: 'Healthcare',
  BBIO: 'Healthcare',
  CORT: 'Healthcare',
  MDLN: 'Healthcare',
  ELV: 'Healthcare',
  INCY: 'Healthcare',
  LII: 'Industrials',
  FDX: 'Industrials',
  UNP: 'Industrials',
  RTX: 'Industrials',
  RRX: 'Industrials',
  ANET: 'Technology',
  CLS: 'Technology',
  APP: 'Technology',
  SNOW: 'Technology',
  P: 'Technology',
  PLTR: 'Technology',
  RDDT: 'Communication',
  FWONK: 'Communication',
  LLYVA: 'Communication',
  T: 'Communication',
  MAA: 'Real Estate',
  DLR: 'Real Estate',
  VMC: 'Materials',
  CRS: 'Materials',
  KGC: 'Materials',
  FNV: 'Materials',
  USFD: 'Consumer Staples',
  QQQ: 'Index / ETF',
  IWM: 'Index / ETF',
  IVV: 'Index / ETF',
  VOO: 'Index / ETF',
  GLD: 'Index / ETF',
  HYG: 'Index / ETF',
  'XLE': 'Index / ETF',
  XLU: 'Index / ETF',
  SMH: 'Index / ETF',
};

const KEYWORDS: [RegExp, string][] = [
  [/ETF|TRUST|FUND|ISHARES|SPDR|VANGUARD|INVESCO|INDEX/i, 'Index / ETF'],
  [/SEMICONDUCT|MICRO DEVICES|MICRON|NVIDIA|BROADCOM|TSMC|TAIWAN SEMI/i, 'Semiconductors'],
  [/BANK|FINANCIAL|CAPITAL|INSURANCE|HOLDINGS LTD|INVESTMENT|BROKER|CHASE|AMERICAN EXPRESS|MASTERCARD/i, 'Financials'],
  [/PHARMA|THERAP|BIOTECH|MEDICAL|HEALTH|HOSPITAL/i, 'Healthcare'],
  [/ENERGY|PETROLEUM|OIL|GAS|DRILL/i, 'Energy'],
  [/MOTOR|AUTO|AIRLINES|RAILWAY|AEROSPACE|INDUSTRIAL|MACHINE|ELECTRIC|DEFENSE/i, 'Industrials'],
  [/SOFTWARE|TECHNOLOGY|SYSTEMS|COMPUTER|INTERNET|CLOUD|DATA/i, 'Technology'],
  [/MEDIA|COMMUNICATION|ENTERTAIN|BROADCAST/i, 'Communication'],
  [/FOOD|BEVERAGE|TOBACCO|RETAIL|STORES|MARKETS/i, 'Consumer Staples'],
  [/REALTY|REAL ESTATE|PROPERTIES/i, 'Real Estate'],
  [/UTILIT|POWER|WATER/i, 'Utilities'],
  [/CHEMICAL|STEEL|MINING|MATERIALS|GOLD/i, 'Materials'],
];

/** 티커(또는 CUSIP)와 회사명으로 섹터를 정한다. */
export function sectorOf(ticker?: string | null, issuer?: string | null): string {
  const t = (ticker ?? '').toUpperCase().trim();
  if (t && MAP[t]) return MAP[t];
  const name = issuer ?? '';
  for (const [re, sector] of KEYWORDS) if (re.test(name)) return sector;
  return 'Other';
}

export function sectorColor(sector: string): string {
  return SECTOR_COLORS[sector] ?? SECTOR_COLORS.Other;
}

/** 화면 표기용 한글 섹터명. */
export const SECTOR_KO: Record<string, string> = {
  Crypto: '코인',
  Technology: '기술',
  Semiconductors: '반도체',
  Financials: '금융',
  Healthcare: '헬스케어',
  'Consumer Discretionary': '경기소비재',
  'Consumer Staples': '필수소비재',
  Energy: '에너지',
  Industrials: '산업재',
  Communication: '커뮤니케이션',
  Materials: '소재',
  'Real Estate': '부동산',
  Utilities: '유틸리티',
  'Index / ETF': '지수·ETF',
  Other: '기타',
};

/** 화면 표기용 섹터명. 영어 UI 에서는 원래 영어 이름을 그대로 쓴다. */
export const sectorLabel = (sector: string, lang: Lang = 'ko'): string =>
  lang === 'en' ? sector : SECTOR_KO[sector] ?? sector;

export interface SectorSlice {
  sector: string;
  value: number;
  weight: number;
  color: string;
}

/** 보유 종목을 금액 비중으로 섹터에 합산해 큰 순서로 돌려준다. */
export function sectorBreakdown(
  holdings: { value: number; weight: number; ticker?: string | null; issuer: string }[],
): SectorSlice[] {
  const acc = new Map<string, { value: number; weight: number }>();
  for (const h of holdings) {
    const s = sectorOf(h.ticker, h.issuer);
    const cur = acc.get(s) ?? { value: 0, weight: 0 };
    cur.value += h.value;
    cur.weight += h.weight;
    acc.set(s, cur);
  }
  return [...acc.entries()]
    .map(([sector, v]) => ({ sector, value: v.value, weight: v.weight, color: sectorColor(sector) }))
    .sort((a, b) => b.value - a.value);
}
