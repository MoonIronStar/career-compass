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

/** 有多少个岗位把这项技能列为核心；用于缺口排序（通用程度，不代表难度或学习顺序） */
export function coreUseCount(ds: Dataset, skillId: string): number {
  return ds.roles.filter((r) => r.skills.some((s) => s.skillId === skillId && s.importance === 'core')).length;
}

export type Target = {
  role: Dataset['roles'][number];
  coreTotal: number;
  coreHave: number;
  /** base：核心技能有重合；near：只有加分重合或同一 ANZSCO 小类（前三位）；wide：都没有 */
  group: 'base' | 'near' | 'wide';
  salary: SalaryStat | null;
  deltaMedian: number | null;
};

export function rankTargets(ds: Dataset, fromRoleId: string, haveSkillIds: Iterable<string>, sort: 'near' | 'pay'): Target[] {
  const from = ds.roles.find((r) => r.id === fromRoleId);
  if (!from) return [];
  const have = new Set(haveSkillIds);
  const list = ds.roles.filter((r) => r.id !== fromRoleId).map((role) => {
    const gap = computeGap(ds, fromRoleId, role.id, have)!;
    const coreTotal = role.skills.filter((s) => s.importance === 'core').length;
    const coreHave = gap.matched.filter((s) => s.importance === 'core').length;
    const sameMinor = role.anzsco[0]!.slice(0, 3) === from.anzsco[0]!.slice(0, 3);
    const group: Target['group'] = coreHave ? 'base' : gap.matched.length || sameMinor ? 'near' : 'wide';
    const t: Target = { role, coreTotal, coreHave, group, salary: gap.salaryChange.to, deltaMedian: gap.salaryChange.deltaMedian };
    return { t, any: gap.matched.length, sameMinor };
  });
  const delta = (x: (typeof list)[number]) => x.t.deltaMedian ?? -Infinity;
  return list
    .sort((a, b) => (sort === 'pay' ? 0 : b.t.coreHave - a.t.coreHave || b.any - a.any || Number(b.sameMinor) - Number(a.sameMinor)) || delta(b) - delta(a))
    .map((x) => x.t);
}
