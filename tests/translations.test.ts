import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { IndexSchema } from '@cc/shared';
import { fingerprint, matchTranslations, readSource, type Translations } from '../pipeline/translations.js';

const read = <T>(p: string) => JSON.parse(readFileSync(new URL(`../apps/web/public/${p}`, import.meta.url), 'utf8')) as T;
const index = IndexSchema.parse(read('data/index.json'));
const built = read<Translations>('data/task-zh.json');

describe('中文整理翻译', () => {
  it('有技能清单的职业都有完整翻译；原文变了要重译', () => {
    for (const o of index.occupations.filter((x) => x.core || x.plus)) expect(built[o.code], o.id).toBeDefined();
  });
  it('翻译文件里每一条都套得上现在的原文', () => {
    expect(Object.keys(built).sort()).toEqual(Object.keys(readSource()).sort());
  });
  it('指纹或条数对不上就不给', () => {
    const d = { code: '1', lead: 'L', tasks: ['T'] };
    const ok = { sha: fingerprint(['L', 'T']), lead: '概', tasks: ['任'] };
    expect(matchTranslations([d], { 1: ok })).toEqual({ 1: { lead: '概', tasks: ['任'] } });
    expect(matchTranslations([{ ...d, tasks: ['new'] }], { 1: ok })).toEqual({});
    expect(matchTranslations([d], { 1: { ...ok, tasks: [] } })).toEqual({});
    expect(matchTranslations([d], {})).toEqual({});
  });
});
