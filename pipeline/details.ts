// 给每个岗位附上详情页素材（官方任务、概述、技能等级、执照说明、别名、中文整理翻译）。
// 只做附加：不改岗位 id、技能与薪资。缺哪样就不给哪样，页面有对应的空状态。
import { createHash } from 'node:crypto';
import { parse } from 'yaml';
import type { Role, RoleDetail } from '@cc/shared';
import { readJson, readText } from './lib/io.js';

export type OscaEntry = { lead: string; tasks: string[]; skillLevel?: string; licensing?: string; alternativeTitles?: string[]; url: string };
export type AbsGroup = { url: string; tasks: string[]; occupations: Record<string, { description: string; alt?: string[]; skillLevel?: string }> };
export type Translation = { sha: string; lead: string; tasks: string[] };

export const fingerprint = (texts: string[]) => createHash('sha256').update(texts.join('\n')).digest('hex').slice(0, 12);

/** 指纹对得上、条数一致才套用翻译；否则只给原文 */
function translate(tr: Translation | undefined, source: string[], lead: string, tasks: string[]) {
  const ok = tr && tr.sha === fingerprint(source) && tr.tasks.length === tasks.length;
  return {
    lead: lead ? { en: lead, ...(ok && tr.lead ? { zh: tr.lead } : {}) } : undefined,
    tasks: tasks.map((en, i) => ({ en, ...(ok ? { zh: tr.tasks[i] } : {}) })),
  };
}

const unique = (list: string[]) => [...new Set(list)];

export function detailFor(role: Role, osca: Record<string, OscaEntry>, abs: Record<string, AbsGroup>, zh: Record<string, Translation>): RoleDetail | undefined {
  const code = role.anzsco[0] ?? '';
  const unit = abs[code.slice(0, 4)];
  const own = unit?.occupations[code];
  const occ = role.osca ? osca[role.osca.id] : undefined;
  const aliases = unique([...(occ?.alternativeTitles ?? []), ...(own?.alt ?? [])]);
  if (occ) {
    return {
      url: occ.url, taskScope: occ.tasks.length ? 'occupation' : 'none', ...translate(zh[role.osca!.id], [occ.lead, ...occ.tasks], occ.lead, occ.tasks),
      skillLevel: occ.skillLevel, ...(occ.licensing ? { licensing: occ.licensing } : {}), licensingChecked: true, aliases,
    };
  }
  if (!unit || !own) return undefined;
  const lead = translate(zh[`anzsco-${code}`], [own.description], own.description, []).lead;
  const tasks = translate(zh[`unit-${code.slice(0, 4)}`], ['', ...unit.tasks], '', unit.tasks).tasks;
  return { url: unit.url, taskScope: tasks.length ? 'unit-group' : 'none', lead, tasks, skillLevel: own.skillLevel, licensingChecked: false, aliases };
}

export function withDetails(roles: Role[]): Role[] {
  const osca = readJson<{ occupations: Record<string, OscaEntry> }>('data/source/osca.json').occupations;
  const abs = readJson<{ groups: Record<string, AbsGroup> }>('data/source/abs-anzsco.json').groups;
  const zh = parse(readText('data/authoring/task-zh.yaml')) as Record<string, Translation>;
  return roles.map((r) => ({ ...r, detail: detailFor(r, osca, abs, zh) }));
}
