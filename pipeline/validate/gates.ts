// 发布闸门：纯函数，输入组装好的数据与来源，返回问题清单；有任何一条就不产出发布文件。
import { gzipSync } from 'node:zlib';
import { assessRange, DetailSchema, grade, IndexSchema, MIN_INDIVIDUALS, primaryLink, quality, type Detail, type Index } from '@cc/shared';
import type { Parts } from '../assemble.js';
import { sha256 } from '../lib/io.js';
import type { Manifest } from '../lib/manifest.js';
import type { Registry } from '../lib/sources.js';

/** gzip 后的体积预算 */
export const BUDGET = { index: 150_000, detail: 20_000 } as const;

export type GateInput = {
  index: Index;
  details: Detail[];
  parts: Parts;
  abs: Record<string, { url: string; tasks: string[]; occupations: Record<string, { description: string }> }>;
  legacyIds: string[];
  registry: Registry;
  manifest: Manifest;
  /** 冻结来源的实际内容 */
  frozen: Record<string, string>;
};

const duplicates = (list: string[]) => [...new Set(list.filter((x, i) => list.indexOf(x) !== i))];

function references({ index, details }: GateInput): string[] {
  const out: string[] = [];
  for (const d of duplicates(index.skills.map((s) => s.id))) out.push(`重复的技能 id: ${d}`);
  for (const d of duplicates(index.skills.map((s) => s.name))) out.push(`重复的技能名: ${d}`);
  for (const d of duplicates(index.occupations.map((o) => o.id))) out.push(`重复的职业 id: ${d}`);
  for (const d of duplicates(index.occupations.map((o) => o.code))) out.push(`重复的职业码: ${d}`);
  const skills = new Set(index.skills.map((s) => s.id));
  const used = new Set<string>();
  for (const d of details) {
    for (const x of duplicates(d.skills.map((s) => s.skillId))) out.push(`职业 ${d.id} 重复列出技能 ${x}`);
    for (const s of d.skills) { used.add(s.skillId); if (!skills.has(s.skillId)) out.push(`职业 ${d.id} 引用了不存在的技能 ${s.skillId}`); }
  }
  for (const s of skills) if (!used.has(s)) out.push(`技能 ${s} 没有任何职业使用`);
  for (const o of index.occupations) if (!o.zh) out.push(`职业 ${o.code} 缺少中文名`);
  for (const g of Object.keys(index.groups)) if (!index.groups[g]!.zh) out.push(`分类 ${g} 缺少中文名`);
  return out;
}

function reconciliation({ index, details, parts, legacyIds }: GateInput): string[] {
  const out: string[] = [];
  const { osca, salary, ids, aliases, tags } = parts;
  const sources = Object.keys(osca.occupations).length;
  if (index.occupations.length !== sources || details.length !== sources) out.push(`对账：来源 ${sources} 个职业，发布 ${index.occupations.length} 条索引、${details.length} 个详情`);
  const live = new Set(index.occupations.map((o) => o.id));
  for (const [code, id] of Object.entries(ids)) if (!live.has(id)) out.push(`对账：已分配的 id ${id}（${code}）不在发布数据里`);
  for (const [from, to] of Object.entries(aliases)) {
    if (live.has(from)) out.push(`跳转 ${from} 与现有职业重名`);
    if (!live.has(to)) out.push(`跳转 ${from} 指向不存在的 ${to}`);
  }
  for (const id of legacyIds) if (!live.has(id) && !aliases[id]) out.push(`旧链接失效：${id} 不存在也没有跳转`);
  for (const [code, anzsco] of Object.entries(parts.primary)) if (!details.find((d) => d.code === code)?.links.some((l) => l.anzsco === anzsco && l.stat)) out.push(`指定的薪资来源无效：${code} → ${anzsco}`);
  for (const t of tags) if (!osca.occupations[t.code]) out.push(`人工技能指向不存在的职业 ${t.code}`);
  // ATO 的每个职业码要么有薪资记录，要么带原因排除
  if (salary.salaries.length + salary.excluded.length !== salary.atoCodes) out.push(`对账：ATO ${salary.atoCodes} 个职业码，记录 ${salary.salaries.length} + 排除 ${salary.excluded.length} 不相等`);
  for (const d of duplicates([...salary.salaries, ...salary.excluded].map((s) => s.anzsco))) out.push(`重复的薪资记录: ${d}`);
  return out;
}

function provenance({ details, parts, abs }: GateInput): string[] {
  const out: string[] = [];
  for (const d of details) {
    const source = parts.osca.occupations[d.code];
    if (!source || d.tasks.join('\n') !== source.tasks.join('\n') || d.lead !== source.lead) out.push(`出处 ${d.id}: 任务或职业说明与原文不一致`);
    const anzsco = new Set(d.links.map((l) => l.anzsco));
    for (const sk of d.skills) for (const src of sk.sources) {
      const label = `出处 ${d.id}/${sk.skillId}/${src.ref}`;
      if (src.kind === 'osca-task') {
        // 任务必须整句一致，且来自本职业
        if (src.ref !== d.code) out.push(`${label}: 不是本职业的任务`);
        else if (!d.tasks.includes(src.quote)) out.push(`${label}: 引用与任务原文不一致`);
        else if (src.url !== d.url) out.push(`${label}: 链接不指向该职业`);
        continue;
      }
      const code = [...anzsco].find((a) => (src.kind === 'anzsco-unit-task' ? a.startsWith(src.ref) : a === src.ref));
      const unit = code ? abs[code.slice(0, 4)] : undefined;
      const text = src.kind === 'anzsco-unit-task' ? unit?.tasks.join('\n') : unit?.occupations[src.ref]?.description;
      if (!code) out.push(`${label}: 出处不是本职业对应的 ANZSCO`);
      else if (!text?.includes(src.quote)) out.push(`${label}: 引用在原文中找不到`);
      else if (src.url !== unit!.url) out.push(`${label}: 链接不指向该单元组`);
    }
  }
  return out;
}

function salaries({ parts }: GateInput): string[] {
  const out: string[] = [];
  const { salaries: list, noRange } = parts.salary;
  for (const s of list) {
    if ((s.individuals ?? 0) < MIN_INDIVIDUALS) out.push(`薪资 ${s.anzsco}: 样本 ${s.individuals ?? 0} < ${MIN_INDIVIDUALS}，不得显示`);
    if (!s.fit) {
      if (!noRange[s.anzsco.slice(0, 4)] || !s.salary.estimated || s.salary.p25 != null) out.push(`薪资 ${s.anzsco}: 没有分档记录却未标估算或未写原因`);
      continue;
    }
    const f = assessRange(s.fit.bins, s.fit.groupMedianTaxableIncome, s.salary.median);
    const expected = f.passed ? [f.p25, f.p75] : [undefined, undefined];
    if (f.tvd !== s.fit.tvd || f.passed !== s.fit.passed || s.salary.estimated === f.passed || s.salary.p25 !== expected[0] || s.salary.p75 !== expected[1])
      out.push(`薪资 ${s.anzsco}: 区间结论无法由分档人数复算`);
  }
  return out;
}

/** 页面上显示的口径与分档必须能从详情复算 */
function grading({ index, details, parts }: GateInput): string[] {
  const byId = new Map(details.map((d) => [d.id, d]));
  return index.occupations.flatMap((o) => {
    const d = byId.get(o.id);
    if (!d) return [`职业 ${o.id} 没有详情`];
    const q = quality(d.links);
    const main = primaryLink(o.en, d.links, parts.primary[o.code]);
    const bad: string[] = [];
    if (o.quality !== q) bad.push(`职业 ${o.id}: 薪资口径应为 ${q}`);
    if (o.grade !== grade(q, d.tasks.length > 0, d.skills.length > 0)) bad.push(`职业 ${o.id}: 分档不对`);
    if (o.pay?.median !== main?.stat?.salary.median || o.pay?.anzsco !== (main?.stat ? main.anzsco : undefined)) bad.push(`职业 ${o.id}: 列表薪资与来源不一致`);
    if ((o.core?.length ?? 0) + (o.plus?.length ?? 0) !== d.skills.length) bad.push(`职业 ${o.id}: 索引技能与详情不一致`);
    if (o.hash !== sha256(JSON.stringify(d)).slice(0, 8)) bad.push(`职业 ${o.id}: 详情指纹不符`);
    return bad;
  });
}

function budget({ index, details }: GateInput): string[] {
  const size = (v: unknown) => gzipSync(JSON.stringify(v)).length;
  const out = size(index) > BUDGET.index ? [`体积：索引 gzip ${size(index)} > ${BUDGET.index}`] : [];
  for (const d of details) if (size(d) > BUDGET.detail) out.push(`体积：${d.id} gzip ${size(d)} > ${BUDGET.detail}`);
  return out;
}

function sources({ index, registry, manifest, frozen }: GateInput): string[] {
  const out: string[] = [];
  const used = new Set([...Object.values(registry.sources), ...Object.values(registry.frozen)].map((s) => s.attribution));
  for (const key of used) {
    const a = registry.attributions[key];
    if (!a) out.push(`来源缺少许可署名: ${key}`);
    else if (!index.meta.attributions.some((x) => x.url === a.url && x.licence === a.licence)) out.push(`页面缺少署名: ${key}`);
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
  const parsed = [IndexSchema.safeParse(input.index), ...input.details.map((d) => DetailSchema.safeParse(d))];
  const broken = parsed.flatMap((p, n) => (p.success ? [] : p.error.issues.map((i) => `结构 ${n ? input.details[n - 1]!.code : '索引'}.${i.path.join('.')}: ${i.message}`)));
  if (broken.length) return broken.slice(0, 50);
  return [...references(input), ...reconciliation(input), ...provenance(input), ...salaries(input), ...grading(input), ...budget(input), ...sources(input)];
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
