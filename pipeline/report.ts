// 数据差异报告：工作区与上一版（git HEAD）比较，写成 PR 正文。用法：npx tsx pipeline/report.ts 输出.md
import { execFileSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import type { SalaryStat } from '@cc/shared';
import { readText, ROOT } from './lib/io.js';

export type Snapshot = {
  manifest: Record<string, { sha256: string; url: string }>;
  salaries: { salaries: SalaryStat[] };
  osca: { occupations: Record<string, { title: string; tasks: string[] }> };
};

const pct = (n: number) => `${n >= 0 ? '+' : ''}${(n * 100).toFixed(1)}%`;
const sample = (list: string[], max = 20) => (list.length ? `：${list.slice(0, max).join('、')}${list.length > max ? ' …' : ''}` : '');

export function diffReport(before: Snapshot, after: Snapshot): string {
  const out: string[] = ['## 数据更新差异', '', '### 来源'];
  const ids = [...new Set([...Object.keys(before.manifest), ...Object.keys(after.manifest)])].sort();
  const changed = ids.filter((id) => before.manifest[id]?.sha256 !== after.manifest[id]?.sha256 || before.manifest[id]?.url !== after.manifest[id]?.url);
  out.push(changed.length ? changed.map((id) => `- ${id}: ${before.manifest[id]?.sha256.slice(0, 8) ?? '（新）'} → ${after.manifest[id]?.sha256.slice(0, 8) ?? '（删除）'} ${after.manifest[id]?.url ?? ''}`).join('\n') : '- 无变化');

  const a = new Map(before.salaries.salaries.map((s) => [s.anzsco, s]));
  const b = new Map(after.salaries.salaries.map((s) => [s.anzsco, s]));
  const added = [...b.keys()].filter((k) => !a.has(k)), removed = [...a.keys()].filter((k) => !b.has(k));
  const moves = [...b].flatMap(([k, s]) => {
    const o = a.get(k);
    return o ? [{ k, d: s.salary.median / o.salary.median - 1, flip: o.salary.estimated !== s.salary.estimated }] : [];
  });
  const sorted = [...moves].sort((x, y) => Math.abs(y.d) - Math.abs(x.d));
  const mid = [...moves].sort((x, y) => x.d - y.d)[Math.floor(moves.length / 2)];
  const years = (s: Snapshot) => [...new Set(s.salaries.salaries.map((x) => x.year))].join(',');
  out.push('', '### 薪资', `- 年度：${years(before)} → ${years(after)}`, `- 新增 ${added.length}${sample(added)}`, `- 删除 ${removed.length}${sample(removed)}`,
    `- 中位数有变化 ${moves.filter((m) => m.d !== 0).length} / ${moves.length}；变化的中位值 ${mid ? pct(mid.d) : '无'}`,
    `- 变化最大：${sorted.filter((m) => m.d !== 0).slice(0, 10).map((m) => `${m.k} ${pct(m.d)}`).join('、') || '无'}`,
    `- 区间显示状态翻转 ${moves.filter((m) => m.flip).length}${sample(moves.filter((m) => m.flip).map((m) => m.k))}`);

  const x = before.osca.occupations, y = after.osca.occupations;
  const oNew = Object.keys(y).filter((k) => !x[k]), oGone = Object.keys(x).filter((k) => !y[k]);
  const renamed = Object.keys(y).filter((k) => x[k] && x[k]!.title !== y[k]!.title);
  const tasks = (s: typeof x) => new Set(Object.values(s).flatMap((o) => o.tasks));
  const oldTasks = tasks(x), newTasks = tasks(y);
  out.push('', '### 职业与任务', `- 新增职业 ${oNew.length}${sample(oNew)}`, `- 删除职业 ${oGone.length}${sample(oGone)}`, `- 改名 ${renamed.length}${sample(renamed)}`,
    `- 新任务语句 ${[...newTasks].filter((t) => !oldTasks.has(t)).length} 条（需重新打标），消失 ${[...oldTasks].filter((t) => !newTasks.has(t)).length} 条`);
  return out.join('\n') + '\n';
}

export const SNAPSHOT_FILES = { manifest: 'data/manifest.json', salaries: 'data/salaries.json', osca: 'data/source/osca.json' } as const;

function load(read: (path: string) => string): Snapshot {
  return Object.fromEntries(Object.entries(SNAPSHOT_FILES).map(([k, p]) => [k, JSON.parse(read(p))])) as Snapshot;
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const head = load((p) => execFileSync('git', ['show', `HEAD:${p}`], { cwd: ROOT, encoding: 'utf8', maxBuffer: 100_000_000 }));
  const report = diffReport(head, load(readText));
  if (process.argv[2]) writeFileSync(process.argv[2], report); else console.log(report);
}
