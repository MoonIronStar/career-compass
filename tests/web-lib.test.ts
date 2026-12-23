import { readFileSync } from 'node:fs';
import { describe, expect, it, vi } from 'vitest';
import { IndexSchema } from '@cc/shared';
import { jobSearchLinks, scaleFor, setNote, taskFit, toggleFocus, toggleShortlist, isEmpty, filterList, fmt, fmtDelta, migrateSaved, parseConfig, parseRoute, parseSaved, redirect, search, subMajors, track } from '../apps/web/src/lib.js';

const index = IndexSchema.parse(JSON.parse(readFileSync(new URL('../apps/web/public/data/index.json', import.meta.url), 'utf8')));

describe('路由', () => {
  it.each([
    ['', { view: 'home' }], ['#/', { view: 'home' }], ['#/about', { view: 'about' }], ['#/start', { view: 'home' }], ['#/salaries', { view: 'salaries' }],
    ['#/role/x', { view: 'role', id: 'x' }], ['#/from/x', { view: 'from', from: 'x' }], ['#/skills/x', { view: 'from', from: 'x' }], ['#/gap/a/b', { view: 'gap', from: 'a', to: 'b' }],
    ['#/browse', { view: 'browse', group: '' }], ['#/browse/27', { view: 'browse', group: '27' }], ['#/gap/a', { view: 'notfound' }], ['#/role', { view: 'notfound' }], ['#/x', { view: 'notfound' }], ['#/gap/a/b/c', { view: 'notfound' }],
  ])('%s', (hash, expected) => expect(parseRoute(hash)).toEqual(expected));
});

describe('搜索、筛选与排序', () => {
  const f = { q: '', group: '', sort: 'name' as const };
  const ids = (q: string) => search(index.occupations, q).map((o) => o.id);
  it('中文、英文、官方别名、职业码都能搜到', () => {
    expect(ids('数据科学家')[0]).toBe('data-scientist');
    expect(ids(' DATA scientist ')[0]).toBe('data-scientist');
    expect(ids('Financial Controller')).toContain('finance-manager');
    expect(ids('2712')).toEqual(expect.arrayContaining(['database-administrator', 'systems-administrator']));
    expect(ids('护士').length).toBeGreaterThan(5);
    expect(ids('')).toEqual([]);
    expect(ids('zzzz')).toEqual([]);
  });
  it('名称开头匹配排在前面', () => expect(ids('web')[0]).toMatch(/^web-/));
  it('全部与按次大类', () => {
    expect(filterList(index, f)).toHaveLength(index.occupations.length);
    const ict = filterList(index, { ...f, group: '27' });
    expect(ict.length).toBe(subMajors(index).find((g) => g.code === '27')!.count);
    expect(ict.every((o) => o.code.startsWith('27'))).toBe(true);
    expect(subMajors(index).reduce((n, g) => n + g.count, 0)).toBe(index.occupations.length);
  });
  it('薪资排序两个方向，没有薪资的总在最后', () => {
    for (const [sort, dir] of [['high', -1], ['low', 1]] as const) {
      const got = filterList(index, { ...f, sort }).map((o) => o.pay?.median);
      const firstEmpty = got.indexOf(undefined);
      expect(got.slice(firstEmpty).every((x) => x === undefined)).toBe(true);
      const nums = got.slice(0, firstEmpty) as number[];
      expect(nums).toEqual([...nums].sort((a, b) => dir * (a - b)));
    }
  });
});

describe('合并掉的旧页面', () => {
  const aliases = index.aliases;
  it('链接跳到现在的页面', () => {
    expect(redirect(parseRoute('#/role/network-analyst'), aliases)).toBe('#/role/network-systems-engineer');
    expect(redirect(parseRoute('#/skills/analyst-programmer'), aliases)).toBe('#/from/software-engineer');
    expect(redirect(parseRoute('#/gap/analyst-programmer/data-analyst'), aliases)).toBe('#/gap/software-engineer/data-analyst');
    expect(redirect(parseRoute('#/gap/analyst-programmer/software-engineer'), aliases)).toBe('#/from/software-engineer');
    expect(redirect(parseRoute('#/role/data-analyst'), aliases)).toBeNull();
    expect(redirect(parseRoute('#/role/constructor'), aliases)).toBeNull();
  });
  it('本机勾选跟着搬：新页面已有记录则保留，否则取并集', () => {
    const old = { have: { 'analyst-programmer': ['a', 'b'], 'developer-programmer': ['b', 'c'], 'data-analyst': ['x'] }, last: { from: 'analyst-programmer', to: 'data-analyst' } };
    expect(migrateSaved(old, aliases)).toEqual({ have: { 'data-analyst': ['x'], 'software-engineer': ['a', 'b', 'c'] }, last: { from: 'software-engineer', to: 'data-analyst' } });
    expect(migrateSaved({ have: { 'software-engineer': ['keep'], 'analyst-programmer': ['a'] } }, aliases).have).toEqual({ 'software-engineer': ['keep'] });
    expect(migrateSaved({ have: {}, last: { from: 'analyst-programmer', to: 'software-engineer' } }, aliases)).toEqual({ have: {} });
    const same = { have: { 'data-analyst': ['x'] } };
    expect(migrateSaved(same, aliases)).toBe(same);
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

describe('本机记录', () => {
  it('坏数据一律当作没有', () => {
    for (const raw of [null, '', 'x', 'null', '[]', '{"have":{"a":"b"},"last":{"from":1}}']) expect(parseSaved(raw)).toEqual({ have: {} });
    expect(parseSaved('{"have":{"a":["x"]},"last":{"from":"a","to":"b"}}')).toEqual({ have: { a: ['x'] }, last: { from: 'a', to: 'b' } });
  });
});

describe('决定体验', () => {
  const p = { from: 'a', to: 'b' };
  it('新路由', () => {
    expect(parseRoute('#/compare')).toEqual({ view: 'compare' });
    expect(parseRoute('#/plan/a/b')).toEqual({ view: 'plan', from: 'a', to: 'b' });
    expect(parseRoute('#/plan/a')).toEqual({ view: 'notfound' });
    expect(redirect(parseRoute('#/plan/network-analyst/data-analyst'), index.aliases)).toBe('#/plan/network-systems-engineer/data-analyst');
  });
  it('收藏、想先做（最多三项）、备注', () => {
    let s = toggleShortlist({ have: {} }, p);
    expect(s.shortlist).toEqual([p]);
    expect(toggleShortlist(s, p).shortlist).toEqual([]);
    for (const id of ['1', '2', '3', '4']) s = toggleFocus(s, p, id);
    expect(s.focus).toEqual({ 'a/b': ['1', '2', '3'] });
    expect(toggleFocus(s, p, '2').focus).toEqual({ 'a/b': ['1', '3'] });
    s = setNote(s, '1', 'x'.repeat(900));
    expect(s.notes!['1']).toHaveLength(500);
    expect(setNote(s, '1', '').notes).toEqual({});
    expect(isEmpty({ have: {} })).toBe(true);
    expect(isEmpty(s)).toBe(false);
  });
  it('新字段能存能读；坏的部分单独丢弃', () => {
    const good = { have: { a: ['x'] }, from: 'a', shortlist: [p], focus: { 'a/b': ['x'] }, notes: { x: '记' } };
    expect(parseSaved(JSON.stringify(good))).toEqual(good);
    expect(parseSaved(JSON.stringify({ ...good, shortlist: [p, p, { from: 1 }], notes: { x: 3 }, focus: [] }))).toEqual({ have: { a: ['x'] }, from: 'a', shortlist: [p] });
  });
  it('旧页面合并时收藏、想先做、现职业一起搬', () => {
    const moved = migrateSaved({ have: {}, from: 'network-analyst', shortlist: [{ from: 'network-analyst', to: 'data-analyst' }, { from: 'network-analyst', to: 'network-systems-engineer' }], focus: { 'network-analyst/data-analyst': ['x'] }, notes: { x: 'n' } }, index.aliases);
    expect(moved).toEqual({ have: {}, from: 'network-systems-engineer', shortlist: [{ from: 'network-systems-engineer', to: 'data-analyst' }], focus: { 'network-systems-engineer/data-analyst': ['x'] }, notes: { x: 'n' } });
  });
  it('任务熟不熟：全有 / 部分 / 全新 / 不下判断', () => {
    const src = (quote: string) => [{ kind: 'osca-task' as const, ref: '1111', url: 'https://a.test', quote, retrievedAt: '2026-12-23' }];
    const skills = [{ skillId: 'a', importance: 'core' as const, sources: src('T1') }, { skillId: 'b', importance: 'core' as const, sources: src('T1') }, { skillId: 'c', importance: 'plus' as const, sources: src('T2') }];
    expect(taskFit(skills, 'T1', new Set(['a', 'b']))).toBe('have');
    expect(taskFit(skills, 'T1', new Set(['a']))).toBe('part');
    expect(taskFit(skills, 'T2', new Set())).toBe('new');
    expect(taskFit(skills, 'T3', new Set(['a']))).toBeNull();
  });
  it('招聘链接转义职业名', () => expect(jobSearchLinks({ en: 'UI / UX Designer' })[0]!.url).toContain('UI%20%2F%20UX%20Designer'));
  it('刻度包住数值，没有数值也不崩', () => {
    for (const values of [[], [50_000], [89_634, 219_000], [1_000, 2_000]]) {
      const s = scaleFor(values);
      expect(s.max).toBeGreaterThan(s.min);
      for (const v of values) expect(v >= s.min && v <= s.max).toBe(true);
      expect(s.ticks.length).toBeGreaterThan(1);
      expect(s.ticks.length).toBeLessThanOrEqual(6);
    }
  });
});
