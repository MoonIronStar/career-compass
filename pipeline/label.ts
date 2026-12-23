// 技能打标命令行。estimate / gold-sample / eval 不需要密钥；propose / run 调用模型，必须给预算上限。
// 用法：npm run label -- <estimate|gold-sample|propose|run|eval> [--groups 26,27 | --groups all | --gold] [--model …] [--max-usd 20]
import { parseArgs } from 'node:util';
import { parse } from 'yaml';
import { at, jsonText, readJson, readText, writeIfChanged } from './lib/io.js';
import { existsSync } from 'node:fs';
import type { OscaFile } from './assemble.js';
import { DEFAULT_MODEL, estimate, labelTasks, mergeVocabulary, MODELS, parseJsonl, serializeCache, uniqueTasks, type CacheEntry, type ModelId, type VocabSkill } from './label/core.js';
import { annotated, evaluate, goldSample, goldTasks, type GoldItem } from './label/eval.js';
import { propose } from './label/propose.js';

const CACHE = 'data/labeling/cache.jsonl';
const GOLD = 'data/labeling/gold.jsonl';

const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: { groups: { type: 'string' }, gold: { type: 'boolean' }, model: { type: 'string' }, 'max-usd': { type: 'string' } },
});
const command = positionals[0];
const fail = (message: string): never => { console.error(message); process.exit(1); };

const config = readJson<{ pilotGroups: string[] }>('data/labeling/config.json');
const osca = readJson<OscaFile>('data/source/osca.json');
const groups = values.groups === 'all' ? [] : values.groups ? values.groups.split(',').map((g) => g.trim()) : config.pilotGroups;
for (const g of groups) if (!osca.groups[g]) fail(`没有这个次大类: ${g}`);
const model = (values.model ?? DEFAULT_MODEL) as ModelId;
if (!(model in MODELS)) fail(`价格表里没有模型 ${model}，可选：${Object.keys(MODELS).join(', ')}`);

const yamlList = (path: string) => (parse(readText(path)) ?? []) as VocabSkill[];
const vocab = mergeVocabulary(yamlList('data/skills/it-data.yaml'), yamlList('data/labeling/vocabulary.yaml'));
const cache = () => (existsSync(at(CACHE)) ? parseJsonl<CacheEntry>(readText(CACHE)) : []);
const gold = () => (existsSync(at(GOLD)) ? parseJsonl<GoldItem>(readText(GOLD)) : []);
const tasks = () => (values.gold ? goldTasks(gold()) : uniqueTasks(osca.occupations, groups));

const budget = () => {
  const n = Number(values['max-usd']);
  if (!(n > 0)) fail('调用模型必须给 --max-usd（美元上限）');
  return n;
};
const client = async () => (await import('./label/anthropic.js')).anthropicModel(model);

if (command === 'estimate') {
  const e = estimate(model, tasks(), vocab);
  console.log(`模型 ${model}；词表 ${vocab.length} 项；任务 ${e.tasks} 条，${e.requests} 次请求，估计约 $${e.usd.toFixed(2)}（以实际 usage 为准）`);
} else if (command === 'gold-sample') {
  if (annotated(gold()).length) fail(`${GOLD} 里已有人工标注，不覆盖`);
  const items = goldSample(osca.occupations, undefined, groups);
  writeIfChanged(GOLD, items.map((i) => JSON.stringify(i) + '\n').join(''));
  console.log(`已写 ${items.length} 条空白样本到 ${GOLD}，请人工填 skills 和 annotator`);
} else if (command === 'run') {
  const maxUsd = budget();
  const r = await labelTasks({ tasks: tasks(), vocab, cache: cache(), model: await client(), maxUsd, save: (e) => { writeIfChanged(CACHE, serializeCache(e)); } });
  console.log(`新打标 ${r.added} 条，缓存命中 ${r.cached} 条，花费约 $${r.usd.toFixed(2)}`);
  if (r.stopped) fail('预算用完，未打完；已完成的结果留在缓存里，加预算后重跑即可续上');
} else if (command === 'propose') {
  const maxUsd = budget();
  if (!groups.length) fail('propose 需要指定次大类');
  const r = await propose(groups.map((group) => ({ group, tasks: uniqueTasks(osca.occupations, [group]) })), vocab, await client(), maxUsd);
  writeIfChanged('data/labeling/candidates.jsonl', r.candidates.map((c) => JSON.stringify(c) + '\n').join(''));
  console.log(`候选 ${r.candidates.length} 项，花费约 $${r.usd.toFixed(2)}；人审后把要的搬进 data/labeling/vocabulary.yaml`);
  if (r.stopped) fail('预算用完，还有次大类没提');
} else if (command === 'eval') {
  const report = evaluate(gold(), cache(), vocab, model);
  writeIfChanged('data/labeling/eval-report.json', jsonText(report));
  console.log(jsonText(report));
  if (!report.pass) fail('评测未通过');
} else fail('用法：npm run label -- <estimate|gold-sample|propose|run|eval>');
