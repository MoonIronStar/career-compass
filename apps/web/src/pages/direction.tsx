import { useEffect, useState } from 'react';
import type { Role, RoleSkill } from '@cc/shared';
import { computeGap, coreUseCount, roleSalary } from '@cc/shared/gap';
import { PayChart } from '../charts';
import type { Ctx } from '../context';
import { fmtDelta, jobSearchLinks, pairKey, roleNames, taskOverview, toggleFocus, setNote, track, FOCUS_MAX, NOTE_MAX, type Config } from '../lib';
import { Lead, TaskList, Thresholds } from '../tasks';
import { Back, ClearSaved, External, Pips, Sources, StarButton, Title } from '../ui';

const SECTIONS = [['work', '每天做什么'], ['skills', '带得走什么'], ['pay', '值不值'], ['gate', '门槛'], ['next', '下一步']] as const;
const jump = (id: string) => {
  const el = document.getElementById(`${id}-h`);
  el?.scrollIntoView({ block: 'start' });
  el?.focus({ preventScroll: true });
};

function Section({ id, title, children }: { id: string; title: string; children: React.ReactNode }) {
  const n = SECTIONS.findIndex((s) => s[0] === id) + 1;
  return (
    <section className="chapter" aria-labelledby={`${id}-h`}>
      <h2 id={`${id}-h`} tabIndex={-1}><span className="no" aria-hidden="true">0{n}</span>{title}</h2>
      {children}
    </section>
  );
}

function Feedback({ cfg }: { cfg: Config }) {
  return cfg.surveyUrl
    ? <p>这个结果对你有用吗？<a className="button" href={cfg.surveyUrl} target="_blank" rel="noreferrer">填写问卷（第三方页面）</a></p>
    : <p className="meta">反馈问卷尚未开放。</p>;
}

export function Gap({ from, to, ...ctx }: Ctx & { from: Role; to: Role }) {
  const { ds, names, have, setHave, saved, update, cfg, sessionId, focus } = ctx;
  const pair = { from: from.id, to: to.id };
  const checked = have(from.id);
  const gap = computeGap(ds, from.id, to.id, checked)!;
  // 分组按进页时的状态固定，打勾时条目不跳走、焦点不丢
  const [before] = useState(() => new Set(checked));
  const [side, setSide] = useState(false);
  useEffect(() => { track(cfg, sessionId, 'gap_viewed'); }, [cfg, sessionId, from.id, to.id]);
  useEffect(() => { update((s) => ({ ...s, from: from.id, last: pair })); }, [from.id, to.id]);

  const core = to.skills.filter((s) => s.importance === 'core');
  const coreHave = core.filter((s) => checked.has(s.skillId)).length;
  const todo = core.filter((s) => !before.has(s.skillId))
    .map((s) => ({ s, used: coreUseCount(ds, s.skillId) })).sort((a, b) => b.used - a.used).map((x) => x.s);
  const plus = to.skills.filter((s) => s.importance === 'plus' && !before.has(s.skillId));
  const had = to.skills.filter((s) => before.has(s.skillId));
  const focusIds = (saved.focus?.[pairKey(pair)] ?? []).filter((id) => to.skills.some((s) => s.skillId === id));
  const tasks = taskOverview(to, checked);
  const a = roleNames(from.name), b = roleNames(to.name);
  const statA = roleSalary(ds, from.id), statB = roleSalary(ds, to.id);
  const delta = gap.salaryChange.deltaMedian;

  const toggle = (id: string, on: boolean) => {
    const next = new Set(checked);
    if (on) next.add(id); else next.delete(id);
    setHave(from.id, next);
  };
  const items = (list: RoleSkill[], numbered = false) => (
    <ul className="rows checklist">
      {list.map((s, i) => {
        const name = names.get(s.skillId) ?? s.skillId;
        const used = coreUseCount(ds, s.skillId);
        const picked = focusIds.includes(s.skillId);
        return (
          <li key={s.skillId}>
            <label>
              <input type="checkbox" checked={checked.has(s.skillId)} onChange={(e) => toggle(s.skillId, e.target.checked)} />
              <span className="grow">{numbered && <span className="num" aria-hidden="true">{i + 1}</span>}{name}</span>
            </label>
            {used > 1 && <p className="meta">共 {used} 个岗位把它列为核心</p>}
            <div className="tools">
              {!checked.has(s.skillId) && (
                <button type="button" className="focus-btn" aria-pressed={picked} disabled={!picked && focusIds.length >= FOCUS_MAX}
                  onClick={() => update((v) => toggleFocus(v, pair, s.skillId))}>{picked ? '✓ 想先做' : '想先做'}<span className="sr">：{name}</span></button>
              )}
              <details className="note">
                <summary>{saved.notes?.[s.skillId] ? '我的备注 ●' : '写备注'}<span className="sr">：{name}</span></summary>
                <textarea aria-label={`备注：${name}`} rows={3} maxLength={NOTE_MAX} placeholder="例如：上个项目做过类似的事；打算先从哪里补。只存在本机，别写敏感信息。"
                  value={saved.notes?.[s.skillId] ?? ''} onChange={(e) => update((v) => setNote(v, s.skillId, e.target.value))} />
              </details>
              <Sources skill={s} name={name} />
            </div>
          </li>
        );
      })}
    </ul>
  );

  return (
    <>
      <Back href={`#/from/${from.id}`}>其他方向</Back>
      <header className="direction-head">
        <Title focus={focus}>{`${a.zh} → ${b.zh}`}</Title>
        <p className="meta" lang="en">{a.en} → {b.en}</p>
        <Lead role={to} />
        <p className="actions"><StarButton ctx={ctx} pair={pair} name={b.zh} /><a className="button" href={`#/plan/${from.id}/${to.id}`}>一页总结</a></p>
      </header>
      <ul className="answers" aria-label="先看结论">
        <li><button type="button" onClick={() => jump('work')}><span className="meta">每天的事</span><b>{tasks.total ? `${tasks.total} 条里 ${tasks.related} 条相关` : '暂无清单'}</b></button></li>
        <li><button type="button" onClick={() => jump('skills')}><span className="meta">核心技能</span><b>{core.length ? `${core.length} 项里有 ${coreHave} 项` : '暂无'}</b></button></li>
        <li><button type="button" onClick={() => jump('pay')}><span className="meta">中位数差</span><b className={delta == null ? '' : delta >= 0 ? 'pos' : 'neg'}>{delta == null ? '暂无' : fmtDelta(delta)}</b></button></li>
      </ul>
      <div className="layout">
        <nav className="toc" aria-label="本页内容">
          {SECTIONS.map(([id, label], i) => <button type="button" key={id} onClick={() => jump(id)}><span aria-hidden="true">0{i + 1}</span> {label}</button>)}
        </nav>
        <div className="body">
          <Section id="work" title="这份工作每天做什么">
            <p className="meta">标签按本站的技能归并判断「你熟不熟」，不是官方结论。</p>
            <div className="toggle" role="group" aria-label="对照">
              <button type="button" aria-pressed={!side} onClick={() => setSide(false)}>只看目标工作</button>
              <button type="button" aria-pressed={side} onClick={() => setSide(true)}>和现在的并排看</button>
            </div>
            <div className={side ? 'side-by-side' : ''}>
              {side && <div><h3>现在：{a.zh}</h3><TaskList role={from} /></div>}
              <div>{side && <h3>目标：{b.zh}</h3>}<TaskList role={to} have={checked} /></div>
            </div>
          </Section>

          <Section id="skills" title="带得走什么，缺什么">
            <div className="panel summary">
              {gap.matched.length
                ? <><p><b>你已经带着 {gap.matched.length} 项</b></p><ul className="tags">{gap.matched.map((s) => <li key={s.skillId}>{names.get(s.skillId)}</li>)}</ul></>
                : <p><b>{to.skills.length ? '这是一个跨度较大的方向' : '这个岗位还没有整理出技能，无法比较。'}</b></p>}
              {core.length > 0 && <><p role="status">核心 {core.length} 项：已有 {coreHave}，还差 {core.length - coreHave}</p><Pips have={coreHave} total={core.length} /></>}
              <p className="meta">会了一项就打勾。{ctx.storageBlocked ? '这个浏览器不让保存，关掉页面进度就没了。' : '进度只保存在这台设备的浏览器里。'}</p>
            </div>
            {todo.length > 0 ? (
              <>
                <h3>先看这 {Math.min(3, todo.length)} 项</h3>
                <p className="meta">按通用程度排：越多岗位列为核心的越靠前。不代表难度或学习顺序。</p>
                {items(todo.slice(0, 3), true)}
                {todo.length > 3 && <details className="fold"><summary>其余 {todo.length - 3} 项核心</summary>{items(todo.slice(3))}</details>}
              </>
            ) : core.length > 0 && <p className="notice">该岗位列出的核心技能你都已具备。</p>}
            {plus.length > 0 && <details className="fold"><summary>加分项（{plus.length}）</summary>{items(plus)}</details>}
            {had.length > 0 && <details className="fold"><summary>已经带着的（{had.length}），可核对或取消</summary>{items(had)}</details>}
          </Section>

          <Section id="pay" title="值不值：收入">
            <p className="delta"><span className="meta">年薪中位数变化</span><b className={delta == null ? '' : delta >= 0 ? 'pos' : 'neg'}>{delta == null ? '暂无' : fmtDelta(delta)}</b></p>
            <div className="panel">
              <PayChart rows={[{ key: 'a', label: `现在 · ${a.zh}`, stat: statA, tone: 'now' }, { key: 'b', label: `目标 · ${b.zh}`, stat: statB, tone: 'goal' }]} />
              <p className="meta">ATO {ds.meta.atoYear} 工薪收入，含兼职和只工作部分时间的人，<b>不是全职等价年薪</b>。两数之差不是个人涨幅。</p>
            </div>
          </Section>

          <Section id="gate" title="有什么门槛">
            <Thresholds role={to} />
          </Section>

          <Section id="next" title="下一步做什么">
            <div className="panel">
              <h3>我想先做的</h3>
              {focusIds.length
                ? <ol className="plan-list">{focusIds.map((id) => <li key={id} className={checked.has(id) ? 'done' : ''}>{names.get(id)}{checked.has(id) && <span className="chip">已打勾</span>}{saved.notes?.[id] && <span className="meta quote">{saved.notes[id]}</span>}</li>)}</ol>
                : <p className="meta">在上面的技能清单里点「想先做」，最多 {FOCUS_MAX} 项。少一点，更容易做到。</p>}
            </div>
            <h3>看看真实的招聘要求</h3>
            <p className="meta">打开招聘网站搜「<span lang="en">{b.en || b.zh}</span>」。挑几条看看反复出现的要求。链接只带职业名，不带你的任何信息。</p>
            <p className="actions">{jobSearchLinks(to).map((l) => <External key={l.name} className="button" href={l.url}>{l.name}</External>)}</p>
            <p className="actions"><a className="button primary" href={`#/plan/${from.id}/${to.id}`}>生成一页总结</a>{(saved.shortlist?.length ?? 0) > 1 && <a className="button" href="#/compare">和收藏的方向比一比</a>}</p>
          </Section>

          {to.pending.length > 0 && <section className="pending" aria-labelledby="pending-h"><h2 id="pending-h">还没有覆盖的内容</h2><ul>{to.pending.map((p) => <li key={p}>{p}</li>)}</ul></section>}
          <Feedback cfg={cfg} />
          <ClearSaved ctx={ctx} />
          <p><a href="#/">回首页看进展</a></p>
        </div>
      </div>
    </>
  );
}
