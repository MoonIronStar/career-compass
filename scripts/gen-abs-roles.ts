// 由人工映射 data/authoring/abs-skill-map.yaml + ABS 原文（ANZSCO、OSCA）生成 data/skills、data/roles。
// 每条 quote 必须能在对应职业/单元组的原文中找到，否则失败（出处不可编造）。用法：npm run data:roles
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { parse, stringify } from 'yaml';
import type { RoleSkill, Source } from '@cc/shared';

type Q = { skill: string; quote: string; importance?: 'core' | 'plus' };
type Spec = { skills: Record<string, string>; groups: Record<string, Q[]>; roles: Record<string, { id: string; name: string; industry: string; baseline?: 'all' | 'none' | string[]; skills: Q[]; osca?: Q[] }> };
type Abs = { retrievedAt: string; groups: Record<string, { url: string; tasks: string[]; occupations: Record<string, { description: string }> }> };
type Osca = { retrievedAt: string; occupations: Record<string, { title: string; url: string; tasks: string[] }> };
type Mapping = Record<string, { osca: string | null; match?: 'exact' | 'partial' | 'split'; reason?: string }>;

const root = new URL('../', import.meta.url);
const read = (p: string) => readFileSync(new URL(p, root), 'utf8');
const spec = parse(read('data/authoring/abs-skill-map.yaml')) as Spec;
const abs = JSON.parse(read('data/source/abs-anzsco.json')) as Abs;
const osca = JSON.parse(read('data/source/osca.json')) as Osca;
const mapping = parse(read('data/mapping/anzsco-osca.yaml')) as Mapping;
const errors: string[] = [];

const used = new Set<string>();
const roles = Object.entries(spec.roles).map(([code, r]) => {
  const g = code.slice(0, 4);
  const grp = abs.groups[g];
  const map = mapping[code];
  if (!grp || !map) { errors.push(`${code}: 缺少单元组或 OSCA 映射`); return null; }
  const desc = grp.occupations[code]?.description;
  if (!desc) errors.push(`${code}: ABS 页面无职业描述`);
  const occ = map.osca ? osca.occupations[map.osca] : undefined;
  if (map.osca && !occ) errors.push(`${code}: osca.json 缺少 ${map.osca}`);
  if (occ && !r.osca?.length) errors.push(`${code}: 有 OSCA 映射但没有整理任务`);
  if (!occ && r.osca?.length) errors.push(`${code}: 无 OSCA 映射却整理了任务`);

  const own = new Map<string, RoleSkill>();
  const add = (skill: string, importance: 'core' | 'plus', source: Source) => {
    if (!spec.skills[skill]) errors.push(`${code}: 未登记技能 ${skill}`);
    const cur = own.get(skill);
    if (!cur) own.set(skill, { skillId: skill, importance, sources: [source] });
    else {
      if (importance === 'core') cur.importance = 'core';
      if (!cur.sources.some((s) => s.url === source.url && s.quote === source.quote)) cur.sources.push(source);
    }
  };

  for (const s of r.osca ?? []) {
    const hits = occ?.tasks.filter((t) => t.includes(s.quote)) ?? [];
    if (hits.length !== 1) { errors.push(`${code}/${s.skill}: OSCA 任务应唯一命中，实际 ${hits.length}：${s.quote}`); continue; }
    // 原文以 “May …” 开头的任务是可选项，记为加分
    add(s.skill, s.importance ?? (hits[0]!.startsWith('May ') ? 'plus' : 'core'), { kind: 'osca-task', ref: map.osca!, url: occ!.url, quote: hits[0]!, partial: map.match === 'partial', retrievedAt: osca.retrievedAt });
  }
  for (const s of r.skills) {
    if (!desc?.includes(s.quote)) errors.push(`${code}/${s.skill}: 职业描述中找不到：${s.quote}`);
    add(s.skill, s.importance ?? 'core', { kind: 'anzsco-description', ref: code, url: grp.url, quote: s.quote, retrievedAt: abs.retrievedAt });
  }
  const mode = r.baseline ?? 'all';
  for (const b of spec.groups[g] ?? []) {
    if (!grp.tasks.some((t) => t.includes(b.quote))) errors.push(`组 ${g}/${b.skill}: 任务原文中找不到：${b.quote}`);
    const applies = mode === 'all' || (Array.isArray(mode) && mode.includes(b.skill));
    // 组级任务：本职业已有的技能追加一条出处；否则按基线配置记为「加分」
    if (own.has(b.skill) || applies) add(b.skill, 'plus', { kind: 'anzsco-unit-task', ref: g, url: grp.url, quote: b.quote, retrievedAt: abs.retrievedAt });
  }
  const skills = [...own.values()].sort((a, b) => (a.importance === b.importance ? 0 : a.importance === 'core' ? -1 : 1));
  skills.forEach((s) => used.add(s.skillId));
  const pending = ['岗位招聘要求、工具与编程语言、认证：尚无可引用的官方来源（待核实）'];
  if (!occ) pending.unshift(`OSCA 2024 逐职业任务：${map.reason}（待核实）`);
  return {
    id: r.id, name: r.name, industry: r.industry, summary: desc, anzsco: [code],
    ...(occ ? { osca: { id: map.osca!, title: occ.title, match: map.match!, url: occ.url } } : {}),
    skills, pending,
  };
}).filter(Boolean);

for (const id of Object.keys(spec.skills)) if (!used.has(id)) errors.push(`技能 ${id} 登记了但没有被任何岗位使用`);
for (const code of Object.keys(mapping)) if (!spec.roles[code]) errors.push(`映射 ${code} 没有对应岗位`);
if (errors.length) { console.error(errors.join('\n')); process.exit(1); }

mkdirSync(new URL('data/skills/', root), { recursive: true });
const hdr = '# 由 scripts/gen-abs-roles.ts 从 data/authoring/abs-skill-map.yaml 生成，勿手改。\n';
writeFileSync(new URL('data/skills/it-data.yaml', root), hdr + stringify(Object.entries(spec.skills).map(([id, name]) => ({ id, name })).filter((s) => used.has(s.id))));
writeFileSync(new URL('data/roles/it-data.yaml', root), hdr + stringify(roles, { aliasDuplicateObjects: false }));
console.log(`生成 ${roles.length} 岗位，${used.size} 技能`);
