import { describe, expect, it } from 'vitest';
import { DatasetSchema } from '@cc/shared';
import { createApp, MemoryStore } from './app.js';

// 测试夹具：占位数据，非真实岗位
const src = [{ url: 'https://example.test/x', retrievedAt: '2026-01-01' }];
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
