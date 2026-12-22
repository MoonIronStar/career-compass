// 抓取 ABS ANZSCO 2022 单元组页：组级「Tasks Include」+ 各职业官方描述，写入 data/source/abs-anzsco.json。
// 用法：npm run data:abs（Node fetch 不走代理时，用 ABS_CURL=1 通过 curl 抓取）
import { execFileSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';

const BASE = 'https://www.abs.gov.au/statistics/classifications/anzsco-australian-and-new-zealand-standard-classification-occupations/2022/browse-classification';
const GROUPS: Record<string, string> = {
  '1351': '1/13/135/1351', '2241': '2/22/224/2241', '2611': '2/26/261/2611', '2612': '2/26/261/2612',
  '2613': '2/26/261/2613', '2621': '2/26/262/2621', '2631': '2/26/263/2631', '2632': '2/26/263/2632',
};
const decode = (s: string) => s.replace(/&nbsp;|\u00a0/g, ' ').replace(/&amp;/g, '&').replace(/&#39;|&rsquo;/g, "'").replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>');
const text = (h: string) => decode(h.replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/g, '').replace(/<[^>]+>/g, '\n')).split('\n').map((x) => x.replace(/\s+/g, ' ').trim()).filter(Boolean);

async function get(url: string): Promise<string> {
  if (process.env.ABS_CURL) return execFileSync('curl', ['-sS', '-m', '40', '-A', 'Mozilla/5.0', url], { encoding: 'utf8', maxBuffer: 20e6 });
  const r = await fetch(url, { headers: { 'user-agent': 'Mozilla/5.0' } });
  if (!r.ok) throw new Error(`${url} ${r.status}`);
  return r.text();
}

const out: Record<string, unknown> = {};
for (const [code, path] of Object.entries(GROUPS)) {
  const url = `${BASE}/${path}`;
  const t = text(await get(url));
  let start = -1;
  t.forEach((x, i) => { if (x.startsWith(`${code} `) && (t[i + 1]?.length ?? 0) > 40) start = i; });
  const body = t.slice(start);
  const ti = body.indexOf('Tasks Include:'), oi = body.indexOf('Occupations:');
  if (start < 0 || ti < 0 || oi < 0) throw new Error(`${code} 页面结构变了`);
  const title = body[0]!;
  const summary = body[1]!;
  const tasks = body.slice(ti + 1, oi);
  // 职业清单之后：先是「码 名称」目录，再按职业重复「码 名称」+ [Alternative Title(s):…] + 描述 + Skill Level + [Specialisation(s):…]
  const rest = body.slice(oi + 1);
  const firstDup = rest.findIndex((x, i) => i > 0 && x === rest[0]);
  const detail = rest.slice(firstDup < 0 ? 0 : firstDup);
  const occupations: Record<string, { name: string; alt: string[]; description: string; skillLevel?: string; specialisations: string[] }> = {};
  let cur: string | null = null; let mode: 'alt' | 'spec' | 'desc' = 'desc';
  for (const line of detail) {
    const m = line.match(/^(\d{6}) (.+)$/);
    if (m) { cur = m[1]!; occupations[cur] = { name: m[2]!, alt: [], description: '', specialisations: [] }; mode = 'desc'; continue; }
    if (!cur) continue;
    const o = occupations[cur]!;
    if (/^Alternative Titles?:/.test(line)) { mode = 'alt'; continue; }
    if (/^Specialisations?:/.test(line)) { mode = 'spec'; continue; }
    const sl = line.match(/^Skill Level: (\d)/);
    if (sl) { o.skillLevel = sl[1]; mode = 'desc'; continue; }
    if (mode === 'spec') o.specialisations.push(line);
    else if (mode === 'alt' && line.length < 60 && !o.description) o.alt.push(line);
    else if (!o.description) o.description = line;
  }
  out[code] = { url, title, summary, tasks, occupations };
}
mkdirSync(new URL('../data/source/', import.meta.url), { recursive: true });
writeFileSync(new URL('../data/source/abs-anzsco.json', import.meta.url), JSON.stringify({ retrievedAt: new Date().toISOString().slice(0, 10), groups: out }, null, 1));
console.log('ok', Object.keys(out).join(','));
