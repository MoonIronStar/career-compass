import type { Dataset, Salary } from './schema.js';

export type GapResult = {
  missing: Dataset['roles'][number]['skills'];
  matched: Dataset['roles'][number]['skills'];
  /** 目标岗位核心技能覆盖率；无核心技能时为 1 */
  coverage: number;
  salaryChange: { from: Salary | null; to: Salary | null; deltaMedian: number | null; estimated: boolean };
};

export function roleSalary(ds: Dataset, roleId: string): Salary | null {
  const role = ds.roles.find((r) => r.id === roleId);
  if (!role) return null;
  const stats = role.anzsco.map((c) => ds.salaries.find((s) => s.anzsco === c)).filter((s) => !!s);
  if (stats.length === 0) return null;
  // 多个 ANZSCO 码时取中位数的均值，任一为估算则整体为估算
  const median = Math.round(stats.reduce((a, s) => a + s!.salary.median, 0) / stats.length);
  const estimated = stats.length > 1 || stats.some((s) => s!.salary.estimated);
  return stats.length === 1 && !estimated ? stats[0]!.salary : { median, estimated };
}

export function computeGap(ds: Dataset, fromRoleId: string, toRoleId: string, haveSkillIds: string[]): GapResult | null {
  const to = ds.roles.find((r) => r.id === toRoleId);
  if (!to || !ds.roles.some((r) => r.id === fromRoleId)) return null;
  const have = new Set(haveSkillIds);
  const matched = to.skills.filter((s) => have.has(s.skillId));
  const missing = to.skills.filter((s) => !have.has(s.skillId)).sort((a, b) => (a.importance === b.importance ? 0 : a.importance === 'core' ? -1 : 1));
  const core = to.skills.filter((s) => s.importance === 'core');
  const coverage = core.length === 0 ? 1 : core.filter((s) => have.has(s.skillId)).length / core.length;
  const from = roleSalary(ds, fromRoleId);
  const toSal = roleSalary(ds, toRoleId);
  return {
    missing, matched, coverage,
    salaryChange: {
      from, to: toSal,
      deltaMedian: from && toSal ? toSal.median - from.median : null,
      estimated: !!(from?.estimated || toSal?.estimated),
    },
  };
}
