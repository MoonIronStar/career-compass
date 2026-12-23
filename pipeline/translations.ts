// 官方任务与概述的中文整理翻译（data/authoring/task-zh.yaml）→ 前台用的查找表。
// 只做附加：翻译缺失或与原文对不上时，页面显示英文原文。
import { createHash } from 'node:crypto';
import { parse } from 'yaml';
import type { Detail } from '@cc/shared';
import { readText } from './lib/io.js';

export type Entry = { sha: string; lead: string; tasks: string[] };
export type Translations = Record<string, { lead: string; tasks: string[] }>;

export const fingerprint = (texts: string[]) => createHash('sha256').update(texts.join('\n')).digest('hex').slice(0, 12);

/** 指纹对得上、条数一致才给 */
export function matchTranslations(details: Pick<Detail, 'code' | 'lead' | 'tasks'>[], source: Record<string, Entry>): Translations {
  return Object.fromEntries(details.flatMap((d) => {
    const t = source[d.code];
    return t && t.sha === fingerprint([d.lead, ...d.tasks]) && t.tasks.length === d.tasks.length ? [[d.code, { lead: t.lead, tasks: t.tasks }]] : [];
  }));
}

export const readSource = () => parse(readText('data/authoring/task-zh.yaml')) as Record<string, Entry>;
export const loadTranslations = (details: Detail[]) => matchTranslations(details, readSource());
