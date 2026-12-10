import raw from './koSymbols.json';

/**
 * 한글 종목명 사전 (서버 `market-data` 의 koSymbols.ts 와 같은 원본).
 * Yahoo Search 는 한국어 질의를 거부하므로, 한글은 이 사전으로 먼저 찾고
 * 13F 종목의 한글 별칭도 여기서 붙인다.
 */
export interface KoEntry {
  s: string;
  ko: string[];
  en: string;
  type: string;
  sector: string;
}

export const KO_ENTRIES = raw as KoEntry[];

const BY_SYMBOL = new Map<string, KoEntry>();
for (const e of KO_ENTRIES) BY_SYMBOL.set(e.s.toUpperCase(), e);

const norm = (v: string) => v.toLowerCase().replace(/\s+/g, '');
const isHangul = (v: string) => /[가-힣]/.test(v);

export function koEntry(symbol?: string | null): KoEntry | undefined {
  if (!symbol) return undefined;
  return BY_SYMBOL.get(symbol.toUpperCase());
}

/** 화면에 보여 줄 한글 이름(없으면 undefined). */
export function koName(symbol?: string | null): string | undefined {
  return koEntry(symbol)?.ko[0];
}

export function koSector(symbol?: string | null): string | undefined {
  return koEntry(symbol)?.sector;
}

/** 한글·영문 별칭으로 사전 검색. 서버와 같은 점수 규칙을 쓴다. */
export function searchKo(query: string): KoEntry[] {
  const q = norm(query);
  if (!q) return [];
  const scored: { e: KoEntry; score: number }[] = [];
  for (const e of KO_ENTRIES) {
    let best = -1;
    if (norm(e.s) === q) best = 120;
    for (const alias of e.ko) {
      const a = norm(alias);
      const reverseMin = isHangul(a) ? 2 : 4;
      if (a === q) best = Math.max(best, 110);
      else if (a.startsWith(q)) best = Math.max(best, 90 - (a.length - q.length));
      else if (q.length >= 2 && a.includes(q)) best = Math.max(best, 70);
      else if (q.length >= 2 && q.includes(a) && a.length >= reverseMin) best = Math.max(best, 65);
    }
    if (norm(e.en) === q) best = Math.max(best, 100);
    else if (norm(e.en).startsWith(q) && q.length >= 3) best = Math.max(best, 55);
    if (best > 0) scored.push({ e, score: best });
  }
  scored.sort((a, b) => b.score - a.score);
  return scored.slice(0, 12).map((x) => x.e);
}
