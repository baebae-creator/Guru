export type Change = 'new' | 'increase' | 'decrease' | 'unchanged';

export interface Holding {
  cusip: string;
  issuer: string;
  titleOfClass: string;
  option: string | null;
  value: number;
  shares: number;
  weight: number;
  change: Change;
  prevShares: number;
  sharesDelta: number | null;
  ticker?: string;
}

export interface SoldOut {
  cusip: string;
  issuer: string;
  titleOfClass: string;
  option: string | null;
  prevValue: number;
  prevShares: number;
  change?: Change;
}

export interface Return13F {
  oneYear: number | null;
  quarter: number | null;
  coverageOneYear: number;
  coverageQuarter: number;
  method: string;
}

export interface Form4Transaction {
  date: string;
  code: string;
  label: string;
  shares: number;
  price: number | null;
  value: number | null;
  disposed: boolean;
  sharesAfter: number | null;
  derivative: boolean;
  security: string;
  url?: string;
}

/** SEC Form 4(내부자 매매)로만 보여 주는 인물의 최신 지분·거래. */
export interface Form4Info {
  issuer: string;
  ticker: string;
  relationship: string;
  sharesOwned: number;
  ownershipPct: number | null;
  /** 보유 주식 수 × 최신 주가(추정). Form 4만으로 전체 지분을 알 수 없으면 null. */
  marketValue?: number | null;
  marketValueLabel?: string;
  latestDate: string | null;
  /** 보유 주식 수를 확인한 공시의 기준일(최근 공시와 다를 수 있다). */
  ownershipAsOf?: string | null;
  transactions: Form4Transaction[];
}

export interface Guru {
  /** 13F 기관·펀드(기본) 또는 Form 4 내부자 공시 인물. */
  kind?: '13f' | 'form4';
  form4?: Form4Info;
  id: string;
  nameKo: string;
  nameEn: string;
  fund: string;
  fundShort: string;
  cagr: number | null;
  cagrPeriod: string | null;
  cagrBasis: string | null;
  note: string | null;
  cik: string | null;
  reportDate: string | null;
  filingDate: string | null;
  accession: string | null;
  formType: string | null;
  totalValue: number | null;
  totalValueLabel?: string;
  positionCount: number;
  holdings: Holding[];
  soldOut?: SoldOut[];
  no13f: boolean;
  dataNote: string | null;
  return13f?: Return13F;
  holdingsShown?: number;
  holdingsTotal?: number;
  prevReportDate?: string | null;
  rank: number;
}

export interface Buyer {
  guruId: string;
  nameKo: string;
  fundShort: string;
  weight: number;
  change: Change;
  sharesDelta: number | null;
  value: number;
}

export interface Consensus {
  cusip: string;
  issuer: string;
  ticker?: string;
  titleOfClass: string;
  buyerCount: number;
  buyers: Buyer[];
  sellers: { guruId: string; nameKo: string; fundShort: string; weight: number; change: Change }[];
  totalValue: number;
  totalValueLabel: string;
}

export interface StockHolder {
  guruId: string;
  nameKo: string;
  fundShort: string;
  weight: number;
  change: Change;
  value: number;
  sharesDelta: number | null;
  reportDate: string | null;
}

export interface Stock {
  cusip: string;
  issuer: string;
  ticker?: string;
  titleOfClass: string;
  holders: StockHolder[];
  totalValue: number;
  totalValueLabel: string;
  holderCount: number;
  buyers: number;
  sellers: number;
}

export interface BulkChange {
  guruId: string;
  nameKo: string;
  fundShort: string;
  form: string;
  rawForm: string;
  filedDate: string;
  accession: string;
  issuer: string | null;
  percent?: number | null;
  url: string;
}

export interface Dataset {
  generatedAt: string;
  source: string;
  latestReportDate: string;
  guruCount: number;
  gurusWithData: number;
  /** Form 4(내부자 공시)로 추가된 인물 수. */
  form4Count?: number;
  form4Source?: string;
  gurus: Guru[];
  consensus: Consensus[];
  stocks: Stock[];
  bulk: BulkChange[];
  warnings: string[];
}

/* ── 미 의회 거래 공시(STOCK Act) ─────────────────────────────────────── */

/** 하원 Clerk / 상원 eFD 의 정기 거래 보고(PTR) 한 줄. 필드는 JSON 크기를 줄이려 짧게 쓴다. */
export interface CongressTrade {
  /** 의원 id(바이오가이드 소문자) */
  m: string;
  /** 거래일(YYYY-MM-DD) */
  d: string | null;
  /** 공시 제출일(YYYY-MM-DD) */
  f: string | null;
  k: 'buy' | 'sell' | 'exchange';
  /** 티커(없으면 채권·펀드·비상장) */
  t: string | null;
  /** 자산명(공시 원문을 44자로 자름) */
  a: string;
  /** 자산 종류 코드(ST 주식, OP 옵션, GS 국채·지방채, MF 펀드 …) */
  at: string | null;
  /** 공시된 금액 구간 하한·상한(달러) */
  lo: number;
  hi: number;
  /** 소유자(SP 본인, JT 공동, DC 배우자·자녀) */
  o: string;
  /** 공시 원문 URL */
  u: string;
}

export interface CongressTicker {
  t: string;
  buys: number;
  sells: number;
  value: number;
}

export interface CongressMember {
  id: string;
  bioguide: string;
  nameEn: string;
  nameKo: string;
  party: string;
  partyName: string;
  state: string;
  district: string | null;
  chamber: 'House' | 'Senate';
  /** CA11 / PA 처럼 화면에 쓰는 지역 표기 */
  chamberState: string;
  trades: number;
  buys: number;
  sells: number;
  /** 공시 구간 중간값 합(추정) */
  volume: number;
  lastTrade: string | null;
  lastFiling: string | null;
  tickers: CongressTicker[];
  photo: string | null;
}

export interface CongressData {
  generatedAt: string;
  source: string;
  year: number;
  stats: Record<string, { filings: number; scanned: number; trades: number }>;
  members: CongressMember[];
  trades: CongressTrade[];
  tradeCount: number;
}

/* ── 애널리스트 목표주가(공개 컨센서스) ──────────────────────────────── */

export interface ForecastScenario {
  key: 'bear' | 'base' | 'bull';
  price: number;
  /** 현재가 대비 % */
  upsidePct: number | null;
}

export interface Forecast {
  symbol: string;
  name: string | null;
  currency: string;
  price: number | null;
  asOf: string | null;
  targetLow: number | null;
  targetMean: number | null;
  targetHigh: number | null;
  /** 평균 목표주가의 현재가 대비 % */
  upsidePct: number | null;
  /** 목표주가를 낸 애널리스트 수(없으면 매수/보유/매도 합) */
  analysts: number | null;
  buys: number | null;
  holds: number | null;
  sells: number | null;
  /** Buy / Hold / Sell / Strong Buy 등 원문 표기 */
  rating: string | null;
  scenarios: ForecastScenario[];
  source: string;
  fetchedAt: string;
  /** 데이터가 없을 때 이유(커버리지 없음 등) */
  note?: string | null;
}
