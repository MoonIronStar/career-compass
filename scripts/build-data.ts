import { readdirSync, readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { parse } from 'yaml';
import { DatasetSchema, RoleSchema, SkillSchema, SalaryStatSchema } from '@cc/shared';
import { z } from 'zod';

const root = new URL('..', import.meta.url).pathname;
const readYamlDir = (dir: string) =>
  readdirSync(join(root, dir)).filter((f) => f.endsWith('.yaml')).sort()
    .flatMap((f) => {
      const data = parse(readFileSync(join(root, dir, f), 'utf8'));
      return (Array.isArray(data) ? data : [data]).map((d) => ({ file: `${dir}/${f}`, data: d }));
    });

const errors: string[] = [];
const parseAll = <T extends z.ZodTypeAny>(items: { file: string; data: unknown }[], schema: T): z.infer<T>[] =>
  items.flatMap(({ file, data }) => {
    const r = schema.safeParse(data);
    if (!r.success) { errors.push(`${file}: ${r.error.issues.map((i) => `${i.path.join('.')} ${i.message}`).join('; ')}`); return []; }
    return [r.data];
  });

const skills = parseAll(readYamlDir('data/skills'), SkillSchema);
const roles = parseAll(readYamlDir('data/roles'), RoleSchema);
const salaryFile = join(root, 'data/salaries.yaml');
const salaries = existsSync(salaryFile) ? z.array(SalaryStatSchema).parse(parse(readFileSync(salaryFile, 'utf8')) ?? []) : [];

// 出处校验：每条引用必须能在对应职业/单元组的已抓取原文里找到
const readJson = (p: string) => JSON.parse(readFileSync(join(root, p), 'utf8'));
const abs = readJson('data/source/abs-anzsco.json').groups;
const osca = readJson('data/source/osca.json').occupations;
for (const r of roles) for (const sk of r.skills) for (const src of sk.sources) {
  const unit = abs[src.ref.slice(0, 4)];
  const texts: string[] = src.kind === 'osca-task' ? osca[src.ref]?.tasks ?? []
    : src.kind === 'anzsco-unit-task' ? unit?.tasks ?? []
    : [unit?.occupations[src.ref]?.description ?? ''];
  if (!texts.some((t) => t.includes(src.quote))) errors.push(`岗位 ${r.id}/${sk.skillId}: 引用在原文中找不到`);
}
const dup = (ids: string[], what: string) => ids.filter((x, i) => ids.indexOf(x) !== i).forEach((x) => errors.push(`重复的${what} id: ${x}`));
dup(skills.map((s) => s.id), '技能'); dup(roles.map((r) => r.id), '岗位');
const skillIds = new Set(skills.map((s) => s.id));
for (const r of roles) {
  for (const s of r.skills) if (!skillIds.has(s.skillId)) errors.push(`岗位 ${r.id} 引用了不存在的技能 ${s.skillId}`);
  for (const c of r.anzsco) if (!salaries.some((x) => x.anzsco === c)) console.warn(`提示：岗位 ${r.id} 的 ANZSCO ${c} 暂无薪资快照`);
}
if (errors.length) { console.error(errors.join('\n')); process.exit(1); }

const meta = { dataVersion: new Date().toISOString().slice(0, 10), atoYear: '2023-24', builtAt: new Date().toISOString() };
const out = DatasetSchema.parse({ meta, skills, roles, salaries });
mkdirSync(join(root, 'dist'), { recursive: true });
writeFileSync(join(root, 'dist/data.json'), JSON.stringify(out));
console.log(`数据校验通过：${skills.length} 技能，${roles.length} 岗位，${salaries.length} 条薪资`);
