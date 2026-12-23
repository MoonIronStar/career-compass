// 按表头名定位列：ABS/ATO 增删、挪动列时直接失败并指出缺哪列，而不是读错数。
export type Cell = string | number | null;
export type Rows = Cell[][];

/** 表头归一：小写、压空白、去掉脚注数字（"income2,5" → "income"） */
export const normHeader = (v: Cell) =>
  String(v ?? '').toLowerCase().replace(/\s+/g, ' ').replace(/(?<=[a-z$])\d+(,\d+)*/g, '').replace(/\s+/g, ' ').trim();

export function readColumns<K extends string>(rows: Rows, table: string, columns: Record<K, RegExp>): Record<K, Cell>[] {
  const keys = Object.keys(columns) as K[];
  let best: K[] = keys;
  for (let h = 0; h < Math.min(rows.length, 30); h++) {
    const header = rows[h]!.map(normHeader);
    const index = keys.map((k) => header.flatMap((x, i) => (columns[k].test(x) ? [i] : [])));
    const bad = keys.filter((_, i) => index[i]!.length !== 1);
    if (!bad.length) return rows.slice(h + 1).map((r) => Object.fromEntries(keys.map((k, i) => [k, r[index[i]![0]!] ?? null])) as Record<K, Cell>);
    if (bad.length < best.length) best = bad;
  }
  throw new Error(`${table}: 表头中找不到唯一的列 ${best.join(', ')}（表结构可能变了）`);
}

export function expectRows<T>(list: T[], table: string, min: number, max = Infinity): T[] {
  if (list.length < min || list.length > max) throw new Error(`${table}: 行数 ${list.length} 超出预期 ${min}–${max}`);
  return list;
}

export function toNumber(v: Cell, what: string): number {
  const n = typeof v === 'number' ? v : Number.NaN;
  if (!Number.isFinite(n) || n < 0) throw new Error(`${what}: 不是非负数字（${String(v)}）`);
  return n;
}
