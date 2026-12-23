// 失败告警。用法：node pipeline/ops/issue.ts "标题" "正文"（需要 GH_TOKEN，issues: write）
import { pathToFileURL } from 'node:url';
import { run, upsertIssue } from './gh.ts';

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const [title, body] = process.argv.slice(2);
  if (!title || !body) throw new Error('用法：issue.ts 标题 正文');
  const url = process.env.GITHUB_RUN_ID ? `\n\n运行记录：${process.env.GITHUB_SERVER_URL}/${process.env.GITHUB_REPOSITORY}/actions/runs/${process.env.GITHUB_RUN_ID}\n处理办法：docs/runbook.md` : '';
  console.log(upsertIssue(run, title, body + url));
}
