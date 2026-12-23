import { useEffect, useRef, useState, type ReactNode } from 'react';
import type { Occupation, RoleSkill, SalaryLink, SalaryStat, Source } from '@cc/shared';
import { fmt, fmtDelta, QUALITY_NOTE, search } from './lib';
import type { DetailState } from './detail';

/** 页面标题：切换页面后把焦点移到这里，读屏与键盘用户能知道换页了 */
export function Title({ children, focus = true }: { children: string; focus?: boolean }) {
  const ref = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    document.title = `${children} · Career Compass`;
    if (focus) ref.current?.focus({ preventScroll: true });
    window.scrollTo(0, 0);
  }, [children, focus]);
  return <h1 ref={ref} tabIndex={-1}>{children}</h1>;
}

export const RoleName = ({ role }: { role: Pick<Occupation, 'zh' | 'en'> }) =>
  <><span className="name">{role.zh}</span><span className="meta" lang="en">{role.en}</span></>;

export const Est = () => <span className="chip est">估算</span>;

export function SalaryLine({ occ }: { occ: Occupation }) {
  if (!occ.pay) return <span className="meta">{occ.quality === 'none' ? '暂无薪资' : '多个薪资口径'}</span>;
  return (
    <span className="sal">
      <b>{fmt(occ.pay.median)}</b>
      <span className="meta">年薪中位数{occ.pay.estimated && <Est />}{occ.quality === 'shared' && <span className="chip">合并口径</span>}{occ.quality === 'partial' && <span className="chip">部分对应</span>}</span>
    </span>
  );
}

/** 加载中 / 失败可重试；成功后渲染 children */
export function Loaded({ state, children }: { state: DetailState; children: (d: NonNullable<DetailState['detail']>) => ReactNode }) {
  if (state.detail) return <>{children(state.detail)}</>;
  if (state.error) return <p role="alert" className="notice">详情加载失败（{state.error}）。<button type="button" onClick={state.retry}>重试</button></p>;
  return <p className="meta" role="status">正在加载详情…</p>;
}

/** 分批显示，避免一次铺开上千行 */
export function Paged<T>({ items, step, render }: { items: T[]; step: number; render: (slice: T[]) => ReactNode }) {
  const [limit, setLimit] = useState(step);
  return (
    <>
      {render(items.slice(0, limit))}
      {items.length > limit && <p><button type="button" onClick={() => setLimit(limit + step)}>再显示一些（还有 {items.length - limit} 个）</button></p>}
    </>
  );
}

export function OccRow({ occ, href, delta, note }: { occ: Occupation; href: string; delta?: number | null; note?: ReactNode }) {
  return (
    <li>
      <a className="row" href={href}>
        <span className="grow"><RoleName role={occ} />{note}</span>
        {delta !== undefined && (
          <span className="money">
            {delta != null && <b className={delta >= 0 ? 'pos' : 'neg'}>{fmtDelta(delta)}</b>}
            {occ.pay ? <span className="meta">中位数 {fmt(occ.pay.median)}</span> : <span className="meta">{occ.quality === 'none' ? '暂无薪资' : '多个薪资口径'}</span>}
            {occ.pay?.estimated && <Est />}
          </span>
        )}
      </a>
    </li>
  );
}

/** 在全部职业里挑一个目标 */
export function Finder({ list, href, label }: { list: Occupation[]; href: (o: Occupation) => string; label: string }) {
  const [q, setQ] = useState('');
  const hits = search(list, q);
  return (
    <div className="finder">
      <input type="search" className="search" aria-label={label} placeholder="搜索职业，中英文都可以" value={q} onChange={(e) => setQ(e.target.value)} />
      <p className="sr" role="status">{q.trim() ? (hits.length ? `找到 ${hits.length} 个职业` : '没有符合条件的职业') : ''}</p>
      {q.trim() !== '' && !hits.length && <p className="meta" aria-hidden="true">没有匹配的职业。换个说法或用英文名试试。</p>}
      {hits.length > 0 && <ul className="rows">{hits.slice(0, 20).map((o) => <OccRow key={o.id} occ={o} href={href(o)} />)}</ul>}
      {hits.length > 20 && <p className="meta">只显示前 20 个，再多输几个字缩小范围。</p>}
    </div>
  );
}

export function SalaryDetail({ stat }: { stat: SalaryStat }) {
  const { salary, fit } = stat;
  return (
    <dl className="facts">
      <div><dt>工薪收入中位数</dt><dd>{fmt(salary.median)}</dd></div>
      {salary.mean != null && <div><dt>工薪收入平均</dt><dd>{fmt(salary.mean)}</dd></div>}
      {stat.individuals != null && <div><dt>统计人数</dt><dd>{stat.individuals.toLocaleString('en-AU')}</dd></div>}
      <div className="wide">
        <dt>区间（25–75 分位）</dt>
        {!salary.estimated && salary.p25 != null && salary.p75 != null
          ? <dd>{fmt(salary.p25)} – {fmt(salary.p75)}<span className="meta">按职业组 {fit?.unitGroup} {fit?.unitGroupTitle} 的应税收入分档拟合，不是本职业单独的数字，也不是 ATO 发布值。</span></dd>
          : <dd><Est /><span className="meta">{fit ? '区间拟合未通过检验' : '这个职业组的收入分档不完整'}，只显示官方中位数和平均。</span></dd>}
      </div>
    </dl>
  );
}

const UNAVAILABLE: Record<NonNullable<SalaryLink['unavailable']>, string> = {
  'small-sample': '样本不足 100 人，不显示', 'no-median': 'ATO 没有给出中位数', 'not-in-ato': 'ATO 表里没有这个职业码',
};

/** 每个薪资来源单独列出，不合并成一个数字 */
export function Links({ links, primary }: { links: SalaryLink[]; primary?: string }) {
  if (!links.length) return <p>暂无薪资数据。</p>;
  return (
    <>
      {links.map((l) => (
        <section className="link" key={l.anzsco}>
          <h3><span lang="en">{l.title}</span> <span className="meta">ANZSCO {l.anzsco}{links.length > 1 && l.anzsco === primary ? ' · 列表里用的这个' : ''}</span></h3>
          {l.partial && <p className="meta">ABS 对照表标为只部分对应。</p>}
          {l.sharedWith > 0 && <p className="meta">合并口径：同一个数字还覆盖另外 {l.sharedWith} 个职业。</p>}
          {l.stat ? <SalaryDetail stat={l.stat} /> : <p className="meta">{UNAVAILABLE[l.unavailable ?? 'not-in-ato']}。</p>}
        </section>
      ))}
    </>
  );
}

/** 核心技能已有/还差的格子；旁边一定有同样意思的文字，所以对读屏隐藏 */
export const Pips = ({ have, total }: { have: number; total: number }) => (
  <span className="pips" aria-hidden="true">{Array.from({ length: total }, (_, i) => <i key={i} className={i < have ? 'on' : ''} />)}</span>
);

export const Level = ({ importance }: { importance: RoleSkill['importance'] }) =>
  <span className={`chip ${importance}`}>{importance === 'core' ? '核心' : '加分'}</span>;

const KIND: Record<Source['kind'], string> = {
  'osca-task': 'OSCA 职业任务', 'anzsco-description': 'ANZSCO 职业描述', 'anzsco-unit-task': 'ANZSCO 职业组任务',
};

export function Sources({ skill, name }: { skill: RoleSkill; name: string }) {
  return (
    <details>
      <summary aria-label={`${name}：官方原文`}>官方原文</summary>
      {skill.sources.map((s) => (
        <p key={s.url + s.quote} className="quote">
          <q lang="en">{s.quote}</q>
          <a href={s.url} target="_blank" rel="noreferrer">{KIND[s.kind]} {s.ref}{s.partial ? '（部分对应）' : ''} ↗</a>
        </p>
      ))}
    </details>
  );
}

export function SkillList({ items, names }: { items: RoleSkill[]; names: Map<string, string> }) {
  return (
    <ul className="skills">
      {items.map((s) => {
        const name = names.get(s.skillId) ?? s.skillId;
        return (
          <li key={s.skillId}>
            <p className="skill-name">{name}<Level importance={s.importance} /></p>
            <Sources skill={s} name={name} />
          </li>
        );
      })}
    </ul>
  );
}

/** 官方技能等级与注册/执照提示：只给技能清单会让人以为补齐技能就能入行 */
export function Entry({ occ, licensing }: { occ: Occupation; licensing: string | null | undefined }) {
  return (
    <div className="entry">
      <p>官方技能等级 <b>{occ.level}</b> <span className="meta">（OSCA 分 1–5 级，1 级要求最高）</span></p>
      {occ.licensed && (
        <div className="notice">
          <p><b>可能需要注册或执照</b></p>
          {licensing ? <p lang="en">{licensing}</p> : <p className="meta">正在加载官方说明…</p>}
        </div>
      )}
    </div>
  );
}

