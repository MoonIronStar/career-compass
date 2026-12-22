// 从 ATO Taxation statistics 2023–24 Table 15A（职业×性别）生成薪资快照 data/salaries.yaml。
// 用法：npm run data:salaries（需联网访问 data.gov.au；结果提交进仓库，CI 不联网）
import ExcelJS from 'exceljs';
import { writeFileSync } from 'node:fs';
import { stringify } from 'yaml';

const URL_T15 = 'https://data.gov.au/data/dataset/faea4485-f407-457d-97f8-3f0822ccd654/resource/3286e287-ee87-4be4-87b2-56c5c6602009/download/ts24individual15occupationsex.xlsx';
// 首批岗位的 ANZSCO 2022 码（核对自 ABS ANZSCO 2022 structure 表）
const CODES = ['224114','224115','224116','262111','261111','261112','261113','261211','261212','261311','261312','261313','261314','261315','261316','262113','262116','262117','263111','263112','263113','263211','263212','135112'];

// 可用 ATO_T15_FILE 指向已下载的官方 xlsx（Node fetch 不走 HTTP 代理时用）
const wb = new ExcelJS.Workbook();
if (process.env.ATO_T15_FILE) await wb.xlsx.readFile(process.env.ATO_T15_FILE);
else {
  const res = await fetch(URL_T15, { headers: { 'user-agent': 'Mozilla/5.0' } });
  if (!res.ok) throw new Error(`下载失败 ${res.status}`);
  await wb.xlsx.load(await res.arrayBuffer() as ArrayBuffer);
}
const ws = wb.getWorksheet('Table 15A')!;
const out: unknown[] = [];
ws.eachRow((row) => {
  const [, , occ, sex, n] = (row.values as unknown[]);
  const code = String(occ ?? '').slice(0, 6);
  if (sex !== 'Total' || !CODES.includes(code)) return;
  // 列：1 单元组 2 职业 3 性别 4 人数 5 平均应税收入 6 中位应税收入 7 平均工薪 8 中位工薪
  const r = row.values as number[];
  out.push({ anzsco: code, year: '2023-24', individuals: Number(n), salary: { median: Math.round(r[8]!), mean: Math.round(r[7]!), estimated: true }, source: URL_T15 });
});
const missing = CODES.filter((c) => !out.some((o) => (o as { anzsco: string }).anzsco === c));
if (missing.length) throw new Error(`缺少职业码: ${missing.join(',')}`);
const header = '# 由 scripts/build-ato-salaries.ts 生成，勿手改。\n# 指标：ATO 2023–24 Table 15A，全体个人（含兼职）的工薪收入（salary or wage income）中位数/平均，澳元/年；非全职等价年薪。\n# estimated=true：尚无通过 TVD 检验的区间，只展示中位数/平均。\n';
writeFileSync(new URL('../data/salaries.yaml', import.meta.url), header + stringify(out));
console.log(`写入 ${out.length} 条`);
