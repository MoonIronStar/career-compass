import { useEffect, useRef, type ReactNode } from 'react';
import type { Dataset, Role, RoleSkill, SalaryStat, Source } from '@cc/shared';
import { filterRoles, fmt, roleNames, type Filter, type Sort } from './lib';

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

export function SalaryLine({ stat }: { stat: SalaryStat | null }) {
  if (!stat) return <span className="meta">暂无薪资</span>;
  return (
    <span className="sal">
      <b>{fmt(stat.salary.median)}</b>
      <span className="meta">年薪中位数{stat.salary.estimated && <span className="chip est">估算</span>}</span>
    </span>
  );
}

export function SalaryDetail({ stat }: { stat: SalaryStat | null }) {
  if (!stat) return <p>暂无薪资数据。</p>;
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
          : <dd><span className="chip est">估算</span><span className="meta">区间拟合未通过检验，只显示官方中位数和平均。</span></dd>}
      </div>
    </dl>
  );
}

export function RoleList({ ds, filter, setFilter, href }: {
  ds: Dataset; filter: Filter; setFilter: (f: Filter) => void; href: (r: Role) => string;
}) {
  const industries = [...new Set(ds.roles.map((r) => r.industry))];
  const shown = filterRoles(ds, filter);
  return (
    <>
      <div className="bar" role="search">
        <input type="search" placeholder="搜索岗位" aria-label="搜索岗位" value={filter.q} onChange={(e) => setFilter({ ...filter, q: e.target.value })} />
        <select aria-label="类别" value={filter.industry} onChange={(e) => setFilter({ ...filter, industry: e.target.value })}>
          <option value="">全部类别</option>{industries.map((i) => <option key={i}>{i}</option>)}
        </select>
        <select aria-label="排序" value={filter.sort} onChange={(e) => setFilter({ ...filter, sort: e.target.value as Sort })}>
          <option value="name">按名称</option><option value="high">薪资从高到低</option><option value="low">薪资从低到高</option>
        </select>
      </div>
      <p className="meta" role="status">{shown.length ? `${shown.length} 个岗位` : '没有符合条件的岗位'}</p>
      <ul className="cards">
        {shown.map(({ role, stat }) => (
          <li key={role.id}>
            <a className="card" href={href(role)}>
              <span><RoleName role={role} /><span className="meta">{role.industry}</span></span>
              <SalaryLine stat={stat} />
            </a>
          </li>
        ))}
      </ul>
    </>
  );
}

export function RoleName({ role }: { role: Role }) {
  const { zh, en } = roleNames(role.name);
  return <><span className="name">{zh}</span><span className="meta" lang="en">{en}</span></>;
}

/** 核心技能已有/还差的格子；旁边一定有同样意思的文字，所以对读屏隐藏 */
export const Pips = ({ have, total }: { have: number; total: number }) => (
  <span className="pips" aria-hidden="true">{Array.from({ length: total }, (_, i) => <i key={i} className={i < have ? 'on' : ''} />)}</span>
);

export const Est = () => <span className="chip est">估算</span>;

export const Level = ({ importance }: { importance: RoleSkill['importance'] }) =>
  <span className={`chip ${importance}`}>{importance === 'core' ? '核心' : '加分'}</span>;

const KIND: Record<Source['kind'], string> = {
  'osca-task': 'ABS OSCA 2024 职业任务',
  'anzsco-description': 'ABS ANZSCO 2022 职业描述',
  'anzsco-unit-task': 'ABS ANZSCO 2022 职业组任务',
};

export function Sources({ skill, name }: { skill: RoleSkill; name: string }) {
  return (
    <details className="sources">
      <summary>官方原文<span className="sr">：{name}</span></summary>
      <ul>
        {skill.sources.map((s, i) => (
          <li key={i}>
            <a href={s.url} target="_blank" rel="noreferrer">{KIND[s.kind]} {s.ref}<span className="sr">（新窗口打开）</span></a>
            {s.partial && <span className="chip est">部分对应</span>}
            <q lang="en">{s.quote}</q>
          </li>
        ))}
      </ul>
    </details>
  );
}

export function SkillList({ items, names, empty }: { items: RoleSkill[]; names: Map<string, string>; empty: ReactNode }) {
  if (!items.length) return <p>{empty}</p>;
  return (
    <ul className="skills">
      {items.map((s) => {
        const name = names.get(s.skillId) ?? s.skillId;
        return <li key={s.skillId}><span className="skill-name">{name}<Level importance={s.importance} /></span><Sources skill={s} name={name} /></li>;
      })}
    </ul>
  );
}
