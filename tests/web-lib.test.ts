import { readFileSync } from 'node:fs';
import { describe, expect, it, vi } from 'vitest';
import { DatasetSchema } from '@cc/shared';
import { filterRoles, fmt, fmtDelta, parseConfig, parseRoute, parseSaved, roleNames, track } from '../apps/web/src/lib.js';

const ds = DatasetSchema.parse(JSON.parse(readFileSync(new URL('../apps/web/public/data.json', import.meta.url), 'utf8')));

describe('路由', () => {
  it.each([
    ['', { view: 'home' }], ['#/', { view: 'home' }], ['#/about', { view: 'about' }], ['#/start', { view: 'home' }], ['#/salaries', { view: 'salaries' }],
    ['#/role/x', { view: 'role', id: 'x' }], ['#/from/x', { view: 'from', from: 'x' }], ['#/skills/x', { view: 'from', from: 'x' }], ['#/gap/a/b', { view: 'gap', from: 'a', to: 'b' }],
    ['#/gap/a', { view: 'notfound' }], ['#/role', { view: 'notfound' }], ['#/x', { view: 'notfound' }], ['#/gap/a/b/c', { view: 'notfound' }],
  ])('%s', (hash, expected) => expect(parseRoute(hash)).toEqual(expected));
});

describe('筛选与排序', () => {
  const f = { q: '', industry: '', sort: 'name' as const };
  it('按名称、类别、职业码搜索', () => {
    expect(filterRoles(ds, f)).toHaveLength(24);
    expect(filterRoles(ds, { ...f, q: ' CYBER ' })).toHaveLength(3);
    expect(filterRoles(ds, { ...f, q: '2621' }).map((x) => x.role.anzsco[0]!.slice(0, 4))).toEqual(expect.arrayContaining(['2621']));
    expect(filterRoles(ds, { ...f, q: '数据科学家' })).toHaveLength(1);
    expect(filterRoles(ds, { ...f, industry: '网络安全' })).toHaveLength(3);
  });
  it('薪资排序两个方向', () => {
    const high = filterRoles(ds, { ...f, sort: 'high' }).map((x) => x.stat!.salary.median);
    expect(high).toEqual([...high].sort((a, b) => b - a));
    expect(filterRoles(ds, { ...f, sort: 'low' }).map((x) => x.stat!.salary.median)).toEqual([...high].reverse());
  });
});

describe('格式', () => {
  it('金额与变化', () => expect([fmt(1234567), fmtDelta(5000), fmtDelta(-5000), fmtDelta(0)]).toEqual(['$1,234,567', '+$5,000', '−$5,000', '±$0']));
});

describe('统计与问卷配置', () => {
  it('缺省或非 https 视为未配置', () => {
    for (const raw of [null, {}, { analyticsEndpoint: 'http://x', surveyUrl: 'javascript:alert(1)' }])
      expect(parseConfig(raw)).toEqual({ analyticsEndpoint: '', surveyUrl: '' });
  });
  it('仓库里的默认配置是空的（没有假 ID）', () => {
    expect(JSON.parse(readFileSync(new URL('../apps/web/public/config.json', import.meta.url), 'utf8'))).toEqual({ analyticsEndpoint: '', surveyUrl: '' });
  });
  it('未配置不发送；配置后只发类型、会话 id、时间', () => {
    const send = vi.fn();
    expect(track(parseConfig({}), 's', 'started', send)).toBe(false);
    expect(send).not.toHaveBeenCalled();
    expect(track(parseConfig({ analyticsEndpoint: 'https://a.test/e' }), 's', 'started', send)).toBe(true);
    expect(Object.keys(JSON.parse(send.mock.calls[0]![1] as string))).toEqual(['sessionId', 'type', 'at']);
  });
  it('发送抛错不影响页面', () => expect(track(parseConfig({ analyticsEndpoint: 'https://a.test/e' }), 's', 'started', () => { throw new Error('x'); })).toBe(false));
});

describe('本机记录与岗位名', () => {
  it('坏数据一律当作没有', () => {
    for (const raw of [null, '', 'x', 'null', '[]', '{"have":{"a":"b"},"last":{"from":1}}']) expect(parseSaved(raw)).toEqual({ have: {} });
    expect(parseSaved('{"have":{"a":["x"]},"last":{"from":"a","to":"b"}}')).toEqual({ have: { a: ['x'] }, last: { from: 'a', to: 'b' } });
  });
  it('中文为主、英文为副', () => {
    expect(roleNames('Data Analyst（数据分析师）')).toEqual({ en: 'Data Analyst', zh: '数据分析师' });
    expect(roleNames('R1')).toEqual({ zh: 'R1', en: '' });
    for (const r of ds.roles) expect(roleNames(r.name).en, r.name).not.toBe('');
  });
});
