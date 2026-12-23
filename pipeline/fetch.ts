// 下载登记的来源到 var/cache，并把指纹写入 data/manifest.json。
// 用法：npm run data:fetch [-- id …]；手工下载的文件走同一检查：npm run data:fetch -- --from ato-table15=/path/x.xlsx
// 站点拒绝访问时直接失败：不换 User-Agent、不绕过。
import { execFileSync } from 'node:child_process';
import { copyFileSync, mkdirSync, readFileSync, renameSync, rmSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { at } from './lib/io.js';
import { CACHE, loadManifest, record, saveManifest } from './lib/manifest.js';
import { loadRegistry } from './lib/sources.js';

export const USER_AGENT = 'career-compass-data/1.0 (+https://github.com/moonironstar/career-compass)';

export function checkXlsx(content: Buffer, maxBytes: number): void {
  if (content.length > maxBytes) throw new Error(`文件过大：${content.length} > ${maxBytes}`);
  // xlsx 是 zip；错误页面（HTML）在这里被挡住
  if (content.subarray(0, 4).toString('latin1') !== 'PK\u0003\u0004') throw new Error('不是 xlsx 文件（可能是错误页面）');
}

function main(args: string[]) {
  const registry = loadRegistry();
  const local = new Map<string, string>();
  const ids: string[] = [];
  for (let i = 0; i < args.length; i++) {
    if (args[i] === '--from') { const [id, path] = (args[++i] ?? '').split('='); local.set(id!, path!); ids.push(id!); }
    else ids.push(args[i]!);
  }
  const wanted = ids.length ? ids : Object.keys(registry.sources);
  mkdirSync(at(CACHE), { recursive: true });
  let manifest = loadManifest();
  const today = new Date().toISOString().slice(0, 10);
  for (const id of wanted) {
    const s = registry.sources[id];
    if (!s) throw new Error(`未登记的来源：${id}`);
    const tmp = at(`${CACHE}/${s.file}.part`);
    const from = local.get(id);
    try {
      if (from) copyFileSync(from, tmp);
      else execFileSync('curl', ['-fsSL', '--proto', '=https', '--proto-redir', '=https', '--retry', '3', '-m', '600', '--max-filesize', String(s.maxBytes), '-A', USER_AGENT, '-o', tmp, s.url], { stdio: 'inherit' });
      const content = readFileSync(tmp);
      checkXlsx(content, s.maxBytes);
      const before = manifest[id]?.sha256;
      manifest = record(manifest, id, s.url, content, today);
      renameSync(tmp, at(`${CACHE}/${s.file}`));
      console.log(`${id}: ${content.length} 字节，${before === manifest[id]!.sha256 ? '内容未变' : before ? '内容有变化' : '首次记录'}`);
    } finally { rmSync(tmp, { force: true }); }
  }
  saveManifest(manifest);
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) main(process.argv.slice(2));
