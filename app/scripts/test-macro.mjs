#!/usr/bin/env node
// 거시 지표(Macro Pulse) 데이터·포맷 유틸 테스트.
//   cd app && npm test
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';

const here = path.dirname(fileURLToPath(import.meta.url));
const appDir = path.join(here, '..');
const srcDir = path.join(appDir, 'src');

let failed = 0;
const ok = (cond, msg) => {
  if (!cond) {
    failed += 1;
    console.error('FAIL:', msg);
  }
};
const eq = (got, want, msg) => ok(got === want, `${msg}: got ${JSON.stringify(got)} want ${JSON.stringify(want)}`);

// 1) 순수 포맷 유틸(macroFormat.ts)을 transpile 해서 검증
const tsSrc = fs.readFileSync(path.join(srcDir, 'lib', 'macroFormat.ts'), 'utf8');
const js = ts.transpileModule(tsSrc, {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
}).outputText;
const mod = { exports: {} };
new Function('exports', 'module', js)(mod.exports, mod);
const M = mod.exports;

// Yahoo ^TNX 실제 응답(4.971%)은 그대로, 10배 스케일(42.5)이면 4.25 로 보정
eq(M.normalizeYield(4.971), 4.971, 'normalizeYield(4.971)');
eq(M.normalizeYield(42.5), 4.25, 'normalizeYield(42.5) → 4.25');
eq(M.normalizeYield(null), null, 'normalizeYield(null)');
eq(M.spreadPct(4.971, 4.71), 0.26, 'spreadPct(4.971, 4.71)');
eq(M.spreadBp(4.971, 4.71), 26, 'spreadBp(4.971, 4.71)');
eq(M.spreadPct(4.5, 4.71), -0.21, 'spreadPct inverted');

// D-Day
eq(M.dDay('2027-01-26', new Date(2026, 11, 18)), 39, 'dDay 2027-01-26 from 2026-12-18');
eq(M.dDay('2026-12-18', new Date(2026, 11, 18)), 0, 'dDay today');
eq(M.dDayText(39), 'D-39', 'dDayText 39');
eq(M.dDayText(0), 'D-DAY', 'dDayText 0');
eq(M.dDayText(-2), 'D+2', 'dDayText -2');

// 값·변동 표기
eq(M.fmtValue('index', 7196.6), '7,196.60', 'index fmt');
eq(M.fmtValue('yield', 4.971), '4.97%', 'yield fmt');
eq(M.fmtValue('yield', 42.5), '4.25%', 'yield fmt scale guard');
eq(M.fmtValue('vix', 21.02), '21.02', 'vix fmt');
eq(M.fmtValue('dxy', 106.089), '106.089', 'dxy fmt');
eq(M.fmtValue('fx', 1347.13), '1,347.13', 'fx fmt');
eq(M.fmtValue('usd', 44560.24), '$44,560.24', 'usd fmt');
eq(M.fmtValue('index', null), '—', 'null fmt');
eq(M.fmtBp(7.6), '+7.6bp', 'fmtBp +');
eq(M.fmtBp(-3), '−3.0bp', 'fmtBp −');
eq(M.fmtSpread(0.26), '+26bp', 'fmtSpread +');
eq(M.fmtSpread(-0.12), '−12bp', 'fmtSpread −');
eq(M.fmtPct(3.191), '+3.19%', 'fmtPct +');
eq(M.fmtPct(-0.467), '−0.47%', 'fmtPct −');
eq(M.fmtChange('index', 222.52), '+222.52', 'fmtChange index');
eq(M.fmtChange('yield', 0.076), '+7.6bp', 'fmtChange yield → bp');
eq(M.periodLabel('2026-11', 'en'), 'Nov 2026', 'periodLabel en');
eq(M.periodLabel('2026-11', 'ko'), '2026년 11월', 'periodLabel ko');
eq(M.fomcLabel('en', '2027-01-26', '2027-01-27', 'Jan 26–27, 2027'), 'Jan 26–27, 2027', 'fomcLabel en');
eq(M.fomcLabel('ko', '2027-01-26', '2027-01-27', 'Jan 26–27, 2027'), '2027.1.26–27', 'fomcLabel ko');

// 2) macro.json 스냅샷 무결성
const macro = JSON.parse(fs.readFileSync(path.join(srcDir, 'data', 'macro.json'), 'utf8'));
const ff = macro.fedFunds ?? {};
const cpi = macro.cpi ?? {};
const t2 = macro.treasury2y ?? {};
ok(typeof macro.updatedAt === 'string' && macro.updatedAt.length >= 10, 'macro.updatedAt missing');
ok(Number.isFinite(ff.lower) && Number.isFinite(ff.upper) && ff.lower <= ff.upper && ff.upper < 20, 'macro.fedFunds range');
ok(/^\d{4}-\d{2}-\d{2}$/.test(ff.effectiveDate ?? ''), 'macro.fedFunds.effectiveDate');
ok(Number.isFinite(cpi.yoyPct) && cpi.yoyPct > -10 && cpi.yoyPct < 30, 'macro.cpi.yoyPct');
ok(/^\d{4}-\d{2}$/.test(cpi.period ?? ''), 'macro.cpi.period');
ok(Number.isFinite(t2.yieldPct) && t2.yieldPct > 0 && t2.yieldPct < 20, 'macro.treasury2y.yieldPct');
ok(/^\d{4}-\d{2}-\d{2}$/.test(t2.date ?? ''), 'macro.treasury2y.date');
const fomc = macro.fomc ?? [];
ok(fomc.length >= 4, `macro.fomc count ${fomc.length}`);
for (let i = 0; i < fomc.length; i++) {
  const m = fomc[i];
  ok(/^\d{4}-\d{2}-\d{2}$/.test(m.start ?? '') && /^\d{4}-\d{2}-\d{2}$/.test(m.end ?? ''), `macro.fomc[${i}] dates`);
  ok(m.end >= m.start, `macro.fomc[${i}] end < start`);
  ok(typeof m.label === 'string' && m.label.length > 0, `macro.fomc[${i}] label`);
  ok(typeof m.sep === 'boolean', `macro.fomc[${i}] sep`);
  if (i > 0) ok(m.start > fomc[i - 1].start, `macro.fomc not sorted at ${i}`);
}

// 3) macro.ts 지표 정의·i18n 키가 EN/KO 양쪽에 모두 있는지
const macroTs = fs.readFileSync(path.join(srcDir, 'lib', 'macro.ts'), 'utf8');
const keys = new Set([...macroTs.matchAll(/'(macro\.[a-zA-Z0-9.]+)'/g)].map((m) => m[1]));
const i18nSrc = fs.readFileSync(path.join(srcDir, 'lib', 'i18n.tsx'), 'utf8');
const koStart = i18nSrc.indexOf('const KO:');
const enPart = i18nSrc.slice(0, koStart);
const koPart = i18nSrc.slice(koStart);
ok(keys.size >= 40, `macro.ts i18n keys ${keys.size}`);
for (const k of keys) {
  ok(enPart.includes(`'${k}'`), `i18n EN missing ${k}`);
  ok(koPart.includes(`'${k}'`), `i18n KO missing ${k}`);
}
// 스트립 9종이 모두 strip: true 인지
const stripCount = (macroTs.match(/strip: true/g) ?? []).length;
eq(stripCount, 9, 'strip indicators count');
// 시세 심볼 13개(US2Y·스프레드는 파생) — loadQuotes 상한 16 이내
const symbols = [...macroTs.matchAll(/symbol: '([^']+)'/g)].map((m) => m[1]);
ok(new Set(symbols).size === symbols.length, 'duplicate macro symbols');
ok(symbols.length <= 16 && symbols.length >= 12, `macro quote symbols ${symbols.length}`);

if (failed) {
  console.error(`\n${failed} macro test(s) failed`);
  process.exit(1);
}
console.log(
  `macro tests OK · ${keys.size} i18n keys · strip ${stripCount} · symbols ${symbols.length} · ` +
    `Fed ${ff.lower}–${ff.upper}% · CPI ${cpi.yoyPct}% (${cpi.period}) · 2Y ${t2.yieldPct}% · FOMC ${fomc.length}건`,
);
