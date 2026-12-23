import type { ReactNode } from 'react';
import { useState } from 'react';
import type { Occupation } from '@cc/shared';
import { computeGap, isTagged } from '@cc/shared/gap';
import type { Ctx } from '../context';
import { groupName, pairKey, search, type Pair } from '../lib';
import { ClearSaved, Pips, RoleName, Title, useMore } from '../ui';

/** 超过这么多时，不再全部铺开：按类别收起，靠搜索 */
const BROWSE_ALL = 60;

const Picks = ({ list }: { list: Occupation[] }) => (
  <ul className="rows">{list.map((o) => <li key={o.id}><a className="row pick" href={`#/from/${o.id}`}><span className="grow"><RoleName role={o} /></span></a></li>)}</ul>
);

function Category({ name, list }: { name: string; list: Occupation[] }) {
  const [open, setOpen] = useState(false);
  const { n, more } = useMore(list.length, 40);
  return (
    <details className="category" onToggle={(e) => setOpen(e.currentTarget.open)}>
      <summary>{name}<span className="meta">{list.length} 个</span></summary>
      {open && <><Picks list={list.slice(0, n)} />{more}</>}
    </details>
  );
}

function Featured({ compact, count, children }: { compact?: boolean; count: number; children: ReactNode }) {
  return compact
    ? <details className="category"><summary>有技能差距清单的职业<span className="meta">{count} 个</span></summary>{children}</details>
    : <>{children}</>;
}

/** compact：回访首页只留搜索框，常用清单收起，不抢自己的进展 */
function Picker({ ctx, compact }: { ctx: Ctx; compact?: boolean }) {
  const { index, filter, setFilter } = ctx;
  const q = filter.q.trim();
  const hits = search(index.occupations, q);
  const featured = index.occupations.filter(isTagged);
  const groups = [...new Set(featured.map((o) => o.code.slice(0, 3)))].sort();
  return (
    <>
      <input type="search" className="search" placeholder="职业名，如 护士、analyst" aria-label="搜索职业" value={filter.q} onChange={(e) => setFilter({ ...filter, q: e.target.value })} />
      <p className="sr" role="status">{q ? (hits.length ? `找到 ${hits.length} 个职业` : '没有符合条件的职业') : ''}</p>
      {q ? (
        <>
          {!hits.length && <p className="empty" aria-hidden="true">没有匹配的职业。换个说法或用英文名试试。</p>}
          <Picks list={hits.slice(0, 30)} />
          {hits.length > 30 && <p className="meta">只显示前 30 个，再多输几个字缩小范围。</p>}
        </>
      ) : (
        <>
          <Featured compact={compact} count={featured.length}>
            <h3 className="featured">能看到技能差距清单的职业（{featured.length}）</h3>
            <p className="meta">目前整理了 ICT 与数据类；其他职业可以比薪资、门槛和官方任务。</p>
            <div className="categories">
              {groups.map((g) => {
                const list = featured.filter((o) => o.code.startsWith(g));
                return featured.length > BROWSE_ALL
                  ? <Category key={g} name={groupName(index, g)} list={list} />
                  : <section key={g}><h4>{groupName(index, g)}</h4><Picks list={list} /></section>;
              })}
            </div>
          </Featured>
          <p><a className="button" href="#/browse">按职业类别浏览全部 →</a></p>
        </>
      )}
    </>
  );
}

function Direction({ ctx, pair, from, to }: { ctx: Ctx; pair: Pair; from: Occupation; to: Occupation }) {
  const have = ctx.have(from.id);
  const comparable = isTagged(from) && isTagged(to);
  const core = comparable ? to.core ?? [] : [];
  const got = computeGap(to, have).matched.filter((s) => core.includes(s)).length;
  const focus = (ctx.saved.focus?.[pairKey(pair)] ?? []).filter((id) => !have.has(id) && core.concat(to.plus ?? []).includes(id));
  return (
    <li className="card">
      <a href={`#/gap/${from.id}/${to.id}`}>
        <span className="meta">{from.zh} →</span>
        <b className="name">{to.zh}</b>
        <span className="meta">{core.length ? `核心 ${core.length} 项，已有 ${got} 项` : '比薪资、门槛和任务'}</span>
        <Pips have={got} total={core.length} />
      </a>
      {focus.length > 0 && <p className="next"><span className="meta">接下来想做</span>{focus.map((id) => ctx.names.get(id) ?? id).join('、')}</p>}
    </li>
  );
}

/** 装饰：等高线与一条从「这里」出发的虚线路 */
const Contours = () => (
  <svg className="contours" viewBox="0 0 240 140" aria-hidden="true">
    <path d="M118 66c4-18 28-26 46-18s34 6 40 22-8 30-30 32-30 12-46 2-14-20-10-38Z" />
    <path d="M100 62c6-30 44-42 72-30s52 6 58 34-16 46-46 48-46 22-72 4-18-28-12-56Z" />
    <path d="M80 58C90 16 142-2 184 14s70 6 76 48-26 66-70 68-62 32-102 6S72 100 80 58Z" />
    <path className="route" d="M36 122C70 112 84 92 112 90s42-18 56-28 26-8 40-22" />
    <circle className="pin" cx="36" cy="122" r="5" /><circle className="pin" cx="208" cy="40" r="3" />
  </svg>
);

export function Home(ctx: Ctx) {
  const { index, byId, saved, focus } = ctx;
  const occ = (id?: string) => byId.get(id ?? '');
  const pairs = (saved.shortlist ?? []).flatMap((p) => { const from = occ(p.from), to = occ(p.to); return from && to ? [{ pair: p, from, to }] : []; });
  const lastFrom = occ(saved.last?.from), lastTo = occ(saved.last?.to);
  const current = occ(saved.from) ?? lastFrom;

  if (!current && !pairs.length) {
    return (
      <div className="home">
        <section className="hero">
          <Contours />
          <p className="eyebrow">换个方向之前，先看清楚那份工作</p>
          <Title focus={focus}>你现在做什么？</Title>
          <p className="lead">选一个最接近的职业，看看能往哪走、要补什么、值不值。收录澳洲官方分类里的 {index.occupations.length.toLocaleString('en-AU')} 个职业。</p>
        </section>
        <section className="picker" aria-label="选现在的职业"><h2 className="sr">选现在的职业</h2><Picker ctx={ctx} /></section>
        <aside className="promise" aria-labelledby="promise-h">
          <h2 id="promise-h">你会看到</h2>
          <ol>
            <li><b>每天做什么</b><span>官方任务清单，和你现在的工作并排比</span></li>
            <li><b>带得走什么</b><span>已经有的和还缺的技能，一条条打勾</span></li>
            <li><b>值不值</b><span>税务局的薪资中位数、区间和样本量</span></li>
            <li><b>下一步</b><span>定自己的计划，比较方向，带走一页总结</span></li>
          </ol>
          <p className="meta">不用注册，记录只存在这台设备上。<a href="#/salaries">只想看薪资 →</a></p>
        </aside>
      </div>
    );
  }
  return (
    <>
      <Title focus={focus}>我的进展</Title>
      {current && (
        <div className="panel you">
          <p><span className="meta">你现在</span><b className="name">{current.zh}</b></p>
          <p className="actions"><a className="button primary" href={`#/from/${current.id}`}>看能去哪</a></p>
        </div>
      )}
      {lastFrom && lastTo && lastFrom.id !== lastTo.id && (
        <a className="resume" href={`#/gap/${lastFrom.id}/${lastTo.id}`}>
          <span className="meta">接着上次</span><b>{lastFrom.zh} → {lastTo.zh}</b>
        </a>
      )}
      <section aria-labelledby="saved-h">
        <h2 id="saved-h">收藏的方向</h2>
        {pairs.length
          ? <><ul className="cards directions">{pairs.map((x) => <Direction key={pairKey(x.pair)} ctx={ctx} {...x} />)}</ul>
            {pairs.length > 1 && <p><a className="button" href="#/compare">并排比较</a></p>}</>
          : <p className="empty">还没有收藏。看到感兴趣的方向时点「☆ 收藏」，这里会记下进度。</p>}
      </section>
      <section aria-labelledby="change-h">
        <h2 id="change-h">换一个现在的职业</h2>
        <Picker ctx={ctx} compact />
      </section>
      <ClearSaved ctx={ctx} />
      <p><a href="#/salaries">只想看薪资 →</a></p>
    </>
  );
}
