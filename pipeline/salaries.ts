// ATO Table 14、15 → data/salaries.json（全部职业码）。用法：npm run data:salaries（先 data:fetch 与 data:osca）
import { existsSync } from 'node:fs';
import { parse } from 'yaml';
import type { SalaryStat } from '@cc/shared';
import { at, jsonText, readJson, readText, writeIfChanged } from './lib/io.js';
import { loadManifest, verified } from './lib/manifest.js';
import { loadRegistry } from './lib/sources.js';
import { readSheet } from './lib/xlsx.js';
import { parseBins, parseGroupMedians, parseOccupations } from './parse/ato.js';
import { buildSalaries } from './salary-build.js';
import { driftIssues, type Waiver } from './validate/drift.js';

const registry = loadRegistry();
const manifest = loadManifest();
const s14 = registry.sources['ato-table14']!, s15 = registry.sources['ato-table15']!;
const t14 = verified('ato-table14', s14.file, manifest), t15 = verified('ato-table15', s15.file, manifest);

const correspondence = readJson<{ correspondence: Record<string, unknown> }>('data/source/osca.json').correspondence;
const { bins, suppressed } = parseBins(await readSheet(t14, 'Table 14A'));
const result = buildSalaries({
  year: registry.atoYear, source: s15.url,
  occupations: parseOccupations(await readSheet(t15, 'Table 15A')),
  medians: parseGroupMedians(await readSheet(t15, 'Table 15B')),
  bins, suppressed, known: new Set(Object.keys(correspondence)),
});

const previous = existsSync(at('data/salaries.json')) ? readJson<{ salaries: SalaryStat[] }>('data/salaries.json').salaries : [];
const drift = driftIssues(previous, result.salaries, parse(readText('data/curated/drift-waivers.yaml')) as Waiver[]);
if (drift.length) { console.error(`漂移超阈值，未写入：\n${drift.join('\n')}`); process.exit(1); }

const changed = writeIfChanged('data/salaries.json', jsonText({
  retrievedAt: [manifest['ato-table14']!.retrievedAt, manifest['ato-table15']!.retrievedAt].sort().at(-1),
  licence: registry.attributions.ato!.licence,
  sources: { table14: s14.url, table15: s15.url },
  occupationCoding: 'ANZSCO（6 位码；ATO 表注如此标明，非 OSCA）',
  ...result,
}));
console.log(`薪资 ${result.salaries.length} 条（区间通过 ${result.salaries.filter((s) => !s.salary.estimated).length}），不取用 ${result.excluded.length} 个职业码；${changed ? '已更新' : '无变化'}`);
