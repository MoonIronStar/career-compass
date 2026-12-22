import { Hono } from 'hono';
import { computeGap, roleSalary, EventSchema, FeedbackSchema, GapRequestSchema } from '@cc/shared';
export class MemoryStore {
    events = [];
    feedback = [];
    async addEvent(e) { this.events.push(e); }
    async addFeedback(f) { this.feedback.push(f); }
}
const err = (code, message) => ({ error: { code, message } });
export function createApp(ds, store) {
    const app = new Hono().basePath('/api/v1');
    const skillName = new Map(ds.skills.map((s) => [s.id, s.name]));
    const withName = (s) => ({ ...s, name: skillName.get(s.skillId) ?? s.skillId });
    app.get('/meta', (c) => { c.header('Cache-Control', 'public, max-age=300'); return c.json(ds.meta); });
    app.get('/roles', (c) => {
        const q = c.req.query('q')?.toLowerCase();
        const industry = c.req.query('industry');
        const list = ds.roles
            .filter((r) => (!q || r.name.toLowerCase().includes(q)) && (!industry || r.industry === industry))
            .map((r) => ({ id: r.id, name: r.name, industry: r.industry, salary: roleSalary(ds, r.id) }));
        c.header('Cache-Control', 'public, max-age=300');
        return c.json(list);
    });
    app.get('/roles/:id', (c) => {
        const r = ds.roles.find((x) => x.id === c.req.param('id'));
        if (!r)
            return c.json(err('not_found', '岗位不存在'), 404);
        return c.json({ ...r, skills: r.skills.map(withName), salary: roleSalary(ds, r.id) });
    });
    app.post('/gap', async (c) => {
        const body = GapRequestSchema.safeParse(await c.req.json().catch(() => null));
        if (!body.success)
            return c.json(err('bad_request', '参数不合法'), 400);
        const g = computeGap(ds, body.data.fromRoleId, body.data.toRoleId, body.data.haveSkillIds);
        if (!g)
            return c.json(err('bad_request', '岗位不存在'), 400);
        return c.json({ ...g, missing: g.missing.map(withName), matched: g.matched.map(withName) });
    });
    app.post('/events', async (c) => {
        const body = EventSchema.safeParse(await c.req.json().catch(() => null));
        if (!body.success)
            return c.json(err('bad_request', '参数不合法'), 400);
        await store.addEvent({ ...body.data, at: new Date().toISOString() });
        return c.body(null, 204);
    });
    app.post('/feedback', async (c) => {
        const body = FeedbackSchema.safeParse(await c.req.json().catch(() => null));
        if (!body.success)
            return c.json(err('bad_request', '参数不合法'), 400);
        await store.addFeedback({ ...body.data, at: new Date().toISOString() });
        return c.body(null, 204);
    });
    app.notFound((c) => c.json(err('not_found', '路径不存在'), 404));
    return app;
}
