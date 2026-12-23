// 把 data-update 生成的补丁提交到独立分支并开 PR。用法：node pipeline/ops/publish.ts 产物目录
// 产物目录：data.patch（git diff --binary）、report.md、raw/（原始文件）。合并永远由所有者做。
import { readFileSync, statSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { ensureRelease, rawTag, verifiedFiles } from './archive.ts';
import { run, upsertIssue, type Run } from './gh.ts';

export type PublishResult = 'no-change' | 'opened' | 'exists' | 'needs-owner';

export function publish(exec: Run, dir: string, repoUrl: string, readManifest = () => readFileSync('data/manifest.json', 'utf8')): PublishResult {
  const patch = resolve(dir, 'data.patch');
  if (statSync(patch).size === 0) return 'no-change';
  exec('git', ['apply', '--index', '--binary', patch]);
  // 补丁只许动数据目录
  const touched = exec('git', ['diff', '--cached', '--name-only']).split('\n').filter(Boolean);
  const outside = touched.filter((f) => !f.startsWith('data/'));
  if (outside.length) throw new Error(`补丁改动了数据目录以外的文件：${outside.join(', ')}`);
  const manifest = readManifest();
  const branch = `data/update-${rawTag(manifest + touched.join() + readFileSync(patch, 'utf8')).slice(4)}`;
  const body = readFileSync(join(dir, 'report.md'), 'utf8');
  const pushed = exec('git', ['ls-remote', '--heads', 'origin', branch]).trim() !== '';
  if (!pushed) {
    exec('git', ['checkout', '-b', branch]);
    exec('git', ['-c', 'user.name=github-actions[bot]', '-c', 'user.email=41898282+github-actions[bot]@users.noreply.github.com', 'commit', '-m', `data: 更新官方来源（${branch.slice(5)}）`]);
    exec('git', ['push', 'origin', branch]);
  }
  ensureRelease(exec, manifest, verifiedFiles(manifest, join(dir, 'raw')));
  const open = JSON.parse(exec('gh', ['pr', 'list', '--head', branch, '--state', 'all', '--json', 'number'])) as unknown[];
  if (open.length) return 'exists';
  try {
    exec('gh', ['pr', 'create', '--base', 'main', '--head', branch, '--title', '数据更新：官方来源有新内容', '--body', `${body}\n本分支已在生成它的工作流内通过 \`npm run check\` 与端到端测试。确认无误后由所有者合并。`]);
  } catch (e) {
    if (!/not permitted to create|createPullRequest|Resource not accessible/i.test((e as Error).message)) throw e;
    upsertIssue(exec, '[data-update] 数据更新分支已推送，等所有者开 PR', `仓库设置不允许 Actions 开 PR。请打开 ${repoUrl}/compare/main...${branch}?expand=1 开 PR；或在 Settings → Actions → General 勾选 “Allow GitHub Actions to create and approve pull requests”。\n\n${body}`);
    return 'needs-owner';
  }
  // 默认令牌开的 PR 不会自动触发 CI，这里显式触发一次，让 PR 上有检查结果
  try { exec('gh', ['workflow', 'run', 'ci.yml', '--ref', branch]); } catch (e) { console.warn((e as Error).message); }
  return 'opened';
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  console.log(publish(run, process.argv[2]!, `${process.env.GITHUB_SERVER_URL}/${process.env.GITHUB_REPOSITORY}`));
}
