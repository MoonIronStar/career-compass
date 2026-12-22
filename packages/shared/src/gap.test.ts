import { describe, expect, it } from 'vitest';
import { computeGap } from './gap.js';
import { DatasetSchema, RoleSchema } from './schema.js';

// 夹具为测试用占位数据，非真实岗位/技能/出处
const src = [{ kind: 'anzsco-description' as const, ref: '111111', quote: 'x', url: 'https://example.test/x', retrievedAt: '2026-01-01' }];
const ds = DatasetSchema.parse({
  meta: { dataVersion: 't', atoYear: '2023-24', builtAt: '2026-01-01T00:00:00Z' },
  skills: [{ id: 'a', name: 'A' }, { id: 'b', name: 'B' }, { id: 'c', name: 'C' }],
  roles: [
    { id: 'r1', name: 'R1', industry: 'x', anzsco: ['111111'], skills: [] },
    { id: 'r2', name: 'R2', industry: 'x', anzsco: ['222222'], skills: [
      { skillId: 'a', importance: 'plus', sources: src },
      { skillId: 'b', importance: 'core', sources: src },
      { skillId: 'c', importance: 'core', sources: src } ] },
  ],
  salaries: [
    { anzsco: '111111', year: '2023-24', salary: { median: 80000, estimated: false } },
    { anzsco: '222222', year: '2023-24', salary: { median: 100000, estimated: true } },
  ],
});

describe('computeGap', () => {
  it('缺口核心技能排在前，覆盖率按核心技能算', () => {
    const g = computeGap(ds, 'r1', 'r2', ['b'])!;
    expect(g.missing.map((s) => s.skillId)).toEqual(['c', 'a']);
    expect(g.coverage).toBe(0.5);
  });
  it('薪资变化；任一端估算则标估算', () => {
    const g = computeGap(ds, 'r1', 'r2', [])!;
    expect(g.salaryChange.deltaMedian).toBe(20000);
    expect(g.salaryChange.estimated).toBe(true);
  });
  it('未知岗位返回 null', () => {
    expect(computeGap(ds, 'r1', 'nope', [])).toBeNull();
  });
});

describe('schema 规则', () => {
  it('技能没有出处则拒绝', () => {
    expect(RoleSchema.safeParse({ id: 'x', name: 'X', industry: 'y', anzsco: ['123456'], skills: [{ skillId: 'a', importance: 'core', sources: [] }] }).success).toBe(false);
  });
  it('估算薪资不得带区间', () => {
    expect(DatasetSchema.shape.salaries.element.safeParse({ anzsco: '123456', year: 'y', salary: { median: 1, p25: 1, estimated: true } }).success).toBe(false);
  });
});
