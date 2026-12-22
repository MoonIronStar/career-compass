import type { Dataset, Role, SalaryStat } from '@cc/shared';
import { roleSalary } from '@cc/shared/gap';

export const fmt = (n: number) => `$${n.toLocaleString('en-AU')}`;
export const fmtDelta = (n: number) => `${n > 0 ? '+' : n < 0 ? '−' : '±'}${fmt(Math.abs(n))}`;

export type Route =
  | { view: 'home' } | { view: 'about' } | { view: 'from' }
  | { view: 'role'; id: string } | { view: 'skills'; from: string } | { view: 'gap'; from: string; to: string }
  | { view: 'notfound' };

export function parseRoute(hash: string): Route {
  const [a, b, c, ...rest] = hash.replace(/^#\/?/, '').split('/').filter(Boolean);
  if (!a) return { view: 'home' };
  if (rest.length) return { view: 'notfound' };
  if (a === 'about' && !b) return { view: 'about' };
  if (a === 'start' && !b) return { view: 'from' };
  if (a === 'role' && b && !c) return { view: 'role', id: b };
  if (a === 'skills' && b && !c) return { view: 'skills', from: b };
  if (a === 'gap' && b && c) return { view: 'gap', from: b, to: c };
  return { view: 'notfound' };
}

export type Sort = 'name' | 'high' | 'low';
export type Filter = { q: string; industry: string; sort: Sort };

export function filterRoles(ds: Dataset, f: Filter): { role: Role; stat: SalaryStat | null }[] {
  const q = f.q.trim().toLowerCase();
  const list = ds.roles
    .filter((r) => (!f.industry || r.industry === f.industry) && (!q || r.name.toLowerCase().includes(q) || r.anzsco[0]!.startsWith(q)))
    .map((role) => ({ role, stat: roleSalary(ds, role.id) }));
  const median = (x: (typeof list)[number]) => x.stat?.salary.median ?? 0;
  return list.sort((a, b) =>
    f.sort === 'high' ? median(b) - median(a) : f.sort === 'low' ? median(a) - median(b) : a.role.name.localeCompare(b.role.name, 'en'));
}

export type Config = { analyticsEndpoint: string; surveyUrl: string };
const httpsUrl = (v: unknown) => (typeof v === 'string' && v.startsWith('https://') ? v : '');
/** 只接受 https 地址；缺省或格式不对一律视为未配置 */
export const parseConfig = (raw: unknown): Config => {
  const o = (raw ?? {}) as Record<string, unknown>;
  return { analyticsEndpoint: httpsUrl(o.analyticsEndpoint), surveyUrl: httpsUrl(o.surveyUrl) };
};

export type EventType = 'started' | 'gap_viewed';
/** 匿名事件：只有类型、本次访问的随机 id 和时间，不带岗位或技能 */
export function track(cfg: Config, sessionId: string, type: EventType, send: (url: string, body: string) => unknown = (u, b) => navigator.sendBeacon(u, b)): boolean {
  if (!cfg.analyticsEndpoint) return false;
  try { send(cfg.analyticsEndpoint, JSON.stringify({ sessionId, type, at: new Date().toISOString() })); } catch { return false; }
  return true;
}
