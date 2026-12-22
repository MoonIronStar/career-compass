import { StrictMode, useEffect, useMemo, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { api, type GapResult, type RoleDetail, type RoleSummary } from './api';

const fmt = (n: number) => `$${n.toLocaleString('en-AU')}`;
const salaryText = (s: RoleSummary['salary']) => (s ? `${fmt(s.median)}${s.estimated ? '（估算）' : ''}` : '暂无数据');

type Step = 'browse' | 'from' | 'to' | 'result';

function App() {
  const sessionId = useMemo(() => crypto.randomUUID(), []);
  const [step, setStep] = useState<Step>('browse');
  const [roles, setRoles] = useState<RoleSummary[] | null>(null);
  const [err, setErr] = useState('');
  const [from, setFrom] = useState<RoleSummary | null>(null);
  const [fromDetail, setFromDetail] = useState<RoleDetail | null>(null);
  const [have, setHave] = useState<Set<string>>(new Set());
  const [gap, setGap] = useState<GapResult | null>(null);
  const [sent, setSent] = useState(false);

  useEffect(() => { api.roles().then(setRoles).catch((e) => setErr(e.message)); }, []);

  const pickFrom = async (r: RoleSummary) => {
    setFrom(r);
    const d = await api.role(r.id);
    setFromDetail(d);
    setHave(new Set(d.skills.filter((s) => s.importance === 'core').map((s) => s.skillId))); // 按现岗位预填：仅岗位级核心技能，不含组级基线
    setStep('to');
  };
  const pickTo = async (r: RoleSummary) => {
    setGap(await api.gap(from!.id, r.id, [...have]));
    api.event(sessionId, 'gap_viewed');
    setStep('result');
  };

  if (err) return <p role="alert">{err}</p>;
  if (!roles) return <p>加载中…</p>;
  const List = ({ onPick }: { onPick: (r: RoleSummary) => void }) => (
    <ul>{roles.map((r) => <li key={r.id}><button onClick={() => onPick(r)}>{r.name}</button> · {r.industry} · 年薪中位数 {salaryText(r.salary)}</li>)}</ul>
  );

  return (
    <main style={{ maxWidth: 720, margin: '2rem auto', padding: '0 1rem', fontFamily: 'system-ui' }}>
      <h1>Career Compass</h1>
      {roles.length === 0 && <p>岗位数据尚未录入（M1 进行中）。</p>}
      {step === 'browse' && (<><h2>薪资浏览器</h2><List onPick={() => {}} /><button onClick={() => { api.event(sessionId, 'started'); setStep('from'); }}>开始：我想转行</button></>)}
      {step === 'from' && (<><h2>你现在的岗位？</h2><List onPick={pickFrom} /></>)}
      {step === 'to' && fromDetail && (<>
        <h2>确认你已有的技能（已按「{from!.name}」预填）</h2>
        <ul>{fromDetail.skills.map((s) => <li key={s.skillId}><label><input type="checkbox" checked={have.has(s.skillId)} onChange={(e) => { const n = new Set(have); e.target.checked ? n.add(s.skillId) : n.delete(s.skillId); setHave(n); }} /> {s.name}</label></li>)}</ul>
        <h2>目标岗位？</h2><List onPick={pickTo} /></>)}
      {step === 'result' && gap && (<>
        <h2>技能差距</h2>
        <p>核心技能覆盖率：{Math.round(gap.coverage * 100)}%</p>
        <ul>{gap.missing.map((s) => <li key={s.skillId}>{s.name}（{s.importance === 'core' ? '核心' : '加分'}）· <a href={s.sources[0]?.url}>出处</a></li>)}</ul>
        <p>薪资变化：{gap.salaryChange.deltaMedian == null ? '暂无数据' : `${gap.salaryChange.deltaMedian >= 0 ? '+' : ''}${fmt(gap.salaryChange.deltaMedian)}${gap.salaryChange.estimated ? '（估算）' : ''}`}</p>
        {!sent ? (<p>这个结果对你有用吗？ <button onClick={() => { api.feedback(sessionId, true); api.event(sessionId, 'completed'); setSent(true); }}>有用</button> <button onClick={() => { api.feedback(sessionId, false); api.event(sessionId, 'completed'); setSent(true); }}>没用</button></p>) : <p>谢谢反馈。</p>}
      </>)}
    </main>
  );
}
createRoot(document.getElementById('root')!).render(<StrictMode><App /></StrictMode>);
