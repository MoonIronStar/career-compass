// 数据校验：对真实发布数据与来源做不变量检查（先 npm run data:build；npm run check 已按顺序执行）
import { readFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { describe, expect, it } from 'vitest';
import { assessRange, computeGap, DetailSchema, IndexSchema, prefillSkills, TVD_LIMIT, type Detail } from '@cc/shared';
import { isTagged } from '@cc/shared/gap';

const read = (p: string) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');
const json = (p: string) => JSON.parse(read(p));
const index = IndexSchema.parse(json('apps/web/public/data/index.json'));
const details = new Map<string, Detail>(index.occupations.map((o) => [o.id, DetailSchema.parse(json(`apps/web/public/data/occ/${o.id}.${o.hash}.json`))]));
const osca = json('data/source/osca.json') as { occupations: Record<string, { title: string; tasks: string[] }> };
const salary = json('data/salaries.json') as { atoCodes: number; salaries: { anzsco: string; individuals: number; salary: { median: number; p25?: number; p75?: number; estimated: boolean }; fit?: { unitGroup: string; bins: number[]; groupMedianTaxableIncome: number; tvd: number; passed: boolean } }[]; excluded: { anzsco: string; reason: string }[] };
const byId = new Map(index.occupations.map((o) => [o.id, o]));

describe('全量对账', () => {
  it('每个 OSCA 职业恰好发布一次，名称与任务一字不差', () => {
    expect(index.occupations.map((o) => o.code).sort()).toEqual(Object.keys(osca.occupations).sort());
    for (const o of index.occupations) {
      expect(o.en, o.code).toBe(osca.occupations[o.code]!.title);
      expect(details.get(o.id)!.tasks, o.code).toEqual(osca.occupations[o.code]!.tasks);
    }
  });
  it('ATO 每个职业码不是记录就是带原因排除', () => {
    expect(salary.salaries.length + salary.excluded.length).toBe(salary.atoCodes);
    expect(salary.excluded.every((e) => e.reason)).toBe(true);
    expect(salary.salaries.every((s) => s.individuals >= 100)).toBe(true);
  });
  it('样本不足的来源在页面上没有数字', () => {
    const small = new Set(salary.excluded.filter((e) => e.reason === 'small-sample').map((e) => e.anzsco));
    for (const d of details.values()) for (const l of d.links) if (small.has(l.anzsco)) expect(l.stat, d.id).toBeNull();
  });
  it('旧链接全部能到达', () => {
    for (const id of json('data/curated/legacy-ids.json') as string[]) expect(byId.has(index.aliases[id] ?? id), id).toBe(true);
  });
  it('体积预算', () => {
    expect(gzipSync(read('apps/web/public/data/index.json')).length).toBeLessThanOrEqual(150_000);
    for (const o of index.occupations) expect(gzipSync(JSON.stringify(details.get(o.id))).length, o.id).toBeLessThanOrEqual(20_000);
  });
});

describe('技能与出处', () => {
  const all = [...details.values()].flatMap((d) => d.skills.map((s) => ({ d, s })));
  it('核心技能必须有职业级的非可选出处；加分项只能来自单元组任务或原文写明 may 的条目', () => {
    for (const { d, s } of all) {
      const required = s.sources.some((x) => x.kind !== 'anzsco-unit-task' && !/^may\b/i.test(x.quote));
      if (s.importance === 'core') expect(required, `${d.id}/${s.skillId}`).toBe(true);
      else expect(s.sources.every((x) => x.kind === 'anzsco-unit-task' || /^may\b/i.test(x.quote)), `${d.id}/${s.skillId}`).toBe(true);
    }
  });
  it('技能表没有孤立项、没有重名', () => {
    const used = new Set(all.map((x) => x.s.skillId));
    expect(index.skills.filter((s) => !used.has(s.id))).toEqual([]);
    expect(new Set(index.skills.map((s) => s.name)).size).toBe(index.skills.length);
  });
});

describe('薪资快照', () => {
  it('区间结论可由分档人数复算，规则一致；同一单元组分档相同', () => {
    const seen = new Map<string, string>();
    for (const s of salary.salaries) {
      if (!s.fit) { expect(s.salary.estimated, s.anzsco).toBe(true); expect(s.salary.p25).toBeUndefined(); continue; }
      const f = assessRange(s.fit.bins, s.fit.groupMedianTaxableIncome, s.salary.median);
      expect(f.tvd, s.anzsco).toBe(s.fit.tvd);
      expect(s.salary.estimated, s.anzsco).toBe(!f.passed);
      if (f.passed) { expect([s.salary.p25, s.salary.p75]).toEqual([f.p25, f.p75]); expect(s.fit.tvd).toBeLessThanOrEqual(TVD_LIMIT); }
      expect(s.fit.unitGroup).toBe(s.anzsco.slice(0, 4));
      expect(seen.get(s.fit.unitGroup) ?? s.fit.bins.join(), s.anzsco).toBe(s.fit.bins.join());
      seen.set(s.fit.unitGroup, s.fit.bins.join());
    }
  });
});

describe('有技能数据的职业两两都能算差距', () => {
  const tagged = index.occupations.filter(isTagged);
  it(`${tagged.length} 个职业的全部组合`, () => {
    expect(tagged.length).toBeGreaterThanOrEqual(21);
    for (const a of tagged) for (const b of tagged) {
      if (a === b) continue;
      const g = computeGap(b, prefillSkills(a));
      expect(g.missing.length + g.matched.length).toBe(details.get(b.id)!.skills.length);
      expect(g.coverage).toBeGreaterThanOrEqual(0);
      expect(g.coverage).toBeLessThanOrEqual(1);
    }
  });
});
