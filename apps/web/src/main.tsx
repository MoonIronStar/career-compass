import { StrictMode, useEffect, useMemo, useState } from 'react';
import { createRoot } from 'react-dom/client';
import './styles.css';
import { api, type GapResult, type NamedSkill, type RoleDetail, type RoleSummary } from './api';

const fmt = (n: number) => `$${n.toLocaleString('en-AU')}`;
type Step = 'browse' | 'from' | 'to' | 'result';

function RoleCard({ r, onPick }: { r: RoleSummary; onPick?: (r: RoleSummary) => void }) {
  const body = (<>
    <span><span className="name">{r.name}</span><br /><span className="meta">{r.industry}</span></span>
    <span className="sal">{r.salary ? <><b>{fmt(r.salary.median)}</b><br /><span className="meta">年薪中位数</span></> : <span className="meta">暂无薪资</span>}</span>
  </>);
  return onPick
    ? <button className="card" onClick={() => onPick(r)}>{body}</button>
    : <div className="card">{body}</div>;
}

function Sources({ s }: { s: NamedSkill }) {
  return <>{s.sources.map((x, i) => <a key={i} href={x.url} target="_blank" rel="noreferrer" title={x.note}>出处{s.sources.length > 1 ? i + 1 : ''}</a>)}</>;
}

function Note() {
  return (
    <div className="note">
      <p>薪资：澳洲税务局（ATO）Taxation statistics 2023–24，按 ANZSCO 2022 职业；为全体个人（含兼职）工薪收入的中位数，<b>不是全职等价年薪</b>，仅作横向参考。</p>
      <p>技能：来自澳洲统计局（ABS）ANZSCO 2022 的职业描述与单元组任务，每条可点「出处」查看原文；「加分」为同一职业组共有的任务，「核心」为该职业描述中的要点。尚未覆盖岗位 JD 与认证要求。</p>
      <p>仅限澳洲、IT 与数据类 24 个职业；本工具不收集个人信息，仅记录匿名使用事件与你的反馈。</p>
    </div>
  );
}

function App() {
  const sessionId = useMemo(() => crypto.randomUUID(), []);
  const [step, setStep] = useState<Step>('browse');
  const [roles, setRoles] = useState<RoleSummary[] | null>(null);
  const [err, setErr] = useState('');
  const [q, setQ] = useState(''); const [industry, setIndustry] = useState(''); const [sort, setSort] = useState<'name' | 'high' | 'low'>('name');
  const [from, setFrom] = useState<RoleSummary | null>(null);
  const [fromDetail, setFromDetail] = useState<RoleDetail | null>(null);
  const [have, setHave] = useState<Set<string>>(new Set());
  const [to, setTo] = useState<RoleSummary | null>(null);
  const [gap, setGap] = useState<GapResult | null>(null);
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => { api.roles().then(setRoles).catch((e) => setErr(e.message)); }, []);
  const industries = useMemo(() => [...new Set((roles ?? []).map((r) => r.industry))], [roles]);
  const shown = useMemo(() => {
    const l = (roles ?? []).filter((r) => (!industry || r.industry === industry) && (!q || r.name.toLowerCase().includes(q.toLowerCase())));
    const m = (r: RoleSummary) => r.salary?.median ?? 0;
    return [...l].sort(sort === 'high' ? (a, b) => m(b) - m(a) : sort === 'low' ? (a, b) => m(a) - m(b) : (a, b) => a.name.localeCompare(b.name));
  }, [roles, q, industry, sort]);

  const run = async (f: () => Promise<void>) => { setBusy(true); setErr(''); try { await f(); } catch (e) { setErr((e as Error).message); } finally { setBusy(false); } };
  const reset = () => { setStep('browse'); setFrom(null); setTo(null); setGap(null); setSent(false); setErr(''); };
  const pickFrom = (r: RoleSummary) => run(async () => {
    const d = await api.role(r.id);
    setFrom(r); setFromDetail(d);
    setHave(new Set(d.skills.filter((s) => s.importance === 'core').map((s) => s.skillId))); // 预填：仅岗位级核心技能
    setStep('to');
  });
  const pickTo = (r: RoleSummary) => run(async () => {
    setGap(await api.gap(from!.id, r.id, [...have])); setTo(r);
    api.event(sessionId, 'gap_viewed'); setStep('result');
  });
  const answer = (useful: boolean) => { api.feedback(sessionId, useful).catch(() => {}); api.event(sessionId, 'completed'); setSent(true); };

  const filters = (
    <div className="bar">
      <input type="search" placeholder="搜索岗位" aria-label="搜索岗位" value={q} onChange={(e) => setQ(e.target.value)} />
      <select aria-label="行业" value={industry} onChange={(e) => setIndustry(e.target.value)}><option value="">全部类别</option>{industries.map((i) => <option key={i}>{i}</option>)}</select>
      <select aria-label="排序" value={sort} onChange={(e) => setSort(e.target.value as typeof sort)}><option value="name">按名称</option><option value="high">薪资从高到低</option><option value="low">薪资从低到高</option></select>
    </div>
  );

  return (
    <main>
      <h1>Career Compass</h1>
      <p className="sub">澳洲 IT 与数据类职业：看薪资，查转岗要补的技能</p>
      {err && <p role="alert" className="neg">{err}</p>}
      {!roles && !err && <p>加载中…</p>}
      {roles && step === 'browse' && (<>
        <h2>薪资浏览器</h2>{filters}
        {shown.map((r) => <RoleCard key={r.id} r={r} />)}
        {shown.length === 0 && <p className="sub">没有符合条件的岗位</p>}
        <p><button className="primary" onClick={() => { api.event(sessionId, 'started'); setStep('from'); }}>我想转行：看技能差距 →</button></p>
      </>)}
      {roles && step === 'from' && (<>
        <button className="link" onClick={reset}>← 返回</button>
        <h2>第 1 步：你现在的岗位？</h2>{filters}
        {shown.map((r) => <RoleCard key={r.id} r={r} onPick={pickFrom} />)}
      </>)}
      {roles && step === 'to' && fromDetail && (<>
        <button className="link" onClick={() => setStep('from')}>← 重选现岗位</button>
        <h2>第 2 步：确认你已有的技能</h2>
        <p className="sub">已按「{from!.name}」的核心技能预填，请按实际情况增减。</p>
        <ul className="skills">{fromDetail.skills.map((s) => (
          <li key={s.skillId}><label><input type="checkbox" checked={have.has(s.skillId)} onChange={(e) => { const n = new Set(have); if (e.target.checked) n.add(s.skillId); else n.delete(s.skillId); setHave(n); }} /> <span>{s.name}<span className={`chip ${s.importance}`}>{s.importance === 'core' ? '核心' : '加分'}</span></span></label></li>))}</ul>
        <h2>第 3 步：目标岗位？</h2>{filters}
        {shown.filter((r) => r.id !== from!.id).map((r) => <RoleCard key={r.id} r={r} onPick={pickTo} />)}
        {busy && <p className="sub">计算中…</p>}
      </>)}
      {roles && step === 'result' && gap && from && to && (<>
        <button className="link" onClick={() => setStep('to')}>← 改技能或目标</button>
        <h2>{from.name} → {to.name}</h2>
        <div className="stat">
          <div><span className="sub">目标岗位核心技能覆盖率</span><b>{Math.round(gap.coverage * 100)}%</b></div>
          <div><span className="sub">年薪中位数变化</span>
            <b className={gap.salaryChange.deltaMedian == null ? '' : gap.salaryChange.deltaMedian >= 0 ? 'pos' : 'neg'}>{gap.salaryChange.deltaMedian == null ? '暂无' : `${gap.salaryChange.deltaMedian >= 0 ? '+' : '−'}${fmt(Math.abs(gap.salaryChange.deltaMedian))}`}</b>
            <span className="sub">{gap.salaryChange.from && gap.salaryChange.to ? `${fmt(gap.salaryChange.from.median)} → ${fmt(gap.salaryChange.to.median)}` : ''}</span></div>
        </div>
        <h2>还需要补的技能（{gap.missing.length}）</h2>
        {gap.missing.length === 0 ? <p>你已覆盖该岗位列出的全部技能。</p> :
          <ul className="skills">{gap.missing.map((s) => <li key={s.skillId}>{s.name}<span className={`chip ${s.importance}`}>{s.importance === 'core' ? '核心' : '加分'}</span> <Sources s={s} /></li>)}</ul>}
        <h2>已具备（{gap.matched.length}）</h2>
        <ul className="skills">{gap.matched.map((s) => <li key={s.skillId}>{s.name}<span className={`chip ${s.importance}`}>{s.importance === 'core' ? '核心' : '加分'}</span></li>)}</ul>
        <div className="fb">{sent ? <span>谢谢反馈。</span> : <><span>这个结果对你有用吗？</span><button onClick={() => answer(true)}>有用</button><button onClick={() => answer(false)}>没用</button></>}
          <button className="link" onClick={reset}>重新开始</button></div>
      </>)}
      <Note />
    </main>
  );
}
createRoot(document.getElementById('root')!).render(<StrictMode><App /></StrictMode>);
