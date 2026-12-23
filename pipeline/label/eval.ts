// 金标准抽样与评测。金标准只能由人填：这里只出空白表，从不写入任何模型结果。
import { createHash } from 'node:crypto';
import { cacheKey, taskId, vocabularyVersion, promptVersion, type CacheEntry, type Task, type VocabSkill } from './core.js';

export const GOLD_SIZE = 300;
export const MIN_PRECISION = 0.9;
export const MIN_RECALL = 0.8;

export type GoldItem = { taskId: string; group: string; text: string; skills: string[] | null; annotator: string };

const order = (s: string) => createHash('sha256').update(s).digest('hex');

/** 按大类（首位码）任务量分层，组内按哈希取样：同样的输入总是同样的 300 条 */
export function goldSample(occupations: Record<string, { tasks: string[] }>, size = GOLD_SIZE, groups: string[] = []): GoldItem[] {
  const strata = new Map<string, Map<string, string>>();
  const seen = new Set<string>();
  for (const [code, o] of Object.entries(occupations).sort(([a], [b]) => a.localeCompare(b))) {
    if (groups.length && !groups.some((g) => code.startsWith(g))) continue;
    for (const text of o.tasks) {
      const id = taskId(text);
      if (seen.has(id)) continue;
      seen.add(id);
      const g = code.slice(0, 1);
      if (!strata.has(g)) strata.set(g, new Map());
      strata.get(g)!.set(id, text);
    }
  }
  const total = seen.size;
  const n = Math.min(size, total);
  // 最大余数法分配名额
  const quota = [...strata].map(([g, m]) => ({ g, base: Math.floor((m.size * n) / total), rest: ((m.size * n) / total) % 1 }));
  let left = n - quota.reduce((s, q) => s + q.base, 0);
  for (const q of [...quota].sort((a, b) => b.rest - a.rest || a.g.localeCompare(b.g))) if (left-- > 0) q.base++;
  return quota.sort((a, b) => a.g.localeCompare(b.g)).flatMap(({ g, base }) =>
    [...strata.get(g)!].sort(([a], [b]) => order(a).localeCompare(order(b))).slice(0, base)
      .map(([id, text]) => ({ taskId: id, group: g, text, skills: null, annotator: '' })));
}

export const annotated = (gold: GoldItem[]) => gold.filter((g): g is GoldItem & { skills: string[] } => Array.isArray(g.skills) && g.annotator.trim() !== '');
export const goldTasks = (gold: GoldItem[]): Task[] => gold.map(({ taskId, text }) => ({ taskId, text }));

export type EvalReport = {
  vocabulary: string; prompt: string; model: string;
  items: number; truePositive: number; falsePositive: number; falseNegative: number;
  precision: number; recall: number; pass: boolean; problems: string[];
};

export function evaluate(gold: GoldItem[], cache: CacheEntry[], vocab: VocabSkill[], model: string, minItems = GOLD_SIZE): EvalReport {
  const version = vocabularyVersion(vocab);
  const byKey = new Map(cache.map((e) => [e.key, e]));
  const known = new Set(vocab.map((s) => s.id));
  const problems: string[] = [];
  const items = annotated(gold);
  if (items.length < minItems) problems.push(`人工标注只有 ${items.length} 条，需要 ${minItems} 条`);
  let tp = 0, fp = 0, fn = 0, missing = 0;
  for (const g of items) {
    if (taskId(g.text) !== g.taskId) problems.push(`任务原文与 id 不符: ${g.taskId}`);
    for (const s of g.skills) if (!known.has(s)) problems.push(`金标准含词表外的技能 ${s}（${g.taskId}）`);
    const hit = byKey.get(cacheKey(g.text, version, model));
    if (!hit) { missing++; continue; }
    const want = new Set(g.skills);
    for (const s of hit.skills) if (want.has(s)) tp++; else fp++;
    for (const s of want) if (!hit.skills.includes(s)) fn++;
  }
  if (missing) problems.push(`${missing} 条缺少当前词表、提示词和模型下的打标结果`);
  const precision = tp + fp ? tp / (tp + fp) : 0;
  const recall = tp + fn ? tp / (tp + fn) : 0;
  return {
    vocabulary: version, prompt: promptVersion, model,
    items: items.length, truePositive: tp, falsePositive: fp, falseNegative: fn,
    precision: Math.round(precision * 1000) / 1000, recall: Math.round(recall * 1000) / 1000,
    pass: !problems.length && precision >= MIN_PRECISION && recall >= MIN_RECALL,
    problems,
  };
}
