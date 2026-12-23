import { useEffect, useState, type ReactNode } from 'react';
import type { Detail, Occupation } from '@cc/shared';
import { computeGap, isTagged, payDelta } from '@cc/shared/gap';
import { PayChart, statOf } from '../charts';
import type { Ctx } from '../context';
import { useDetail, type DetailState } from '../data';
import { fmtDelta, FOCUS_MAX, jobSearchLinks, NOTE_MAX, noPayText, pairKey, QUALITY_NOTE, setNote, taskFit, toggleFocus, track, type Config } from '../lib';
import { Links } from '../links';
import { Lead, TaskList, Thresholds } from '../tasks';
import { Back, ClearSaved, External, Loaded, Pips, Sources, StarButton, Title } from '../ui';

const SECTIONS = [['work', '每天做什么'], ['skills', '带得走什么'], ['pay', '值不值'], ['gate', '门槛'], ['next', '下一步']] as const;
const jump = (id: string) => {
  const el = document.getElementById(`${id}-h`);
  el?.scrollIntoView({ block: 'start' });
  el?.focus({ preventScroll: true });
};

function Section({ id, title, children }: { id: (typeof SECTIONS)[number][0]; title: string; children: ReactNode }) {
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

type Props = Ctx & { from: Occupation; to: Occupation };

/** 技能清单：只有双方都整理过技能时才有 */
function Skills({ ctx, from, to, detail }: { ctx: Ctx; from: Occupation; to: Occupation; detail: DetailState }) {
  const { names, coreUse, have, setHave, saved, update } = ctx;
  const pair = { from: from.id, to: to.id };
  const checked = have(from.id);
  const gap = computeGap(to, checked);
  // 分组按进页时的状态固定，打勾时条目不跳走、焦点不丢
  const [before] = useState(() => new Set(checked));
  const core = to.core ?? [];
  const coreHave = core.filter((s) => checked.has(s)).length;
  const todo = core.filter((s) => !before.has(s)).map((s) => ({ s, used: coreUse.get(s) ?? 0 })).sort((x, y) => y.used - x.used).map((x) => x.s);
  const plus = (to.plus ?? []).filter((s) => !before.has(s));
  const had = [...core, ...(to.plus ?? [])].filter((s) => before.has(s));
  const focusIds = saved.focus?.[pairKey(pair)] ?? [];

  const toggle = (id: string, on: boolean) => {
    const next = new Set(checked);
    if (on) next.add(id); else next.delete(id);
    setHave(from.id, next);
  };
  const items = (list: string[], numbered = false) => (
    <ul className="rows checklist">
      {list.map((id, i) => {
        const name = names.get(id) ?? id;
        const used = coreUse.get(id) ?? 0;
        const full = detail.data?.skills.find((s) => s.skillId === id);
        const picked = focusIds.includes(id);
        return (
          <li key={id}>
            <label>
              <input type="checkbox" checked={checked.has(id)} onChange={(e) => toggle(id, e.target.checked)} />
              <span className="grow">{numbered && <span className="num" aria-hidden="true">{i + 1}</span>}{name}</span>
            </label>
            {used > 1 && <p className="meta">共 {used} 个职业把它列为核心</p>}
            <div className="tools">
              {(!checked.has(id) || picked) && (
                <button type="button" className="focus-btn" aria-pressed={picked} disabled={!picked && focusIds.length >= FOCUS_MAX}
                  onClick={() => update((v) => toggleFocus(v, pair, id))}>{picked ? '✓ 想先做' : '想先做'}<span className="sr">：{name}</span></button>
              )}
              <details className="note">
                <summary>{saved.notes?.[id] ? '我的备注 ●' : '写备注'}<span className="sr">：{name}</span></summary>
                <textarea aria-label={`备注：${name}`} rows={3} maxLength={NOTE_MAX} placeholder="例如：上个项目做过类似的事；打算先从哪里补。只存在本机，别写敏感信息。"
                  value={saved.notes?.[id] ?? ''} onChange={(e) => update((v) => setNote(v, id, e.target.value))} />
              </details>
              {full && <Sources skill={full} name={name} />}
            </div>
          </li>
        );
      })}
    </ul>
  );

  return (
    <>
      <div className="panel summary">
        {gap.matched.length
          ? <><p><b>你已经带着 {gap.matched.length} 项</b></p><ul className="tags">{gap.matched.map((s) => <li key={s}>{names.get(s) ?? s}</li>)}</ul></>
          : <p><b>这是一个跨度较大的方向</b></p>}
        <p role="status">核心 {core.length} 项：已有 {coreHave}，还差 {core.length - coreHave}</p>
        <Pips have={coreHave} total={core.length} />
        <p className="meta">会了一项就打勾。{ctx.storageBlocked ? '这个浏览器不让保存，关掉页面进度就没了。' : '进度只保存在这台设备的浏览器里。'}</p>
      </div>
      {detail.error && <p role="alert" className="notice">官方原文加载失败（{detail.error}）。<button type="button" onClick={detail.retry}>重试</button></p>}
      {todo.length > 0 ? (
        <>
          <h3>先看这 {Math.min(3, todo.length)} 项</h3>
          <p className="meta">按通用程度排：越多职业列为核心的越靠前。不代表难度或学习顺序。</p>
          {items(todo.slice(0, 3), true)}
          {todo.length > 3 && <details className="fold"><summary>其余 {todo.length - 3} 项核心</summary>{items(todo.slice(3))}</details>}
        </>
      ) : core.length > 0 && <p className="notice">该职业列出的核心技能你都已具备。</p>}
      {plus.length > 0 && <details className="fold"><summary>加分项（{plus.length}）</summary>{items(plus)}</details>}
      {had.length > 0 && <details className="fold"><summary>已经带着的（{had.length}），可核对或取消</summary>{items(had)}</details>}
    </>
  );
}

export function Gap({ from, to, ...ctx }: Props) {
  const { index, names, have, saved, update, cfg, sessionId, focus, zh } = ctx;
  const pair = { from: from.id, to: to.id };
  const a = useDetail(from), b = useDetail(to);
  const comparable = isTagged(from) && isTagged(to);
  const checked = have(from.id);
  const [side, setSide] = useState(!comparable);
  useEffect(() => { if (comparable) track(cfg, sessionId, 'gap_viewed'); }, [cfg, sessionId, from.id, to.id]);
  useEffect(() => { update((s) => ({ ...s, from: from.id, last: pair })); }, [from.id, to.id]);

  const core = comparable ? to.core ?? [] : [];
  const coreHave = core.filter((s) => checked.has(s)).length;
  const delta = payDelta(from, to);
  const same = from.pay && to.pay && from.pay.anzsco === to.pay.anzsco;
  const related = (d: Detail) => d.tasks.filter((t) => ['have', 'part'].includes(taskFit(d.skills, t, checked) ?? '')).length;
  const focusIds = (saved.focus?.[pairKey(pair)] ?? []).filter((id) => core.includes(id) || (to.plus ?? []).includes(id));
  const work = !b.data ? '加载中' : !b.data.tasks.length ? '暂无清单' : comparable ? `${b.data.tasks.length} 条里 ${related(b.data)} 条相关` : `${b.data.tasks.length} 条官方任务`;

  return (
    <>
      <Back href={`#/from/${from.id}`}>其他方向</Back>
      <div className="direction-head">
        <Title focus={focus}>{`${from.zh} → ${to.zh}`}</Title>
        <p className="meta" lang="en">{from.en} → {to.en}</p>
        {b.data && <Lead detail={b.data} zh={zh} />}
        <p className="actions"><StarButton ctx={ctx} pair={pair} name={to.zh} /><a className="button" href={`#/plan/${from.id}/${to.id}`}>一页总结</a></p>
      </div>
      <ul className="answers" aria-label="先看结论">
        <li><button type="button" onClick={() => jump('work')}><span className="meta">每天的事</span><b>{work}</b></button></li>
        <li><button type="button" onClick={() => jump(comparable ? 'skills' : 'gate')}><span className="meta">{comparable ? '核心技能' : '技能等级'}</span><b>{comparable ? (core.length ? `${core.length} 项里有 ${coreHave} 项` : '暂无') : <>第 {to.level} 级{to.licensed && <> <span className="nowrap">需执照</span></>}</>}</b></button></li>
        <li><button type="button" onClick={() => jump('pay')}><span className="meta">中位数差</span><b className={delta == null ? '' : delta >= 0 ? 'pos' : 'neg'}>{delta == null ? '暂无' : fmtDelta(delta)}</b></button></li>
      </ul>
      {comparable && to.licensed && <p className="notice">目标职业<b>可能需要注册或执照</b>，补齐技能不等于能入行。<button type="button" className="quiet" onClick={() => jump('gate')}>看门槛</button></p>}
      <div className="layout">
        <nav className="toc" aria-label="本页内容">
          {SECTIONS.map(([id, label], i) => <button type="button" key={id} onClick={() => jump(id)}><span aria-hidden="true">0{i + 1}</span> {label}</button>)}
        </nav>
        <div className="body">
          <Section id="work" title="这份工作每天做什么">
            {comparable && <p className="meta">标签按本站的技能归并判断「你熟不熟」，不是官方结论。</p>}
            <div className="toggle" role="group" aria-label="对照">
              <button type="button" aria-pressed={!side} onClick={() => setSide(false)}>只看目标工作</button>
              <button type="button" aria-pressed={side} onClick={() => setSide(true)}>和现在的并排看</button>
            </div>
            <div className={side ? 'side-by-side' : ''}>
              {side && <div><h3>现在：{from.zh}</h3><Loaded state={a}>{(d) => <TaskList detail={d} zh={zh} />}</Loaded></div>}
              <div>{side && <h3>目标：{to.zh}</h3>}<Loaded state={b}>{(d) => <TaskList detail={d} zh={zh} have={comparable ? checked : undefined} />}</Loaded></div>
            </div>
          </Section>

          <Section id="skills" title="带得走什么，缺什么">
            {comparable
              ? <Skills ctx={ctx} from={from} to={to} detail={b} />
              : <p className="notice">{isTagged(to) ? '现职业' : '目标职业'}的技能还没有整理，这里只比薪资、门槛和官方任务，不算差距。</p>}
          </Section>

          <Section id="pay" title="值不值：收入">
            <p className="delta"><span className="meta">年薪中位数变化</span><b className={delta == null ? '' : delta >= 0 ? 'pos' : 'neg'}>{delta == null ? '暂无' : fmtDelta(delta)}</b></p>
            {same && <p className="meta">这两个职业在 ATO 数据里是同一个旧职业码，比不出差别。</p>}
            <div className="panel">
              <PayChart rows={[
                { key: 'a', label: `现在 · ${from.zh}`, stat: statOf(from, a.data), tone: 'now', empty: from.pay ? '加载中' : noPayText(from), note: QUALITY_NOTE[from.quality] },
                { key: 'b', label: `目标 · ${to.zh}`, stat: statOf(to, b.data), tone: 'goal', empty: to.pay ? '加载中' : noPayText(to), note: QUALITY_NOTE[to.quality] },
              ]} />
              <p className="meta">ATO {index.meta.atoYear} 工薪收入，含兼职和只工作部分时间的人，<b>不是全职等价年薪</b>。两数之差不是个人涨幅。</p>
            </div>
            {([['现在', from, a], ['目标', to, b]] as const).map(([label, occ, state]) => (
              <details className="fold" key={label}>
                <summary>{label}职业的更多薪资数字</summary>
                <Loaded state={state}>{(d) => <Links links={d.links} primary={occ.pay?.anzsco} />}</Loaded>
              </details>
            ))}
          </Section>

          <Section id="gate" title="有什么门槛">
            <Thresholds occ={to} licensing={b.data?.licensing} />
          </Section>

          <Section id="next" title="下一步做什么">
            {comparable && (
              <div className="panel">
                <h3>我想先做的</h3>
                {focusIds.length
                  ? <ol className="plan-list">{focusIds.map((id) => <li key={id} className={checked.has(id) ? 'done' : ''}>{names.get(id) ?? id}{checked.has(id) && <span className="chip">已打勾</span>}{saved.notes?.[id] && <span className="meta quote">{saved.notes[id]}</span>}</li>)}</ol>
                  : <p className="meta">在上面的技能清单里点「想先做」，最多 {FOCUS_MAX} 项。少一点，更容易做到。</p>}
              </div>
            )}
            <h3>看看真实的招聘要求</h3>
            <p className="meta">打开招聘网站搜「<span lang="en">{to.en}</span>」。挑几条看看反复出现的要求。链接只带职业名，不带你的任何信息。</p>
            <p className="actions">{jobSearchLinks(to).map((l) => <External key={l.name} className="button" href={l.url}>{l.name}</External>)}</p>
            <p className="actions"><a className="button primary" href={`#/plan/${from.id}/${to.id}`}>生成一页总结</a>{(saved.shortlist?.length ?? 0) > 1 && <a className="button" href="#/compare">和收藏的方向比一比</a>}</p>
          </Section>

          <section className="pending" aria-labelledby="pending-h"><h2 id="pending-h">还没有覆盖的内容</h2><ul><li>招聘要求、编程语言与工具、认证：尚无可引用的官方来源（待核实）</li></ul></section>
          <Feedback cfg={cfg} />
          <ClearSaved ctx={ctx} />
          <p><a href="#/">回首页看进展</a></p>
        </div>
      </div>
    </>
  );
}
