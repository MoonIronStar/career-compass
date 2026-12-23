// OSCA 描述表 + 官方对照表 → data/source/osca.json（全部职业），并给新职业分配页面 id。用法：npm run data:osca（先 data:fetch）
import { parse } from 'yaml';
import { assignIds } from './ids.js';
import { jsonText, readJson, readText, writeIfChanged } from './lib/io.js';
import { loadManifest, verified } from './lib/manifest.js';
import { loadRegistry } from './lib/sources.js';
import { readSheet } from './lib/xlsx.js';
import { parseGroups } from './parse/groups.js';
import { checkMapping, parseCorrespondence, parseDescriptions, type Mapping } from './parse/osca.js';

const registry = loadRegistry();
const manifest = loadManifest();
const desc = registry.sources['osca-descriptions']!, corr = registry.sources['osca-correspondence']!;
const mapping = parse(readText('data/mapping/anzsco-osca.yaml')) as Mapping;
const descFile = verified('osca-descriptions', desc.file, manifest);
const pairs = parseCorrespondence(await readSheet(verified('osca-correspondence', corr.file, manifest), 'Table 5'));
const all = parseDescriptions(await readSheet(descFile, 'Table 1'));
const groups = parseGroups(await readSheet(descFile, 'Table 2'));

const errors = checkMapping(mapping, pairs);
for (const [a, list] of pairs) for (const p of list) if (!all.has(p.osca)) errors.push(`对照表 ${a} → ${p.osca}: 描述表中没有`);
for (const id of all.keys()) for (const n of [2, 3]) if (!groups.has(id.slice(0, n))) errors.push(`OSCA ${id}: 缺少分类 ${id.slice(0, n)}`);
if (errors.length) { console.error(errors.join('\n')); process.exit(1); }

const base = registry.attributions.osca!.url;
const pageUrl = (id: string) => `${base}/browse-classification/${id[0]}/${id.slice(0, 2)}/${id.slice(0, 3)}/${id.slice(0, 4)}/${id}`;
const sorted = <T>(m: Map<string, T>) => [...m].sort(([a], [b]) => a.localeCompare(b));

const changed = writeIfChanged('data/source/osca.json', jsonText({
  retrievedAt: [manifest['osca-descriptions']!.retrievedAt, manifest['osca-correspondence']!.retrievedAt].sort().at(-1),
  release: 'OSCA 2024 Version 1.0', licence: registry.attributions.osca!.licence, files: [desc.url, corr.url],
  groups: Object.fromEntries(sorted(groups).filter(([id]) => id.length <= 3)),
  correspondence: Object.fromEntries(sorted(pairs).map(([a, l]) => [a, { title: l[0]!.anzscoTitle, osca: l.map((p) => ({ osca: p.osca, partial: p.partial })) }])),
  occupations: Object.fromEntries(sorted(all).map(([id, o]) => [id, { ...o, url: pageUrl(id) }])),
}));

const registryPath = 'data/curated/occupation-ids.json';
const aliases = readJson<Record<string, string>>('data/curated/aliases.json');
writeIfChanged(registryPath, jsonText(assignIds(readJson(registryPath), new Map([...all].map(([k, o]) => [k, o.title])), Object.keys(aliases))));
console.log(`OSCA：${all.size} 个职业；${changed ? '已更新' : '无变化'}`);
