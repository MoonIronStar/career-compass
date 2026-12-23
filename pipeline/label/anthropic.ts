// 真实模型实现。只有 label-skills 工作流和本机手动运行会用到；CI 与测试不会走到这里。
import Anthropic from '@anthropic-ai/sdk';
import { MAX_TOKENS, type Model, type ModelId } from './core.js';

export function anthropicModel(id: ModelId, client: Anthropic = new Anthropic()): Model {
  return {
    id,
    async complete({ system, user, schema }) {
      const message = await client.beta.messages.stream({
        model: id,
        max_tokens: MAX_TOKENS,
        // 被安全分类器拒答时，由服务端换模型重跑
        betas: ['server-side-fallback-2026-07-01'],
        fallbacks: 'default',
        output_config: { effort: 'medium', format: { type: 'json_schema', schema } },
        // 词表放在系统提示里并缓存，每批只变任务列表
        system: [{ type: 'text', text: system, cache_control: { type: 'ephemeral' } }],
        messages: [{ role: 'user', content: user }],
      }).finalMessage();
      if (message.stop_reason !== 'end_turn') throw new Error(`模型没有正常结束：${message.stop_reason}`);
      const u = message.usage;
      return {
        text: message.content.map((b) => (b.type === 'text' ? b.text : '')).join(''),
        usage: { input: u.input_tokens, output: u.output_tokens, cacheRead: u.cache_read_input_tokens ?? 0, cacheWrite: u.cache_creation_input_tokens ?? 0 },
        servedModel: message.model,
      };
    },
  };
}
