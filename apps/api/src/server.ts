import { readFileSync } from 'node:fs';
import { serve } from '@hono/node-server';
import { DatasetSchema } from '@cc/shared';
import { createApp, MemoryStore } from './app.js';

const file = new URL('../../../dist/data.json', import.meta.url);
const ds = DatasetSchema.parse(JSON.parse(readFileSync(file, 'utf8')));
const port = Number(process.env.PORT ?? 8787);
serve({ fetch: createApp(ds, new MemoryStore()).fetch, port });
console.log(`API listening on :${port}`);
