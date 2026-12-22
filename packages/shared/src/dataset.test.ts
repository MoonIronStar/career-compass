import { existsSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { computeGap } from './gap.js';
import { DatasetSchema } from './schema.js';

// 需先 `npm run data:build`（npm run check 已按顺序执行）；真实数据集不变量
const file = new URL('../../../dist/data.json', import.meta.url);
describe.skipIf(!existsSync(file))('真实数据集', () => {
  const ds = DatasetSchema.parse(JSON.parse(readFileSync(file, 'utf8')));
  it('每个岗位至少有 1 个核心技能、且都有出处与薪资', () => {
    for (const r of ds.roles) {
      expect(r.skills.some((s) => s.importance === 'core'), r.id).toBe(true);
      expect(r.skills.every((s) => s.sources.length > 0), r.id).toBe(true);
      expect(ds.salaries.some((s) => s.anzsco === r.anzsco[0]), r.id).toBe(true);
    }
  });
  it('同一单元组内岗位的核心技能不完全相同（能区分岗位）', () => {
    const byGroup = new Map<string, string[]>();
    for (const r of ds.roles) {
      const key = r.anzsco[0]!.slice(0, 4);
      const sig = r.skills.filter((s) => s.importance === 'core').map((s) => s.skillId).sort().join(',');
      byGroup.set(key, [...(byGroup.get(key) ?? []), sig]);
    }
    for (const [g, sigs] of byGroup) expect(new Set(sigs).size, g).toBe(sigs.length);
  });
  it('数据分析师 → 数据科学家：给出缺口与薪资变化', () => {
    const g = computeGap(ds, 'data-analyst', 'data-scientist', ds.roles.find((r) => r.id === 'data-analyst')!.skills.filter((s) => s.importance === 'core').map((s) => s.skillId))!;
    expect(g.missing.some((s) => s.skillId === 'machine-learning')).toBe(true);
    expect(g.salaryChange.deltaMedian).toBeGreaterThan(0);
  });
});
