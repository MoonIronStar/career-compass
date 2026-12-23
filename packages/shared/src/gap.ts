import type { Index, Occupation } from './schema.js';

/** 技能整理过的职业才能算差距 */
export const isTagged = (o: Occupation) => Boolean(o.core || o.plus);
const skillsOf = (o: Occupation) => [...(o.core ?? []), ...(o.plus ?? [])];

export type GapResult = {
  /** 核心在前 */
  missing: string[];
  matched: string[];
  /** 目标核心技能覆盖率；无核心技能时为 1 */
  coverage: number;
};

export function computeGap(to: Occupation, haveSkillIds: Iterable<string>): GapResult {
  const have = new Set(haveSkillIds);
  const all = skillsOf(to);
  const core = to.core ?? [];
  return {
    matched: all.filter((s) => have.has(s)),
    missing: all.filter((s) => !have.has(s)),
    coverage: core.length === 0 ? 1 : core.filter((s) => have.has(s)).length / core.length,
  };
}

/** 按现岗位预填：只取核心（职业级）技能，不含同组共有的「加分」项 */
export const prefillSkills = (o: Occupation | undefined): string[] => [...(o?.core ?? [])];

/** 中位数差；任一方没有薪资，或两者用的是同一个 ANZSCO 数字（比不出东西）时为 null */
export function payDelta(from: Occupation, to: Occupation): number | null {
  if (!from.pay || !to.pay || from.pay.anzsco === to.pay.anzsco) return null;
  return to.pay.median - from.pay.median;
}

/** 每项技能被多少个职业列为核心；用于缺口排序（通用程度，不代表难度或学习顺序） */
export function coreUseCounts(index: Pick<Index, 'occupations'>): Map<string, number> {
  const out = new Map<string, number>();
  for (const o of index.occupations) for (const s of o.core ?? []) out.set(s, (out.get(s) ?? 0) + 1);
  return out;
}

/** 分类上有多近：同单元组 3、同小类 2、同次大类 1、否则 0 */
export function closeness(a: Occupation, b: Occupation): number {
  return a.code.slice(0, 4) === b.code.slice(0, 4) ? 3 : a.code.slice(0, 3) === b.code.slice(0, 3) ? 2 : a.code.slice(0, 2) === b.code.slice(0, 2) ? 1 : 0;
}

export type Target = {
  occ: Occupation;
  coreTotal: number;
  coreHave: number;
  /** base：核心技能有重合；near：只有加分重合或同一 OSCA 小类；wide：都没有 */
  group: 'base' | 'near' | 'wide';
  deltaMedian: number | null;
};

const byDelta = (a: { deltaMedian: number | null }, b: { deltaMedian: number | null }) => (b.deltaMedian ?? -Infinity) - (a.deltaMedian ?? -Infinity) || 0;

/** 在技能整理过的职业里按技能重合排序 */
export function rankTargets(index: Pick<Index, 'occupations'>, from: Occupation, haveSkillIds: Iterable<string>, sort: 'near' | 'pay'): Target[] {
  const have = new Set(haveSkillIds);
  return index.occupations.filter((o) => o.id !== from.id && isTagged(o)).map((occ) => {
    const gap = computeGap(occ, have);
    const coreHave = (occ.core ?? []).filter((s) => have.has(s)).length;
    const sameMinor = closeness(from, occ) >= 2;
    const group: Target['group'] = coreHave ? 'base' : gap.matched.length || sameMinor ? 'near' : 'wide';
    return { t: { occ, coreTotal: occ.core?.length ?? 0, coreHave, group, deltaMedian: payDelta(from, occ) } satisfies Target, any: gap.matched.length, sameMinor };
  }).sort((a, b) => (sort === 'pay' ? 0 : b.t.coreHave - a.t.coreHave || b.any - a.any || Number(b.sameMinor) - Number(a.sameMinor)) || byDelta(a.t, b.t)).map((x) => x.t);
}

/** 没有技能数据时的去处：同一次大类里的职业（官方没有任务原文的 D 档不作目标） */
export function neighbours(index: Pick<Index, 'occupations'>, from: Occupation, sort: 'near' | 'pay'): { occ: Occupation; deltaMedian: number | null }[] {
  return index.occupations.filter((o) => o.id !== from.id && o.grade !== 'D' && closeness(from, o) > 0)
    .map((occ) => ({ occ, deltaMedian: payDelta(from, occ) }))
    .sort((a, b) => (sort === 'near' ? closeness(from, b.occ) - closeness(from, a.occ) : 0) || byDelta(a, b));
}
