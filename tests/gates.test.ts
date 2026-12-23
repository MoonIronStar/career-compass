// 闸门自测：向真实数据里逐项注入错误，确认对应闸门会红；并确认组装结果确定。
import { describe, expect, it } from 'vitest';
import { assemble, compose } from '../pipeline/assemble.js';
import { runGates, staleWarnings, type GateInput } from '../pipeline/validate/gates.js';

const good = assemble();
const inject = (mutate: (input: GateInput) => void): string => {
  const input = structuredClone(good);
  mutate(input);
  return runGates(input).join('\n');
};
const detail = (i: GateInput, id = 'data-analyst') => i.details.find((d) => d.id === id)!;
const row = (i: GateInput, id = 'data-analyst') => i.index.occupations.find((o) => o.id === id)!;
const source = (i: GateInput, kind: string) => {
  for (const d of i.details) for (const s of d.skills) for (const src of s.sources) if (src.kind === kind) return src;
  throw new Error(kind);
};

describe('闸门', () => {
  it('入库数据全部通过', () => expect(runGates(good)).toEqual([]));
  it('同样输入组装出同样的字节', () => {
    const again = compose(structuredClone(good.parts));
    expect(JSON.stringify([again.index, again.details])).toBe(JSON.stringify([good.index, good.details]));
  });

  const cases: [string, RegExp, (i: GateInput) => void][] = [
    ['结构错误', /结构 /, (i) => { row(i).level = 9; }],
    ['引用被改一个字', /与任务原文不一致/, (i) => { source(i, 'osca-task').quote += '.'; }],
    ['任务原文被改', /与原文不一致/, (i) => { detail(i).tasks = ['rewritten']; }],
    ['ANZSCO 引用编造', /原文中找不到/, (i) => { source(i, 'anzsco-description').quote = 'Invented text'; }],
    ['链接指错', /链接不指向/, (i) => { source(i, 'osca-task').url = 'https://example.com/'; }],
    ['重复职业', /重复的职业 id/, (i) => { i.index.occupations.push(structuredClone(row(i))); }],
    ['技能不存在', /不存在的技能/, (i) => { detail(i).skills[0]!.skillId = 'nope'; }],
    ['孤立技能', /没有任何职业使用/, (i) => { i.index.skills.push({ id: 'orphan', name: '孤立' }); }],
    ['缺中文名', /\.zh/, (i) => { i.index.occupations[0]!.zh = ''; }],
    ['分类缺中文名', /分类 27 缺少中文名/, (i) => { delete i.index.groups['27']!.zh; }],
    ['少发布一个职业', /对账：来源/, (i) => { i.index.occupations.pop(); }],
    ['跳转指向不存在的职业', /指向不存在/, (i) => { i.parts.aliases['analyst-programmer'] = 'nope'; }],
    ['删掉跳转使旧链接失效', /旧链接失效：network-analyst/, (i) => { delete i.parts.aliases['network-analyst']; }],
    ['ATO 职业码无声消失', /不相等/, (i) => { i.parts.salary.excluded.pop(); }],
    ['小样本薪资', /样本 99 < 100/, (i) => { i.parts.salary.salaries[0]!.individuals = 99; }],
    ['区间数字被手改', /无法由分档人数复算/, (i) => { i.parts.salary.salaries.find((s) => !s.salary.estimated)!.salary.p25! -= 1000; }],
    ['没有分档却不标估算', /没有分档记录/, (i) => { const s = i.parts.salary.salaries.find((x) => !x.fit)!; s.salary.estimated = false; }],
    ['口径被改写', /薪资口径应为/, (i) => { row(i, 'ict-business-analyst').quality = 'exact'; }],
    ['分档被抬高', /分档不对/, (i) => { row(i, 'software-engineer').grade = 'A'; }],
    ['列表薪资被手改', /列表薪资与来源不一致/, (i) => { row(i).pay!.median += 1; }],
    ['详情与索引指纹不符', /指纹不符/, (i) => { row(i).hash = 'deadbeef'; }],
    ['指定了不存在的薪资来源', /指定的薪资来源无效/, (i) => { i.parts.primary['272131'] = '999999'; }],
    ['单个详情超预算', /体积/, (i) => { detail(i).lead = Array.from({ length: 20000 }, (_, n) => n.toString(36)).join(' '); }],
    ['页面丢了署名', /页面缺少署名/, (i) => { i.index.meta.attributions.pop(); }],
    ['登记的网址改了没重下', /网址已改/, (i) => { i.registry.sources['ato-table15']!.url += '?x'; }],
    ['清单缺来源', /清单缺少来源/, (i) => { delete i.manifest['ato-table14']; }],
    ['冻结快照被改', /冻结来源/, (i) => { i.frozen['abs-anzsco'] += ' '; }],
  ];
  it.each(cases)('%s', (_, expected, mutate) => expect(inject(mutate)).toMatch(expected));

  it('过期只告警', () => {
    expect(staleWarnings(good.registry, good.manifest, new Date('2026-12-24'))).toEqual([]);
    expect(staleWarnings(good.registry, good.manifest, new Date('2031-01-01'))).toHaveLength(4);
  });
});
