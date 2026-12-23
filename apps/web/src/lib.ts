import type { Index, Occupation, Quality } from '@cc/shared';

export const fmt = (n: number) => `$${n.toLocaleString('en-AU')}`;
export const fmtDelta = (n: number) => `${n > 0 ? '+' : n < 0 ? '−' : '±'}${fmt(Math.abs(n))}`;

export type Route =
  | { view: 'home' } | { view: 'about' } | { view: 'salaries' } | { view: 'browse'; group: string }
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
  if (a === 'browse' && !c) return { view: 'browse', group: b ?? '' };
  if (a === 'role' && b && !c) return { view: 'role', id: b };
  if ((a === 'from' || a === 'skills') && b && !c) return { view: 'from', from: b };
  if (a === 'gap' && b && c) return { view: 'gap', from: b, to: c };
  return { view: 'notfound' };
}

/** 合并掉的旧职业页 → 现在的地址；不需要跳转时返回 null */
export function redirect(route: Route, aliases: Record<string, string>): string | null {
  const to = (id: string) => (Object.hasOwn(aliases, id) ? aliases[id]! : id);
  if (route.view === 'role' && to(route.id) !== route.id) return `#/role/${to(route.id)}`;
  if (route.view === 'from' && to(route.from) !== route.from) return `#/from/${to(route.from)}`;
  if (route.view === 'gap' && (to(route.from) !== route.from || to(route.to) !== route.to))
    return to(route.from) === to(route.to) ? `#/from/${to(route.from)}` : `#/gap/${to(route.from)}/${to(route.to)}`;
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

export const QUALITY_NOTE: Record<Quality, string> = {
  exact: '',
  shared: '合并口径：这个数字同时覆盖几个职业',
  partial: '口径只部分对应，或来自不止一个旧职业码',
  none: '没有可显示的薪资',
};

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

/** 本机保存的勾选与上次查看的职业；只存在浏览器里，不上传 */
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

/** 旧职业页合并后，本机记录跟着搬：新页面已有记录则保留它，否则取旧记录的并集 */
export function migrateSaved(saved: Saved, aliases: Record<string, string>): Saved {
  const to = (id: string) => (Object.hasOwn(aliases, id) ? aliases[id]! : id);
  if (![...Object.keys(saved.have), saved.last?.from ?? '', saved.last?.to ?? ''].some((id) => to(id) !== id)) return saved;
  const have: Record<string, string[]> = {};
  for (const [id, list] of Object.entries(saved.have)) if (to(id) === id) have[id] = list;
  const own = new Set(Object.keys(have));
  for (const [id, list] of Object.entries(saved.have)) if (to(id) !== id && !own.has(to(id))) have[to(id)] = [...new Set([...(have[to(id)] ?? []), ...list])];
  const last = saved.last && { from: to(saved.last.from), to: to(saved.last.to) };
  return last && last.from !== last.to ? { have, last } : { have };
}
