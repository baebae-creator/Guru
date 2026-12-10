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

export interface Guru {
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
  gurus: Guru[];
  consensus: Consensus[];
  stocks: Stock[];
  bulk: BulkChange[];
  warnings: string[];
}
