// ATO Table 14、15 → data/salaries.json。用法：npm run data:salaries（先 data:fetch）
import { existsSync } from 'node:fs';
import { parse } from 'yaml';
import { assessRange, type SalaryStat } from '@cc/shared';
import { at, jsonText, readJson, readText, writeIfChanged } from './lib/io.js';
import { loadManifest, verified } from './lib/manifest.js';
import { loadRegistry } from './lib/sources.js';
import { readSheet } from './lib/xlsx.js';
import { parseBins, parseGroupMedians, parseOccupations } from './parse/ato.js';
import { driftIssues, type Waiver } from './validate/drift.js';

const registry = loadRegistry();
const manifest = loadManifest();
const s14 = registry.sources['ato-table14']!, s15 = registry.sources['ato-table15']!;
const t14 = verified('ato-table14', s14.file, manifest), t15 = verified('ato-table15', s15.file, manifest);

// 岗位码来自映射表（与岗位库同一套 ANZSCO 2022 码）
const codes = Object.keys(parse(readText('data/mapping/anzsco-osca.yaml')) as object).sort();
const occupations = parseOccupations(await readSheet(t15, 'Table 15A'));
const medians = parseGroupMedians(await readSheet(t15, 'Table 15B'));
const { bins } = parseBins(await readSheet(t14, 'Table 14A'));

const missing = codes.filter((c) => !occupations.has(c) || !bins.has(c.slice(0, 4)) || !medians.has(c.slice(0, 4)));
if (missing.length) throw new Error(`ATO 表缺少职业码或分档不完整: ${missing.join(',')}`);

const salaries: SalaryStat[] = codes.map((c) => {
  const o = occupations.get(c)!;
  const g = c.slice(0, 4);
  const f = assessRange(bins.get(g)!, medians.get(g)!, o.median);
  return {
    anzsco: c, year: registry.atoYear, atoTitle: o.title, individuals: o.n,
    salary: { median: o.median, mean: o.mean, estimated: !f.passed, ...(f.passed ? { p25: f.p25, p75: f.p75 } : {}) },
    fit: { unitGroup: g, unitGroupTitle: o.unitTitle, bins: bins.get(g)!, groupMedianTaxableIncome: medians.get(g)!, tvd: f.tvd, fittedMedian: f.fittedMedian, passed: f.passed, ...(f.reason ? { reason: f.reason } : {}) },
    source: s15.url,
  };
});

const previous = existsSync(at('data/salaries.json')) ? readJson<{ salaries: SalaryStat[] }>('data/salaries.json').salaries : [];
const drift = driftIssues(previous, salaries, parse(readText('data/curated/drift-waivers.yaml')) as Waiver[]);
if (drift.length) { console.error(`漂移超阈值，未写入：\n${drift.join('\n')}`); process.exit(1); }

const changed = writeIfChanged('data/salaries.json', jsonText({
  retrievedAt: [manifest['ato-table14']!.retrievedAt, manifest['ato-table15']!.retrievedAt].sort().at(-1),
  licence: registry.attributions.ato!.licence,
  sources: { table14: s14.url, table15: s15.url },
  occupationCoding: 'ANZSCO（6 位码；ATO 表注如此标明，非 OSCA）',
  salaries,
}));
console.log(`薪资 ${salaries.length} 条，区间通过 ${salaries.filter((s) => s.fit!.passed).length}；${changed ? '已更新' : '无变化'}`);
