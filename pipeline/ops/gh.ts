// 工作流用的 git / gh 调用。由 node 直接运行（不装依赖），只用内置模块与可擦除的 TS 语法。
import { execFileSync } from 'node:child_process';

export type Run = (cmd: 'git' | 'gh', args: string[]) => string;

export const run: Run = (cmd, args) => {
  try { return execFileSync(cmd, args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }); }
  catch (e) {
    const { stderr, message } = e as { stderr?: string; message: string };
    throw new Error(`${cmd} ${args.slice(0, 3).join(' ')}: ${stderr?.trim() || message}`);
  }
};

/** 同标题的未关闭 issue 只开一个，再次出现就追加评论 */
export function upsertIssue(exec: Run, title: string, body: string): 'created' | 'commented' {
  const open = JSON.parse(exec('gh', ['issue', 'list', '--state', 'open', '--limit', '200', '--json', 'number,title'])) as { number: number; title: string }[];
  const hit = open.find((i) => i.title === title);
  if (hit) { exec('gh', ['issue', 'comment', String(hit.number), '--body', body]); return 'commented'; }
  exec('gh', ['issue', 'create', '--title', title, '--body', body]);
  return 'created';
}
