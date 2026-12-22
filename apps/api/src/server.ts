import { readFileSync, existsSync, mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { serve } from '@hono/node-server';
import { serveStatic } from '@hono/node-server/serve-static';
import { Hono } from 'hono';
import { DatasetSchema } from '@cc/shared';
import { createApp } from './app.js';
import { SqliteStore } from './sqlite-store.js';

const dataFile = process.env.DATA_FILE ?? new URL('../../../dist/data.json', import.meta.url).pathname;
const ds = DatasetSchema.parse(JSON.parse(readFileSync(dataFile, 'utf8')));
const dbPath = process.env.DB_PATH ?? 'var/cc.db';
if (dbPath !== ':memory:') mkdirSync(dirname(dbPath), { recursive: true });
const port = Number(process.env.PORT ?? 8787);

const root = new Hono();
root.get('/healthz', (c) => c.json({ ok: true, dataVersion: ds.meta.dataVersion }));
root.route('/', createApp(ds, new SqliteStore(dbPath)));
// 单进程部署：同时托管前台构建产物（SPA）
const webDir = process.env.WEB_DIR ?? new URL('../../web/dist', import.meta.url).pathname;
if (existsSync(webDir)) {
  const rel = (p: string) => p.replace(process.cwd() + '/', '');
  root.use('/*', serveStatic({ root: rel(webDir) }));
  root.get('*', serveStatic({ path: `${rel(webDir)}/index.html` }));
}
serve({ fetch: root.fetch, port });
console.log(`listening on :${port}`);
