// 漂移闸门：新快照与已入库的上一版比较。超阈值要在 data/curated/drift-waivers.yaml 写理由才放行。
import type { SalaryStat } from '@cc/shared';

export const DRIFT = { codeSet: 0.02, median: 0.15, minIndividuals: 1000, rangeFlips: 0.05 } as const;
export type Waiver = { key: string; year: string; reason: string };

export function driftIssues(before: SalaryStat[], after: SalaryStat[], waivers: Waiver[] = []): string[] {
  if (!before.length) return [];
  const old = new Map(before.map((s) => [s.anzsco, s]));
  const now = new Map(after.map((s) => [s.anzsco, s]));
  const issues: { key: string; text: string }[] = [];
  const changed = [...old.keys()].filter((c) => !now.has(c)).length + [...now.keys()].filter((c) => !old.has(c)).length;
  if (changed / before.length > DRIFT.codeSet) issues.push({ key: 'code-set', text: `职业码增减 ${changed} 个` });
  let flips = 0;
  for (const s of after) {
    const o = old.get(s.anzsco);
    if (!o) continue;
    if (o.salary.estimated !== s.salary.estimated) flips++;
    const d = s.salary.median / o.salary.median - 1;
    if ((s.individuals ?? 0) >= DRIFT.minIndividuals && Math.abs(d) > DRIFT.median)
      issues.push({ key: `median:${s.anzsco}`, text: `${s.anzsco} 中位数变化 ${(d * 100).toFixed(1)}%` });
  }
  if (flips / before.length > DRIFT.rangeFlips) issues.push({ key: 'range-flips', text: `区间显示状态翻转 ${flips} 个` });
  const year = after[0]?.year;
  return issues.filter((i) => !waivers.some((w) => w.key === i.key && w.year === year && w.reason.trim())).map((i) => `${i.text}（放行键 ${i.key}）`);
}
