// 管线：解析契约（裁剪的真实文件 + 坏样本）、下载检查、指纹清单、漂移闸门。
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import type { SalaryStat } from '@cc/shared';
import { checkXlsx, USER_AGENT } from '../pipeline/fetch.js';
import { record, verified } from '../pipeline/lib/manifest.js';
import { RegistrySchema } from '../pipeline/lib/sources.js';
import { expectRows, normHeader, readColumns, type Rows } from '../pipeline/lib/table.js';
import { readSheet } from '../pipeline/lib/xlsx.js';
import { parseBins, parseGroupMedians, parseOccupations } from '../pipeline/parse/ato.js';
import { checkMapping, parseCorrespondence, parseDescriptions, type Mapping } from '../pipeline/parse/osca.js';
import { driftIssues } from '../pipeline/validate/drift.js';
import { assignIds } from '../pipeline/ids.js';
import { parseGroups } from '../pipeline/parse/groups.js';
import { buildSalaries } from '../pipeline/salary-build.js';

const file = (n: string) => fileURLToPath(new URL(`./fixtures/${n}.xlsx`, import.meta.url));
const t15a = await readSheet(file('ato-table15'), 'Table 15A');
const t15b = await readSheet(file('ato-table15'), 'Table 15B');
const t14a = await readSheet(file('ato-table14'), 'Table 14A');
const desc = await readSheet(file('osca-descriptions'), 'Table 1');
const corr = await readSheet(file('osca-correspondence'), 'Table 5');
const small = { minOccupations: 1, minGroups: 1 };
const few = { min: 1, max: 100 };

const clone = (rows: Rows): Rows => rows.map((r) => [...r]);
/** 在第 h 行表头里改一个列名 */
const rename = (rows: Rows, h: number, col: number, to: string | null) => { const c = clone(rows); c[h]![col] = to; return c; };

describe('表头定位', () => {
  it('去掉脚注数字与换行', () => expect(normHeader('Average total\n income2,5\n$')).toBe('average total income $'));
  it('缺列时指出缺哪列', () => expect(() => readColumns([['a']], 'T', { a: /^a$/, b: /^b$/ })).toThrow(/T.*b/));
  it('列名重复也失败，不猜', () => expect(() => readColumns([['a', 'a']], 'T', { a: /^a$/ })).toThrow(/a/));
  it('列挪位置仍能读对', () => expect(readColumns([['b', 'a'], [2, 1]], 'T', { a: /^a$/, b: /^b$/ })).toEqual([{ a: 1, b: 2 }]));
  it('行数越界失败', () => {
    expect(() => expectRows([], 'T', 1)).toThrow(/行数 0/);
    expect(() => expectRows([1, 2], 'T', 0, 1)).toThrow(/行数 2/);
  });
});

describe('ATO 解析', () => {
  it('15A 取性别合计', () => {
    const o = parseOccupations(t15a, small).get('261313')!;
    expect(o.title).toBe('Computing professional - software engineer');
    expect(o.n).toBeGreaterThan(1000);
    expect(o.median).toBeGreaterThan(50_000);
  });
  it('15B 单元组中位数', () => expect(parseGroupMedians(t15b, small).get('2613')).toBeGreaterThan(50_000));
  it('14A 五档男女相加', () => {
    const { bins } = parseBins(t14a, small);
    const raw = t14a.filter((r) => String(r[0]).startsWith('2613 ') && r[2] === 'a. $18,200 or less');
    expect(raw).toHaveLength(2);
    expect(bins.get('2613')![0]).toBe(Number(raw[0]![3]) + Number(raw[1]![3]));
  });
  it('某个性别只给合计时，该单元组不给分档（不能只拿另一性别拟合）', () => {
    const { bins, suppressed } = parseBins(t14a, small);
    expect(suppressed.has('1341')).toBe(true);
    expect(bins.has('1341')).toBe(false);
  });
  it('税档文字变了、缺列、空表、重复行、非数字都失败', () => {
    const changed = clone(t14a);
    changed.find((r) => r[2] === 'b. $18,201 to $45,000')![2] = 'b. $18,201 to $47,000';
    expect(() => parseBins(changed, small)).toThrow(/未知收入档/);
    expect(() => parseBins([...t14a, t14a.at(-1)!], small)).toThrow(/重复/);
    expect(() => parseBins(rename(t14a, 1, 3, 'People'), small)).toThrow(/n/);
    expect(() => parseOccupations(rename(t15a, 1, 7, 'Median wage'), small)).toThrow(/median/);
    expect(() => parseOccupations(t15a.slice(0, 2), small)).toThrow(/行数 0/);
    expect(() => parseOccupations([...t15a, ...t15a.filter((r) => r[2] === 'Total')], small)).toThrow(/重复/);
    const text = clone(t15a);
    text.find((r) => r[2] === 'Total')![7] = 'np';
    expect(() => parseOccupations(text, small)).toThrow(/不是非负数字/);
  });
  it('默认行数下限能挡住截断的文件', () => expect(() => parseOccupations(t15a)).toThrow(/行数/));
});

describe('OSCA 解析', () => {
  it('描述表：任务按分号拆开，别名成数组', () => {
    const o = parseDescriptions(desc, few).get('111231')!;
    expect(o.title).toBe('Finance Manager');
    expect(o.alternativeTitles).toContain('Finance Director');
    expect(o.tasks.length).toBeGreaterThan(3);
  });
  it('缺列失败', () => expect(() => parseDescriptions(rename(desc, 4, 8, 'Tasks'), few)).toThrow(/tasks/));
  it('对照表：续行归到上一个 ANZSCO 码，p 记为部分对应', () => {
    const pairs = parseCorrespondence(corr, few);
    expect(pairs.get('111212')!.map((p) => [p.osca, p.partial])).toEqual([['121232', false], ['149231', true]]);
    expect(pairs.get('111212')!.map((p) => p.anzscoTitle)).toEqual(['Defence Force Senior Officer', 'Defence Force Senior Officer']);
  });
  it('对照表分组表头或标记变了就失败', () => {
    expect(() => parseCorrespondence(rename(corr, 4, 2, 'Something'), few)).toThrow(/表头/);
    const flag = clone(corr);
    flag.at(-1)![3] = 'x';
    expect(() => parseCorrespondence(flag, few)).toThrow(/未知标记/);
  });
  it('映射表必须与官方对照一致', () => {
    const pairs = parseCorrespondence(corr, few);
    expect(checkMapping({ '111111': { osca: '121131', match: 'exact' } }, pairs)).toEqual([]);
    const bads: Mapping[] = [{ '111111': { osca: '999999' } }, { '111111': { osca: '121131', match: 'partial' } }, { '999999': { osca: null, reason: 'x' } }, { '111111': { osca: null } }];
    for (const bad of bads)
      expect(checkMapping(bad, pairs)).toHaveLength(1);
  });
});

describe('下载与清单', () => {
  it('错误页面与超大文件被拒', () => {
    expect(() => checkXlsx(Buffer.from('<html>403</html>'), 1000)).toThrow(/不是 xlsx/);
    expect(() => checkXlsx(Buffer.from('PK\u0003\u0004xxxx'), 4)).toThrow(/过大/);
    expect(() => checkXlsx(readFileSync(file('ato-table15')), 1e6)).not.toThrow();
  });
  it('User-Agent 如实表明身份', () => expect(USER_AGENT).not.toMatch(/mozilla/i));
  it('内容不变保留原取得日期，变了才更新', () => {
    const a = record({}, 'x', 'u', Buffer.from('1'), '2026-01-01');
    expect(record(a, 'x', 'u', Buffer.from('1'), '2026-02-02').x!.retrievedAt).toBe('2026-01-01');
    expect(record(a, 'x', 'u', Buffer.from('2'), '2026-02-02').x!.retrievedAt).toBe('2026-02-02');
    expect(Object.keys(record(a, 'a', 'u', Buffer.from('1'), '2026-01-01'))).toEqual(['a', 'x']);
  });
  it('缓存缺失或不在清单时给出下一步', () => {
    expect(() => verified('nope', 'x', {})).toThrow(/data:fetch/);
    const m = record({}, 'x', 'u', Buffer.from('1'), '2026-01-01');
    expect(() => verified('x', 'no-such-file', m)).toThrow(/缺少/);
  });
  it('登记表拒绝非 https 和未知字段', () => {
    const src = { file: 'a.xlsx', url: 'https://a.test/a', maxBytes: 1, staleAfterDays: 1, attribution: 'a' };
    const ok = { atoYear: '2023-24', sources: { a: src }, frozen: {}, attributions: {} };
    expect(RegistrySchema.safeParse(ok).success).toBe(true);
    expect(RegistrySchema.safeParse({ ...ok, sources: { a: { ...src, url: 'http://a.test/a' } } }).success).toBe(false);
    expect(RegistrySchema.safeParse({ ...ok, sources: { a: { ...src, extra: 1 } } }).success).toBe(false);
  });
});

describe('漂移闸门', () => {
  const stat = (anzsco: string, median: number, estimated = false, individuals = 5000): SalaryStat => ({ anzsco, year: '2024-25', individuals, salary: { median, estimated } });
  const base = Array.from({ length: 50 }, (_, i) => stat(String(100000 + i), 100_000));
  const set = (i: number, s: SalaryStat) => base.map((x, j) => (j === i ? s : x));
  it('首次生成与小幅变化放行', () => {
    expect(driftIssues([], base)).toEqual([]);
    expect(driftIssues(base, set(0, stat('100000', 114_000)))).toEqual([]);
  });
  it('中位数跳变、职业码增减、区间大量翻转被拦', () => {
    expect(driftIssues(base, set(0, stat('100000', 120_000)))[0]).toContain('median:100000');
    expect(driftIssues(base, base.slice(2))[0]).toContain('code-set');
    expect(driftIssues(base, base.map((s, i) => (i < 3 ? stat(s.anzsco, 100_000, true) : s)))[0]).toContain('range-flips');
  });
  it('小样本波动不拦', () => expect(driftIssues(base, set(0, stat('100000', 150_000, false, 200)))).toEqual([]));
  it('放行须键、年度、理由都对得上', () => {
    const jump = set(0, stat('100000', 120_000));
    const w = { key: 'median:100000', year: '2024-25', reason: '核对过' };
    expect(driftIssues(base, jump, [w])).toEqual([]);
    for (const bad of [{ ...w, year: '2023-24' }, { ...w, reason: ' ' }, { ...w, key: 'median:100001' }])
      expect(driftIssues(base, jump, [bad])).toHaveLength(1);
  });
});

describe('全量扩展', () => {
  const occupations = new Map([
    ['111111', { title: 'a', unitTitle: 'u', n: 500, median: 100000, mean: 110000 }],
    ['111211', { title: 'b', unitTitle: 'u', n: 99, median: 90000, mean: 91000 }],
    ['134111', { title: 'c', unitTitle: 'u', n: 500, median: 80000, mean: 81000 }],
    ['999999', { title: 'd', unitTitle: 'u', n: 500, median: 1, mean: 1 }],
    ['111311', { title: 'e', unitTitle: 'u', n: 500, median: 0, mean: 0 }],
  ]);
  const out = buildSalaries({
    year: '2023-24', source: 'https://x.test/a', occupations,
    bins: new Map([['1111', [1, 10, 200, 20, 5]]]), medians: new Map([['1111', 100000], ['1341', 80000]]),
    suppressed: new Set(['1341']), known: new Set(['111111', '111211', '134111', '111311']),
  });
  it('每个职业码要么入选要么带原因', () => {
    expect(out.atoCodes).toBe(5);
    expect(out.salaries.map((s) => s.anzsco)).toEqual(['111111', '134111']);
    expect(out.excluded.map((e) => [e.anzsco, e.reason])).toEqual([['111211', 'small-sample'], ['111311', 'no-median'], ['999999', 'not-in-correspondence']]);
  });
  it('分档不完整的单元组只给中位数并标估算，写明原因', () => {
    expect(out.salaries[1]!.salary).toEqual({ median: 80000, mean: 81000, estimated: true });
    expect(out.salaries[1]!.fit).toBeUndefined();
    expect(out.noRange).toEqual({ '1341': 'suppressed' });
  });
  it('页面 id 只追加不改；重名与保留名加职业码', () => {
    const first = assignIds({ '1': 'kept' }, new Map([['1', 'Renamed Later'], ['2', 'Kept'], ['3', 'A & B (nec)'], ['4', 'Old Page']]), ['old-page']);
    expect(first).toEqual({ '1': 'kept', '2': 'kept-2', '3': 'a-and-b-nec', '4': 'old-page-4' });
    expect(assignIds(first, new Map([['3', 'Other']]))).toEqual(first);
  });
  it('分类层级解析', async () => {
    const groups = parseGroups(await readSheet(file('osca-descriptions'), 'Table 2'), { min: 1, max: 99 });
    expect(groups.get('27')).toBe('ICT Professionals');
    expect(() => parseGroups([['Identifier', 'Name']], { min: 0, max: 1 })).toThrow(/title/);
  });
});
