// 自动化脚本：发现新版本、差异报告、发布分支与 PR、告警、线上核验。git/gh/网络全部用假实现。
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createHash } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { applyAto, latestAto, newOscaReleases, type CkanPackage } from '../pipeline/discover.js';
import { loadRegistry, RegistrySchema } from '../pipeline/lib/sources.js';
import { readJson, readText } from '../pipeline/lib/io.js';
import { diffReport, type Snapshot } from '../pipeline/report.js';
import { upsertIssue, type Run } from '../pipeline/ops/gh.ts';
import { ensureRelease, rawTag, verifiedFiles } from '../pipeline/ops/archive.ts';
import { publish } from '../pipeline/ops/publish.ts';
import { verifyLive, type Fetcher } from '../pipeline/verify-live.js';
import { parse } from 'yaml';

const hash = (s: string) => createHash('sha256').update(s).digest('hex');
const pkg = (year: string): CkanPackage => ({
  name: `taxation-statistics-${year}`,
  resources: [14, 15, 1].map((t) => ({ name: `Individuals - Table ${t}`, url: `https://data.gov.au/${year}/t${t}.xlsx` })),
});

describe('发现新版本', () => {
  const registry = loadRegistry();
  const yaml = readText('data/sources.yaml');
  it('取最新年度，忽略无关数据集', () => {
    expect(latestAto([pkg('2023-24'), { name: 'old_taxstats', resources: [] }, pkg('2025-26'), pkg('2024-25')])).toMatchObject({ year: '2025-26', table14: 'https://data.gov.au/2025-26/t14.xlsx' });
  });
  it('缺表或重名时失败', () => {
    const p = pkg('2024-25');
    expect(() => latestAto([{ ...p, resources: p.resources.slice(1) }])).toThrow(/Table 14/);
    expect(() => latestAto([{ ...p, resources: [...p.resources, p.resources[0]!] }])).toThrow(/Table 14/);
    expect(() => latestAto([])).toThrow(/找不到/);
  });
  it('模拟新年度：只改年份与网址，登记表仍合法、注释保留', () => {
    const next = applyAto(yaml, registry, latestAto([pkg('2024-25')]));
    const parsed = RegistrySchema.parse(parse(next));
    expect(parsed.atoYear).toBe('2024-25');
    expect(parsed.sources['ato-table15']!.url).toBe('https://data.gov.au/2024-25/t15.xlsx');
    expect(parsed.attributions.ato!.url).toContain('taxation-statistics-2024-25');
    expect(next.split('\n')[0]).toBe(yaml.split('\n')[0]);
  });
  it('没有变化时一字不差；年度倒退时失败', () => {
    const same = { year: registry.atoYear, table14: registry.sources['ato-table14']!.url, table15: registry.sources['ato-table15']!.url };
    expect(applyAto(yaml, registry, same)).toBe(yaml);
    expect(() => applyAto(yaml, registry, { ...same, year: '2020-21' })).toThrow(/早于/);
  });
  it('ABS 页面出现更高版本才告警；页面结构变了就失败', () => {
    const link = (v: string) => `<a href="/statistics/classifications/osca-occupation-standard-classification-australia/${v}">x</a>`;
    expect(newOscaReleases(link('2024-version-1-0'), registry)).toEqual([]);
    expect(newOscaReleases(link('2024-version-1-0') + link('2024-version-1-10') + link('2027-version-1-0'), registry)).toEqual(['2024-version-1-10', '2027-version-1-0']);
    expect(() => newOscaReleases('<html></html>', registry)).toThrow(/页面结构/);
  });
});

describe('差异报告', () => {
  const now: Snapshot = { manifest: readJson('data/manifest.json'), salaries: readJson('data/salaries.json'), osca: readJson('data/source/osca.json') };
  it('无变化', () => {
    const r = diffReport(now, now);
    expect(r).toContain('- 无变化');
    expect(r).toContain('新增 0');
    expect(r).toContain('变化最大：无');
  });
  it('列出指纹、中位数、职业与任务的变化', () => {
    const next = structuredClone(now);
    next.manifest['ato-table15']!.sha256 = 'f'.repeat(64);
    const s = next.salaries.salaries[0]!;
    s.salary.median = Math.round(s.salary.median * 1.1);
    next.salaries.salaries.pop();
    const id = Object.keys(next.osca.occupations)[0]!;
    next.osca.occupations[id]!.title += ' X';
    next.osca.occupations[id]!.tasks.push('a brand new task');
    const r = diffReport(now, next);
    expect(r).toContain('ato-table15');
    expect(r).toContain(`${s.anzsco} +10.0%`);
    expect(r).toContain('删除 1');
    expect(r).toContain(`改名 1：${id}`);
    expect(r).toContain('新任务语句 1 条');
  });
});

/** 记录调用的假 git/gh */
function fake(answers: Record<string, string | Error> = {}) {
  const calls: string[] = [];
  const exec: Run = (cmd, args) => {
    const line = `${cmd} ${args.join(' ')}`;
    calls.push(line);
    const key = Object.keys(answers).find((k) => line.includes(k));
    const a = key === undefined ? '' : answers[key]!;
    if (a instanceof Error) throw a;
    return a;
  };
  return { exec, calls, has: (s: string) => calls.some((c) => c.includes(s)) };
}

describe('告警与归档', () => {
  it('同标题只开一个 issue', () => {
    const none = fake({ 'issue list': '[]' });
    expect(upsertIssue(none.exec, 't', 'b')).toBe('created');
    const some = fake({ 'issue list': '[{"number":7,"title":"t"}]' });
    expect(upsertIssue(some.exec, 't', 'b')).toBe('commented');
    expect(some.has('issue comment 7')).toBe(true);
    expect(some.has('issue create')).toBe(false);
  });
  const dir = mkdtempSync(join(tmpdir(), 'cc-'));
  writeFileSync(join(dir, 'a.xlsx'), 'AAA');
  const manifest = JSON.stringify({ 'abs-anzsco': { sha256: 'x' }, a: { sha256: hash('AAA') } });
  it('归档前核对指纹', () => {
    expect(verifiedFiles(manifest, dir)).toEqual([join(dir, 'a.xlsx')]);
    expect(() => verifiedFiles(JSON.stringify({ b: { sha256: hash('BBB') } }), dir)).toThrow(/缺少 b/);
  });
  it('已有归档不重复建；查询出错不当成不存在', () => {
    expect(ensureRelease(fake().exec, manifest, [])).toBe('exists');
    const f = fake({ 'release view': new Error('release not found') });
    expect(ensureRelease(f.exec, manifest, ['x'])).toBe('created');
    expect(f.has(`release create ${rawTag(manifest)} x`)).toBe(true);
    expect(() => ensureRelease(fake({ 'release view': new Error('HTTP 500') }).exec, manifest, [])).toThrow(/500/);
  });
});

describe('发布数据 PR', () => {
  const make = (patch: string) => {
    const dir = mkdtempSync(join(tmpdir(), 'cc-'));
    mkdirSync(join(dir, 'raw'));
    writeFileSync(join(dir, 'raw/a.xlsx'), 'AAA');
    writeFileSync(join(dir, 'data.patch'), patch);
    writeFileSync(join(dir, 'report.md'), '报告');
    return dir;
  };
  const manifest = () => JSON.stringify({ a: { sha256: hash('AAA') } });
  const base = { 'diff --cached': 'data/salaries.json\n', 'pr list': '[]', 'issue list': '[]' };
  it('空补丁什么都不做', () => {
    const f = fake();
    expect(publish(f.exec, make(''), 'u', manifest)).toBe('no-change');
    expect(f.calls).toEqual([]);
  });
  it('提交到独立分支、开 PR、触发 CI，不动 main、不合并', () => {
    const f = fake(base);
    expect(publish(f.exec, make('diff'), 'u', manifest)).toBe('opened');
    expect(f.has('push origin data/update-')).toBe(true);
    expect(f.has('pr create --base main')).toBe(true);
    expect(f.has('workflow run ci.yml --ref data/update-')).toBe(true);
    expect(f.calls.some((c) => /merge|--force|push origin main/.test(c))).toBe(false);
  });
  it('分支与 PR 已存在时不重复', () => {
    const f = fake({ ...base, 'ls-remote': 'abc\trefs/heads/x', 'pr list': '[{"number":1}]' });
    expect(publish(f.exec, make('diff'), 'u', manifest)).toBe('exists');
    expect(f.has('git push')).toBe(false);
    expect(f.has('pr create')).toBe(false);
  });
  it('仓库不许 Actions 开 PR：改开 issue 给出链接', () => {
    const f = fake({ ...base, 'pr create': new Error('GitHub Actions is not permitted to create or approve pull requests') });
    expect(publish(f.exec, make('diff'), 'https://x', manifest)).toBe('needs-owner');
    expect(f.calls.some((c) => c.startsWith('gh issue create') && c.includes('https://x/compare/main...data/update-'))).toBe(true);
  });
  it('补丁越界到数据目录之外就失败', () => {
    const f = fake({ ...base, 'diff --cached': 'data/a\n.github/workflows/x.yml\n' });
    expect(() => publish(f.exec, make('diff'), 'u', manifest)).toThrow(/以外/);
    expect(f.has('git push')).toBe(false);
  });
});

describe('线上核验', () => {
  const site = (over: Record<string, string> = {}): Fetcher => async (url) => {
    const path = url.replace('https://s.test/app/', '').split('?')[0]!;
    const files: Record<string, string> = {
      'version.json': JSON.stringify({ commit: 'abc', files: { 'data.json': hash('{}') } }),
      '': '<script src="./assets/a.js"></script>', 'assets/a.js': 'js', 'data.json': '{}', ...over,
    };
    return { status: path in files && files[path] !== '404' ? 200 : 404, text: async () => files[path]! };
  };
  const opts = (fetcher: Fetcher) => ({ fetcher, tries: 2, delayMs: 1 });
  it('版本、资源、数据指纹都对才通过', async () => {
    await expect(verifyLive('https://s.test/app', 'abc', opts(site()))).resolves.toBe(2);
    await expect(verifyLive('https://s.test/app', 'def', opts(site()))).rejects.toThrow(/期望 def/);
    await expect(verifyLive('https://s.test/app', 'abc', opts(site({ 'data.json': '{"x":1}' })))).rejects.toThrow(/指纹/);
    await expect(verifyLive('https://s.test/app', 'abc', opts(site({ 'assets/a.js': '404' })))).rejects.toThrow(/404/);
  });
});

describe('工作流', () => {
  const files = ['ci', 'data-watch', 'data-update'].map((n) => [n, parse(readText(`.github/workflows/${n}.yml`)) as { permissions: unknown; jobs: Record<string, { uses?: string; steps?: { uses?: string; run?: string }[]; permissions?: Record<string, string> }> }] as const);
  it('第三方 Action 一律按提交 SHA 固定，默认只读', () => {
    for (const [name, wf] of files) {
      expect(wf.permissions, name).toEqual({ contents: 'read' });
      for (const job of Object.values(wf.jobs)) for (const u of [job.uses, ...(job.steps ?? []).map((s) => s.uses)])
        if (u && !u.startsWith('./')) expect(u, name).toMatch(/@[0-9a-f]{40}$/);
    }
  });
  it('解析外部文件的 job 没有写权限；持写权限的发布 job 不装依赖', () => {
    const update = files[2]![1].jobs;
    expect(update.build!.permissions).toBeUndefined();
    expect(update.publish!.steps!.some((s) => /npm (ci|install)/.test(s.run ?? ''))).toBe(false);
  });
  it('工作流里引用的脚本都存在', () => {
    for (const [, wf] of files) for (const job of Object.values(wf.jobs)) for (const s of job.steps ?? [])
      for (const m of (s.run ?? '').matchAll(/(pipeline\/[\w/-]+\.ts)/g)) expect(() => readText(m[1]!)).not.toThrow();
  });
});
