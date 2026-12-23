// 读入库文件并组装发布数据（索引 + 每职业一个详情）。不写时间戳、不联网：同样的输入得到同样的字节。
import { readdirSync } from 'node:fs';
import { parse } from 'yaml';
import { grade, primaryLink, quality, type Detail, type Index, type Occupation, type RoleSkill, type SalaryLink, type SalaryStat, type Skill } from '@cc/shared';
import { at, readJson, readText, sha256 } from './lib/io.js';
import { loadManifest } from './lib/manifest.js';
import { loadRegistry } from './lib/sources.js';
import type { Excluded, NoRange } from './salary-build.js';
import type { GateInput } from './validate/gates.js';

export type OscaFile = {
  retrievedAt: string;
  groups: Record<string, string>;
  correspondence: Record<string, { title: string; osca: { osca: string; partial: boolean }[] }>;
  occupations: Record<string, { title: string; alternativeTitles: string[]; lead: string; licensing: string | null; skillLevel: string; tasks: string[]; url: string }>;
};
export type SalaryFile = { retrievedAt: string; atoCodes: number; noRange: Record<string, NoRange>; excluded: Excluded[]; salaries: SalaryStat[] };
export type Tag = { code: string; anzsco: string; skills: RoleSkill[] };

export const parseZh = (text: string): Record<string, string> =>
  Object.fromEntries(text.split('\n').filter((l) => /^\d+ /.test(l)).map((l) => { const i = l.indexOf(' '); return [l.slice(0, i), l.slice(i + 1).trim()]; }));

const yamlDir = (dir: string): unknown[] =>
  readdirSync(at(dir)).filter((f) => f.endsWith('.yaml')).sort().flatMap((f) => parse(readText(`${dir}/${f}`)) as unknown[]);

export type Parts = {
  osca: OscaFile; salary: SalaryFile; tags: Tag[]; skills: Skill[]; ids: Record<string, string>; aliases: Record<string, string>; zh: Record<string, string>;
  /** OSCA 码 → 人工指定的列表薪资来源（data/curated/primary-links.json） */
  primary: Record<string, string>;
  meta: Index['meta'];
};

/** 纯组装：同样的 Parts 得到同样的 index 与 details */
export function compose({ osca, salary, tags, skills, ids, aliases, zh, primary, meta }: Parts): { index: Index; details: Detail[] } {
  const reverse = new Map<string, { anzsco: string; partial: boolean }[]>();
  for (const [anzsco, c] of Object.entries(osca.correspondence))
    for (const p of c.osca) reverse.set(p.osca, [...(reverse.get(p.osca) ?? []), { anzsco, partial: p.partial }]);
  const stats = new Map(salary.salaries.map((s) => [s.anzsco, s]));
  const dropped = new Map(salary.excluded.map((e) => [e.anzsco, e.reason]));
  const tagged = new Map(tags.map((t) => [t.code, t]));

  const occupations: Occupation[] = [];
  const details: Detail[] = [];
  for (const [code, o] of Object.entries(osca.occupations).sort(([a], [b]) => a.localeCompare(b))) {
    const links: SalaryLink[] = (reverse.get(code) ?? []).sort((a, b) => a.anzsco.localeCompare(b.anzsco)).map(({ anzsco, partial }) => {
      const c = osca.correspondence[anzsco]!;
      const stat = stats.get(anzsco) ?? null;
      const why = dropped.get(anzsco);
      return { anzsco, title: c.title, partial, sharedWith: c.osca.length - 1, stat, ...(stat ? {} : { unavailable: why === 'small-sample' || why === 'no-median' ? why : 'not-in-ato' as const }) };
    });
    const own = tagged.get(code)?.skills ?? [];
    const id = ids[code] ?? '';
    const detail: Detail = { id, code, lead: o.lead, licensing: o.licensing, url: o.url, tasks: o.tasks, links, skills: own };
    const q = quality(links);
    const main = primaryLink(o.title, links, primary[code]);
    const core = own.filter((s) => s.importance === 'core').map((s) => s.skillId);
    const plus = own.filter((s) => s.importance === 'plus').map((s) => s.skillId);
    occupations.push({
      id, code, en: o.title, zh: zh[code] ?? '',
      ...(o.alternativeTitles.length ? { alt: o.alternativeTitles } : {}),
      level: Number(o.skillLevel),
      ...(o.licensing ? { licensed: true as const } : {}),
      grade: grade(q, o.tasks.length > 0, own.length > 0),
      quality: q,
      ...(main?.stat ? { pay: { median: main.stat.salary.median, anzsco: main.anzsco, ...(main.stat.salary.estimated ? { estimated: true as const } : {}) } } : {}),
      ...(core.length ? { core } : {}), ...(plus.length ? { plus } : {}),
      hash: sha256(JSON.stringify(detail)).slice(0, 8),
    });
    details.push(detail);
  }
  const groups = Object.fromEntries(Object.entries(osca.groups).map(([g, en]) => [g, { en, ...(zh[g] ? { zh: zh[g] } : {}) }]));
  return { index: { meta, groups, skills, aliases, occupations }, details };
}

export function assemble(): GateInput {
  const registry = loadRegistry();
  const manifest = loadManifest();
  const salary = readJson<SalaryFile>('data/salaries.json');
  const osca = readJson<OscaFile>('data/source/osca.json');
  const fill = (s: string) => s.replace('{atoYear}', registry.atoYear.replace('-', '–'));
  const parts: Parts = {
    osca, salary,
    tags: yamlDir('data/roles') as Tag[],
    skills: yamlDir('data/skills') as Skill[],
    ids: readJson<Record<string, string>>('data/curated/occupation-ids.json'),
    aliases: readJson<Record<string, string>>('data/curated/aliases.json'),
    zh: parseZh(readText('data/authoring/zh-names.txt')),
    primary: readJson<Record<string, string>>('data/curated/primary-links.json'),
    meta: {
      dataVersion: [salary.retrievedAt, osca.retrievedAt].sort().at(-1)!,
      atoYear: registry.atoYear,
      salaryRetrievedAt: salary.retrievedAt,
      skillsRetrievedAt: osca.retrievedAt,
      attributions: ['ato', 'osca', 'anzsco'].flatMap((k) => {
        const a = registry.attributions[k];
        return a ? [{ name: fill(a.name), licence: a.licence, licenceUrl: a.licenceUrl, url: a.url, text: a.text }] : [];
      }),
    },
  };
  return {
    ...compose(parts), parts, registry, manifest,
    abs: readJson<{ groups: GateInput['abs'] }>('data/source/abs-anzsco.json').groups,
    legacyIds: readJson<string[]>('data/curated/legacy-ids.json'),
    frozen: Object.fromEntries(Object.entries(registry.frozen).map(([id, s]) => [id, readText(s.path)])),
  };
}
