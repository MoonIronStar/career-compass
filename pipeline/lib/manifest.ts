// data/manifest.json：本版数据用到的原始文件指纹。解析步骤只认指纹一致的文件，保证可复现。
import { existsSync, readFileSync } from 'node:fs';
import { z } from 'zod';
import { at, jsonText, sha256, writeIfChanged } from './io.js';

const Entry = z.strictObject({
  url: z.string(),
  sha256: z.string().regex(/^[0-9a-f]{64}$/),
  bytes: z.number().int().positive(),
  /** 第一次见到这份内容的日期；内容不变就不动 */
  retrievedAt: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
});
export const ManifestSchema = z.record(z.string(), Entry);
export type Manifest = z.infer<typeof ManifestSchema>;
const PATH = 'data/manifest.json';
export const CACHE = 'var/cache';

export const loadManifest = (): Manifest =>
  existsSync(at(PATH)) ? ManifestSchema.parse(JSON.parse(readFileSync(at(PATH), 'utf8'))) : {};

export function record(manifest: Manifest, id: string, url: string, content: Buffer, today: string): Manifest {
  const hash = sha256(content);
  const old = manifest[id];
  const retrievedAt = old?.sha256 === hash ? old.retrievedAt : today;
  const next = { ...manifest, [id]: { url, sha256: hash, bytes: content.length, retrievedAt } };
  return Object.fromEntries(Object.entries(next).sort(([a], [b]) => a.localeCompare(b)));
}
export const saveManifest = (m: Manifest) => writeIfChanged(PATH, jsonText(ManifestSchema.parse(m)));

/** 返回缓存文件路径；缺失或与指纹不符即报错 */
export function verified(id: string, file: string, manifest = loadManifest()): string {
  const path = at(`${CACHE}/${file}`);
  const entry = manifest[id];
  if (!entry) throw new Error(`${id} 不在 data/manifest.json，先运行 npm run data:fetch`);
  if (!existsSync(path)) throw new Error(`缺少 ${CACHE}/${file}，先运行 npm run data:fetch`);
  if (sha256(readFileSync(path)) !== entry.sha256) throw new Error(`${CACHE}/${file} 与清单指纹不符，先运行 npm run data:fetch 并检查 git diff`);
  return path;
}
