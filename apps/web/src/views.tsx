import { useEffect, useMemo, useState } from 'react';
import type { Index, Occupation, RoleSkill } from '@cc/shared';
import { closeness, computeGap, isTagged, neighbours, payDelta, prefillSkills, rankTargets, type Target } from '@cc/shared/gap';
import { Entry, Est, Finder, Level, Links, Loaded, OccRow, Paged, Pips, RoleName, SalaryLine, SkillList, Sources, Title } from './components';
import { useDetail, type DetailState } from './detail';
import { filterList, fmt, fmtDelta, QUALITY_NOTE, search, subMajors, track, type Config, type Filter, type Saved, type Sort } from './lib';

export type MapState = { sort: 'near' | 'pay'; wideOpen: boolean };
export type Ctx = {
  index: Index; byId: Map<string, Occupation>; names: Map<string, string>; coreUse: Map<string, number>;
  cfg: Config; sessionId: string; focus: boolean;
  filter: Filter; setFilter: (f: Filter) => void;
  map: MapState; setMap: (m: MapState) => void;
  have: (id: string) => Set<string>; setHave: (id: string, s: Set<string>) => void;
  last: Saved['last']; setLast: (from: string, to: string) => void;
  hasSaved: boolean; clearSaved: () => void;
};

const PENDING = '招聘要求、编程语言与工具、认证：尚无可引用的官方来源（待核实）';
const groupName = (index: Index, code: string) => index.groups[code]?.zh ?? index.groups[code]?.en ?? code;

function ClearSaved({ hasSaved, clearSaved }: Pick<Ctx, 'hasSaved' | 'clearSaved'>) {
  const [done, setDone] = useState(false);
  return (
    <p>
      {hasSaved && <button type="button" className="quiet" onClick={() => { clearSaved(); setDone(true); }}>清除本机保存的记录</button>}
      <span role="status" className="meta">{done && !hasSaved ? '已清除' : ''}</span>
    </p>
  );
}

function Picks({ list }: { list: Occupation[] }) {
  return <ul className="rows">{list.map((o) => <li key={o.id}><a className="row pick" href={`#/from/${o.id}`}><span className="grow"><RoleName role={o} /></span></a></li>)}</ul>;
}

export function Home({ index, byId, filter, setFilter, focus, last }: Ctx) {
  const q = filter.q.trim();
  const hits = search(index.occupations, q);
  const featured = index.occupations.filter(isTagged);
  const from = byId.get(last?.from ?? '');
  const to = byId.get(last?.to ?? '');
  return (
    <>
      <Title focus={focus}>你现在做什么？</Title>
      <p className="lead">选一个最接近的职业，看看能往哪走、差几项。收录澳洲官方分类里的 {index.occupations.length.toLocaleString('en-AU')} 个职业。</p>
      {from && to && (
        <a className="resume" href={`#/gap/${from.id}/${to.id}`}>
          <span className="meta">接着上次</span><b>{from.zh} → {to.zh}</b>
        </a>
      )}
      <input type="search" className="search" placeholder="搜索，例如 测试、护士、analyst" aria-label="搜索职业" value={filter.q} onChange={(e) => setFilter({ ...filter, q: e.target.value })} />
      <p className="sr" role="status">{q ? (hits.length ? `找到 ${hits.length} 个职业` : '没有符合条件的职业') : ''}</p>
      {q ? (
        <>
          {!hits.length && <p className="meta" aria-hidden="true">没有匹配的职业。换个说法或用英文名试试。</p>}
          <Picks list={hits.slice(0, 30)} />
          {hits.length > 30 && <p className="meta">只显示前 30 个，再多输几个字缩小范围。</p>}
        </>
      ) : (
        <>
          <section>
            <h2>能看到技能差距清单的职业（{featured.length}）</h2>
            <p className="meta">目前整理了 ICT 与数据类；其他职业可以比薪资和官方任务。</p>
            <Picks list={featured} />
          </section>
          <p><a href="#/browse">按职业类别浏览全部 →</a></p>
        </>
      )}
      <p><a href="#/salaries">只想看薪资 →</a></p>
    </>
  );
}

export function Browse({ index, group, focus }: Ctx & { group: string }) {
  if (!group) {
    return (
      <>
        <p className="back"><a href="#/">‹ 返回首页</a></p>
        <Title focus={focus}>按职业类别浏览</Title>
        <p className="meta">类别是 OSCA 的次大类（按工作内容分，不是按行业分）。</p>
        <ul className="rows">
          {subMajors(index).map((g) => <li key={g.code}><a className="row pick" href={`#/browse/${g.code}`}><span className="grow">{g.name}</span><span className="meta">{g.count} 个</span></a></li>)}
        </ul>
      </>
    );
  }
  const list = index.occupations.filter((o) => o.code.startsWith(group));
  const minors = [...new Set(list.map((o) => o.code.slice(0, 3)))];
  return (
    <>
      <p className="back"><a href="#/browse">‹ 全部类别</a></p>
      <Title focus={focus}>{groupName(index, group)}</Title>
      <p className="meta" lang="en">{index.groups[group]?.en}</p>
      {minors.map((m) => (
        <section key={m}>
          <h2 className="group">{groupName(index, m)}</h2>
          <ul className="rows">
            {list.filter((o) => o.code.startsWith(m)).map((o) => (
              <li key={o.id}><a className="row pick" href={`#/role/${o.id}`}><span className="grow"><RoleName role={o} /></span><SalaryLine occ={o} /></a></li>
            ))}
          </ul>
        </section>
      ))}
    </>
  );
}

export function Salaries({ index, filter, setFilter, focus }: Ctx) {
  const shown = filterList(index, filter);
  return (
    <>
      <p className="back"><a href="#/">‹ 返回首页</a></p>
      <Title focus={focus}>薪资浏览器</Title>
      <p className="lead">澳洲各职业的工薪收入（<span className="nowrap">ATO {index.meta.atoYear}</span>）。</p>
      <p className="meta">「估算」：没有通过检验的区间，只有官方中位数和平均。「合并口径」「部分对应」：数字来自范围不完全一致的旧职业码。</p>
      <div className="bar" role="search">
        <input type="search" placeholder="搜索职业" aria-label="搜索职业" value={filter.q} onChange={(e) => setFilter({ ...filter, q: e.target.value })} />
        <select aria-label="类别" value={filter.group} onChange={(e) => setFilter({ ...filter, group: e.target.value })}>
          <option value="">全部类别</option>{subMajors(index).map((g) => <option key={g.code} value={g.code}>{g.name}</option>)}
        </select>
        <select aria-label="排序" value={filter.sort} onChange={(e) => setFilter({ ...filter, sort: e.target.value as Sort })}>
          <option value="name">{filter.q.trim() ? '按匹配程度' : '按英文名称'}</option><option value="high">薪资从高到低</option><option value="low">薪资从低到高</option>
        </select>
      </div>
      <p className="meta" role="status">{shown.length ? `${shown.length} 个职业` : '没有符合条件的职业'}</p>
      <Paged key={`${filter.q}|${filter.group}|${filter.sort}`} items={shown} step={50} render={(slice) => (
        <ul className="cards">
          {slice.map((o) => (
            <li key={o.id}>
              <a className="card" href={`#/role/${o.id}`}>
                <span><RoleName role={o} /><span className="meta">{groupName(index, o.code.slice(0, 2))}</span></span>
                <SalaryLine occ={o} />
              </a>
            </li>
          ))}
        </ul>
      )} />
    </>
  );
}

function Pending({ extra }: { extra?: string }) {
  return (
    <section className="pending" aria-labelledby="pending-h">
      <h2 id="pending-h">还没有覆盖的内容</h2>
      <ul>{extra && <li>{extra}</li>}<li>{PENDING}</li></ul>
    </section>
  );
}

function Tasks({ state, open }: { state: DetailState; open?: boolean }) {
  return (
    <Loaded state={state}>{(d) => d.tasks.length ? (
      <details className="fold" open={open}>
        <summary>官方任务（{d.tasks.length}，英文原文）</summary>
        <ul>{d.tasks.map((t) => <li key={t} lang="en">{t}</li>)}</ul>
        <p className="meta"><a href={d.url} target="_blank" rel="noreferrer">ABS OSCA {d.code} ↗</a></p>
      </details>
    ) : <p className="meta">官方没有给这类「未另分类（nec）」职业列任务。</p>}</Loaded>
  );
}

export function RoleDetail({ occ, index, names, focus }: Ctx & { occ: Occupation }) {
  const state = useDetail(occ);
  return (
    <>
      <p className="back"><a href={`#/browse/${occ.code.slice(0, 2)}`}>‹ {groupName(index, occ.code.slice(0, 2))}</a></p>
      <Title focus={focus}>{occ.zh}</Title>
      <p className="meta"><span lang="en">{occ.en}</span> · OSCA {occ.code}</p>
      <Loaded state={state}>{(d) => <p lang="en">{d.lead}</p>}</Loaded>
      <p><a className="button primary" href={`#/from/${occ.id}`}>从这个职业出发看转岗 →</a></p>
      <Entry occ={occ} licensing={state.detail?.licensing} />
      <h2>薪资（ATO {index.meta.atoYear}）</h2>
      {QUALITY_NOTE[occ.quality] && <p className="notice">{QUALITY_NOTE[occ.quality]}。</p>}
      {state.detail && <Links links={state.detail.links} primary={occ.pay?.anzsco} />}
      <Tasks state={state} />
      {isTagged(occ) && state.detail && <><h2>技能（{state.detail.skills.length}）</h2><SkillList items={state.detail.skills} names={names} /></>}
      <Pending extra={isTagged(occ) ? undefined : '技能归并：这个职业还没有整理，暂时给不出差距清单'} />
    </>
  );
}

function TargetRow({ from, t }: { from: Occupation; t: Target }) {
  return (
    <OccRow occ={t.occ} href={`#/gap/${from.id}/${t.occ.id}`} delta={t.deltaMedian} note={<>
      <span className="meta">{t.coreHave ? `核心 ${t.coreTotal} 项，你已有 ${t.coreHave} 项` : `核心 ${t.coreTotal} 项`}</span>
      <Pips have={t.coreHave} total={t.coreTotal} />
    </>} />
  );
}

const SortToggle = ({ map, setMap }: Pick<Ctx, 'map' | 'setMap'>) => (
  <div className="toggle" role="group" aria-label="排序">
    <button type="button" aria-pressed={map.sort === 'near'} onClick={() => setMap({ ...map, sort: 'near' })}>按接近程度</button>
    <button type="button" aria-pressed={map.sort === 'pay'} onClick={() => setMap({ ...map, sort: 'pay' })}>按薪资变化</button>
  </div>
);

const NEAR = ['', '同一次大类', '同一小类', '同一职业组'];

function Neighbours({ ctx, from, skip }: { ctx: Ctx; from: Occupation; skip: (o: Occupation) => boolean }) {
  const list = neighbours(ctx.index, from, ctx.map.sort).filter((x) => !skip(x.occ));
  return (
    <Paged key={ctx.map.sort} items={list} step={10} render={(slice) => (
      <ul className="rows">
        {slice.map(({ occ, deltaMedian }) => <OccRow key={occ.id} occ={occ} href={`#/gap/${from.id}/${occ.id}`} delta={deltaMedian} note={<span className="meta">{NEAR[closeness(from, occ)]}</span>} />)}
      </ul>
    )} />
  );
}

export function From(ctx: Ctx & { occ: Occupation }) {
  const { occ, index, names, have, setHave, map, setMap, focus, cfg, sessionId } = ctx;
  useEffect(() => { track(cfg, sessionId, 'started'); }, [cfg, sessionId]);
  const state = useDetail(occ);
  const tagged = isTagged(occ);
  const checked = have(occ.id);
  const toggle = (id: string, on: boolean) => {
    const next = new Set(checked);
    if (on) next.add(id); else next.delete(id);
    setHave(occ.id, next);
  };
  const targets = tagged ? rankTargets(index, occ, checked, map.sort) : [];
  const of = (g: Target['group']) => targets.filter((t) => t.group === g);
  const base = of('base'), near = of('near'), wide = of('wide');
  const list = (items: Target[]) => <ul className="rows">{items.map((t) => <TargetRow key={t.occ.id} from={occ} t={t} />)}</ul>;
  const own: [string, RoleSkill['importance']][] = [...(occ.core ?? []).map((s) => [s, 'core'] as [string, 'core']), ...(occ.plus ?? []).map((s) => [s, 'plus'] as [string, 'plus'])];
  const count = own.filter(([s]) => checked.has(s)).length;
  const selectable = useMemo(() => index.occupations.filter((o) => o.id !== occ.id && o.grade !== 'D'), [index, occ.id]);
  return (
    <>
      <p className="back"><a href="#/">‹ 换职业</a></p>
      <Title focus={focus}>{`从${occ.zh}出发`}</Title>
      {occ.pay && <p className="meta">现职业年薪中位数 {fmt(occ.pay.median)} {occ.pay.estimated && <Est />}{QUALITY_NOTE[occ.quality] && ` · ${QUALITY_NOTE[occ.quality]}`}</p>}
      <p className="meta"><a href={`#/role/${occ.id}`}>看这个职业的详情</a></p>
      {tagged ? (
        <>
          <details className="panel adjust">
            <summary>按你带着 {count} 项技能计算 · 改一下</summary>
            <p className="meta">已按本职业的核心技能替你选好，请按实际情况增减。</p>
            <p className="actions">
              <button type="button" onClick={() => setHave(occ.id, new Set(prefillSkills(occ)))}>恢复预填</button>
              <button type="button" onClick={() => setHave(occ.id, new Set())}>全部取消</button>
            </p>
            <fieldset>
              <legend className="sr">{occ.zh}的技能</legend>
              <ul className="skills">
                {own.map(([id, importance]) => {
                  const name = names.get(id) ?? id;
                  const full = state.detail?.skills.find((s) => s.skillId === id);
                  return (
                    <li key={id}>
                      <label><input type="checkbox" checked={checked.has(id)} onChange={(e) => toggle(id, e.target.checked)} /><span>{name}<Level importance={importance} /></span></label>
                      {full && <Sources skill={full} name={name} />}
                    </li>
                  );
                })}
              </ul>
            </fieldset>
          </details>
          {(occ.core?.length ?? 0) < 3 && <p className="notice">这个职业的官方任务描述很少，下面的重合比较参考价值有限。</p>}
          <SortToggle map={map} setMap={setMap} />
          {base.length > 0 && <><h2>有现成基础（{base.length}）</h2><p className="meta">目标职业的核心技能里，你已经有一部分。</p>{list(base)}</>}
          {near.length > 0 && <><h2>相邻方向（{near.length}）</h2><p className="meta">同一官方职业小类，或只有加分技能重合。</p>{list(near)}</>}
          {wide.length > 0 && (
            <details className="fold" open={map.wideOpen} onToggle={(e) => { const open = e.currentTarget.open; if (open !== map.wideOpen) setMap({ ...map, wideOpen: open }); }}>
              <summary>跨度更大的方向（{wide.length}）</summary>
              <p className="meta">官方任务描述里没找到同名技能，不代表经验完全用不上。</p>
              {list(wide)}
            </details>
          )}
          <h2>想看别的职业</h2>
          <p className="meta">下面的职业还没有整理技能，只能比薪资、入行要求和官方任务。</p>
          <Finder list={selectable} href={(o) => `#/gap/${occ.id}/${o.id}`} label="搜索目标职业" />
          <details className="fold"><summary>分类上相近的职业</summary><Neighbours ctx={ctx} from={occ} skip={isTagged} /></details>
        </>
      ) : (
        <>
          <p className="notice">这个职业的技能还没有整理，暂时给不出差距清单。可以挑一个目标比薪资、入行要求和官方任务。</p>
          <h2>想去哪个职业</h2>
          <Finder list={selectable} href={(o) => `#/gap/${occ.id}/${o.id}`} label="搜索目标职业" />
          <h2>分类上相近的职业</h2>
          <SortToggle map={map} setMap={setMap} />
          <Neighbours ctx={ctx} from={occ} skip={() => false} />
        </>
      )}
      <p className="meta">金额是两个职业中位数之差，不是你换岗后能拿到的涨幅。两者用同一个旧职业码时不给差值。</p>
    </>
  );
}

function Feedback({ cfg }: { cfg: Config }) {
  return (
    <div className="fb">
      {cfg.surveyUrl
        ? <p>这个结果对你有用吗？<a className="button" href={cfg.surveyUrl} target="_blank" rel="noreferrer">填写问卷（第三方页面）</a></p>
        : <p className="meta">反馈问卷尚未开放。</p>}
    </div>
  );
}

function SalaryCompare({ index, from, to, states }: { index: Index; from: Occupation; to: Occupation; states: [DetailState, DetailState] }) {
  const max = Math.max(from.pay?.median ?? 0, to.pay?.median ?? 0, 1);
  const delta = payDelta(from, to);
  const same = from.pay && to.pay && from.pay.anzsco === to.pay.anzsco;
  const sides = [{ label: '现在', occ: from, state: states[0] }, { label: '目标', occ: to, state: states[1] }];
  return (
    <section aria-labelledby="pay-h">
      <h2 id="pay-h">薪资</h2>
      <div className="panel">
        <p className="delta"><span className="meta">年薪中位数变化</span><b className={delta == null ? '' : delta >= 0 ? 'pos' : 'neg'}>{delta == null ? '暂无' : fmtDelta(delta)}</b></p>
        {same && <p className="meta">这两个职业在 ATO 数据里是同一个旧职业码，比不出差别。</p>}
        {sides.map(({ label, occ }) => (
          <div className="pay" key={label}>
            <p><span>{label} · {occ.zh}</span><b>{occ.pay ? fmt(occ.pay.median) : '暂无'}</b></p>
            <span className="track" aria-hidden="true"><i className={label === '目标' ? 'to' : ''} style={{ width: `${((occ.pay?.median ?? 0) / max) * 100}%` }} /></span>
            {occ.pay?.estimated && <p className="meta"><Est /> 只有官方中位数，没有通过检验的区间。</p>}
            {QUALITY_NOTE[occ.quality] && <p className="meta">{QUALITY_NOTE[occ.quality]}。</p>}
          </div>
        ))}
        <p className="meta">ATO {index.meta.atoYear} 工薪收入中位数，含兼职，非全职等价年薪。两数之差不是个人涨幅。</p>
      </div>
      {sides.map(({ label, occ, state }) => (
        <details className="fold" key={label}>
          <summary>{label}职业的更多薪资数字</summary>
          <Loaded state={state}>{(d) => <Links links={d.links} primary={occ.pay?.anzsco} />}</Loaded>
        </details>
      ))}
    </section>
  );
}

type GapProps = Ctx & { from: Occupation; to: Occupation };

export function Gap(ctx: GapProps) {
  const { from, to, setLast } = ctx;
  useEffect(() => { setLast(from.id, to.id); }, [from.id, to.id]);
  return isTagged(from) && isTagged(to) ? <SkillGap {...ctx} /> : <Compare {...ctx} />;
}

/** 至少一方没有整理技能：只比薪资、入行要求和官方任务 */
function Compare(ctx: GapProps) {
  const { from, to, index, focus } = ctx;
  const a = useDetail(from), b = useDetail(to);
  return (
    <>
      <p className="back"><a href={`#/from/${from.id}`}>‹ 其他方向</a></p>
      <Title focus={focus}>{`${from.zh} → ${to.zh}`}</Title>
      <p className="meta" lang="en">{from.en} → {to.en}</p>
      <p className="notice">{isTagged(to) ? '现职业' : '目标职业'}的技能还没有整理，这里只比薪资、入行要求和官方任务，不算差距。</p>
      <h2>目标职业的入行要求</h2>
      <Entry occ={to} licensing={b.detail?.licensing} />
      <SalaryCompare index={index} from={from} to={to} states={[a, b]} />
      <h2>目标：{to.zh}做什么</h2>
      <Tasks state={b} open />
      <h2>现在：{from.zh}做什么</h2>
      <Tasks state={a} />
      <Pending />
      <ClearSaved hasSaved={ctx.hasSaved} clearSaved={ctx.clearSaved} />
      <p><a href="#/">重新开始</a></p>
    </>
  );
}

function SkillGap(ctx: GapProps) {
  const { from, to, index, names, coreUse, have, setHave, cfg, sessionId, focus } = ctx;
  const checked = have(from.id);
  const a = useDetail(from), b = useDetail(to);
  const gap = computeGap(to, checked);
  // 分组按进页时的状态固定，打勾时条目不跳走、焦点不丢
  const [before] = useState(() => new Set(checked));
  useEffect(() => { track(cfg, sessionId, 'gap_viewed'); }, [cfg, sessionId, from.id, to.id]);
  const [copied, setCopied] = useState('');

  const core = to.core ?? [];
  const coreHave = core.filter((s) => checked.has(s)).length;
  const todo = core.filter((s) => !before.has(s)).map((s) => ({ s, used: coreUse.get(s) ?? 0 })).sort((x, y) => y.used - x.used).map((x) => x.s);
  const plus = (to.plus ?? []).filter((s) => !before.has(s));
  const had = [...core, ...(to.plus ?? [])].filter((s) => before.has(s));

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
        const full = b.detail?.skills.find((s) => s.skillId === id);
        return (
          <li key={id}>
            <label>
              <input type="checkbox" checked={checked.has(id)} onChange={(e) => toggle(id, e.target.checked)} />
              <span className="grow">{numbered && <span className="num">{i + 1}</span>}{name}</span>
            </label>
            {used > 1 && <p className="meta">共 {used} 个职业把它列为核心</p>}
            {full && <Sources skill={full} name={name} />}
          </li>
        );
      })}
    </ul>
  );
  const copy = async () => {
    const text = `${from.zh}（${from.en}） → ${to.zh}（${to.en}）\n要补的技能：\n${gap.missing.map((s) => `- ${names.get(s)}（${core.includes(s) ? '核心' : '加分'}）`).join('\n') || '（无）'}\n${location.href}`;
    try { await navigator.clipboard.writeText(text); setCopied('已复制'); } catch { setCopied('复制失败，请手动选择文字'); }
  };
  return (
    <>
      <p className="back"><a href={`#/from/${from.id}`}>‹ 其他方向</a></p>
      <Title focus={focus}>{`${from.zh} → ${to.zh}`}</Title>
      <p className="meta" lang="en">{from.en} → {to.en}</p>
      <div className="panel summary">
        {gap.matched.length
          ? <><p><b>你已经带着 {gap.matched.length} 项</b></p><ul className="tags">{gap.matched.map((s) => <li key={s}>{names.get(s)}</li>)}</ul></>
          : <p><b>这是一个跨度较大的方向</b></p>}
        <p role="status">核心 {core.length} 项：已有 {coreHave}，还差 {core.length - coreHave}</p>
        <Pips have={coreHave} total={core.length} />
        <p className="meta">会了一项就打勾。进度只保存在这台设备的浏览器里。</p>
      </div>
      <Entry occ={to} licensing={b.detail?.licensing} />

      {todo.length > 0 ? (
        <section aria-labelledby="todo-h">
          <h2 id="todo-h">先看这 {Math.min(3, todo.length)} 项</h2>
          <p className="meta">按通用程度排：越多职业列为核心的越靠前。不代表难度或学习顺序。</p>
          {items(todo.slice(0, 3), true)}
          {todo.length > 3 && <details className="fold"><summary>其余 {todo.length - 3} 项核心</summary>{items(todo.slice(3))}</details>}
        </section>
      ) : <p className="notice">该职业列出的核心技能你都已具备。</p>}
      {plus.length > 0 && <details className="fold"><summary>加分项（{plus.length}）</summary>{items(plus)}</details>}
      {had.length > 0 && <details className="fold"><summary>已经带着的（{had.length}），可核对或取消</summary>{items(had)}</details>}
      {b.error && <p role="alert" className="notice">官方原文加载失败（{b.error}）。<button type="button" onClick={b.retry}>重试</button></p>}

      <SalaryCompare index={index} from={from} to={to} states={[a, b]} />
      <Pending />
      <p><button type="button" className="primary" onClick={copy}>复制清单</button> <span role="status" className="meta">{copied}</span></p>
      <Feedback cfg={cfg} />
      <ClearSaved hasSaved={ctx.hasSaved} clearSaved={ctx.clearSaved} />
      <p><a href="#/">重新开始</a></p>
    </>
  );
}

export function About({ index, cfg, focus, hasSaved, clearSaved }: Ctx) {
  return (
    <>
      <p className="back"><a href="#/">‹ 返回首页</a></p>
      <Title focus={focus}>数据来源与说明</Title>
      <h2>免责声明</h2>
      <p>本站是独立项目，与澳大利亚政府、ATO、ABS 无关联，也未获其背书。内容仅供一般参考，不构成职业、财务、移民或签证建议。薪资不代表任何人实际能拿到的报酬，做决定前请查阅原始资料并结合自身情况。</p>
      <h2>职业与名称</h2>
      <ul>
        <li>职业、类别、任务、技能等级与执照提示：ABS OSCA 2024。</li>
        <li><b>中文名称是 AI 翻译，未经人工审核</b>，可能不准确；以英文官方名为准。</li>
      </ul>
      <h2>薪资怎么算</h2>
      <ul>
        <li>中位数与平均：ATO {index.meta.atoYear} 年度个人报税数据（Table 15A），按 ANZSCO 6 位职业，取工薪收入（salary or wage income），包含兼职和只工作部分时间的人，<b>不是全职等价年薪</b>。</li>
        <li>ATO 用旧分类 ANZSCO 编码，按 ABS 官方对照表接到 OSCA 职业上。不是一对一时标「合并口径」或「部分对应」，多个来源分别列出，不合成一个数字。</li>
        <li>样本不足 100 人的职业码不显示薪资。</li>
        <li>区间：ATO 不发布职业分位数。本站用职业组（ANZSCO 4 位）的应税收入分档人数（Table 14A）拟合对数正态分布，只有同时满足：分档分布总变差距离 ≤ 0.15、拟合中位数与公布值相差 ≤ 10%、本职业中位数落在区间内，才显示区间；否则标「估算」并只给中位数和平均。</li>
      </ul>
      <h2>技能怎么来</h2>
      <ul>
        <li>目前只整理了 ICT 与数据类职业；其他职业不给差距清单。</li>
        <li>「核心」：该职业的 OSCA 2024 main tasks 与 ANZSCO 2022 职业描述。</li>
        <li>「加分」：ANZSCO 单元组（同一职业组）共有的任务，以及原文写明 “May …” 的可选项。</li>
        <li>技能的中文名称与归并是整理得出，可能有偏差；每条都附英文原文。招聘要求、具体工具与认证尚未覆盖。</li>
      </ul>
      <h2>许可与署名</h2>
      <ul>
        {index.meta.attributions.map((x) => (
          <li key={x.name}><a href={x.url} target="_blank" rel="noreferrer">{x.name}</a>（<a href={x.licenceUrl} target="_blank" rel="noreferrer">{x.licence}</a>）：{x.text}</li>
        ))}
      </ul>
      <h2>隐私</h2>
      <p>不需要账号。你勾选的技能和上次查看的职业保存在这台设备的浏览器里，下次打开还在，不会上传；可随时清除。和别人共用设备时，对方能看到。{cfg.analyticsEndpoint
        ? '本站会向统计服务发送匿名事件（事件类型、本次访问的随机编号、时间），不含职业或技能。'
        : '本站目前不向任何服务器发送使用数据。'}</p>
      <ClearSaved hasSaved={hasSaved} clearSaved={clearSaved} />
      <p className="meta">数据版本 {index.meta.dataVersion}</p>
    </>
  );
}
