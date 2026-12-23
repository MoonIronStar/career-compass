// 职业页面 id：一经发布不再改变。data/curated/occupation-ids.json 只追加。
export const slug = (title: string) => title.toLowerCase().replace(/&/g, ' and ').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');

export function assignIds(existing: Record<string, string>, titles: Map<string, string>, reserved: Iterable<string> = []): Record<string, string> {
  const out = { ...existing };
  const taken = new Set([...Object.values(existing), ...reserved]);
  for (const [code, title] of [...titles].sort(([a], [b]) => a.localeCompare(b))) {
    if (out[code]) continue;
    let id = slug(title);
    if (!id || taken.has(id)) id = `${id}-${code}`;
    out[code] = id;
    taken.add(id);
  }
  return Object.fromEntries(Object.entries(out).sort(([a], [b]) => a.localeCompare(b)));
}
