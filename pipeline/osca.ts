// OSCA 描述表 + 官方对照表 → data/source/osca.json（目前仅映射到的职业）。用法：npm run data:osca（先 data:fetch）
import { parse } from 'yaml';
import { jsonText, readText, writeIfChanged } from './lib/io.js';
import { loadManifest, verified } from './lib/manifest.js';
import { loadRegistry } from './lib/sources.js';
import { readSheet } from './lib/xlsx.js';
import { checkMapping, parseCorrespondence, parseDescriptions, type Mapping } from './parse/osca.js';

const registry = loadRegistry();
const manifest = loadManifest();
const desc = registry.sources['osca-descriptions']!, corr = registry.sources['osca-correspondence']!;
const mapping = parse(readText('data/mapping/anzsco-osca.yaml')) as Mapping;
const pairs = parseCorrespondence(await readSheet(verified('osca-correspondence', corr.file, manifest), 'Table 5'));
const all = parseDescriptions(await readSheet(verified('osca-descriptions', desc.file, manifest), 'Table 1'));
const errors = checkMapping(mapping, pairs);

const base = registry.attributions.osca!.url;
const pageUrl = (id: string) => `${base}/browse-classification/${id[0]}/${id.slice(0, 2)}/${id.slice(0, 3)}/${id.slice(0, 4)}/${id}`;
const occupations: Record<string, unknown> = {};
for (const id of [...new Set(Object.values(mapping).map((m) => m.osca).filter((x): x is string => !!x))].sort()) {
  const o = all.get(id);
  if (!o) { errors.push(`OSCA ${id}: 描述表中没有`); continue; }
  occupations[id] = {
    title: o.title, lead: o.lead, skillLevel: o.skillLevel, tasks: o.tasks, url: pageUrl(id),
    // 只在有值时写入：缺省即「描述表里没有列」
    ...(o.alternativeTitles.length ? { alternativeTitles: o.alternativeTitles } : {}),
    ...(o.licensing ? { licensing: o.licensing } : {}),
  };
}
if (errors.length) { console.error(errors.join('\n')); process.exit(1); }

const changed = writeIfChanged('data/source/osca.json', jsonText({
  retrievedAt: [manifest['osca-descriptions']!.retrievedAt, manifest['osca-correspondence']!.retrievedAt].sort().at(-1),
  release: 'OSCA 2024 Version 1.0', licence: registry.attributions.osca!.licence, files: [desc.url, corr.url],
  correspondence: Object.fromEntries(Object.keys(mapping).sort().map((c) => [c, pairs.get(c)])),
  occupations,
}));
console.log(`OSCA：${Object.keys(occupations).length} 个职业；${changed ? '已更新' : '无变化'}`);
