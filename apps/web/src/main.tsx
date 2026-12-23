import { StrictMode, useEffect, useMemo, useState } from 'react';
import { createRoot } from 'react-dom/client';
import './styles.css';
import type { Index, Occupation } from '@cc/shared';
import { coreUseCounts, prefillSkills } from '@cc/shared/gap';
import { migrateSaved, parseConfig, parseRoute, parseSaved, redirect, STORE_KEY, type Config, type Filter, type Saved } from './lib';
import { About, Browse, From, Gap, Home, RoleDetail, Salaries, type Ctx, type MapState } from './views';
import { Title } from './components';

const loadSaved = (): Saved => {
  try { return parseSaved(localStorage.getItem(STORE_KEY)); } catch { return { have: {} }; }
};
const newId = () => crypto.randomUUID?.() ?? `${Date.now()}-${Math.random().toString(36).slice(2)}`;

type Data = { index: Index; cfg: Config; byId: Map<string, Occupation>; names: Map<string, string>; coreUse: Map<string, number> };

function useData() {
  const [state, setState] = useState<{ data?: Data; error?: string }>({});
  useEffect(() => {
    const json = (url: string, init?: RequestInit) => fetch(url, init).then((r) => { if (!r.ok) throw new Error(`${url} ${r.status}`); return r.json(); });
    // 索引每次向服务器确认是否过期；详情文件名带指纹，可长期缓存
    Promise.all([json('data/index.json', { cache: 'no-cache' }) as Promise<Index>, json('config.json').catch(() => ({}))])
      .then(([index, cfg]) => setState({ data: {
        index, cfg: parseConfig(cfg),
        byId: new Map(index.occupations.map((o) => [o.id, o])),
        names: new Map(index.skills.map((s) => [s.id, s.name])),
        coreUse: coreUseCounts(index),
      } }))
      .catch((e: Error) => setState({ error: e.message }));
  }, []);
  return state;
}

function App() {
  const { data, error } = useData();
  const [hash, setHash] = useState(location.hash);
  const [navigated, setNavigated] = useState(false);
  const [filter, setFilter] = useState<Filter>({ q: '', group: '', sort: 'name' });
  const [saved, setSaved] = useState(loadSaved);
  const [map, setMap] = useState<MapState>({ sort: 'near', wideOpen: false });
  const sessionId = useMemo(newId, []);
  useEffect(() => {
    const on = () => { setHash(location.hash); setNavigated(true); setFilter((f) => ({ ...f, q: '' })); };
    addEventListener('hashchange', on);
    return () => removeEventListener('hashchange', on);
  }, []);
  // 合并掉的旧页面换成现在的地址（不多留一条历史记录）
  const target = data ? redirect(parseRoute(hash), data.index.aliases) : null;
  useEffect(() => {
    if (!target) return;
    history.replaceState(null, '', target);
    setHash(target);
  }, [target]);

  if (error) return <main><h1>Career Compass</h1><p role="alert">数据加载失败（{error}），请刷新重试。</p></main>;
  if (!data || target) return <main><h1>Career Compass</h1><p role="status">加载中…</p></main>;
  const { index, cfg, byId, names, coreUse } = data;

  const current = migrateSaved(saved, index.aliases);
  const save = (next: (s: Saved) => Saved) => setSaved((prev) => {
    const value = next(migrateSaved(prev, index.aliases));
    try { localStorage.setItem(STORE_KEY, JSON.stringify(value)); } catch { /* 隐私模式下不保存 */ }
    return value;
  });
  const ctx: Ctx = {
    index, byId, names, coreUse, cfg, sessionId, filter, setFilter, map, setMap, focus: navigated,
    have: (id) => new Set(current.have[id] ?? prefillSkills(byId.get(id))),
    setHave: (id, s) => save((p) => ({ ...p, have: { ...p.have, [id]: [...s] } })),
    last: current.last,
    setLast: (from, to) => save((p) => (p.last?.from === from && p.last.to === to ? p : { ...p, last: { from, to } })),
    hasSaved: Boolean(current.last) || Object.keys(current.have).length > 0,
    clearSaved: () => {
      setSaved({ have: {} });
      try { localStorage.removeItem(STORE_KEY); } catch { /* 同上 */ }
    },
  };
  const route = parseRoute(hash);
  const occ = (id: string) => byId.get(id);
  const missing = <><p><a href="#/">← 返回首页</a></p><Title focus={navigated}>没有这个页面</Title><p>链接可能过期或写错了。</p></>;

  let view = missing;
  if (route.view === 'home') view = <Home {...ctx} />;
  else if (route.view === 'about') view = <About {...ctx} />;
  else if (route.view === 'salaries') view = <Salaries {...ctx} />;
  else if (route.view === 'browse' && (!route.group || (route.group.length === 2 && index.groups[route.group]))) view = <Browse key={route.group} {...ctx} group={route.group} />;
  else if (route.view === 'role' && occ(route.id)) view = <RoleDetail key={route.id} {...ctx} occ={occ(route.id)!} />;
  else if (route.view === 'from' && occ(route.from)) view = <From key={route.from} {...ctx} occ={occ(route.from)!} />;
  else if (route.view === 'gap' && occ(route.from) && occ(route.to) && route.from !== route.to)
    view = <Gap key={`${route.from}/${route.to}`} {...ctx} from={occ(route.from)!} to={occ(route.to)!} />;

  return (
    <>
      <a className="skip" href="#content" onClick={(e) => { e.preventDefault(); document.getElementById('content')?.focus(); }}>跳到正文</a>
      <header><a className="brand" href="#/">Career Compass</a><nav aria-label="主导航"><a href="#/salaries">薪资</a><a href="#/about">出处与说明</a></nav></header>
      <main id="content" tabIndex={-1}>{view}</main>
      <footer>
        <p>薪资：ATO Taxation statistics {index.meta.atoYear}（CC BY 2.5 AU），含兼职，非全职等价年薪。职业与技能：ABS OSCA 2024、ANZSCO 2022（CC BY 4.0）。</p>
        <p>仅供一般参考，不构成职业、财务或移民建议。<a href="#/about">出处、许可与免责声明</a></p>
      </footer>
    </>
  );
}

createRoot(document.getElementById('root')!).render(<StrictMode><App /></StrictMode>);
