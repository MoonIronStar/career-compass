// ATO Table 14A / 15A / 15B 解析（纯函数，输入为工作表二维数组）。
import { expectRows, readColumns, toNumber, type Rows } from '../lib/table.js';

export type Occupation = { title: string; unitTitle: string; n: number; median: number; mean: number };
/** 与 packages/shared/src/fit.ts 的 BRACKET_UPPERS 一致；税档文字变了必须失败 */
export const BRACKETS = ['a. $18,200 or less', 'b. $18,201 to $45,000', 'c. $45,001 to $120,000', 'd. $120,001 to $180,000', 'e. $180,001 or more'];
export type Limits = { minOccupations: number; minGroups: number };
const LIMITS: Limits = { minOccupations: 900, minGroups: 300 };

const code = (v: unknown, digits: number) => new RegExp(`^(\\d{${digits}}) (.+)$`).exec(String(v ?? '').trim());

/** 15A：六位职业的工薪收入人数、中位数、平均（性别合计） */
export function parseOccupations(rows: Rows, limits = LIMITS): Map<string, Occupation> {
  const out = new Map<string, Occupation>();
  for (const r of readColumns(rows, 'Table 15A', {
    unit: /^occupation - unit group$/, occupation: /^occupation$/, sex: /^sex$/, n: /^individuals no\.$/,
    mean: /^average salary or wage income \$$/, median: /^median salary or wage income \$$/,
  })) {
    const m = code(r.occupation, 6);
    if (!m || r.sex !== 'Total') continue;
    if (out.has(m[1]!)) throw new Error(`Table 15A: 职业码重复 ${m[1]}`);
    out.set(m[1]!, {
      title: m[2]!, unitTitle: String(r.unit).slice(5), n: toNumber(r.n, `15A ${m[1]} 人数`),
      mean: Math.round(toNumber(r.mean, `15A ${m[1]} 平均`)), median: Math.round(toNumber(r.median, `15A ${m[1]} 中位数`)),
    });
  }
  expectRows([...out], 'Table 15A', limits.minOccupations);
  return out;
}

/** 15B：单元组应税收入中位数 */
export function parseGroupMedians(rows: Rows, limits = LIMITS): Map<string, number> {
  const out = new Map<string, number>();
  for (const r of readColumns(rows, 'Table 15B', { unit: /^occupation - unit group$/, sex: /^sex$/, median: /^median taxable income \$$/ })) {
    const m = code(r.unit, 4);
    if (m && r.sex === 'Total') out.set(m[1]!, Math.round(toNumber(r.median, `15B ${m[1]} 中位数`)));
  }
  expectRows([...out], 'Table 15B', limits.minGroups);
  return out;
}

/**
 * 14A：单元组应税收入五档人数；原表只分男女，按档相加。
 * 样本太小时 ATO 不分档，只给该性别一行 All：这种单元组的五档不完整，列入 suppressed，不得用来拟合。
 */
export function parseBins(rows: Rows, limits = LIMITS): { bins: Map<string, number[]>; suppressed: Set<string> } {
  const bins = new Map<string, number[]>();
  const suppressed = new Set<string>();
  const seen = new Set<string>();
  for (const r of readColumns(rows, 'Table 14A', { unit: /^occupation - unit group$/, sex: /^sex$/, range: /^taxable income range/, n: /^individuals no\.$/ })) {
    const m = code(r.unit, 4);
    if (!m || (r.sex !== 'Female' && r.sex !== 'Male')) continue;
    const label = String(r.range).trim();
    if (label === 'All') { suppressed.add(m[1]!); continue; }
    const i = BRACKETS.indexOf(label);
    if (i < 0) throw new Error(`Table 14A: 未知收入档「${label}」（税档可能调整，需改 BRACKETS 与 BRACKET_UPPERS）`);
    const key = `${m[1]} ${r.sex} ${i}`;
    if (seen.has(key)) throw new Error(`Table 14A: 重复行 ${key}`);
    seen.add(key);
    const b = bins.get(m[1]!) ?? [0, 0, 0, 0, 0];
    b[i] = b[i]! + toNumber(r.n, `14A ${key} 人数`);
    bins.set(m[1]!, b);
  }
  for (const g of suppressed) bins.delete(g);
  expectRows([...bins], 'Table 14A', limits.minGroups);
  return { bins, suppressed };
}
