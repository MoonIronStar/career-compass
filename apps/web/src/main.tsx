import { StrictMode, useEffect, useMemo, useState } from 'react';
import { createRoot } from 'react-dom/client';
import './styles.css';
import type { Dataset } from '@cc/shared';
import { prefillSkills } from '@cc/shared/gap';
import type { Ctx, MapState } from './context';
import { parseConfig, parseRoute, parseSaved, pairKey, STORE_KEY, type Config, type Filter, type Saved } from './lib';
import { Compare } from './pages/compare';
import { Gap } from './pages/direction';
import { From } from './pages/explore';
import { Home } from './pages/home';
import { About, RoleDetail, Salaries } from './pages/other';
import { Plan } from './pages/plan';
import { Title } from './ui';

const readStored = (): string | null => { try { return localStorage.getItem(STORE_KEY); } catch { return null; } };
const newId = () => crypto.randomUUID?.() ?? `${Date.now()}-${Math.random().toString(36).slice(2)}`;

function useData() {
  const [state, setState] = useState<{ ds?: Dataset; cfg?: Config; error?: string }>({});
  useEffect(() => {
    const json = (url: string) => fetch(url).then((r) => { if (!r.ok) throw new Error(`${url} ${r.status}`); return r.json(); });
    Promise.all([json('data.json') as Promise<Dataset>, json('config.json').catch(() => ({}))])
      .then(([ds, cfg]) => {
        if (!Array.isArray(ds?.roles) || !Array.isArray(ds.skills) || !Array.isArray(ds.salaries) || !ds.meta) throw new Error('data.json 内容不完整');
        setState({ ds, cfg: parseConfig(cfg) });
      })
      .catch((e: Error) => setState({ error: e.message }));
  }, []);
  return state;
}

const Compass = () => (
  <svg viewBox="0 0 32 32" width="24" height="24" aria-hidden="true"><circle cx="16" cy="16" r="14.5" fill="none" stroke="currentColor" strokeWidth="1.5" /><path d="M16 4.5 19.5 16h-7Z" className="needle" /><path d="M16 27.5 12.5 16h7Z" fill="currentColor" opacity=".35" /></svg>
);

function App() {
  const { ds, cfg, error } = useData();
  const [hash, setHash] = useState(location.hash);
  const [navigated, setNavigated] = useState(false);
  const [filter, setFilter] = useState<Filter>({ q: '', industry: '', sort: 'name' });
  const [saved, setSaved] = useState<Saved>(() => parseSaved(readStored()));
  const [storageBlocked, setBlocked] = useState(false);
  const [map, setMap] = useState<MapState>({ sort: 'near', wideOpen: false, q: '' });
  const sessionId = useMemo(newId, []);
  useEffect(() => {
    const on = () => { setHash(location.hash); setNavigated(true); setFilter((f) => ({ ...f, q: '' })); setMap((m) => ({ ...m, q: '' })); };
    // 另一个标签页改了记录时跟上，避免互相覆盖
    const sync = (e: StorageEvent) => { if (e.key === STORE_KEY || e.key === null) setSaved(parseSaved(readStored())); };
    addEventListener('hashchange', on);
    addEventListener('storage', sync);
    return () => { removeEventListener('hashchange', on); removeEventListener('storage', sync); };
  }, []);

  if (error) return <main><h1>Career Compass</h1><p role="alert">数据加载失败（{error}），请刷新重试。</p></main>;
  if (!ds || !cfg) return <main><h1>Career Compass</h1><p role="status">加载中…</p></main>;

  const update = (next: (s: Saved) => Saved) => setSaved((prev) => {
    const value = next(prev);
    if (value === prev) return prev;
    try { localStorage.setItem(STORE_KEY, JSON.stringify(value)); } catch { setBlocked(true); }
    return value;
  });
  const ctx: Ctx = {
    ds, cfg, sessionId, filter, setFilter, map, setMap, focus: navigated, saved, update, storageBlocked,
    names: new Map(ds.skills.map((s) => [s.id, s.name])),
    have: (id) => new Set(saved.have[id] ?? prefillSkills(ds, id)),
    setHave: (id, s) => update((p) => ({ ...p, have: { ...p.have, [id]: [...s] } })),
    isListed: (p) => Boolean(saved.shortlist?.some((x) => pairKey(x) === pairKey(p))),
    clearSaved: () => {
      setSaved({ have: {} });
      try { localStorage.removeItem(STORE_KEY); } catch { setBlocked(true); }
    },
  };
  const route = parseRoute(hash);
  const role = (id: string) => ds.roles.find((r) => r.id === id);
  const missing = <><p><a href="#/">← 返回首页</a></p><Title focus={navigated}>没有这个页面</Title><p>链接可能过期或写错了。</p></>;

  let view = missing;
  if (route.view === 'home') view = <Home {...ctx} />;
  else if (route.view === 'about') view = <About {...ctx} />;
  else if (route.view === 'salaries') view = <Salaries {...ctx} />;
  else if (route.view === 'compare') view = <Compare {...ctx} />;
  else if (route.view === 'role' && role(route.id)) view = <RoleDetail key={route.id} {...ctx} role={role(route.id)!} />;
  else if (route.view === 'from' && role(route.from)) view = <From key={route.from} {...ctx} role={role(route.from)!} />;
  else if ((route.view === 'gap' || route.view === 'plan') && role(route.from) && role(route.to) && route.from !== route.to) {
    const Page = route.view === 'gap' ? Gap : Plan;
    view = <Page key={`${route.view}/${route.from}/${route.to}`} {...ctx} from={role(route.from)!} to={role(route.to)!} />;
  }

  const listed = saved.shortlist?.length ?? 0;
  return (
    <>
      <a className="skip" href="#content" onClick={(e) => { e.preventDefault(); document.getElementById('content')?.focus(); }}>跳到正文</a>
      <header className="site">
        <div className="wrap">
          <a className="brand" href="#/"><Compass />Career Compass</a>
          <nav aria-label="主导航"><a href="#/compare">比较{listed > 0 && <span className="count">{listed}</span>}</a><a href="#/salaries">薪资</a><a href="#/about">出处与说明</a></nav>
        </div>
      </header>
      <main id="content" tabIndex={-1} className={`view-${route.view}`}>{view}</main>
      <footer>
        <p>薪资：ATO Taxation statistics {ds.meta.atoYear}（CC BY 2.5 AU），含兼职，非全职等价年薪。任务与技能：ABS OSCA 2024、ANZSCO 2022（CC BY 4.0）；中文为本站整理。</p>
        <p>仅供一般参考，不构成职业、财务或移民建议。<a href="#/about">出处、许可与免责声明</a></p>
      </footer>
    </>
  );
}

createRoot(document.getElementById('root')!).render(<StrictMode><App /></StrictMode>);
