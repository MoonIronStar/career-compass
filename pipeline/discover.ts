// 发现新版本：ATO 走 data.gov.au 的 CKAN 接口找最新年度；ABS 看下载页有没有新的 OSCA 版本。
// 用法：npx tsx pipeline/discover.ts [--apply]
//   --apply 时把新年度写进 data/sources.yaml（随后照常 data:fetch）。ABS 新版本只告警：换版需要人工迁移。
import { execFileSync } from 'node:child_process';
import { appendFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { USER_AGENT } from './fetch.js';
import { readText, writeIfChanged } from './lib/io.js';
import { loadRegistry, type Registry } from './lib/sources.js';

const CKAN = 'https://data.gov.au/data/api/3/action';
const ABS_OSCA = 'https://www.abs.gov.au/statistics/classifications/osca-occupation-standard-classification-australia';

export type CkanPackage = { name: string; resources: { name: string; url: string }[] };
export type AtoLatest = { year: string; table14: string; table15: string };

export function latestAto(packages: CkanPackage[]): AtoLatest {
  const found = packages.flatMap((p) => {
    const m = /^taxation-statistics-(\d{4}-\d{2})$/.exec(p.name);
    return m ? [{ year: m[1]!, p }] : [];
  }).sort((a, b) => b.year.localeCompare(a.year));
  const top = found[0];
  if (!top) throw new Error('CKAN 中找不到任何 taxation-statistics 年度数据集');
  const resource = (table: number) => {
    const hits = top.p.resources.filter((r) => new RegExp(`^Individuals\\s*-\\s*Table ${table}$`, 'i').test(r.name.trim()));
    if (hits.length !== 1) throw new Error(`${top.p.name}: 应有唯一的「Individuals - Table ${table}」，实际 ${hits.length} 个`);
    return hits[0]!.url;
  };
  return { year: top.year, table14: resource(14), table15: resource(15) };
}

/** 页面里出现过的 OSCA 版本目录名，如 2024-version-1-0 */
export const oscaReleases = (html: string): string[] =>
  [...new Set([...html.matchAll(/osca-occupation-standard-classification-australia\/(\d{4}-version-\d+-\d+)/g)].map((m) => m[1]!))].sort();

export function newOscaReleases(html: string, registry: Registry): string[] {
  const all = oscaReleases(html);
  if (!all.length) throw new Error('ABS OSCA 页面上找不到任何版本链接（页面结构可能变了）');
  const current = oscaReleases(registry.sources['osca-descriptions']!.url)[0]!;
  return all.filter((v) => v.localeCompare(current, 'en', { numeric: true }) > 0);
}

/** 只替换年份与两个网址，保留文件里的注释与排版 */
export function applyAto(yamlText: string, registry: Registry, latest: AtoLatest): string {
  // 来源比登记的旧（数据集被撤下等）时不回退
  if (latest.year < registry.atoYear) throw new Error(`CKAN 最新年度 ${latest.year} 早于已登记的 ${registry.atoYear}`);
  let out = yamlText
    .replace(`atoYear: "${registry.atoYear}"`, `atoYear: "${latest.year}"`)
    .replace(registry.sources['ato-table14']!.url, latest.table14)
    .replace(registry.sources['ato-table15']!.url, latest.table15);
  out = out.replaceAll(`taxation-statistics-${registry.atoYear}`, `taxation-statistics-${latest.year}`);
  return out;
}

const get = (url: string) => execFileSync('curl', ['-fsSL', '--retry', '3', '-m', '120', '-A', USER_AGENT, url], { encoding: 'utf8', maxBuffer: 50_000_000 });

function main(apply: boolean) {
  const registry = loadRegistry();
  const search = JSON.parse(get(`${CKAN}/package_search?q=taxation+statistics&fq=organization:australiantaxationoffice&rows=200`)) as { success: boolean; result: { results: CkanPackage[] } };
  if (!search.success) throw new Error('CKAN package_search 返回失败');
  const latest = latestAto(search.result.results);
  const text = readText('data/sources.yaml');
  const next = applyAto(text, registry, latest);
  console.log(`ATO 最新年度 ${latest.year}（已登记 ${registry.atoYear}）；${next === text ? '网址无变化' : '网址或年度有变化'}`);
  if (apply && next !== text) writeIfChanged('data/sources.yaml', next);

  const newer = newOscaReleases(get(ABS_OSCA), registry);
  if (newer.length) console.log(`::warning::发现新的 OSCA 版本：${newer.join(', ')}（需人工迁移）`);
  if (process.env.GITHUB_OUTPUT) appendFileSync(process.env.GITHUB_OUTPUT, `osca_new=${newer.join(',')}\n`);
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) main(process.argv.includes('--apply'));
