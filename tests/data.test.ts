// 数据校验：对真实数据集与来源文件做不变量检查（先 npm run data:build；npm run check 已按顺序执行）
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { parse } from 'yaml';
import { assessRange, computeGap, DatasetSchema, prefillSkills, TVD_LIMIT } from '@cc/shared';

const read = (p: string) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');
const json = (p: string) => JSON.parse(read(p));
const ds = DatasetSchema.parse(json('apps/web/public/data.json'));
const abs = json('data/source/abs-anzsco.json').groups as Record<string, { url: string; tasks: string[]; occupations: Record<string, { name: string; description: string }> }>;
const osca = json('data/source/osca.json') as { correspondence: Record<string, { osca: string; partial: boolean }[]>; occupations: Record<string, { title: string; url: string; tasks: string[] }> };
const mapping = parse(read('data/mapping/anzsco-osca.yaml')) as Record<string, { osca: string | null; match?: string; reason?: string }>;

describe('范围与编码', () => {
  it('24 个岗位，各有一个不重复的 ANZSCO 码', () => {
    expect(ds.roles).toHaveLength(24);
    expect(new Set(ds.roles.map((r) => r.anzsco.join())).size).toBe(24);
    expect(ds.roles.every((r) => r.anzsco.length === 1)).toBe(true);
  });
  it.each(ds.roles.map((r) => [r.anzsco[0]!, r.name]))('%s 在 ABS ANZSCO 2022 表中且名称一致', (code, name) => {
    const occ = abs[code.slice(0, 4)]?.occupations[code];
    expect(occ).toBeDefined();
    expect(name.startsWith(occ!.name)).toBe(true);
  });
  it('薪资快照与岗位一一对应', () => {
    expect(ds.salaries.map((s) => s.anzsco).sort()).toEqual(ds.roles.map((r) => r.anzsco[0]).sort());
  });
});

describe('映射表', () => {
  it('每个岗位都有映射；取用的 OSCA 职业在 ABS 官方对照表中', () => {
    expect(Object.keys(mapping).sort()).toEqual(ds.roles.map((r) => r.anzsco[0]).sort());
    for (const [code, m] of Object.entries(mapping)) {
      if (!m.osca) { expect(m.reason, code).toBeTruthy(); continue; }
      const hit = osca.correspondence[code]!.find((p) => p.osca === m.osca);
      expect(hit, code).toBeDefined();
      expect(m.match === 'partial', code).toBe(hit!.partial);
    }
  });
  it('没有 OSCA 映射的岗位写明「待核实」', () => {
    for (const r of ds.roles) {
      expect(r.pending.every((p) => p.includes('待核实')), r.id).toBe(true);
      expect(!r.osca, r.id).toBe(r.pending.some((p) => p.startsWith('OSCA')));
    }
  });
});

describe('技能与出处', () => {
  const all = ds.roles.flatMap((r) => r.skills.map((s) => ({ r, s })));
  it('每条技能有出处，且引用能在对应官方原文中找到、链接指向该条目', () => {
    for (const { r, s } of all) {
      expect(s.sources.length, `${r.id}/${s.skillId}`).toBeGreaterThan(0);
      for (const src of s.sources) {
        const label = `${r.id}/${s.skillId}/${src.ref}`;
        if (src.kind === 'osca-task') {
          expect(src.ref, label).toBe(r.osca?.id);
          expect(osca.occupations[src.ref]!.tasks, label).toContain(src.quote);
          expect(src.url, label).toBe(osca.occupations[src.ref]!.url);
        } else {
          const unit = abs[r.anzsco[0]!.slice(0, 4)]!;
          expect(src.url, label).toBe(unit.url);
          const text = src.kind === 'anzsco-unit-task' ? unit.tasks.join('\n') : unit.occupations[r.anzsco[0]!]!.description;
          expect(text, label).toContain(src.quote);
        }
      }
    }
  });
  it('核心技能必须有职业级的非可选出处；加分项只能来自单元组任务或原文写明 may 的条目', () => {
    for (const { r, s } of all) {
      const required = s.sources.some((x) => x.kind !== 'anzsco-unit-task' && !/^may\b/i.test(x.quote));
      if (s.importance === 'core') expect(required, `${r.id}/${s.skillId}`).toBe(true);
      else expect(s.sources.every((x) => x.kind === 'anzsco-unit-task' || /^may\b/i.test(x.quote)), `${r.id}/${s.skillId}`).toBe(true);
    }
  });
  it('技能表没有孤立项、没有重名', () => {
    const used = new Set(all.map((x) => x.s.skillId));
    expect(ds.skills.filter((s) => !used.has(s.id))).toEqual([]);
    expect(new Set(ds.skills.map((s) => s.name)).size).toBe(ds.skills.length);
  });
  it('同一单元组内岗位的核心技能不完全相同', () => {
    const byGroup = new Map<string, string[]>();
    for (const r of ds.roles) {
      const key = r.anzsco[0]!.slice(0, 4);
      byGroup.set(key, [...(byGroup.get(key) ?? []), prefillSkills(ds, r.id).sort().join()]);
    }
    for (const [g, sigs] of byGroup) expect(new Set(sigs).size, g).toBe(sigs.length);
  });
});

describe('薪资快照', () => {
  it.each(ds.salaries.map((s) => [s.anzsco, s] as const))('%s：区间结论可由分档人数复算，规则一致', (_c, s) => {
    const f = assessRange(s.fit!.bins, s.fit!.groupMedianTaxableIncome, s.salary.median);
    expect(f.tvd).toBe(s.fit!.tvd);
    expect(f.passed).toBe(s.fit!.passed);
    expect(s.salary.estimated).toBe(!f.passed);
    if (f.passed) {
      expect([s.salary.p25, s.salary.p75]).toEqual([f.p25, f.p75]);
      expect(s.fit!.tvd).toBeLessThanOrEqual(TVD_LIMIT);
    } else expect([s.salary.p25, s.salary.p75]).toEqual([undefined, undefined]);
  });
  it('同一单元组的分档人数一致', () => {
    const seen = new Map<string, string>();
    for (const s of ds.salaries) {
      const g = s.fit!.unitGroup;
      expect(g).toBe(s.anzsco.slice(0, 4));
      expect(seen.get(g) ?? s.fit!.bins.join()).toBe(s.fit!.bins.join());
      seen.set(g, s.fit!.bins.join());
    }
  });
});

describe('任意两个岗位都能算差距', () => {
  it('552 种组合', () => {
    let n = 0;
    for (const a of ds.roles) for (const b of ds.roles) {
      if (a === b) continue;
      const g = computeGap(ds, a.id, b.id, prefillSkills(ds, a.id))!;
      expect(g.missing.length + g.matched.length).toBe(b.skills.length);
      expect(g.coverage).toBeGreaterThanOrEqual(0);
      expect(g.coverage).toBeLessThanOrEqual(1);
      expect(g.salaryChange.deltaMedian).toBe(g.salaryChange.to!.salary.median - g.salaryChange.from!.salary.median);
      n++;
    }
    expect(n).toBe(552);
  });
});
