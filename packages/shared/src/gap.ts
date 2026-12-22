import type { Dataset, SalaryStat } from './schema.js';

export type GapResult = {
  missing: Dataset['roles'][number]['skills'];
  matched: Dataset['roles'][number]['skills'];
  /** 目标岗位核心技能覆盖率；无核心技能时为 1 */
  coverage: number;
  salaryChange: { from: SalaryStat | null; to: SalaryStat | null; deltaMedian: number | null };
};

/** 一个岗位对应一个 ANZSCO 码，取其薪资快照 */
export function roleSalary(ds: Dataset, roleId: string): SalaryStat | null {
  const code = ds.roles.find((r) => r.id === roleId)?.anzsco[0];
  return ds.salaries.find((s) => s.anzsco === code) ?? null;
}

/** 按现岗位预填：只取核心（职业级）技能，不含同组共有的「加分」项 */
export function prefillSkills(ds: Dataset, roleId: string): string[] {
  return ds.roles.find((r) => r.id === roleId)?.skills.filter((s) => s.importance === 'core').map((s) => s.skillId) ?? [];
}

export function computeGap(ds: Dataset, fromRoleId: string, toRoleId: string, haveSkillIds: Iterable<string>): GapResult | null {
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
    salaryChange: { from, to: toSal, deltaMedian: from && toSal ? toSal.salary.median - from.salary.median : null },
  };
}
