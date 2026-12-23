import type { Dataset, Role, SalaryStat } from '@cc/shared';
import { roleSalary } from '@cc/shared/gap';
export * from './store';

export const fmt = (n: number) => `$${n.toLocaleString('en-AU')}`;
export const fmtDelta = (n: number) => `${n > 0 ? '+' : n < 0 ? '−' : '±'}${fmt(Math.abs(n))}`;
/** 图表刻度用的短写法 */
export const fmtShort = (n: number) => `$${Math.round(n / 1000)}k`;

export type Route =
  | { view: 'home' } | { view: 'about' } | { view: 'salaries' } | { view: 'compare' }
  | { view: 'role'; id: string } | { view: 'from'; from: string }
  | { view: 'gap'; from: string; to: string } | { view: 'plan'; from: string; to: string }
  | { view: 'notfound' };

export function parseRoute(hash: string): Route {
  const [a, b, c, ...rest] = hash.replace(/^#\/?/, '').split('/').filter(Boolean);
  if (!a) return { view: 'home' };
  if (rest.length) return { view: 'notfound' };
  if (a === 'about' && !b) return { view: 'about' };
  // start、skills 是旧链接，继续可用
  if (a === 'start' && !b) return { view: 'home' };
  if (a === 'salaries' && !b) return { view: 'salaries' };
  if (a === 'compare' && !b) return { view: 'compare' };
  if (a === 'role' && b && !c) return { view: 'role', id: b };
  if ((a === 'from' || a === 'skills') && b && !c) return { view: 'from', from: b };
  if ((a === 'gap' || a === 'plan') && b && c) return { view: a, from: b, to: c };
  return { view: 'notfound' };
}

/** 岗位名形如 "Data Analyst（数据分析师）"：中文为主、英文为副 */
export function roleNames(name: string): { zh: string; en: string } {
  const m = /^(.*?)（(.+)）$/.exec(name);
  return m ? { en: m[1]!, zh: m[2]! } : { zh: name, en: '' };
}

/** 按中文名、英文名、官方别名、职业码搜索。返回命中的别名（只在名字本身没命中时） */
export function matchRole(r: Role, query: string): { alias?: string } | null {
  const q = query.trim().toLowerCase();
  if (!q) return {};
  if (r.name.toLowerCase().includes(q) || (r.anzsco[0] ?? '').startsWith(q)) return {};
  const alias = r.detail?.aliases.find((a) => a.toLowerCase().includes(q));
  return alias ? { alias } : null;
}

export type Sort = 'name' | 'high' | 'low';
export type Filter = { q: string; industry: string; sort: Sort };

export function filterRoles(ds: Dataset, f: Filter): { role: Role; stat: SalaryStat | null }[] {
  const list = ds.roles
    .filter((r) => (!f.industry || r.industry === f.industry) && matchRole(r, f.q))
    .map((role) => ({ role, stat: roleSalary(ds, role.id) }));
  const byName = (a: (typeof list)[number], b: (typeof list)[number]) => a.role.name.localeCompare(b.role.name, 'en');
  if (f.sort === 'name') return list.sort(byName);
  // 没有薪资的排最后，两个方向都是
  const dir = f.sort === 'high' ? -1 : 1;
  return list.sort((a, b) => {
    const x = a.stat?.salary.median, y = b.stat?.salary.median;
    if (x == null || y == null) return x == null && y == null ? byName(a, b) : x == null ? 1 : -1;
    return (x - y) * dir;
  });
}

/** 这条任务在本站技能归并里对应哪些技能（出处引用了它的那些） */
export function taskSkillIds(role: Role, taskEn: string): string[] {
  return role.skills.filter((s) => s.sources.some((src) => src.quote === taskEn || taskEn.includes(src.quote))).map((s) => s.skillId);
}

export type Fit = 'have' | 'part' | 'new';
/** 对用户来说这条任务熟不熟。没归并到任何技能时不下判断 */
export function taskFit(role: Role, taskEn: string, have: Set<string>): Fit | null {
  const ids = taskSkillIds(role, taskEn);
  if (!ids.length) return null;
  const n = ids.filter((id) => have.has(id)).length;
  return n === ids.length ? 'have' : n ? 'part' : 'new';
}

export function taskOverview(role: Role, have: Set<string>) {
  const tasks = role.detail?.tasks ?? [];
  const fits = tasks.map((t) => taskFit(role, t.en, have));
  return { total: tasks.length, related: fits.filter((f) => f === 'have' || f === 'part').length };
}

/** 招聘网站的搜索链接：只带目标职业英文名，不带任何用户信息 */
export function jobSearchLinks(role: Role): { name: string; url: string }[] {
  const { zh, en } = roleNames(role.name);
  const q = encodeURIComponent(en || zh);
  return [
    { name: 'SEEK', url: `https://www.seek.com.au/jobs?keywords=${q}` },
    { name: 'LinkedIn', url: `https://www.linkedin.com/jobs/search/?keywords=${q}&location=Australia` },
    { name: 'Indeed', url: `https://au.indeed.com/jobs?q=${q}` },
  ];
}

/** 图表共用刻度：包住所有数值，两端各留一点 */
export function scaleFor(values: number[]): { min: number; max: number; pos: (v: number) => number; ticks: number[] } {
  const step = 25_000;
  const lo = values.length ? Math.min(...values) : 0, hi = values.length ? Math.max(...values) : step;
  const min = Math.max(0, Math.floor((lo * 0.92) / step) * step);
  const max = Math.max(min + step, Math.ceil((hi * 1.04) / step) * step);
  const every = Math.ceil((max - min) / step / 4) * step;
  const ticks: number[] = [];
  for (let t = min; t <= max; t += every) ticks.push(t);
  return { min, max, ticks, pos: (v) => Math.min(100, Math.max(0, ((v - min) / (max - min)) * 100)) };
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
