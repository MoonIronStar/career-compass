import type { Index, Occupation, Quality, RoleSkill } from '@cc/shared';
export * from './store';

export const fmt = (n: number) => `$${n.toLocaleString('en-AU')}`;
export const fmtDelta = (n: number) => `${n > 0 ? '+' : n < 0 ? '−' : '±'}${fmt(Math.abs(n))}`;
/** 图表刻度用的短写法 */
export const fmtShort = (n: number) => `$${Math.round(n / 1000)}k`;

export type Route =
  | { view: 'home' } | { view: 'about' } | { view: 'salaries' } | { view: 'compare' } | { view: 'browse'; group: string }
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
  if (a === 'browse' && !c) return { view: 'browse', group: b ?? '' };
  if (a === 'role' && b && !c) return { view: 'role', id: b };
  if ((a === 'from' || a === 'skills') && b && !c) return { view: 'from', from: b };
  if ((a === 'gap' || a === 'plan') && b && c) return { view: a, from: b, to: c };
  return { view: 'notfound' };
}

/** 合并掉的旧职业页 → 现在的地址；不需要跳转时返回 null */
export function redirect(route: Route, aliases: Record<string, string>): string | null {
  const to = (id: string) => (Object.hasOwn(aliases, id) ? aliases[id]! : id);
  if (route.view === 'role' && to(route.id) !== route.id) return `#/role/${to(route.id)}`;
  if (route.view === 'from' && to(route.from) !== route.from) return `#/from/${to(route.from)}`;
  if ((route.view === 'gap' || route.view === 'plan') && (to(route.from) !== route.from || to(route.to) !== route.to))
    return to(route.from) === to(route.to) ? `#/from/${to(route.from)}` : `#/${route.view}/${to(route.from)}/${to(route.to)}`;
  return null;
}

/**
 * 在中文名、英文名、官方别名、OSCA 码里找；按匹配位置排序（名称开头 > 名称中 > 别名），空查询返回空。
 * 空格分开的多个词要全部命中。
 */
export function search(list: Occupation[], query: string): Occupation[] {
  const terms = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
  if (!terms.length) return [];
  const score = (o: Occupation) => {
    const names = [o.zh.toLowerCase(), o.en.toLowerCase()];
    const alts = (o.alt ?? []).map((a) => a.toLowerCase());
    let total = 0;
    for (const t of terms) {
      if (names.some((n) => n.startsWith(t))) total += 0;
      else if (names.some((n) => n.includes(t))) total += 1;
      else if (alts.some((n) => n.includes(t))) total += 2;
      else if (/^\d+$/.test(t) && o.code.startsWith(t)) total += 3;
      else return null;
    }
    return total;
  };
  return list.flatMap((o) => { const s = score(o); return s === null ? [] : [{ o, s }]; })
    .sort((a, b) => a.s - b.s || a.o.en.length - b.o.en.length || a.o.en.localeCompare(b.o.en, 'en')).map((x) => x.o);
}

export type Sort = 'name' | 'high' | 'low';
export type Filter = { q: string; group: string; sort: Sort };

export function filterList(index: Pick<Index, 'occupations'>, f: Filter): Occupation[] {
  const base = f.q.trim() ? search(index.occupations, f.q) : [...index.occupations].sort((a, b) => a.en.localeCompare(b.en, 'en'));
  const list = base.filter((o) => !f.group || o.code.startsWith(f.group));
  // 没有薪资的排在最后
  if (f.sort === 'high') list.sort((a, b) => (b.pay?.median ?? -1) - (a.pay?.median ?? -1));
  if (f.sort === 'low') list.sort((a, b) => (a.pay?.median ?? Infinity) - (b.pay?.median ?? Infinity));
  return list;
}

/** 次大类（两位码），按码排序，带职业数 */
export function subMajors(index: Pick<Index, 'occupations' | 'groups'>): { code: string; name: string; count: number }[] {
  return Object.keys(index.groups).filter((g) => g.length === 2).sort().map((code) => ({
    code, name: index.groups[code]!.zh ?? index.groups[code]!.en, count: index.occupations.filter((o) => o.code.startsWith(code)).length,
  }));
}

export const groupName = (index: Pick<Index, 'groups'>, code: string) => index.groups[code]?.zh ?? index.groups[code]?.en ?? code;

export const QUALITY_NOTE: Record<Quality, string> = {
  exact: '',
  shared: '合并口径：这个数字同时覆盖几个职业',
  partial: '口径只部分对应，或来自不止一个旧职业码',
  none: '没有可显示的薪资',
};

export const noPayText = (o: Occupation) => (o.quality === 'none' ? '暂无薪资' : '多个薪资口径');

/** 这条任务在本站技能归并里对应哪些技能（出处引用了它的那些） */
export function taskSkillIds(skills: RoleSkill[], task: string): string[] {
  return skills.filter((s) => s.sources.some((src) => src.quote === task || task.includes(src.quote))).map((s) => s.skillId);
}

export type Fit = 'have' | 'part' | 'new';
/** 对用户来说这条任务熟不熟。没归并到任何技能时不下判断 */
export function taskFit(skills: RoleSkill[], task: string, have: Set<string>): Fit | null {
  const ids = taskSkillIds(skills, task);
  if (!ids.length) return null;
  const n = ids.filter((id) => have.has(id)).length;
  return n === ids.length ? 'have' : n ? 'part' : 'new';
}

/** 招聘网站的搜索链接：只带目标职业英文名，不带任何用户信息 */
export function jobSearchLinks(o: Pick<Occupation, 'en'>): { name: string; url: string }[] {
  const q = encodeURIComponent(o.en);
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
