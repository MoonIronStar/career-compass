import { describe, expect, it } from 'vitest';
import { computeGap, coreUseCount, prefillSkills, rankTargets, roleSalary } from './gap.js';
import { DatasetSchema, RoleSchema } from './schema.js';

// 夹具为测试用占位数据，非真实岗位/技能/出处
const src = [{ kind: 'anzsco-description' as const, ref: '111111', quote: 'x', url: 'https://example.test/x', retrievedAt: '2026-01-01' }];
const stat = (anzsco: string, median: number, extra: object = { estimated: false }) => ({ anzsco, year: '2023-24', salary: { median, ...extra } });
const ds = DatasetSchema.parse({
  meta: { dataVersion: 't', atoYear: '2023-24', builtAt: '2026-01-01T00:00:00Z', salaryRetrievedAt: '2026-01-01', skillsRetrievedAt: '2026-01-01', attributions: [] },
  skills: [{ id: 'a', name: 'A' }, { id: 'b', name: 'B' }, { id: 'c', name: 'C' }],
  roles: [
    { id: 'r1', name: 'R1', industry: 'x', anzsco: ['111111'], skills: [{ skillId: 'a', importance: 'core', sources: src }, { skillId: 'b', importance: 'plus', sources: src }] },
    { id: 'r2', name: 'R2', industry: 'x', anzsco: ['222222'], skills: [
      { skillId: 'a', importance: 'plus', sources: src },
      { skillId: 'b', importance: 'core', sources: src },
      { skillId: 'c', importance: 'core', sources: src } ] },
    { id: 'r3', name: 'R3', industry: 'x', anzsco: ['333333'], skills: [] },
  ],
  salaries: [stat('111111', 80000), stat('222222', 100000, { estimated: true })],
});

describe('computeGap', () => {
  it('缺口核心技能排在前，覆盖率按核心技能算', () => {
    const g = computeGap(ds, 'r1', 'r2', ['b'])!;
    expect(g.missing.map((s) => s.skillId)).toEqual(['c', 'a']);
    expect(g.matched.map((s) => s.skillId)).toEqual(['b']);
    expect(g.coverage).toBe(0.5);
  });
  it('薪资变化取两端中位数之差', () => expect(computeGap(ds, 'r1', 'r2', [])!.salaryChange.deltaMedian).toBe(20000));
  it('缺薪资时变化为 null', () => expect(computeGap(ds, 'r1', 'r3', [])!.salaryChange.deltaMedian).toBeNull());
  it('目标没有核心技能时覆盖率为 1', () => expect(computeGap(ds, 'r1', 'r3', [])!.coverage).toBe(1));
  it('未知岗位返回 null', () => {
    expect(computeGap(ds, 'r1', 'nope', [])).toBeNull();
    expect(computeGap(ds, 'nope', 'r2', [])).toBeNull();
  });
  it('预填只含核心技能', () => expect(prefillSkills(ds, 'r1')).toEqual(['a']));
  it('roleSalary', () => expect([roleSalary(ds, 'r1')?.salary.median, roleSalary(ds, 'r3')]).toEqual([80000, null]));
});

describe('schema 规则', () => {
  it('技能没有出处则拒绝', () => {
    expect(RoleSchema.safeParse({ id: 'x', name: 'X', industry: 'y', anzsco: ['123456'], skills: [{ skillId: 'a', importance: 'core', sources: [] }] }).success).toBe(false);
  });
  it('估算薪资不得带区间', () => {
    expect(DatasetSchema.shape.salaries.element.safeParse(stat('123456', 1, { p25: 1, estimated: true })).success).toBe(false);
  });
});

describe('rankTargets', () => {
  it('按核心重合分组，不含现岗位', () => {
    expect(rankTargets(ds, 'r1', ['b'], 'near').map((t) => [t.role.id, t.group, t.coreHave, t.coreTotal])).toEqual([['r2', 'base', 1, 2], ['r3', 'wide', 0, 0]]);
    expect(rankTargets(ds, 'r1', ['a'], 'near')[0]!.group).toBe('near');
    expect(rankTargets(ds, 'nope', [], 'near')).toEqual([]);
  });
  it('按薪资排时，没有薪资的排最后', () => {
    expect(rankTargets(ds, 'r1', [], 'pay').map((t) => [t.role.id, t.deltaMedian])).toEqual([['r2', 20000], ['r3', null]]);
  });
  it('核心使用次数只数核心', () => {
    expect([coreUseCount(ds, 'a'), coreUseCount(ds, 'b')]).toEqual([1, 1]);
  });
});
