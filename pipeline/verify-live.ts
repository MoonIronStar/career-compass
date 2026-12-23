// 部署后核验线上站点。用法：npx tsx pipeline/verify-live.ts 站点网址 期望提交
import { pathToFileURL } from 'node:url';
import { sha256 } from './lib/io.js';

export type Fetcher = (url: string) => Promise<{ status: number; text: () => Promise<string> }>;
export type Version = { commit: string; files: Record<string, string> };

async function ok(fetcher: Fetcher, url: string): Promise<string> {
  const r = await fetcher(url);
  if (r.status !== 200) throw new Error(`${url} 返回 ${r.status}`);
  return r.text();
}

/** 等到线上版本等于期望提交（CDN 有缓存），再逐个核对首页、脚本样式与数据文件指纹 */
export async function verifyLive(base: string, commit: string, opts: { fetcher?: Fetcher; tries?: number; delayMs?: number } = {}): Promise<number> {
  const { fetcher = fetch as unknown as Fetcher, tries = 40, delayMs = 15_000 } = opts;
  const root = base.endsWith('/') ? base : `${base}/`;
  let version: Version | undefined;
  for (let i = 0; ; i++) {
    try {
      version = JSON.parse(await ok(fetcher, `${root}version.json?t=${Date.now()}`)) as Version;
      if (version.commit === commit) break;
      throw new Error(`线上版本是 ${version.commit}，期望 ${commit}`);
    } catch (e) {
      if (i + 1 >= tries) throw e;
      await new Promise((r) => setTimeout(r, delayMs));
    }
  }
  const html = await ok(fetcher, root);
  const assets = [...html.matchAll(/(?:src|href)="\.\/(assets\/[^"]+)"/g)].map((m) => m[1]!);
  if (!assets.length) throw new Error('首页没有引用任何脚本或样式');
  for (const a of assets) await ok(fetcher, root + a);
  const files = Object.entries(version.files);
  if (!files.length) throw new Error('version.json 没有列出数据文件');
  for (const [path, hash] of files) {
    if (sha256(await ok(fetcher, `${root}${path}?v=${hash.slice(0, 8)}`)) !== hash) throw new Error(`${path} 与本次构建的指纹不符`);
  }
  return assets.length + files.length;
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const [url, commit] = process.argv.slice(2);
  console.log(`线上核验通过：${await verifyLive(url!, commit!)} 个文件`);
}
