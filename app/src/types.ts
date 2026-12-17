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
  /** 분기별 포트폴리오 비중 추이(오래된 분기 → 최신, 최대 6분기). */
  trend?: (number | null)[];
  /** 최근 6분기 13F 보고 가액÷주식수로 추정한 예상 평균 매입단가(분할 보정). */
  estAvg?: number | null;
  /** 최신 종가. */
  price?: number | null;
  /** 현재가 ÷ 예상 평단가 − 1 (%). */
  premiumPct?: number | null;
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

export interface GuruHistoryPoint {
  /** 보고 분기 말일 YYYY-MM-DD */
  d: string;
  /** 13F 보고 총액(달러) */
  v: number;
  /** 보고 종목 수 */
  n: number;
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
  /** 이 구루가 가진 13F 보고 분기 목록(오래된 분기 → 최신). holdings[].trend 와 같은 순서. */
  quarters?: string[];
  /** 분기별 13F 총액·종목 수 추이(오래된 분기 → 최신). */
  history?: GuruHistoryPoint[];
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
  estAvg?: number | null;
  premiumPct?: number | null;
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
  /** 이번 분기 새로 산(new) 구루 수 */
  newBuyers?: number;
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

/** FRESH 13D: 13D/13G 공시 본문에서 파싱한 대상·지분율·취득 사유. */
export interface Fresh13D {
  id?: string;
  guruId: string;
  nameKo: string;
  fundShort: string;
  /** SC 13D | SC 13D/A | SC 13G | SC 13G/A */
  form: string;
  rawForm?: string;
  filedDate: string;
  eventDate?: string | null;
  accession?: string;
  issuer: string | null;
  issuerCik?: string | null;
  ticker?: string | null;
  cusip?: string | null;
  percent?: number | null;
  shares?: number | null;
  /** 발행사 지분이 5% 미만이라고 신고한 13G/A */
  below5?: boolean;
  /** 공시 원문의 취득·변동 사유(Item 4) 발췌 */
  purpose?: string | null;
  rule?: string | null;
  /** 짧은 한국어 분류(행동주의 투자·이사회 개입·매각·합병 추진 등) */
  purposeKo?: string | null;
  /** activist = 13D, passive = 13G */
  stance?: 'activist' | 'passive' | string;
  url: string;
}

/** 구루 컨센서스(Overlap): 여러 구루가 함께 보유한 종목. */
export interface OverlapStock {
  cusip: string;
  issuer: string;
  ticker?: string;
  titleOfClass: string;
  holderCount: number;
  buyerCount: number;
  newBuyerCount: number;
  sellerCount: number;
  totalValue: number;
  totalValueLabel: string;
  holders: StockHolder[];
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
  /** 모든 구루가 공통으로 쓰는 13F 보고 분기(오래된 분기 → 최신) */
  quarterDates?: string[];
  /** 예상 평단가 산출 기준 설명 */
  estAvgBasis?: string;
  gurus: Guru[];
  consensus: Consensus[];
  /** 구루 컨센서스(Overlap) 랭킹 상위 종목 */
  overlap?: OverlapStock[];
  stocks: Stock[];
  /** FRESH 13D: 13D/13G 본문 파싱 피드 */
  fresh13d?: Fresh13D[];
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
