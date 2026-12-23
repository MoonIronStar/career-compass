import type { Dataset, Role, SalaryStat } from '@cc/shared';
import { roleSalary } from '@cc/shared/gap';

export const fmt = (n: number) => `$${n.toLocaleString('en-AU')}`;
export const fmtDelta = (n: number) => `${n > 0 ? '+' : n < 0 ? '−' : '±'}${fmt(Math.abs(n))}`;

export type Route =
  | { view: 'home' } | { view: 'about' } | { view: 'salaries' }
  | { view: 'role'; id: string } | { view: 'from'; from: string } | { view: 'gap'; from: string; to: string }
  | { view: 'notfound' };

export function parseRoute(hash: string): Route {
  const [a, b, c, ...rest] = hash.replace(/^#\/?/, '').split('/').filter(Boolean);
  if (!a) return { view: 'home' };
  if (rest.length) return { view: 'notfound' };
  if (a === 'about' && !b) return { view: 'about' };
  // start、skills 是旧链接，继续可用
  if (a === 'start' && !b) return { view: 'home' };
  if (a === 'salaries' && !b) return { view: 'salaries' };
  if (a === 'role' && b && !c) return { view: 'role', id: b };
  if ((a === 'from' || a === 'skills') && b && !c) return { view: 'from', from: b };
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

/** 岗位名形如 "Data Analyst（数据分析师）"：中文为主、英文为副 */
export function roleNames(name: string): { zh: string; en: string } {
  const m = /^(.*?)（(.+)）$/.exec(name);
  return m ? { en: m[1]!, zh: m[2]! } : { zh: name, en: '' };
}

/** 本机保存的勾选与上次查看的岗位；只存在浏览器里，不上传 */
export type Saved = { have: Record<string, string[]>; last?: { from: string; to: string } };
export const STORE_KEY = 'cc.saved';
export function parseSaved(raw: string | null): Saved {
  try {
    const o = JSON.parse(raw ?? '') as { have?: unknown; last?: { from?: unknown; to?: unknown } };
    const have = Object.fromEntries(Object.entries((o.have ?? {}) as Record<string, unknown>)
      .filter((e): e is [string, string[]] => Array.isArray(e[1]) && e[1].every((x) => typeof x === 'string')));
    const { from, to } = o.last ?? {};
    return typeof from === 'string' && typeof to === 'string' ? { have, last: { from, to } } : { have };
  } catch { return { have: {} }; }
}
