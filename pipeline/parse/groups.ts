// OSCA 描述表 Table 2：分类层级（1–4 位）的名称。
import { expectRows, readColumns, type Rows } from '../lib/table.js';

export function parseGroups(rows: Rows, limits = { min: 500, max: 700 }): Map<string, string> {
  const out = new Map<string, string>();
  for (const r of readColumns(rows, 'OSCA Table 2', { id: /^identifier$/, title: /^occupation title$/ })) {
    const id = String(r.id ?? '');
    if (/^\d{1,4}$/.test(id)) out.set(id, String(r.title));
  }
  expectRows([...out], 'OSCA Table 2', limits.min, limits.max);
  return out;
}
