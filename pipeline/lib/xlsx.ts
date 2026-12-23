import ExcelJS from 'exceljs';

const plain = (v: ExcelJS.CellValue): string | number | null => {
  if (v == null) return null;
  if (typeof v === 'string' || typeof v === 'number') return v;
  if (typeof v === 'object') {
    if ('richText' in v) return v.richText.map((t) => t.text).join('');
    if ('text' in v) return String(v.text);
    if ('result' in v) return plain(v.result as ExcelJS.CellValue);
  }
  return String(v);
};

/** 读一个工作表为二维数组（0 起列号），缺表即报错 */
export async function readSheet(file: string, sheet: string): Promise<(string | number | null)[][]> {
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.readFile(file);
  const ws = wb.getWorksheet(sheet);
  if (!ws) throw new Error(`${file} 没有工作表 ${sheet}`);
  const rows: (string | number | null)[][] = [];
  ws.eachRow((r) => rows.push(Array.from((r.values as ExcelJS.CellValue[]).slice(1), (v) => plain(v ?? null))));
  return rows;
}
