import { useEffect, useMemo, useState } from 'react';
import type { Occupation } from '@cc/shared';
import { closeness, isTagged, neighbours, payDelta, prefillSkills, rankTargets, type Target } from '@cc/shared/gap';
import { MiniPay } from '../charts';
import type { Ctx } from '../context';
import { useDetail } from '../data';
import { fmt, fmtDelta, noPayText, QUALITY_NOTE, scaleFor, search, taskFit, track } from '../lib';
import { Back, Est, Level, Pips, RoleName, Sources, StarButton, Title, useMore } from '../ui';

const NEAR = ['', '同一次大类', '同一小类', '同一职业组'];

/** 目标职业有几条日常任务和你相关：详情到了才显示 */
function TaskCount({ ctx, occ, have }: { ctx: Ctx; occ: Occupation; have: Set<string> }) {
  const { data } = useDetail(occ);
  if (!data) return <span className="meta">&nbsp;</span>;
  const related = data.tasks.filter((t) => ['have', 'part'].includes(taskFit(data.skills, t, have) ?? '')).length;
  return <span className="meta">{data.tasks.length ? `日常任务 ${data.tasks.length} 条，${related} 条和你相关` : '暂无任务清单'}</span>;
}

type Item = { occ: Occupation; deltaMedian: number | null; target?: Target };

function Cards({ ctx, from, items, step = 12 }: { ctx: Ctx; from: Occupation; items: Item[]; step?: number }) {
  const { n, more } = useMore(items.length, step);
  const have = ctx.have(from.id);
  const now = from.pay?.median;
  // 同一刻度：所有目标和现在的中位数
  const scale = useMemo(() => scaleFor([...ctx.index.occupations.filter(isTagged), ...items.map((x) => x.occ)].flatMap((o) => (o.pay ? [o.pay.median] : [])).concat(now ? [now] : [])), [ctx.index, items, now]);
  return (
    <>
      <ul className="cards targets">
        {items.slice(0, n).map(({ occ, deltaMedian, target }) => (
          <li className="card" key={occ.id}>
            <a className="row" href={`#/gap/${from.id}/${occ.id}`}>
              <span className="grow"><RoleName role={occ} /></span>
              <span className="money">
                {deltaMedian != null && <b className={deltaMedian >= 0 ? 'pos' : 'neg'}>{fmtDelta(deltaMedian)}</b>}
                {occ.pay ? <span className="meta">中位数 {fmt(occ.pay.median)}</span> : <span className="meta">{noPayText(occ)}</span>}
                {occ.pay?.estimated && <Est />}
              </span>
              <span className="facts-line">
                {target ? (
                  <>
                    <span className="meta">{target.coreHave ? `核心 ${target.coreTotal} 项，你已有 ${target.coreHave} 项` : `核心 ${target.coreTotal} 项`}</span>
                    <Pips have={target.coreHave} total={target.coreTotal} />
                    <TaskCount ctx={ctx} occ={occ} have={have} />
                  </>
                ) : <span className="meta">{[NEAR[closeness(from, occ)], `技能等级第 ${occ.level} 级`, occ.licensed && '可能需要执照'].filter(Boolean).join(' · ')}</span>}
              </span>
              <MiniPay scale={scale} now={now} goal={occ.pay?.median} />
            </a>
            <StarButton ctx={ctx} pair={{ from: from.id, to: occ.id }} name={occ.zh} small />
          </li>
        ))}
      </ul>
      {more}
    </>
  );
}

/** 在全部职业里挑一个目标 */
function Finder({ ctx, from }: { ctx: Ctx; from: Occupation }) {
  const [q, setQ] = useState('');
  const list = useMemo(() => ctx.index.occupations.filter((o) => o.id !== from.id && o.grade !== 'D'), [ctx.index, from.id]);
  const hits = search(list, q);
  return (
    <div className="finder">
      <input type="search" className="search" aria-label="搜索目标职业" placeholder="搜索职业，中英文都可以" value={q} onChange={(e) => setQ(e.target.value)} />
      <p className="sr" role="status">{q.trim() ? (hits.length ? `找到 ${hits.length} 个职业` : '没有符合条件的职业') : ''}</p>
      {q.trim() !== '' && !hits.length && <p className="empty" aria-hidden="true">没有匹配的职业。换个说法或用英文名试试。</p>}
      {hits.length > 0 && <ul className="rows">{hits.slice(0, 20).map((o) => (
        <li key={o.id}><a className="row pick" href={`#/gap/${from.id}/${o.id}`}><span className="grow"><RoleName role={o} /></span><span className="meta">{o.pay ? fmt(o.pay.median) : noPayText(o)}</span></a></li>
      ))}</ul>}
      {hits.length > 20 && <p className="meta">只显示前 20 个，再多输几个字缩小范围。</p>}
    </div>
  );
}

const SortToggle = ({ map, setMap }: Pick<Ctx, 'map' | 'setMap'>) => (
  <div className="toggle" role="group" aria-label="排序">
    <button type="button" aria-pressed={map.sort === 'near'} onClick={() => setMap({ ...map, sort: 'near' })}>按接近程度</button>
    <button type="button" aria-pressed={map.sort === 'pay'} onClick={() => setMap({ ...map, sort: 'pay' })}>按薪资变化</button>
  </div>
);

const Legend = () => (
  <ul className="legend" aria-label="图例"><li><i className="dot now" aria-hidden="true" />现在的中位数</li><li><i className="dot goal" aria-hidden="true" />这个方向的中位数</li></ul>
);

function Adjust({ ctx, from }: { ctx: Ctx; from: Occupation }) {
  const { names, have, setHave } = ctx;
  const { data } = useDetail(from);
  const checked = have(from.id);
  const own = [...(from.core ?? []).map((id) => ({ id, importance: 'core' as const })), ...(from.plus ?? []).map((id) => ({ id, importance: 'plus' as const }))];
  const toggle = (id: string, on: boolean) => {
    const next = new Set(checked);
    if (on) next.add(id); else next.delete(id);
    setHave(from.id, next);
  };
  return (
    <details className="panel adjust">
      <summary>按你带着 {own.filter((s) => checked.has(s.id)).length} 项技能计算 · 改一下</summary>
      <p className="meta">已按本职业的核心技能替你选好，请按实际情况增减。勾得越准，下面的结果越准。</p>
      <p className="actions">
        <button type="button" onClick={() => setHave(from.id, new Set(prefillSkills(from)))}>恢复预填</button>
        <button type="button" onClick={() => setHave(from.id, new Set())}>全部取消</button>
      </p>
      <fieldset>
        <legend className="sr">{from.zh}的技能</legend>
        <ul className="skills two">
          {own.map(({ id, importance }) => {
            const name = names.get(id) ?? id;
            const full = data?.skills.find((s) => s.skillId === id);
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
  );
}

export function From({ occ, ...ctx }: Ctx & { occ: Occupation }) {
  const { index, have, map, setMap, focus, cfg, sessionId, update } = ctx;
  useEffect(() => { track(cfg, sessionId, 'started'); }, [cfg, sessionId]);
  useEffect(() => { update((s) => (s.from === occ.id ? s : { ...s, from: occ.id })); }, [occ.id]);
  const tagged = isTagged(occ);
  const checked = have(occ.id);
  const targets = tagged ? rankTargets(index, occ, checked, map.sort) : [];
  const q = map.q.trim();
  const matched = q ? new Set(search(targets.map((t) => t.occ), q).map((o) => o.id)) : null;
  const items = (g: Target['group']): Item[] => targets.filter((t) => t.group === g && (!matched || matched.has(t.occ.id))).map((t) => ({ occ: t.occ, deltaMedian: t.deltaMedian, target: t }));
  const base = items('base'), near = items('near'), wide = items('wide');
  const key = `${map.sort}/${q}`;
  const near2: Item[] = neighbours(index, occ, map.sort).filter((x) => !tagged || !isTagged(x.occ));
  const wideOpen = map.wideOpen || q !== '';
  return (
    <>
      <Back href="#/">换职业</Back>
      <Title focus={focus}>{`从${occ.zh}出发`}</Title>
      <p className="meta">
        {occ.pay ? <>现职业年薪中位数 {fmt(occ.pay.median)} {occ.pay.estimated && <Est />}{QUALITY_NOTE[occ.quality] && ` · ${QUALITY_NOTE[occ.quality]}`}</> : `现职业${noPayText(occ)}，下面不算差额。`}
        {' '}<a href={`#/role/${occ.id}`}>看这个职业的详情</a>
      </p>
      {tagged ? (
        <>
          <Adjust ctx={ctx} from={occ} />
          {(occ.core?.length ?? 0) < 3 && <p className="notice">这个职业的官方任务描述很少，下面的重合比较参考价值有限。</p>}
          <div className="controls">
            <SortToggle map={map} setMap={setMap} />
            <input type="search" aria-label="在方向里搜索" placeholder="在方向里搜索" value={map.q} onChange={(e) => setMap({ ...map, q: e.target.value })} />
          </div>
          {occ.pay && <Legend />}
          {matched && !matched.size && <p className="empty">没有匹配的方向。下面「想看别的职业」可以搜全部职业。</p>}
          {base.length > 0 && <><h2>有现成基础（{base.length}）</h2><p className="meta">目标职业的核心技能里，你已经有一部分。</p><Cards key={key} ctx={ctx} from={occ} items={base} /></>}
          {near.length > 0 && <><h2>相邻方向（{near.length}）</h2><p className="meta">同一官方职业小类，或只有加分技能重合。</p><Cards key={key} ctx={ctx} from={occ} items={near} /></>}
          {wide.length > 0 && (
            <details className="fold wide" open={wideOpen} onToggle={(e) => { const open = e.currentTarget.open; if (!q && open !== map.wideOpen) setMap({ ...map, wideOpen: open }); }}>
              <summary>跨度更大的方向（{wide.length}）</summary>
              <p className="meta">官方任务描述里没找到同名技能，不代表经验完全用不上。</p>
              {wideOpen && <Cards key={key} ctx={ctx} from={occ} items={wide} />}
            </details>
          )}
          <h2>想看别的职业</h2>
          <p className="meta">下面的职业还没有整理技能，只能比薪资、门槛和官方任务。</p>
          <Finder ctx={ctx} from={occ} />
          <details className="fold"><summary>分类上相近的职业</summary><Cards key={map.sort} ctx={ctx} from={occ} items={near2} step={10} /></details>
        </>
      ) : (
        <>
          <p className="notice">这个职业的技能还没有整理，暂时给不出差距清单。可以挑一个目标比薪资、门槛和官方任务。</p>
          <h2>想去哪个职业</h2>
          <Finder ctx={ctx} from={occ} />
          <h2>分类上相近的职业</h2>
          <SortToggle map={map} setMap={setMap} />
          {occ.pay && <Legend />}
          {near2.length ? <Cards key={map.sort} ctx={ctx} from={occ} items={near2} step={10} /> : <p className="empty">分类上没有相近的职业。</p>}
        </>
      )}
      <p className="meta">金额是两个职业中位数之差，不是你换岗后能拿到的涨幅。两者用同一个旧职业码时不给差值。</p>
    </>
  );
}
