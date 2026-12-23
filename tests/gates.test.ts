// 闸门自测：向真实数据里逐项注入错误，确认对应闸门会红；并确认组装结果确定。
import { describe, expect, it } from 'vitest';
import type { Dataset } from '@cc/shared';
import { assemble } from '../pipeline/assemble.js';
import { runGates, staleWarnings, type GateInput } from '../pipeline/validate/gates.js';

const good = assemble();
const inject = (mutate: (ds: Dataset, input: GateInput) => void): string => {
  const input = structuredClone(good);
  mutate(input.dataset as Dataset, input);
  return runGates(input).join('\n');
};
const firstSource = (ds: Dataset, kind: string) => {
  for (const r of ds.roles) for (const s of r.skills) for (const src of s.sources) if (src.kind === kind) return src;
  throw new Error(kind);
};

describe('闸门', () => {
  it('入库数据全部通过', () => expect(runGates(good)).toEqual([]));
  it('同样输入组装出同样的字节', () => expect(JSON.stringify(assemble().dataset)).toBe(JSON.stringify(good.dataset)));

  const cases: [string, RegExp, (ds: Dataset, i: GateInput) => void][] = [
    ['结构错误', /结构 /, (ds) => { ds.salaries[0]!.salary.median = -1; }],
    ['引用被改一个字', /与任务原文不一致/, (ds) => { firstSource(ds, 'osca-task').quote += '.'; }],
    ['引用只截半句', /与任务原文不一致/, (ds) => { const s = firstSource(ds, 'osca-task'); s.quote = s.quote.slice(0, 20); }],
    ['ANZSCO 引用编造', /原文中找不到/, (ds) => { firstSource(ds, 'anzsco-description').quote = 'Invented text'; }],
    ['链接指错', /链接不指向/, (ds) => { firstSource(ds, 'osca-task').url = 'https://example.com/'; }],
    ['重复岗位', /重复的岗位/, (ds) => { ds.roles.push(structuredClone(ds.roles[0]!)); }],
    ['技能不存在', /不存在的技能/, (ds) => { ds.roles[0]!.skills[0]!.skillId = 'nope'; }],
    ['孤立技能', /没有任何岗位使用/, (ds) => { ds.skills.push({ id: 'orphan', name: '孤立' }); }],
    ['少一条薪资', /薪资与映射表/, (ds) => { ds.salaries.pop(); }],
    ['删掉岗位使旧链接失效', /旧链接失效/, (ds) => { ds.roles.pop(); }],
    ['小样本薪资', /样本 99 < 100/, (ds) => { ds.salaries[0]!.individuals = 99; }],
    ['区间数字被手改', /无法由分档人数复算/, (ds) => { ds.salaries.find((s) => !s.salary.estimated)!.salary.p25! -= 1000; }],
    ['页面丢了署名', /页面缺少署名/, (ds) => { ds.meta.attributions.pop(); }],
    ['登记的网址改了没重下', /网址已改/, (_, i) => { i.registry.sources['ato-table15']!.url += '?x'; }],
    ['清单缺来源', /清单缺少来源/, (_, i) => { delete i.manifest['ato-table14']; }],
    ['冻结快照被改', /指纹不符/, (_, i) => { i.frozen['abs-anzsco'] += ' '; }],
  ];
  it.each(cases)('%s', (_, expected, mutate) => expect(inject(mutate)).toMatch(expected));

  it('过期只告警', () => {
    expect(staleWarnings(good.registry, good.manifest, new Date('2026-12-24'))).toEqual([]);
    expect(staleWarnings(good.registry, good.manifest, new Date('2031-01-01'))).toHaveLength(4);
  });
});
