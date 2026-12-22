// 由人工映射 data/authoring/abs-skill-map.yaml + ABS 原文 data/source/abs-anzsco.json 生成 data/skills、data/roles。
// 每条 quote 必须是 ABS 原文子串，否则失败（出处不可编造）。用法：npm run data:roles
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { parse, stringify } from 'yaml';

type Q = { skill: string; quote: string; importance?: 'core' | 'plus' };
type Spec = { skills: Record<string, string>; groups: Record<string, Q[]>; roles: Record<string, { id: string; name: string; industry: string; baseline?: 'all' | 'none' | string[]; skills: Q[] }> };
type Abs = { retrievedAt: string; groups: Record<string, { url: string; tasks: string[]; occupations: Record<string, { description: string }> }> };

const root = new URL('../', import.meta.url);
const spec = parse(readFileSync(new URL('data/authoring/abs-skill-map.yaml', root), 'utf8')) as Spec;
const abs = JSON.parse(readFileSync(new URL('data/source/abs-anzsco.json', root), 'utf8')) as Abs;
const errors: string[] = [];

const source = (g: string, quote: string, from: 'tasks' | 'desc', code: string) => ({
  url: abs.groups[g]!.url,
  note: from === 'tasks' ? `ABS ANZSCO 2022 单元组 ${g} Tasks Include：“${quote}”` : `ABS ANZSCO 2022 ${code} 职业描述：“${quote}”`,
  retrievedAt: abs.retrievedAt,
});

const used = new Set<string>();
const roles = Object.entries(spec.roles).map(([code, r]) => {
  const g = code.slice(0, 4);
  const grp = abs.groups[g];
  if (!grp) { errors.push(`缺少单元组 ${g}`); return null; }
  const desc = grp.occupations[code]?.description;
  if (!desc) errors.push(`${code}: ABS 页面无职业描述`);
  const own = new Map<string, { skillId: string; importance: 'core' | 'plus'; sources: ReturnType<typeof source>[] }>();
  for (const s of r.skills) {
    if (!spec.skills[s.skill]) errors.push(`${code}: 未登记技能 ${s.skill}`);
    if (!desc?.includes(s.quote)) errors.push(`${code}/${s.skill}: 原文中找不到：${s.quote}`);
    own.set(s.skill, { skillId: s.skill, importance: s.importance ?? 'core', sources: [source(g, s.quote, 'desc', code)] });
  }
  const mode = r.baseline ?? 'all';
  for (const b of spec.groups[g] ?? []) {
    if (mode === 'none' || (Array.isArray(mode) && !mode.includes(b.skill)) || own.has(b.skill)) continue;
    if (!spec.skills[b.skill]) errors.push(`组 ${g}: 未登记技能 ${b.skill}`);
    if (!grp.tasks.some((t) => t.includes(b.quote))) errors.push(`组 ${g}/${b.skill}: 任务原文中找不到：${b.quote}`);
    own.set(b.skill, { skillId: b.skill, importance: 'plus', sources: [source(g, b.quote, 'tasks', code)] });
  }
  // 岗位级技能若同时在组任务中有原文，追加为第二条出处
  for (const b of spec.groups[g] ?? []) {
    const e = own.get(b.skill);
    if (e && e.importance === 'core' && grp.tasks.some((t) => t.includes(b.quote))) e.sources.push(source(g, b.quote, 'tasks', code));
  }
  const skills = [...own.values()].sort((a, b) => (a.importance === b.importance ? 0 : a.importance === 'core' ? -1 : 1));
  skills.forEach((s) => used.add(s.skillId));
  return { id: r.id, name: r.name, industry: r.industry, summary: desc, anzsco: [code], skills };
}).filter(Boolean);

for (const id of Object.keys(spec.skills)) if (!used.has(id)) errors.push(`技能 ${id} 登记了但没有被任何岗位使用`);
if (errors.length) { console.error(errors.join('\n')); process.exit(1); }

mkdirSync(new URL('data/skills/', root), { recursive: true });
const hdr = '# 由 scripts/gen-abs-roles.ts 从 data/authoring/abs-skill-map.yaml 生成，勿手改。\n';
writeFileSync(new URL('data/skills/it-data.yaml', root), hdr + stringify(Object.entries(spec.skills).map(([id, name]) => ({ id, name })).filter((s) => used.has(s.id))));
writeFileSync(new URL('data/roles/it-data.yaml', root), hdr + stringify(roles));
console.log(`生成 ${roles.length} 岗位，${used.size} 技能`);
