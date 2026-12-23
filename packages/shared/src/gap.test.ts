import { describe, expect, it } from 'vitest';
import { grade, primaryLink, quality } from './classify.js';
import { closeness, computeGap, coreUseCounts, neighbours, payDelta, prefillSkills, rankTargets } from './gap.js';
import { OccupationSchema, SalarySchema, type Occupation, type SalaryLink, type SalaryStat } from './schema.js';

// 夹具为测试用占位数据，非真实职业/技能
const occ = (id: string, code: string, extra: Partial<Occupation> = {}): Occupation =>
  OccupationSchema.parse({ id, code, en: id, zh: id, level: 1, grade: 'B', quality: 'exact', hash: '00000000', ...extra });
const pay = (median: number, anzsco: string) => ({ pay: { median, anzsco } });
const r1 = occ('r1', '271131', { core: ['a'], plus: ['b'], ...pay(80000, '111111') });
const r2 = occ('r2', '271132', { core: ['b', 'c'], plus: ['a'], ...pay(100000, '222222') });
const r3 = occ('r3', '351131', { plus: ['z'] });
const plain = occ('p', '271231', pay(90000, '333333'));
const far = occ('f', '899999', pay(50000, '444444'));
const nec = occ('n', '271199', { grade: 'D' });
const index = { occupations: [r1, r2, r3, plain, far, nec] };

describe('computeGap', () => {
  it('缺口核心在前，覆盖率按核心技能算', () => {
    expect(computeGap(r2, ['b'])).toEqual({ matched: ['b'], missing: ['c', 'a'], coverage: 0.5 });
  });
  it('目标没有核心技能时覆盖率为 1', () => expect(computeGap(r3, []).coverage).toBe(1));
  it('预填只含核心技能', () => {
    expect(prefillSkills(r1)).toEqual(['a']);
    expect(prefillSkills(undefined)).toEqual([]);
  });
});

describe('薪资差', () => {
  it('两端中位数之差', () => expect(payDelta(r1, r2)).toBe(20000));
  it('缺薪资时为 null', () => expect(payDelta(r1, r3)).toBeNull());
  it('两者同一个 ANZSCO 数字时不给差值', () => expect(payDelta(r1, occ('s', '271133', pay(80000, '111111')))).toBeNull());
});

describe('rankTargets 与 neighbours', () => {
  it('只在技能整理过的职业里排，按核心重合分组，不含现职业', () => {
    expect(rankTargets(index, r1, ['b'], 'near').map((t) => [t.occ.id, t.group, t.coreHave, t.coreTotal])).toEqual([['r2', 'base', 1, 2], ['r3', 'wide', 0, 0]]);
    expect(rankTargets(index, r1, ['a'], 'near')[0]!.group).toBe('near');
  });
  it('按薪资排时，没有薪资的排最后', () => {
    expect(rankTargets(index, r1, [], 'pay').map((t) => [t.occ.id, t.deltaMedian])).toEqual([['r2', 20000], ['r3', null]]);
  });
  it('分类远近', () => expect([closeness(r1, r2), closeness(r1, plain), closeness(r1, far), closeness(r1, r1)]).toEqual([3, 2, 0, 3]));
  it('邻近职业：同次大类，不含自己与无任务的 D 档', () => {
    expect(neighbours(index, r1, 'near').map((x) => x.occ.id)).toEqual(['r2', 'p']);
    expect(neighbours(index, r1, 'pay').map((x) => x.occ.id)).toEqual(['r2', 'p']);
    expect(neighbours(index, far, 'near')).toEqual([]);
  });
  it('核心使用次数只数核心', () => {
    expect([coreUseCounts(index).get('a'), coreUseCounts(index).get('b')]).toEqual([1, 1]);
  });
});

describe('分档规则', () => {
  const stat = { anzsco: '111111', year: 'y', salary: { median: 1, estimated: true } } as SalaryStat;
  const link = (title: string, o: Partial<SalaryLink> = {}): SalaryLink => ({ anzsco: '111111', title, partial: false, sharedWith: 0, stat, ...o });
  it('口径', () => {
    expect(quality([])).toBe('none');
    expect(quality([link('x', { stat: null })])).toBe('none');
    expect(quality([link('x')])).toBe('exact');
    expect(quality([link('x', { sharedWith: 2 })])).toBe('shared');
    expect(quality([link('x', { partial: true })])).toBe('partial');
    expect(quality([link('x'), link('y')])).toBe('partial');
  });
  it('分档', () => {
    expect([grade('exact', true, true), grade('exact', true, false), grade('shared', true, true), grade('none', true, false), grade('exact', false, false)]).toEqual(['A', 'B', 'C', 'C', 'D']);
  });
  it('列表薪资只挑一个来源，从不合并', () => {
    const a = link('Other'), b = link('Data Analyst', { anzsco: '222222' });
    expect(primaryLink('data analyst', [a, b])).toBe(b);
    expect(primaryLink('Nobody', [a, b])).toBeUndefined();
    expect(primaryLink('Nobody', [a])).toBe(a);
    expect(primaryLink('Nobody', [a, b], '222222')).toBe(b);
    expect(primaryLink('Data Analyst', [a, { ...b, stat: null }])).toBeUndefined();
  });
});

describe('schema 规则', () => {
  it('估算薪资不得带区间', () => expect(SalarySchema.safeParse({ median: 1, p25: 1, estimated: true }).success).toBe(false));
});
