import { Hono, type MiddlewareHandler } from 'hono';
import { computeGap, roleSalary, EventSchema, FeedbackSchema, GapRequestSchema, type Dataset } from '@cc/shared';

export interface Store {
  addEvent(e: { sessionId: string; type: string; at: string }): Promise<void>;
  addFeedback(f: { sessionId: string; useful: boolean; comment?: string; at: string }): Promise<void>;
}
export class MemoryStore implements Store {
  events: unknown[] = []; feedback: unknown[] = [];
  async addEvent(e: { sessionId: string; type: string; at: string }) { this.events.push(e); }
  async addFeedback(f: { sessionId: string; useful: boolean; comment?: string; at: string }) { this.feedback.push(f); }
}

/** 固定窗口限流（按 IP，进程内）：写入类接口默认每分钟 60 次 */
export function rateLimit(max = 60, windowMs = 60_000, now: () => number = Date.now): MiddlewareHandler {
  const hits = new Map<string, { n: number; reset: number }>();
  return async (c, next) => {
    const t = now();
    if (hits.size > 10_000) for (const [k, v] of hits) if (v.reset <= t) hits.delete(k);
    const ip = c.req.header('x-forwarded-for')?.split(',')[0]?.trim() ?? c.req.header('cf-connecting-ip') ?? 'local';
    const h = hits.get(ip);
    if (!h || h.reset <= t) hits.set(ip, { n: 1, reset: t + windowMs });
    else if (++h.n > max) return c.json({ error: { code: 'rate_limited', message: '请求过于频繁，请稍后再试' } }, 429);
    await next();
  };
}

const err = (code: string, message: string) => ({ error: { code, message } });

export function createApp(ds: Dataset, store: Store, opts: { writeLimit?: number } = {}) {
  const app = new Hono().basePath('/api/v1');
  const limit = rateLimit(opts.writeLimit ?? 60);
  app.use('/events', limit); app.use('/feedback', limit); app.use('/gap', rateLimit(300));
  const skillName = new Map(ds.skills.map((s) => [s.id, s.name]));
  const withName = (s: Dataset['roles'][number]['skills'][number]) => ({ ...s, name: skillName.get(s.skillId) ?? s.skillId });

  app.get('/meta', (c) => { c.header('Cache-Control', 'public, max-age=300'); return c.json(ds.meta); });

  app.get('/roles', (c) => {
    const q = c.req.query('q')?.toLowerCase(); const industry = c.req.query('industry');
    const list = ds.roles
      .filter((r) => (!q || r.name.toLowerCase().includes(q)) && (!industry || r.industry === industry))
      .map((r) => ({ id: r.id, name: r.name, industry: r.industry, salary: roleSalary(ds, r.id) }));
    c.header('Cache-Control', 'public, max-age=300');
    return c.json(list);
  });

  app.get('/roles/:id', (c) => {
    const r = ds.roles.find((x) => x.id === c.req.param('id'));
    if (!r) return c.json(err('not_found', '岗位不存在'), 404);
    return c.json({ ...r, skills: r.skills.map(withName), salary: roleSalary(ds, r.id) });
  });

  app.post('/gap', async (c) => {
    const body = GapRequestSchema.safeParse(await c.req.json().catch(() => null));
    if (!body.success) return c.json(err('bad_request', '参数不合法'), 400);
    const g = computeGap(ds, body.data.fromRoleId, body.data.toRoleId, body.data.haveSkillIds);
    if (!g) return c.json(err('bad_request', '岗位不存在'), 400);
    return c.json({ ...g, missing: g.missing.map(withName), matched: g.matched.map(withName) });
  });

  app.post('/events', async (c) => {
    const body = EventSchema.safeParse(await c.req.json().catch(() => null));
    if (!body.success) return c.json(err('bad_request', '参数不合法'), 400);
    await store.addEvent({ ...body.data, at: new Date().toISOString() });
    return c.body(null, 204);
  });

  app.post('/feedback', async (c) => {
    const body = FeedbackSchema.safeParse(await c.req.json().catch(() => null));
    if (!body.success) return c.json(err('bad_request', '参数不合法'), 400);
    await store.addFeedback({ ...body.data, at: new Date().toISOString() });
    return c.body(null, 204);
  });

  app.notFound((c) => c.json(err('not_found', '路径不存在'), 404));
  return app;
}
