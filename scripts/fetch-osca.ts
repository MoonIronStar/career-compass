// ABS OSCA 2024 v1.0 数据立方 → data/source/osca.json（仅本项目映射到的职业）。用法：npm run data:osca
// 许可：CC BY 4.0（abs.gov.au 版权声明）。同时用官方对照表校验 data/mapping/anzsco-osca.yaml。
import { readFileSync, writeFileSync } from 'node:fs';
import { parse } from 'yaml';
import { download, root, today } from './lib/download.js';
import { readSheet } from './lib/xlsx.js';

const BASE = 'https://www.abs.gov.au/statistics/classifications/osca-occupation-standard-classification-australia/2024-version-1-0';
const DESC = `${BASE}/data-downloads/OSCA%20Category%20Descriptions.xlsx`;
const CORR = `${BASE}/data-downloads/OSCA%20correspondence%20tables%20v2.xlsx`;
const pageUrl = (id: string) => `${BASE}/browse-classification/${id[0]}/${id.slice(0, 2)}/${id.slice(0, 3)}/${id.slice(0, 4)}/${id}`;

type Map_ = Record<string, { osca: string | null; match?: string }>;
const mapping = parse(readFileSync(new URL('data/mapping/anzsco-osca.yaml', root), 'utf8')) as Map_;

// 官方对照表 Table 5：ANZSCO 2022 → OSCA；空首列表示沿用上一行的 ANZSCO 码
const corr = await readSheet(download(CORR, 'osca-correspondence.xlsx', 'OSCA_CORR_FILE'), 'Table 5');
const pairs: Record<string, { osca: string; title: string; partial: boolean }[]> = {};
let cur = '';
for (const r of corr) {
  if (/^\d{6}$/.test(String(r[0] ?? ''))) cur = String(r[0]);
  if (cur && /^\d{6}$/.test(String(r[2] ?? '')) && mapping[cur])
    (pairs[cur] ??= []).push({ osca: String(r[2]), title: String(r[4]), partial: r[3] === 'p' });
}
const errors: string[] = [];
for (const [code, m] of Object.entries(mapping)) {
  const list = pairs[code] ?? [];
  if (!list.length) errors.push(`${code}: 官方对照表中没有`);
  if (!m.osca) continue;
  const hit = list.find((p) => p.osca === m.osca);
  if (!hit) { errors.push(`${code} → ${m.osca}: 不在官方对照表中`); continue; }
  const match = hit.partial ? 'partial' : list.length > 1 ? 'split' : 'exact';
  if (match !== m.match) errors.push(`${code} → ${m.osca}: match 应为 ${match}，写的是 ${m.match}`);
}

const desc = await readSheet(download(DESC, 'osca-descriptions.xlsx', 'OSCA_DESC_FILE'), 'Table 1');
const wanted = new Set(Object.values(mapping).map((m) => m.osca).filter(Boolean));
const occupations: Record<string, unknown> = {};
for (const r of desc) {
  const id = String(r[0] ?? '');
  if (!wanted.has(id)) continue;
  occupations[id] = { title: r[1], lead: r[3], skillLevel: String(r[7]), tasks: String(r[8]).split(/;\s+/).map((t) => t.trim()).filter(Boolean), url: pageUrl(id) };
}
for (const id of wanted) if (!occupations[id!]) errors.push(`OSCA ${id}: 描述表中没有`);
if (errors.length) { console.error(errors.join('\n')); process.exit(1); }

writeFileSync(new URL('data/source/osca.json', root), JSON.stringify({ retrievedAt: today(), release: 'OSCA 2024 Version 1.0', licence: 'CC BY 4.0', files: [DESC, CORR], correspondence: pairs, occupations }, null, 1) + '\n');
console.log(`OSCA：${Object.keys(occupations).length} 个职业，对照 ${Object.keys(pairs).length} 个 ANZSCO 码`);
