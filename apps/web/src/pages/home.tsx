import { useState } from 'react';
import type { Role } from '@cc/shared';
import { computeGap } from '@cc/shared/gap';
import type { Ctx } from '../context';
import { matchRole, pairKey, roleNames, type Pair } from '../lib';
import { ClearSaved, Pips, RoleName, Title, useMore } from '../ui';

/** 超过这么多岗位时，不再全部铺开：按类别收起，靠搜索 */
const BROWSE_ALL = 60;

const RoleRows = ({ items }: { items: { role: Role; alias?: string }[] }) => (
  <ul className="rows">
    {items.map(({ role, alias }) => (
      <li key={role.id}><a className="row pick" href={`#/from/${role.id}`}><span className="grow"><RoleName role={role} />{alias && <span className="meta">别名：<span lang="en">{alias}</span></span>}</span></a></li>
    ))}
  </ul>
);

function Category({ name, roles }: { name: string; roles: Role[] }) {
  const [open, setOpen] = useState(false);
  const { n, more } = useMore(roles.length, 40);
  return (
    <details className="category" onToggle={(e) => setOpen(e.currentTarget.open)}>
      <summary>{name}<span className="meta">{roles.length} 个</span></summary>
      {open && <><RoleRows items={roles.slice(0, n).map((role) => ({ role }))} />{more}</>}
    </details>
  );
}

function Picker({ ctx }: { ctx: Ctx }) {
  const { ds, filter, setFilter } = ctx;
  const hits = ds.roles.flatMap((role) => { const m = matchRole(role, filter.q); return m ? [{ role, ...m }] : []; })
    .sort((a, b) => a.role.name.localeCompare(b.role.name, 'en'));
  const industries = [...new Set(ds.roles.map((r) => r.industry))];
  const { n, more } = useMore(hits.length, 30);
  const searching = filter.q.trim() !== '';
  const big = ds.roles.length > BROWSE_ALL;
  return (
    <>
      <input type="search" className="search" placeholder="输入职位名，例如 测试、analyst" aria-label="搜索岗位" value={filter.q} onChange={(e) => setFilter({ ...filter, q: e.target.value })} />
      <p className="sr" role="status">{hits.length ? `${hits.length} 个岗位` : '没有符合条件的岗位'}</p>
      {!hits.length && <p className="empty" aria-hidden="true">没有匹配的岗位。可以换个说法，或用英文职位名。目前只覆盖部分职业。</p>}
      {searching && big ? (<><RoleRows items={hits.slice(0, n)} />{more}</>) : (
        <div className="categories">
          {industries.map((industry) => {
            const items = hits.filter((x) => x.role.industry === industry);
            if (!items.length) return null;
            return big
              ? <Category key={industry} name={industry} roles={items.map((x) => x.role)} />
              : <section key={industry}><h3>{industry}</h3><RoleRows items={items} /></section>;
          })}
        </div>
      )}
    </>
  );
}

function Direction({ ctx, pair, from, to }: { ctx: Ctx; pair: Pair; from: Role; to: Role }) {
  const have = ctx.have(from.id);
  const core = to.skills.filter((s) => s.importance === 'core');
  const got = computeGap(ctx.ds, from.id, to.id, have)!.matched.filter((s) => s.importance === 'core').length;
  const focus = (ctx.saved.focus?.[pairKey(pair)] ?? []).filter((id) => !have.has(id) && to.skills.some((s) => s.skillId === id));
  return (
    <li className="card">
      <a href={`#/gap/${from.id}/${to.id}`}>
        <span className="meta">{roleNames(from.name).zh} →</span>
        <b className="name">{roleNames(to.name).zh}</b>
        <span className="meta">{core.length ? `核心 ${core.length} 项，已有 ${got} 项` : '暂无可比较的技能'}</span>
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
  const { ds, saved, focus } = ctx;
  const role = (id?: string) => ds.roles.find((r) => r.id === id);
  const pairs = (saved.shortlist ?? []).flatMap((p) => { const from = role(p.from), to = role(p.to); return from && to ? [{ pair: p, from, to }] : []; });
  const lastFrom = role(saved.last?.from), lastTo = role(saved.last?.to);
  const current = role(saved.from) ?? lastFrom;
  const returning = Boolean(current || pairs.length);

  if (!returning) {
    return (
      <div className="home">
        <section className="hero">
          <Contours />
          <p className="eyebrow">换个方向之前，先看清楚那份工作</p>
          <Title focus={focus}>你现在做什么？</Title>
          <p className="lead">选一个最接近的岗位，看看能往哪走、要补什么、值不值。覆盖澳洲 IT 与数据类 {ds.roles.length} 个职业。</p>
        </section>
        <section className="picker" aria-label="选现在的岗位"><h2 className="sr">选现在的岗位</h2><Picker ctx={ctx} /></section>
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
          <p><span className="meta">你现在</span><b className="name">{roleNames(current.name).zh}</b></p>
          <p className="actions"><a className="button primary" href={`#/from/${current.id}`}>看能去哪</a></p>
        </div>
      )}
      {lastFrom && lastTo && lastFrom.id !== lastTo.id && (
        <a className="resume" href={`#/gap/${lastFrom.id}/${lastTo.id}`}>
          <span className="meta">接着上次</span><b>{roleNames(lastFrom.name).zh} → {roleNames(lastTo.name).zh}</b>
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
        <h2 id="change-h">换一个现在的岗位</h2>
        <Picker ctx={ctx} />
      </section>
      <ClearSaved ctx={ctx} />
      <p><a href="#/salaries">只想看薪资 →</a></p>
    </>
  );
}
