import type { Salary } from '@cc/shared';

export type RoleSummary = { id: string; name: string; industry: string; salary: Salary | null };
export type NamedSkill = { skillId: string; name: string; importance: 'core' | 'plus'; sources: { url: string; note?: string }[] };
export type GapResult = { missing: NamedSkill[]; matched: NamedSkill[]; coverage: number; salaryChange: { from: Salary | null; to: Salary | null; deltaMedian: number | null; estimated: boolean } };
export type RoleDetail = RoleSummary & { skills: NamedSkill[] };

async function j<T>(r: Response): Promise<T> {
  if (!r.ok) throw new Error((await r.json().catch(() => null))?.error?.message ?? `请求失败 ${r.status}`);
  if (r.status === 204) return undefined as T;
  return r.json() as Promise<T>;
}
export const api = {
  roles: (q = '') => fetch(`/api/v1/roles?q=${encodeURIComponent(q)}`).then(j<RoleSummary[]>),
  role: (id: string) => fetch(`/api/v1/roles/${id}`).then(j<RoleDetail>),
  gap: (fromRoleId: string, toRoleId: string, haveSkillIds: string[]) =>
    fetch('/api/v1/gap', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ fromRoleId, toRoleId, haveSkillIds }) }).then(j<GapResult>),
  event: (sessionId: string, type: 'started' | 'gap_viewed' | 'completed') =>
    fetch('/api/v1/events', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ sessionId, type }) }).catch(() => {}),
  feedback: (sessionId: string, useful: boolean, comment?: string) =>
    fetch('/api/v1/feedback', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ sessionId, useful, comment }) }).then(j<void>),
};
