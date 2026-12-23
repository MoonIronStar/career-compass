// 技能打标：全部用假模型，不联网、不需要密钥。
import { readdirSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import type Anthropic from '@anthropic-ai/sdk';
import { at, readJson, readText } from '../pipeline/lib/io.js';
import {
  BATCH_SIZE, buildRequest, cacheKey, estimate, labelTasks, mergeVocabulary, parseReply, serializeCache, parseJsonl, taskId, uniqueTasks, vocabularyVersion,
  type CacheEntry, type Model, type ModelRequest, type Task,
} from '../pipeline/label/core.js';
import { evaluate, goldSample, type GoldItem } from '../pipeline/label/eval.js';
import { anthropicModel } from '../pipeline/label/anthropic.js';
import { parseCandidates, propose } from '../pipeline/label/propose.js';
import { publishLabels } from '../pipeline/ops/publish-labels.ts';
import type { Run } from '../pipeline/ops/gh.ts';
import type { OscaFile } from '../pipeline/assemble.js';

const vocab = [{ id: 'alpha', name: '甲' }, { id: 'beta', name: '乙' }];
const usage = { input: 1000, output: 1000, cacheRead: 0, cacheWrite: 0 };
const tasks = (n: number): Task[] => Array.from({ length: n }, (_, i) => ({ taskId: taskId(`task ${i}`), text: `task ${i}` }));

function fake(label: (t: Task) => string[] = () => ['alpha']): Model & { requests: ModelRequest[] } {
  const requests: ModelRequest[] = [];
  return {
    id: 'claude-opus-5-6', requests,
    async complete(req) {
      requests.push(req);
      const asked = JSON.parse(req.user) as Task[];
      return { text: JSON.stringify({ results: asked.map((t) => ({ taskId: t.taskId, skills: label(t) })) }), usage, servedModel: 'claude-opus-5-6' };
    },
  };
}
const run = (model: Model, list: Task[], cache: CacheEntry[] = [], maxUsd = 100, v = vocab) => labelTasks({ tasks: list, vocab: v, cache, model, maxUsd });

describe('打标与缓存', () => {
  it('分批调用；第二次全部命中缓存，不再调模型', async () => {
    const model = fake();
    const list = tasks(BATCH_SIZE + 5);
    const first = await run(model, list);
    expect([first.added, first.cached, model.requests.length]).toEqual([BATCH_SIZE + 5, 0, 2]);
    const again = await run(model, list, parseJsonl<CacheEntry>(serializeCache(first.entries)));
    expect([again.added, again.cached, again.usd, model.requests.length]).toEqual([0, BATCH_SIZE + 5, 0, 2]);
  });
  it('缓存键随任务原文、词表、模型变化', async () => {
    const v = vocabularyVersion(vocab);
    const keys = new Set([cacheKey('a', v, 'm'), cacheKey('b', v, 'm'), cacheKey('a', vocabularyVersion([...vocab, { id: 'c', name: '丙' }]), 'm'), cacheKey('a', v, 'n')]);
    expect(keys.size).toBe(4);
    const done = await run(fake(), tasks(3));
    const changed = await run(fake(), tasks(3), done.entries, 100, [...vocab, { id: 'gamma', name: '丙' }]);
    expect(changed.added).toBe(3);
  });
  it('缓存序列化与写入顺序无关', async () => {
    const { entries } = await run(fake(), tasks(5));
    expect(serializeCache([...entries].reverse())).toBe(serializeCache(entries));
  });
  it('超预算前停下，已打完的批次经 save 落盘', async () => {
    const saved: number[] = [];
    const model = fake();
    const r = await labelTasks({ tasks: tasks(BATCH_SIZE * 3), vocab, cache: [], model, maxUsd: 0.35, save: (e) => saved.push(e.length) });
    expect(r.stopped).toBe('budget');
    expect(model.requests.length).toBeLessThan(3);
    expect(r.usd).toBeLessThanOrEqual(0.35);
    expect(saved.at(-1) ?? 0).toBe(r.added);
    expect((await run(fake(), tasks(3), [], 0.001)).added).toBe(0);
  });
  it('中途出错，之前的批次已经保存', async () => {
    let calls = 0;
    const good = fake();
    const flaky: Model = { id: good.id, complete: (r) => (++calls === 2 ? Promise.reject(new Error('断线')) : good.complete(r)) };
    let saved: CacheEntry[] = [];
    await expect(labelTasks({ tasks: tasks(BATCH_SIZE * 2), vocab, cache: [], model: flaky, maxUsd: 100, save: (e) => { saved = e; } })).rejects.toThrow('断线');
    expect(saved).toHaveLength(BATCH_SIZE);
  });
  it('模型输出按不可信处理', () => {
    const list = tasks(2);
    const reply = (...results: [string, string[]][]) => JSON.stringify({ results: results.map(([taskId, skills]) => ({ taskId, skills })) });
    const [a, b] = [list[0]!.taskId, list[1]!.taskId];
    expect(parseReply(reply([a, ['beta']], [b, []]), list, vocab).get(a)).toEqual(['beta']);
    expect(() => parseReply(reply([a, ['zzz']], [b, []]), list, vocab)).toThrow(/词表外/);
    expect(() => parseReply(reply([a, []]), list, vocab)).toThrow(/漏了/);
    expect(() => parseReply(reply([a, []], [a, []], [b, []]), list, vocab)).toThrow(/重复/);
    expect(() => parseReply(reply([a, []], [b, []], ['nope', []]), list, vocab)).toThrow(/没问过/);
    expect(() => parseReply(reply([a, ['alpha', 'alpha']], [b, []]), list, vocab)).toThrow(/过多或重复/);
    expect(() => parseReply('{}', list, vocab)).toThrow();
  });
  it('请求里 skills 限定在词表内', () => {
    expect(JSON.stringify(buildRequest(tasks(1), vocab).schema)).toContain('"enum":["alpha","beta"]');
  });
});

describe('词表与任务', () => {
  it('人工整理的技能并入词表；重复或格式错误失败', () => {
    expect(mergeVocabulary([vocab[1]!], [vocab[0]!]).map((s) => s.id)).toEqual(['alpha', 'beta']);
    expect(() => mergeVocabulary(vocab, [{ id: 'alpha', name: '别名' }])).toThrow(/重复/);
    expect(() => mergeVocabulary(vocab, [{ id: 'new', name: '甲' }])).toThrow(/重复/);
    expect(() => mergeVocabulary([], [{ id: 'Bad Id', name: 'x' }])).toThrow(/格式/);
  });
  it('任务按原文去重，可按次大类筛选；费用估计随任务数增加', () => {
    const occ = { '261111': { tasks: ['x', 'y'] }, '271111': { tasks: ['x', 'z'] } };
    expect(uniqueTasks(occ).map((t) => t.text).sort()).toEqual(['x', 'y', 'z']);
    expect(uniqueTasks(occ, ['27']).map((t) => t.text).sort()).toEqual(['x', 'z']);
    expect(estimate('claude-opus-5-6', tasks(100), vocab).usd).toBeGreaterThan(estimate('claude-opus-5-6', tasks(10), vocab).usd);
  });
  it('试点次大类都存在', () => {
    const osca = readJson<OscaFile>('data/source/osca.json');
    for (const g of readJson<{ pilotGroups: string[] }>('data/labeling/config.json').pilotGroups) expect(osca.groups[g], g).toBeDefined();
  });
});

describe('金标准与评测', () => {
  const osca = readJson<OscaFile>('data/source/osca.json');
  it('抽样确定、分层、不含任何标注', () => {
    const a = goldSample(osca.occupations);
    expect(a).toEqual(goldSample(osca.occupations));
    expect(a).toHaveLength(300);
    expect(new Set(a.map((g) => g.taskId)).size).toBe(300);
    expect(new Set(a.map((g) => g.group)).size).toBe(8);
    expect(a.every((g) => g.skills === null && g.annotator === '')).toBe(true);
  });
  it('仓库里的金标准文件：任务原文都能对上', () => {
    const texts = new Set(uniqueTasks(osca.occupations).map((t) => t.text));
    for (const g of parseJsonl<GoldItem>(readText('data/labeling/gold.jsonl'))) {
      expect(texts.has(g.text)).toBe(true);
      expect(taskId(g.text)).toBe(g.taskId);
    }
  });
  const gold = (skills: string[] | null): GoldItem[] => tasks(10).map((t) => ({ ...t, group: '1', skills, annotator: skills ? '甲' : '' }));
  it('精确率、召回与门槛', async () => {
    const list = tasks(10);
    const perfect = await run(fake(), list);
    expect(evaluate(gold(['alpha']), perfect.entries, vocab, 'claude-opus-5-6', 10)).toMatchObject({ precision: 1, recall: 1, pass: true });
    const noisy = await run(fake(() => ['alpha', 'beta']), list);
    expect(evaluate(gold(['alpha']), noisy.entries, vocab, 'claude-opus-5-6', 10)).toMatchObject({ precision: 0.5, recall: 1, pass: false });
    const timid = await run(fake(() => []), list);
    expect(evaluate(gold(['alpha']), timid.entries, vocab, 'claude-opus-5-6', 10)).toMatchObject({ recall: 0, pass: false });
  });
  it('样本不足、没打标、词表外标注都不通过', async () => {
    const { entries } = await run(fake(), tasks(10));
    expect(evaluate(gold(null), entries, vocab, 'claude-opus-5-6', 10).problems.join()).toMatch(/只有 0 条/);
    expect(evaluate(gold(['alpha']), [], vocab, 'claude-opus-5-6', 10).problems.join()).toMatch(/缺少/);
    expect(evaluate(gold(['zzz']), entries, vocab, 'claude-opus-5-6', 10).problems.join()).toMatch(/词表外/);
    expect(evaluate(gold(['alpha']), entries, vocab, 'claude-opus-5-6').pass).toBe(false);
  });
});

describe('词表候选', () => {
  const list = tasks(3);
  const ids = list.map((t) => t.taskId);
  const reply = JSON.stringify({ skills: [
    { id: 'gamma', name: '丙', taskIds: ids.slice(0, 2) },
    { id: 'alpha', name: '丁', taskIds: ids },
    { id: 'delta', name: '戊', taskIds: [ids[0], 'nope'] },
  ] });
  it('丢掉与词表重复、证据不足两条的候选', () => {
    expect(parseCandidates(reply, '26', list, vocab).map((c) => c.id)).toEqual(['gamma']);
  });
  it('后面的组不重复提名；超预算停下', async () => {
    const model: Model = { id: 'claude-opus-5-6', complete: async () => ({ text: reply, usage, servedModel: 'claude-opus-5-6' }) };
    const two = [{ group: '26', tasks: list }, { group: '27', tasks: list }];
    expect((await propose(two, vocab, model, 100)).candidates).toHaveLength(1);
    expect((await propose(two, vocab, model, 0.001)).stopped).toBe('budget');
  });
});

describe('真实模型适配器（假客户端）', () => {
  const client = (stop_reason: string, captured: unknown[] = []) => ({ beta: { messages: { stream: (params: unknown) => {
    captured.push(params);
    return { finalMessage: async () => ({ stop_reason, model: 'claude-opus-5-6', content: [{ type: 'text', text: '{"results":[]}' }], usage: { input_tokens: 1, output_tokens: 2, cache_read_input_tokens: 3, cache_creation_input_tokens: null } }) };
  } } } }) as unknown as Anthropic;
  it('带结构化输出、提示缓存与拒答回退；用量换算', async () => {
    const captured: unknown[] = [];
    const out = await anthropicModel('claude-opus-5-6', client('end_turn', captured)).complete(buildRequest(tasks(1), vocab));
    expect(out.usage).toEqual({ input: 1, output: 2, cacheRead: 3, cacheWrite: 0 });
    expect(captured[0]).toMatchObject({ model: 'claude-opus-5-6', fallbacks: 'default', output_config: { format: { type: 'json_schema' } }, system: [{ cache_control: { type: 'ephemeral' } }] });
  });
  it.each(['refusal', 'max_tokens', 'schema_enforcement_failed'])('非正常结束（%s）不采用', async (reason) => {
    await expect(anthropicModel('claude-opus-5-6', client(reason)).complete(buildRequest(tasks(1), vocab))).rejects.toThrow(reason);
  });
});

describe('打标工作流', () => {
  it('只有 label-skills 引用模型密钥', () => {
    for (const f of readdirSync(at('.github/workflows'))) expect(readText(`.github/workflows/${f}`).includes('secrets.ANTHROPIC_API_KEY'), f).toBe(f === 'label-skills.yml');
  });
  it('结果开 PR；补丁越界则拒绝', async () => {
    const { mkdtempSync, writeFileSync } = await import('node:fs');
    const { tmpdir } = await import('node:os');
    const dir = mkdtempSync(`${tmpdir()}/labels-`);
    const calls: string[] = [];
    const exec = (files: string): Run => (cmd, args) => {
      calls.push(`${cmd} ${args.join(' ')}`);
      if (args[0] === 'diff') return files;
      return args[0] === 'pr' && args[1] === 'list' ? '[]' : '';
    };
    writeFileSync(`${dir}/data.patch`, '');
    expect(publishLabels(exec(''), dir, 'u')).toBe('no-change');
    writeFileSync(`${dir}/data.patch`, 'x');
    expect(publishLabels(exec('data/labeling/cache.jsonl\n'), dir, 'u')).toBe('opened');
    expect(calls.some((c) => c.startsWith('git push origin data/labels-'))).toBe(true);
    expect(() => publishLabels(exec('.github/workflows/ci.yml\n'), dir, 'u')).toThrow(/以外/);
  });
});
