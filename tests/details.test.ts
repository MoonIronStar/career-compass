import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { parse } from 'yaml';
import { DatasetSchema, type Role } from '@cc/shared';
import { detailFor, fingerprint, type Translation } from '../pipeline/details.js';

const read = (p: string) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');
const ds = DatasetSchema.parse(JSON.parse(read('apps/web/public/data.json')));
const osca = JSON.parse(read('data/source/osca.json')).occupations;
const abs = JSON.parse(read('data/source/abs-anzsco.json')).groups;
const zh = parse(read('data/authoring/task-zh.yaml')) as Record<string, Translation>;

describe('详情素材', () => {
  it('每个岗位都有概述与任务，原文逐字来自官方文件，且都有中文整理', () => {
    for (const r of ds.roles) {
      const d = r.detail!;
      expect(d.tasks.length, r.id).toBeGreaterThan(0);
      const source: string[] = d.taskScope === 'occupation' ? osca[r.osca!.id].tasks : abs[r.anzsco[0]!.slice(0, 4)].tasks;
      expect(d.tasks.map((t) => t.en), r.id).toEqual(source);
      expect(d.lead?.zh, r.id).toBeTruthy();
      expect(d.tasks.every((t) => t.zh), `${r.id} 有任务缺中文：原文变了就要重译`).toBe(true);
    }
  });
  it('没有 OSCA 职业的 3 个岗位标成职业组任务', () => {
    expect(ds.roles.filter((r) => r.detail!.taskScope === 'unit-group').map((r) => r.id).sort()).toEqual(['analyst-programmer', 'developer-programmer', 'network-analyst']);
  });
  it('每个技能的 OSCA 出处都能在任务里找到（任务与技能对得上）', () => {
    for (const r of ds.roles) for (const s of r.skills) for (const src of s.sources) {
      if (src.kind === 'osca-task') expect(r.detail!.tasks.map((t) => t.en), r.id).toContain(src.quote);
    }
  });
  it('翻译文件里没有多余条目', () => {
    const used = new Set(ds.roles.flatMap((r) => (r.osca ? [r.osca.id] : [`anzsco-${r.anzsco[0]}`, `unit-${r.anzsco[0]!.slice(0, 4)}`])));
    expect(Object.keys(zh).filter((k) => !used.has(k))).toEqual([]);
  });
  const role: Role = { id: 'x', name: 'X', industry: 'i', anzsco: ['111111'], skills: [], pending: [], osca: { id: '1', title: 'X', match: 'exact', url: 'https://a.test' } };
  const entry = { lead: 'L', tasks: ['T'], url: 'https://a.test', skillLevel: '2' };
  it('原文一变，翻译自动停用，只给原文', () => {
    const t = { sha: fingerprint(['L', 'old']), lead: '概', tasks: ['任'] };
    expect(detailFor(role, { 1: entry }, {}, { 1: t })!.tasks).toEqual([{ en: 'T' }]);
    expect(detailFor(role, { 1: { ...entry } }, {}, { 1: { ...t, sha: fingerprint(['L', 'T']) } })!.tasks).toEqual([{ en: 'T', zh: '任' }]);
  });
  it('缺任务、缺来源时如实', () => {
    expect(detailFor(role, { 1: { ...entry, tasks: [] } }, {}, {})!.taskScope).toBe('none');
    expect(detailFor({ ...role, osca: undefined }, {}, {}, {})).toBeUndefined();
    expect(detailFor(role, { 1: { ...entry, licensing: 'May require registration' } }, {}, {})!.licensing).toBe('May require registration');
  });
});
