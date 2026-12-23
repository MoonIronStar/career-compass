// 从 var/cache 里的真实文件裁出测试夹具。只在官方表结构变化、需要更新夹具时手动运行：npx tsx pipeline/make-fixtures.ts
import ExcelJS from 'exceljs';
import { at } from './lib/io.js';
import { verified } from './lib/manifest.js';
import { loadRegistry } from './lib/sources.js';
import { readSheet } from './lib/xlsx.js';
import type { Cell } from './lib/table.js';

const { sources } = loadRegistry();
const first = (r: Cell[]) => String(r[0] ?? '');
/** 表头区 + 挑中的行 */
const cut = (rows: Cell[][], head: number, pick: (r: Cell[]) => boolean) => [...rows.slice(0, head), ...rows.slice(head).filter(pick)];

async function write(name: string, id: string, sheets: [string, number, (r: Cell[]) => boolean][]) {
  const out = new ExcelJS.Workbook();
  // 固定元数据，重复生成时内容稳定
  out.created = out.modified = new Date(0);
  for (const [sheet, head, pick] of sheets) {
    const rows = await readSheet(verified(id, sources[id]!.file), sheet);
    out.addWorksheet(sheet).addRows(cut(rows, head, pick));
  }
  await out.xlsx.writeFile(at(`tests/fixtures/${name}.xlsx`));
}
const units = (i: number, ...codes: string[]) => (r: Cell[]) => codes.some((c) => String(r[i] ?? '').startsWith(c));

await write('ato-table15', 'ato-table15', [['Table 15A', 2, units(0, '2613 ', '1341 ')], ['Table 15B', 2, units(1, '2613 ', '1341 ')]]);
await write('ato-table14', 'ato-table14', [['Table 14A', 2, units(0, '2613 ', '1341 ')]]);
await write('osca-descriptions', 'osca-descriptions', [['Table 1', 5, (r) => ['111131', '111231', '273333'].includes(first(r))], ['Table 2', 5, (r) => ['1', '11', '111', '1111', '27'].includes(first(r))]]);
let keep = false;
await write('osca-correspondence', 'osca-correspondence', [['Table 5', 5, (r) => {
  if (r[0] != null) keep = ['111111', '111212', '261313', '261111'].includes(first(r));
  return keep;
}]]);
