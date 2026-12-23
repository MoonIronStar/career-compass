import { parse } from 'yaml';
import { z } from 'zod';
import { readText } from './io.js';

const Source = z.strictObject({
  file: z.string().regex(/^[a-z0-9.-]+$/),
  url: z.url().startsWith('https://'),
  maxBytes: z.number().int().positive(),
  /** 取得日期距今超过这个天数时告警 */
  staleAfterDays: z.number().int().positive(),
  attribution: z.string(),
});
const Attribution = z.strictObject({ name: z.string(), licence: z.string().min(1), licenceUrl: z.url(), url: z.url(), text: z.string().min(1) });
export const RegistrySchema = z.strictObject({
  atoYear: z.string().regex(/^\d{4}-\d{2}$/),
  sources: z.record(z.string(), Source),
  frozen: z.record(z.string(), z.strictObject({ path: z.string(), attribution: z.string() })),
  attributions: z.record(z.string(), Attribution),
});
export type Registry = z.infer<typeof RegistrySchema>;

export const loadRegistry = (): Registry => RegistrySchema.parse(parse(readText('data/sources.yaml')));
