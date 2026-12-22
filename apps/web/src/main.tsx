import { StrictMode, useEffect, useMemo, useState } from 'react';
import { createRoot } from 'react-dom/client';
import './styles.css';
import type { Dataset } from '@cc/shared';
import { prefillSkills } from '@cc/shared/gap';
import { parseConfig, parseRoute, type Config, type Filter } from './lib';
import { About, Gap, Home, PickFrom, RoleDetail, Skills, type Ctx } from './views';
import { Title } from './components';

const KEY = 'cc.have';
const loadHave = (): Record<string, string[]> => {
  try { return JSON.parse(sessionStorage.getItem(KEY) ?? '{}') as Record<string, string[]>; } catch { return {}; }
};
const newId = () => crypto.randomUUID?.() ?? `${Date.now()}-${Math.random().toString(36).slice(2)}`;

function useData() {
  const [state, setState] = useState<{ ds?: Dataset; cfg?: Config; error?: string }>({});
  useEffect(() => {
    const json = (url: string) => fetch(url).then((r) => { if (!r.ok) throw new Error(`${url} ${r.status}`); return r.json(); });
    Promise.all([json('data.json') as Promise<Dataset>, json('config.json').catch(() => ({}))])
      .then(([ds, cfg]) => setState({ ds, cfg: parseConfig(cfg) }))
      .catch((e: Error) => setState({ error: e.message }));
  }, []);
  return state;
}

function App() {
  const { ds, cfg, error } = useData();
  const [hash, setHash] = useState(location.hash);
  const [navigated, setNavigated] = useState(false);
  const [filter, setFilter] = useState<Filter>({ q: '', industry: '', sort: 'name' });
  const [have, setHaveState] = useState(loadHave);
  const sessionId = useMemo(newId, []);
  useEffect(() => {
    const on = () => { setHash(location.hash); setNavigated(true); setFilter((f) => ({ ...f, q: '' })); };
    addEventListener('hashchange', on);
    return () => removeEventListener('hashchange', on);
  }, []);

  if (error) return <main><h1>Career Compass</h1><p role="alert">数据加载失败（{error}），请刷新重试。</p></main>;
  if (!ds || !cfg) return <main><h1>Career Compass</h1><p role="status">加载中…</p></main>;

  const ctx: Ctx = {
    ds, cfg, sessionId, filter, setFilter, focus: navigated,
    names: new Map(ds.skills.map((s) => [s.id, s.name])),
    have: (id) => new Set(have[id] ?? prefillSkills(ds, id)),
    setHave: (id, s) => {
      const next = { ...have, [id]: [...s] };
      setHaveState(next);
      try { sessionStorage.setItem(KEY, JSON.stringify(next)); } catch { /* 隐私模式下不保存 */ }
    },
  };
  const route = parseRoute(hash);
  const role = (id: string) => ds.roles.find((r) => r.id === id);
  const missing = <><p><a href="#/">← 返回首页</a></p><Title focus={navigated}>没有这个页面</Title><p>链接可能过期或写错了。</p></>;

  let view = missing;
  if (route.view === 'home') view = <Home {...ctx} />;
  else if (route.view === 'about') view = <About {...ctx} />;
  else if (route.view === 'from') view = <PickFrom {...ctx} />;
  else if (route.view === 'role' && role(route.id)) view = <RoleDetail key={route.id} {...ctx} role={role(route.id)!} />;
  else if (route.view === 'skills' && role(route.from)) view = <Skills key={route.from} {...ctx} role={role(route.from)!} />;
  else if (route.view === 'gap' && role(route.from) && role(route.to) && route.from !== route.to)
    view = <Gap key={`${route.from}/${route.to}`} {...ctx} from={role(route.from)!} to={role(route.to)!} />;

  return (
    <>
      <a className="skip" href="#content" onClick={(e) => { e.preventDefault(); document.getElementById('content')?.focus(); }}>跳到正文</a>
      <header><a className="brand" href="#/">Career Compass</a><nav aria-label="主导航"><a href="#/">薪资</a><a href="#/start">技能差距</a><a href="#/about">出处与说明</a></nav></header>
      <main id="content" tabIndex={-1}>{view}</main>
      <footer>
        <p>薪资：ATO Taxation statistics {ds.meta.atoYear}（CC BY 2.5 AU），含兼职，非全职等价年薪。技能：ABS OSCA 2024、ANZSCO 2022（CC BY 4.0）。</p>
        <p>仅供一般参考，不构成职业、财务或移民建议。<a href="#/about">出处、许可与免责声明</a></p>
      </footer>
    </>
  );
}

createRoot(document.getElementById('root')!).render(<StrictMode><App /></StrictMode>);
