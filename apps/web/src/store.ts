/** 本机保存：只在这台设备的浏览器里，不上传。旧版本只有 have、last，新字段缺省即空 */
export type Pair = { from: string; to: string };
export type Saved = {
  have: Record<string, string[]>;
  last?: Pair;
  /** 最近一次选的现岗位 */
  from?: string;
  shortlist?: Pair[];
  /** 「想先做的」技能，键为 from/to */
  focus?: Record<string, string[]>;
  /** 用户自己写的备注或证据，键为技能 id */
  notes?: Record<string, string>;
};
export const STORE_KEY = 'cc.saved';
export const FOCUS_MAX = 3;
export const NOTE_MAX = 500;

const obj = (v: unknown) => (v && typeof v === 'object' && !Array.isArray(v) ? v as Record<string, unknown> : {});
const strings = (v: unknown): v is string[] => Array.isArray(v) && v.every((x) => typeof x === 'string');
const listMap = (v: unknown) => Object.fromEntries(Object.entries(obj(v)).filter((e): e is [string, string[]] => strings(e[1])));
const pair = (v: unknown): Pair | undefined => {
  const { from, to } = obj(v);
  return typeof from === 'string' && typeof to === 'string' ? { from, to } : undefined;
};

export const pairKey = (p: Pair) => `${p.from}/${p.to}`;

/** 坏数据一律当作没有，能读多少读多少 */
export function parseSaved(raw: string | null): Saved {
  let o: Record<string, unknown>;
  try { o = obj(JSON.parse(raw ?? '')); } catch { return { have: {} }; }
  const out: Saved = { have: listMap(o.have) };
  const last = pair(o.last);
  if (last) out.last = last;
  if (typeof o.from === 'string') out.from = o.from;
  if (Array.isArray(o.shortlist)) {
    const list = o.shortlist.map(pair).filter((p): p is Pair => !!p);
    const unique = [...new Map(list.map((p) => [pairKey(p), p])).values()];
    if (unique.length) out.shortlist = unique;
  }
  const focus = listMap(o.focus);
  if (Object.keys(focus).length) out.focus = focus;
  const notes = Object.fromEntries(Object.entries(obj(o.notes)).filter((e): e is [string, string] => typeof e[1] === 'string' && e[1] !== '').map(([k, v]) => [k, v.slice(0, NOTE_MAX)]));
  if (Object.keys(notes).length) out.notes = notes;
  return out;
}

export const isEmpty = (s: Saved) => !s.last && !s.from && !s.shortlist?.length && !Object.keys(s.have).length && !Object.keys(s.focus ?? {}).length && !Object.keys(s.notes ?? {}).length;

export function toggleShortlist(s: Saved, p: Pair): Saved {
  const list = s.shortlist ?? [];
  const has = list.some((x) => pairKey(x) === pairKey(p));
  return { ...s, shortlist: has ? list.filter((x) => pairKey(x) !== pairKey(p)) : [...list, p] };
}

/** 最多 FOCUS_MAX 项；满了再加不生效 */
export function toggleFocus(s: Saved, p: Pair, skillId: string): Saved {
  const list = s.focus?.[pairKey(p)] ?? [];
  const next = list.includes(skillId) ? list.filter((x) => x !== skillId) : list.length >= FOCUS_MAX ? list : [...list, skillId];
  return { ...s, focus: { ...s.focus, [pairKey(p)]: next } };
}

export function setNote(s: Saved, skillId: string, text: string): Saved {
  const notes = { ...s.notes };
  if (text) notes[skillId] = text.slice(0, NOTE_MAX); else delete notes[skillId];
  return { ...s, notes };
}

/**
 * 旧职业页合并后，本机记录跟着搬。勾选：新页面已有记录则保留它，否则取旧记录的并集。
 * 没有任何旧 id 时原样返回。
 */
export function migrateSaved(saved: Saved, aliases: Record<string, string>): Saved {
  const to = (id: string) => (Object.hasOwn(aliases, id) ? aliases[id]! : id);
  const pairIds = [saved.last, ...(saved.shortlist ?? [])].flatMap((p) => (p ? [p.from, p.to] : []));
  const ids = [...Object.keys(saved.have), saved.from ?? '', ...pairIds, ...Object.keys(saved.focus ?? {}).flatMap((k) => k.split('/'))];
  if (!ids.some((id) => to(id) !== id)) return saved;
  const move = (p: Pair): Pair | undefined => {
    const next = { from: to(p.from), to: to(p.to) };
    return next.from === next.to ? undefined : next;
  };
  const have: Record<string, string[]> = {};
  for (const [id, list] of Object.entries(saved.have)) if (to(id) === id) have[id] = list;
  const own = new Set(Object.keys(have));
  for (const [id, list] of Object.entries(saved.have)) if (to(id) !== id && !own.has(to(id))) have[to(id)] = [...new Set([...(have[to(id)] ?? []), ...list])];
  const out: Saved = { have };
  const last = saved.last && move(saved.last);
  if (last) out.last = last;
  if (saved.from) out.from = to(saved.from);
  const list = (saved.shortlist ?? []).flatMap((p) => move(p) ?? []);
  if (list.length) out.shortlist = [...new Map(list.map((p) => [pairKey(p), p])).values()];
  const focus: Record<string, string[]> = {};
  for (const [key, skills] of Object.entries(saved.focus ?? {})) {
    const [a = '', b = ''] = key.split('/');
    const next = move({ from: a, to: b });
    if (next) focus[pairKey(next)] = [...new Set([...(focus[pairKey(next)] ?? []), ...skills])].slice(0, FOCUS_MAX);
  }
  if (Object.keys(focus).length) out.focus = focus;
  if (saved.notes) out.notes = saved.notes;
  return out;
}
