import { describe, expect, it } from 'vitest';
import { DatasetSchema } from '@cc/shared';
import { createApp, MemoryStore } from './app.js';

// 测试夹具：占位数据，非真实岗位
const src = [{ kind: 'anzsco-description' as const, ref: '111111', quote: 'x', url: 'https://example.test/x', retrievedAt: '2026-01-01' }];
const ds = DatasetSchema.parse({
  meta: { dataVersion: 't', atoYear: '2023-24', builtAt: '2026-01-01T00:00:00Z' },
  skills: [{ id: 'a', name: 'Skill A' }],
  roles: [
    { id: 'r1', name: 'Role One', industry: 'x', anzsco: ['111111'], skills: [] },
    { id: 'r2', name: 'Role Two', industry: 'y', anzsco: ['222222'], skills: [{ skillId: 'a', importance: 'core', sources: src }] },
  ],
  salaries: [
    { anzsco: '111111', year: '2023-24', salary: { median: 80000, estimated: false } },
    { anzsco: '222222', year: '2023-24', salary: { median: 90000, estimated: false } },
  ],
});
const post = (app: ReturnType<typeof createApp>, path: string, body: unknown) =>
  app.request(`/api/v1${path}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });

describe('api', () => {
  const store = new MemoryStore();
  const app = createApp(ds, store);
  it('GET /roles 支持搜索', async () => {
    const r = await app.request('/api/v1/roles?q=two');
    expect(await r.json()).toEqual([{ id: 'r2', name: 'Role Two', industry: 'y', salary: { median: 90000, estimated: false } }]);
  });
  it('GET /roles/:id 404 统一错误体', async () => {
    const r = await app.request('/api/v1/roles/nope');
    expect(r.status).toBe(404);
    expect((await r.json()).error.code).toBe('not_found');
  });
  it('POST /gap', async () => {
    const r = await post(app, '/gap', { fromRoleId: 'r1', toRoleId: 'r2', haveSkillIds: [] });
    const j = await r.json();
    expect(j.missing[0].name).toBe('Skill A');
    expect(j.salaryChange.deltaMedian).toBe(10000);
  });
  it('POST /gap 非法入参 400', async () => {
    expect((await post(app, '/gap', { fromRoleId: 'r1' })).status).toBe(400);
    expect((await post(app, '/gap', { fromRoleId: 'r1', toRoleId: 'zz', haveSkillIds: [] })).status).toBe(400);
  });
  it('events / feedback 落库，评论超长拒绝', async () => {
    const sessionId = crypto.randomUUID();
    expect((await post(app, '/events', { sessionId, type: 'started' })).status).toBe(204);
    expect((await post(app, '/feedback', { sessionId, useful: true })).status).toBe(204);
    expect((await post(app, '/feedback', { sessionId, useful: true, comment: 'x'.repeat(501) })).status).toBe(400);
    expect(store.events).toHaveLength(1);
  });
});

describe('限流与持久化', () => {
  it('超过写入上限返回 429 统一错误体', async () => {
    const app = createApp(ds, new MemoryStore(), { writeLimit: 2 });
    const sessionId = crypto.randomUUID();
    expect((await post(app, '/events', { sessionId, type: 'started' })).status).toBe(204);
    expect((await post(app, '/events', { sessionId, type: 'gap_viewed' })).status).toBe(204);
    const r = await post(app, '/events', { sessionId, type: 'completed' });
    expect(r.status).toBe(429);
    expect((await r.json()).error.code).toBe('rate_limited');
  });
  it('SQLite：完成率与满意度；同会话反馈只计最新一次', async () => {
    const { SqliteStore } = await import('./sqlite-store.js');
    const s = new SqliteStore(':memory:');
    const at = new Date().toISOString();
    for (const id of ['a', 'b', 'c', 'd']) await s.addEvent({ sessionId: id, type: 'started', at });
    await s.addEvent({ sessionId: 'a', type: 'gap_viewed', at }); // 看到清单但没点反馈，也算走完
    await s.addEvent({ sessionId: 'b', type: 'gap_viewed', at });
    await s.addEvent({ sessionId: 'b', type: 'completed', at });
    await s.addEvent({ sessionId: 'zz', type: 'gap_viewed', at }); // 没有 started 的不计入
    await s.addFeedback({ sessionId: 'a', useful: false, at });
    await s.addFeedback({ sessionId: 'a', useful: true, at });
    await s.addFeedback({ sessionId: 'b', useful: true, at });
    expect(s.metrics()).toMatchObject({ started: 4, completed: 2, completionRate: 0.5, feedback: 2, useful: 2, satisfaction: 1 });
  });
});
