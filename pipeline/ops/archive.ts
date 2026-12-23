// 原始下载文件存进 GitHub Releases（不进 git 历史），按清单指纹命名。用法：node pipeline/ops/archive.ts 原始文件目录
import { createHash } from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { run, type Run } from './gh.ts';

export const rawTag = (manifestText: string) => `raw-${createHash('sha256').update(manifestText).digest('hex').slice(0, 8)}`;

/** 只归档与清单指纹一致的文件；缺一个或对不上都失败 */
export function verifiedFiles(manifestText: string, dir: string): string[] {
  const manifest = JSON.parse(manifestText) as Record<string, { sha256: string }>;
  const byHash = new Map(readdirSync(dir).map((f) => [createHash('sha256').update(readFileSync(join(dir, f))).digest('hex'), join(dir, f)]));
  return Object.entries(manifest).flatMap(([id, e]) => {
    if (id === 'abs-anzsco') return []; // 冻结快照本身在仓库里
    const file = byHash.get(e.sha256);
    if (!file) throw new Error(`归档目录缺少 ${id}（或内容与清单不符）`);
    return [file];
  });
}

export function ensureRelease(exec: Run, manifestText: string, files: string[]): 'exists' | 'created' {
  const tag = rawTag(manifestText);
  try { exec('gh', ['release', 'view', tag, '--json', 'tagName']); return 'exists'; }
  catch (e) { if (!/not found/i.test((e as Error).message)) throw e; }
  exec('gh', ['release', 'create', tag, ...files, '--title', `原始来源文件 ${tag}`, '--notes', `data/manifest.json 对应的官方原始文件（许可见 data/sources.yaml）。\n\n\`\`\`json\n${manifestText}\`\`\``, '--latest=false']);
  return 'created';
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const manifest = readFileSync('data/manifest.json', 'utf8');
  console.log(rawTag(manifest), ensureRelease(run, manifest, verifiedFiles(manifest, process.argv[2]!)));
}
