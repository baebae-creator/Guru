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
