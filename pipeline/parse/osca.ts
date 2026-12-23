// ABS OSCA 描述表与官方对照表解析（纯函数）。
import { expectRows, normHeader, readColumns, type Rows } from '../lib/table.js';

export type OscaOccupation = { title: string; alternativeTitles: string[]; lead: string; licensing: string | null; skillLevel: string; tasks: string[] };
export type Pair = { osca: string; title: string; partial: boolean; anzscoTitle: string };
export type Limits = { min: number; max: number };
const LIMITS: Limits = { min: 1000, max: 1400 };

const list = (v: unknown) => String(v ?? '').split(/;\s+/).map((t) => t.trim()).filter(Boolean);

export function parseDescriptions(rows: Rows, limits = LIMITS): Map<string, OscaOccupation> {
  const out = new Map<string, OscaOccupation>();
  for (const r of readColumns(rows, 'OSCA Table 1', {
    id: /^identifier$/, title: /^principal title$/, alt: /^alternative title$/, lead: /^lead statement$/,
    licensing: /^registration or licensing$/, level: /^skill level$/, tasks: /^main tasks$/,
  })) {
    const id = String(r.id ?? '');
    if (!/^\d{6}$/.test(id)) continue;
    if (out.has(id)) throw new Error(`OSCA Table 1: 职业码重复 ${id}`);
    out.set(id, {
      title: String(r.title), alternativeTitles: list(r.alt), lead: String(r.lead ?? ''),
      licensing: r.licensing ? String(r.licensing) : null, skillLevel: String(r.level), tasks: list(r.tasks),
    });
  }
  expectRows([...out], 'OSCA Table 1', limits.min, limits.max);
  return out;
}

/** 对照表 Table 5：ANZSCO 2022 → OSCA。首列空表示沿用上一行的 ANZSCO 码。此表没有列名行，按分组表头确认列位置 */
export function parseCorrespondence(rows: Rows, limits = LIMITS): Map<string, Pair[]> {
  const ok = rows.slice(0, 12).some((r) => normHeader(r[0] ?? null).startsWith('anzsco 2022') && normHeader(r[2] ?? null).startsWith('osca 2024'));
  if (!ok) throw new Error('对照表 Table 5: 找不到「ANZSCO 2022 | OSCA 2024」表头（表结构可能变了）');
  const out = new Map<string, Pair[]>();
  let current = '', currentTitle = '';
  for (const r of rows) {
    if (/^\d{6}$/.test(String(r[0] ?? ''))) { current = String(r[0]); currentTitle = String(r[1] ?? ''); }
    if (!current || !/^\d{6}$/.test(String(r[2] ?? ''))) continue;
    const flag = String(r[3] ?? '');
    if (flag !== '' && flag !== 'p') throw new Error(`对照表 Table 5: 未知标记「${flag}」`);
    out.set(current, [...(out.get(current) ?? []), { osca: String(r[2]), title: String(r[4]), partial: flag === 'p', anzscoTitle: currentTitle }]);
  }
  expectRows([...out], '对照表 Table 5', limits.min, limits.max);
  return out;
}

export type Mapping = Record<string, { osca: string | null; match?: 'exact' | 'partial' | 'split'; reason?: string }>;
/** 人工映射表必须与官方对照表一致 */
export function checkMapping(mapping: Mapping, pairs: Map<string, Pair[]>): string[] {
  return Object.entries(mapping).flatMap(([code, m]) => {
    const found = pairs.get(code) ?? [];
    if (!found.length) return [`${code}: 官方对照表中没有`];
    if (!m.osca) return m.reason ? [] : [`${code}: 不取用 OSCA 时要写理由`];
    const hit = found.find((p) => p.osca === m.osca);
    if (!hit) return [`${code} → ${m.osca}: 不在官方对照表中`];
    const match = hit.partial ? 'partial' : found.length > 1 ? 'split' : 'exact';
    return match === m.match ? [] : [`${code} → ${m.osca}: match 应为 ${match}，写的是 ${m.match}`];
  });
}
