// 发布闸门：纯函数，输入已组装的数据与来源，返回问题清单；有任何一条就不产出 data.json。
import { assessRange, DatasetSchema, type Dataset } from '@cc/shared';
import { sha256 } from '../lib/io.js';
import type { Manifest } from '../lib/manifest.js';
import type { Registry } from '../lib/sources.js';

export const MIN_INDIVIDUALS = 100;

export type GateInput = {
  dataset: unknown;
  abs: Record<string, { url: string; tasks: string[]; occupations: Record<string, { description: string }> }>;
  osca: Record<string, { url: string; tasks: string[] }>;
  mappingCodes: string[];
  legacyIds: string[];
  registry: Registry;
  manifest: Manifest;
  /** 冻结来源的实际内容 */
  frozen: Record<string, string>;
};

const duplicates = (list: string[]) => [...new Set(list.filter((x, i) => list.indexOf(x) !== i))];
const same = (a: string[], b: string[]) => [...a].sort().join() === [...b].sort().join();

function provenance(ds: Dataset, { abs, osca }: GateInput): string[] {
  const out: string[] = [];
  for (const r of ds.roles) for (const sk of r.skills) for (const src of sk.sources) {
    const label = `出处 ${r.id}/${sk.skillId}/${src.ref}`;
    const unit = abs[r.anzsco[0]!.slice(0, 4)];
    if (src.kind === 'osca-task') {
      // 任务必须整句一致，且来自本岗位映射到的那个职业
      if (src.ref !== r.osca?.id) out.push(`${label}: 不是本岗位的 OSCA 职业`);
      else if (!osca[src.ref]?.tasks.includes(src.quote)) out.push(`${label}: 引用与任务原文不一致`);
      else if (src.url !== osca[src.ref]!.url) out.push(`${label}: 链接不指向该职业`);
      continue;
    }
    const text = src.kind === 'anzsco-unit-task' ? unit?.tasks.join('\n') : unit?.occupations[r.anzsco[0]!]?.description;
    if (!text?.includes(src.quote)) out.push(`${label}: 引用在原文中找不到`);
    else if (src.url !== unit!.url) out.push(`${label}: 链接不指向该单元组`);
  }
  return out;
}

function references(ds: Dataset): string[] {
  const out: string[] = [];
  for (const d of duplicates(ds.skills.map((s) => s.id))) out.push(`重复的技能 id: ${d}`);
  for (const d of duplicates(ds.skills.map((s) => s.name))) out.push(`重复的技能名: ${d}`);
  for (const d of duplicates(ds.roles.map((r) => r.id))) out.push(`重复的岗位 id: ${d}`);
  for (const d of duplicates(ds.salaries.map((s) => s.anzsco))) out.push(`重复的薪资记录: ${d}`);
  const skills = new Set(ds.skills.map((s) => s.id));
  const used = new Set<string>();
  for (const r of ds.roles) {
    for (const d of duplicates(r.skills.map((s) => s.skillId))) out.push(`岗位 ${r.id} 重复列出技能 ${d}`);
    for (const s of r.skills) { used.add(s.skillId); if (!skills.has(s.skillId)) out.push(`岗位 ${r.id} 引用了不存在的技能 ${s.skillId}`); }
  }
  for (const s of skills) if (!used.has(s)) out.push(`技能 ${s} 没有任何岗位使用`);
  return out;
}

function reconciliation(ds: Dataset, { mappingCodes, legacyIds }: GateInput): string[] {
  const out: string[] = [];
  if (!same(ds.roles.map((r) => r.anzsco[0]!), mappingCodes)) out.push('对账：岗位与映射表的职业码不一致');
  if (!same(ds.salaries.map((s) => s.anzsco), mappingCodes)) out.push('对账：薪资与映射表的职业码不一致');
  const ids = new Set(ds.roles.map((r) => r.id));
  for (const id of legacyIds) if (!ids.has(id)) out.push(`旧链接失效：岗位 ${id} 不存在也没有别名`);
  return out;
}

function salaries(ds: Dataset): string[] {
  const out: string[] = [];
  for (const s of ds.salaries) {
    if ((s.individuals ?? 0) < MIN_INDIVIDUALS) out.push(`薪资 ${s.anzsco}: 样本 ${s.individuals ?? 0} < ${MIN_INDIVIDUALS}，不得显示`);
    if (!s.fit) { out.push(`薪资 ${s.anzsco}: 缺少区间拟合记录`); continue; }
    const f = assessRange(s.fit.bins, s.fit.groupMedianTaxableIncome, s.salary.median);
    const expected = f.passed ? [f.p25, f.p75] : [undefined, undefined];
    if (f.tvd !== s.fit.tvd || f.passed !== s.fit.passed || s.salary.estimated === f.passed || s.salary.p25 !== expected[0] || s.salary.p75 !== expected[1])
      out.push(`薪资 ${s.anzsco}: 区间结论无法由分档人数复算`);
  }
  return out;
}

function sources(ds: Dataset, { registry, manifest, frozen }: GateInput): string[] {
  const out: string[] = [];
  const used = new Set([...Object.values(registry.sources), ...Object.values(registry.frozen)].map((s) => s.attribution));
  for (const key of used) {
    const a = registry.attributions[key];
    if (!a) out.push(`来源缺少许可署名: ${key}`);
    else if (!ds.meta.attributions.some((x) => x.url === a.url && x.licence === a.licence)) out.push(`页面缺少署名: ${key}`);
  }
  for (const [id, s] of Object.entries(registry.sources)) {
    if (!manifest[id]) out.push(`清单缺少来源 ${id}`);
    else if (manifest[id]!.url !== s.url) out.push(`来源 ${id} 网址已改，需重新 data:fetch`);
  }
  for (const id of Object.keys(registry.frozen)) {
    if (sha256(frozen[id] ?? '') !== manifest[id]?.sha256) out.push(`冻结来源 ${id} 内容与清单指纹不符`);
  }
  return out;
}

export function runGates(input: GateInput): string[] {
  const parsed = DatasetSchema.safeParse(input.dataset);
  if (!parsed.success) return parsed.error.issues.map((i) => `结构 ${i.path.join('.')}: ${i.message}`);
  const ds = parsed.data;
  return [...references(ds), ...provenance(ds, input), ...reconciliation(ds, input), ...salaries(ds), ...sources(ds, input)];
}

/** 过期只告警：旧数据仍然正确，只是该去看看有没有新版本 */
export function staleWarnings(registry: Registry, manifest: Manifest, today: Date): string[] {
  return Object.entries(registry.sources).flatMap(([id, s]) => {
    const got = manifest[id]?.retrievedAt;
    if (!got) return [];
    const days = Math.floor((today.getTime() - Date.parse(got)) / 86_400_000);
    return days > s.staleAfterDays ? [`来源 ${id} 已 ${days} 天没有新内容（阈值 ${s.staleAfterDays}）`] : [];
  });
}
