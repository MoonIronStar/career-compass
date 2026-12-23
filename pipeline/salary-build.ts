// ATO 解析结果 → 薪资记录与逐条「不取用」原因（纯函数）。
import { assessRange, MIN_INDIVIDUALS, type SalaryStat } from '@cc/shared';
import type { Occupation } from './parse/ato.js';

export type Excluded = { anzsco: string; title: string; n: number; reason: 'small-sample' | 'not-in-correspondence' | 'no-median' };
export type NoRange = 'suppressed' | 'no-bins' | 'no-group-median';

export function buildSalaries(input: {
  year: string; source: string;
  occupations: Map<string, Occupation>; medians: Map<string, number>; bins: Map<string, number[]>; suppressed: Set<string>;
  /** 官方对照表里出现过的 ANZSCO 码 */
  known: Set<string>;
}): { atoCodes: number; noRange: Record<string, NoRange>; excluded: Excluded[]; salaries: SalaryStat[] } {
  const salaries: SalaryStat[] = [];
  const excluded: Excluded[] = [];
  const noRange: Record<string, NoRange> = {};
  for (const [code, o] of [...input.occupations].sort(([a], [b]) => a.localeCompare(b))) {
    const drop = (reason: Excluded['reason']) => excluded.push({ anzsco: code, title: o.title, n: o.n, reason });
    if (!input.known.has(code)) { drop('not-in-correspondence'); continue; }
    if (o.n < MIN_INDIVIDUALS) { drop('small-sample'); continue; }
    if (o.median <= 0 || o.mean <= 0) { drop('no-median'); continue; }
    const g = code.slice(0, 4);
    const bins = input.bins.get(g), groupMedian = input.medians.get(g);
    const base = { anzsco: code, year: input.year, atoTitle: o.title, individuals: o.n, source: input.source };
    const money = { median: o.median, mean: o.mean };
    if (!bins || !groupMedian || bins.every((b) => b === 0)) {
      noRange[g] = input.suppressed.has(g) ? 'suppressed' : !groupMedian ? 'no-group-median' : 'no-bins';
      salaries.push({ ...base, salary: { ...money, estimated: true } });
      continue;
    }
    const f = assessRange(bins, groupMedian, o.median);
    salaries.push({
      ...base,
      salary: { ...money, estimated: !f.passed, ...(f.passed ? { p25: f.p25, p75: f.p75 } : {}) },
      fit: { unitGroup: g, unitGroupTitle: o.unitTitle, bins, groupMedianTaxableIncome: groupMedian, tvd: f.tvd, fittedMedian: f.fittedMedian, passed: f.passed, ...(f.reason ? { reason: f.reason } : {}) },
    });
  }
  return { atoCodes: input.occupations.size, noRange: Object.fromEntries(Object.entries(noRange).sort()), excluded, salaries };
}
