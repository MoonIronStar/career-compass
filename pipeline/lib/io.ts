import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

export const ROOT = fileURLToPath(new URL('../../', import.meta.url));
export const at = (p: string) => `${ROOT}${p}`;
export const readText = (p: string) => readFileSync(at(p), 'utf8');
export const readJson = <T = unknown>(p: string): T => JSON.parse(readText(p)) as T;
export const sha256 = (data: string | Buffer) => createHash('sha256').update(data).digest('hex');
export const jsonText = (v: unknown) => JSON.stringify(v, null, 1) + '\n';

/** 先写临时文件再改名，避免中途失败留下半截文件；内容没变则不写。返回是否写过 */
export function writeIfChanged(path: string, content: string): boolean {
  const dest = at(path);
  if (existsSync(dest) && readFileSync(dest, 'utf8') === content) return false;
  mkdirSync(dirname(dest), { recursive: true });
  writeFileSync(`${dest}.tmp`, content);
  renameSync(`${dest}.tmp`, dest);
  return true;
}
