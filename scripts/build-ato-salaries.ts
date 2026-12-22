// ATO Taxation statistics 2023–24 → 静态薪资快照 data/salaries.json。用法：npm run data:salaries
// Table 15A：6 位职业的工薪收入中位数/平均；Table 14A：单元组应税收入分档人数（用于拟合区间）；Table 15B：单元组中位数（校验拟合）。
// 许可：CC BY 2.5 AU（data.gov.au）。下载缓存在 var/cache；可用 ATO_T14_FILE / ATO_T15_FILE 指向本地文件。
import { readFileSync, writeFileSync } from 'node:fs';
import { parse } from 'yaml';
import { assessRange } from '@cc/shared';
import { download, root, today } from './lib/download.js';
import { readSheet } from './lib/xlsx.js';

const DATASET = 'https://data.gov.au/data/dataset/faea4485-f407-457d-97f8-3f0822ccd654/resource';
const URL_T14 = `${DATASET}/3d033f17-e536-4d6f-b6ec-ce40709928d1/download/ts24individual14occupationsextaxableincomerange.xlsx`;
const URL_T15 = `${DATASET}/3286e287-ee87-4be4-87b2-56c5c6602009/download/ts24individual15occupationsex.xlsx`;

// 岗位码来自映射表（与岗位库同一套 ANZSCO 2022 码）
const codes = Object.keys(parse(readFileSync(new URL('data/mapping/anzsco-osca.yaml', root), 'utf8')) as Record<string, unknown>).sort();
const groups = new Set(codes.map((c) => c.slice(0, 4)));
const code4 = (v: unknown) => String(v ?? '').slice(0, 4);

const t15 = download(URL_T15, 'ato-2023-24-table15.xlsx', 'ATO_T15_FILE');
const t14 = download(URL_T14, 'ato-2023-24-table14.xlsx', 'ATO_T14_FILE');

// 15A 列：单元组, 职业, 性别, 人数, 平均应税, 中位应税, 平均工薪, 中位工薪
const occ = new Map<string, { title: string; unitTitle: string; n: number; median: number; mean: number }>();
for (const r of await readSheet(t15, 'Table 15A')) {
  const code = String(r[1] ?? '').slice(0, 6);
  if (r[2] === 'Total' && codes.includes(code))
    occ.set(code, { title: String(r[1]).slice(7), unitTitle: String(r[0]).slice(5), n: Number(r[3]), mean: Math.round(Number(r[6])), median: Math.round(Number(r[7])) });
}
// 15B 列：次大类, 单元组, 性别, 人数, 平均应税, 中位应税
const groupMedian = new Map<string, number>();
for (const r of await readSheet(t15, 'Table 15B'))
  if (r[2] === 'Total' && groups.has(code4(r[1]))) groupMedian.set(code4(r[1]), Math.round(Number(r[5])));
// 14A 列：单元组, 性别, 收入档, 人数；只有男女分列，按档相加
const bins = new Map<string, number[]>();
for (const r of await readSheet(t14, 'Table 14A')) {
  const g = code4(r[0]);
  const i = 'abcde'.indexOf(String(r[2] ?? '').slice(0, 1));
  if (!groups.has(g) || i < 0 || (r[1] !== 'Female' && r[1] !== 'Male')) continue;
  const b = bins.get(g) ?? [0, 0, 0, 0, 0];
  b[i] = b[i]! + Number(r[3]);
  bins.set(g, b);
}

const missing = codes.filter((c) => !occ.has(c) || !bins.has(c.slice(0, 4)) || !groupMedian.has(c.slice(0, 4)));
if (missing.length) throw new Error(`ATO 表缺少职业码: ${missing.join(',')}`);

const salaries = codes.map((c) => {
  const o = occ.get(c)!;
  const g = c.slice(0, 4);
  const f = assessRange(bins.get(g)!, groupMedian.get(g)!, o.median);
  return {
    anzsco: c, year: '2023-24', atoTitle: o.title, individuals: o.n,
    salary: { median: o.median, mean: o.mean, estimated: !f.passed, ...(f.passed ? { p25: f.p25, p75: f.p75 } : {}) },
    fit: { unitGroup: g, unitGroupTitle: o.unitTitle, bins: bins.get(g)!, groupMedianTaxableIncome: groupMedian.get(g)!, tvd: f.tvd, fittedMedian: f.fittedMedian, passed: f.passed, ...(f.reason ? { reason: f.reason } : {}) },
    source: URL_T15,
  };
});

const out = {
  retrievedAt: today(), licence: 'CC BY 2.5 AU', sources: { table14: URL_T14, table15: URL_T15 },
  occupationCoding: 'ANZSCO（6 位码；ATO 表注如此标明，非 OSCA）',
  salaries,
};
writeFileSync(new URL('data/salaries.json', root), JSON.stringify(out, null, 1) + '\n');
const failed = salaries.filter((s) => !s.fit.passed);
console.log(`写入 ${salaries.length} 条；区间通过 ${salaries.length - failed.length}，不通过 ${failed.length}`);
for (const s of salaries) console.log(s.anzsco, s.fit.tvd, s.fit.reason ?? 'ok', s.salary.median, s.fit.fittedMedian, s.fit.groupMedianTaxableIncome, s.salary.p25 ?? '-', s.salary.p75 ?? '-');
