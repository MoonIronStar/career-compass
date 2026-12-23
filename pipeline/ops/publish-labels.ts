// 把 label-skills 产出的打标缓存、候选与评测结果开成 PR。用法：node pipeline/ops/publish-labels.ts 产物目录
import { pathToFileURL } from 'node:url';
import { rawTag } from './archive.ts';
import { run, type Run } from './gh.ts';
import { applyPatch, openPr, type PublishResult } from './publish.ts';

export function publishLabels(exec: Run, dir: string, repoUrl: string): PublishResult {
  const prepared = applyPatch(exec, dir);
  if (!prepared) return 'no-change';
  const branch = `data/labels-${rawTag(prepared.patch).slice(4)}`;
  return openPr(exec, repoUrl, {
    branch,
    commit: `data: 技能打标结果（${branch.slice(5)}）`,
    title: '技能打标结果',
    body: `改动文件：${prepared.touched.join('、')}\n\n这些结果还不会出现在线上页面：接入发布层要等评测达标并经所有者认可。`,
    issue: '[label-skills] 打标分支已推送，等所有者开 PR',
  });
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  console.log(publishLabels(run, process.argv[2]!, `${process.env.GITHUB_SERVER_URL}/${process.env.GITHUB_REPOSITORY}`));
}
