// 下载官方文件到 var/cache（不入库）。用 curl：它会读 HTTPS_PROXY，Node 自带 fetch 默认不读。
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

export const root = new URL('../../', import.meta.url);

/** envVar 指向本地已下载文件时直接用它；否则下载到 var/cache/name（已存在则复用，--refresh 强制重下） */
export function download(url: string, name: string, envVar?: string): string {
  const local = envVar ? process.env[envVar] : undefined;
  if (local) return local;
  const dir = fileURLToPath(new URL('var/cache/', root));
  mkdirSync(dir, { recursive: true });
  const dest = `${dir}${name}`;
  if (!existsSync(dest) || process.argv.includes('--refresh'))
    execFileSync('curl', ['-fsSL', '--retry', '3', '-m', '600', '-A', 'Mozilla/5.0', '-o', dest, url], { stdio: 'inherit' });
  return dest;
}
export const today = () => new Date().toISOString().slice(0, 10);
