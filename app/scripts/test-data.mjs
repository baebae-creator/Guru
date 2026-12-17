#!/usr/bin/env node
// 앱이 번들하는 SEC EDGAR 데이터(13F·Form 4·13D/13G·Overlap) 무결성 테스트.
//   cd app && npm test
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const dataDir = path.join(here, '..', 'src', 'data');
const d = JSON.parse(fs.readFileSync(path.join(dataDir, 'gurus_13f.json'), 'utf8'));
const f4 = JSON.parse(fs.readFileSync(path.join(dataDir, 'form4_gurus.json'), 'utf8'));

let failed = 0;
const ok = (cond, msg) => {
  if (!cond) {
    failed += 1;
    console.error('FAIL:', msg);
  }
};

// 1) 구루 풀 100명 이상 (Form 4는 jensen이 nvidia 13F에 합쳐진다)
const merged = d.gurus.length + f4.gurus.filter((g) => g.id !== 'jensen').length;
ok(merged >= 100, `merged guru count ${merged} < 100`);
ok(new Set(d.gurus.map((g) => g.id)).size === d.gurus.length, 'duplicate guru ids');
ok(new Set(f4.gurus.map((g) => g.id)).size === f4.gurus.length, 'duplicate form4 guru ids');
ok(new Set(d.gurus.map((g) => g.cik).filter(Boolean)).size === d.gurus.filter((g) => g.cik).length, 'duplicate CIKs');

// 2) 13F 보유·다분기 추이·예상 평단가
const withData = d.gurus.filter((g) => g.holdings?.length);
ok(withData.length >= 75, `13F gurus with holdings ${withData.length} < 75`);
ok((d.quarterDates ?? []).length >= 4, `quarterDates < 4`);
let holds = 0;
let est = 0;
let prem = 0;
for (const g of withData) {
  ok(!!g.reportDate, `${g.id}: reportDate missing`);
  ok(Array.isArray(g.quarters) && g.quarters.length >= 1, `${g.id}: quarters missing`);
  ok(Array.isArray(g.history) && g.history.length === g.quarters.length, `${g.id}: history length`);
  for (const h of g.holdings) {
    holds += 1;
    ok(Array.isArray(h.trend) && h.trend.length === g.quarters.length, `${g.id}/${h.cusip}: trend length`);
    ok(Math.abs((h.trend?.at(-1) ?? 0) - h.weight) < 0.0011, `${g.id}/${h.cusip}: last trend != weight`);
    if (h.estAvg != null) {
      ok(Number.isFinite(h.estAvg) && h.estAvg > 0, `${g.id}/${h.cusip}: bad estAvg ${h.estAvg}`);
      est += 1;
    }
    if (h.premiumPct != null) {
      ok(Number.isFinite(h.premiumPct), `${g.id}/${h.cusip}: bad premium`);
      ok(h.price != null && h.estAvg != null, `${g.id}/${h.cusip}: premium without price/estAvg`);
      prem += 1;
    }
  }
}
ok(est / holds >= 0.9, `estAvg coverage ${est}/${holds}`);
ok(prem / holds >= 0.5, `premium coverage ${prem}/${holds}`);

// 3) Overlap 랭킹
const overlap = d.overlap ?? [];
ok(overlap.length >= 30, `overlap entries ${overlap.length} < 30`);
for (const o of overlap.slice(0, 20)) {
  ok(o.holderCount >= 2, `overlap ${o.ticker}: holderCount ${o.holderCount}`);
  ok(o.newBuyerCount <= o.buyerCount && o.buyerCount <= o.holderCount, `overlap ${o.ticker}: counts`);
  ok(o.holders.length > 0 && o.holders.length <= o.holderCount, `overlap ${o.ticker}: holders length`);
}
const stockCusips = new Set(d.stocks.map((s) => s.cusip));
for (const o of overlap.slice(0, 20)) ok(stockCusips.has(o.cusip), `overlap ${o.ticker}: not in stocks`);

// 4) FRESH 13D
const f13 = d.fresh13d ?? [];
ok(f13.length >= 20, `fresh13d ${f13.length} < 20`);
const activist = f13.filter((b) => b.stance === 'activist');
ok(activist.length >= 10, `fresh13d activist ${activist.length} < 10`);
const guruIds = new Set(d.gurus.map((g) => g.id));
for (const b of f13) {
  ok(guruIds.has(b.guruId), `fresh13d unknown guru ${b.guruId}`);
  ok(!!b.issuer, `fresh13d ${b.accession}: issuer missing`);
  ok(b.url?.startsWith('https://www.sec.gov/Archives/'), `fresh13d bad url ${b.url}`);
  ok(/^SC 13[GD]/.test(b.form ?? ''), `fresh13d bad form ${b.form}`);
  ok(!!b.purposeKo, `fresh13d ${b.accession}: purposeKo missing`);
  if ((b.form ?? '').startsWith('SC 13D')) ok(b.purpose != null, `13D ${b.accession}: purpose missing`);
}
const pctCovered = f13.filter((b) => b.percent != null || b.below5).length;
ok(pctCovered / f13.length >= 0.8, `fresh13d percent coverage ${pctCovered}/${f13.length}`);
const tickCovered = f13.filter((b) => b.ticker).length;
ok(tickCovered / f13.length >= 0.7, `fresh13d ticker coverage ${tickCovered}/${f13.length}`);

// 5) Form 4
ok(f4.gurus.length >= 30, `form4 insiders ${f4.gurus.length} < 30`);
for (const g of f4.gurus) {
  ok(!!g.form4?.ticker, `form4 ${g.id}: ticker missing`);
  ok((g.form4?.transactions ?? []).length >= 1, `form4 ${g.id}: no transactions`);
}

// 6) 종목 보유자 참조가 모두 실제 구루인지
for (const s of d.stocks.slice(0, 300)) {
  for (const h of s.holders) ok(guruIds.has(h.guruId), `stock ${s.ticker}: unknown guru ${h.guruId}`);
}

if (failed) {
  console.error(`\n${failed} data test(s) failed`);
  process.exit(1);
}
console.log(
  `data tests OK · gurus ${merged} (13F ${d.gurus.length} / with data ${withData.length} / Form 4 ${f4.gurus.length}) · ` +
    `holdings ${holds} · estAvg ${est} · premium ${prem} · overlap ${overlap.length} · fresh13d ${f13.length} (13D ${activist.length})`,
);
