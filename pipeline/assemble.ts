// 读入库文件并组装数据集。不写时间戳、不联网：同样的输入得到同样的字节。
import { readdirSync } from 'node:fs';
import { parse } from 'yaml';
import { at, readJson, readText } from './lib/io.js';
import { loadManifest } from './lib/manifest.js';
import { loadRegistry } from './lib/sources.js';
import type { GateInput } from './validate/gates.js';

const yamlDir = (dir: string): unknown[] =>
  readdirSync(at(dir)).filter((f) => f.endsWith('.yaml')).sort().flatMap((f) => parse(readText(`${dir}/${f}`)) as unknown[]);

export function assemble(): GateInput {
  const registry = loadRegistry();
  const manifest = loadManifest();
  const salaryFile = readJson<{ retrievedAt: string; salaries: unknown[] }>('data/salaries.json');
  const osca = readJson<{ retrievedAt: string; occupations: GateInput['osca'] }>('data/source/osca.json');
  const fill = (s: string) => s.replace('{atoYear}', registry.atoYear.replace('-', '–'));
  const dataset = {
    meta: {
      dataVersion: [salaryFile.retrievedAt, osca.retrievedAt].sort().at(-1),
      atoYear: registry.atoYear,
      salaryRetrievedAt: salaryFile.retrievedAt,
      skillsRetrievedAt: osca.retrievedAt,
      attributions: ['ato', 'osca', 'anzsco'].flatMap((k) => {
        const a = registry.attributions[k];
        return a ? [{ name: fill(a.name), licence: a.licence, licenceUrl: a.licenceUrl, url: a.url, text: a.text }] : [];
      }),
    },
    skills: yamlDir('data/skills'),
    roles: yamlDir('data/roles'),
    salaries: salaryFile.salaries,
  };
  return {
    dataset, registry, manifest, osca: osca.occupations,
    abs: readJson<{ groups: GateInput['abs'] }>('data/source/abs-anzsco.json').groups,
    mappingCodes: Object.keys(parse(readText('data/mapping/anzsco-osca.yaml')) as object),
    legacyIds: readJson<string[]>('data/curated/legacy-ids.json'),
    frozen: Object.fromEntries(Object.entries(registry.frozen).map(([id, s]) => [id, readText(s.path)])),
  };
}
