import type { Role } from '@cc/shared';
import { roleSalary } from '@cc/shared/gap';
import { PayChart } from '../charts';
import type { Ctx } from '../context';
import { filterRoles, fmt, roleNames, type Sort } from '../lib';
import { Lead, TaskList, Thresholds } from '../tasks';
import { Back, ClearSaved, Est, External, Level, RoleName, Sources, Title, useMore } from '../ui';

export function Salaries({ ds, filter, setFilter, focus }: Ctx) {
  const industries = [...new Set(ds.roles.map((r) => r.industry))];
  const shown = filterRoles(ds, filter);
  const { n, more } = useMore(shown.length, 60);
  return (
    <>
      <Back href="#/">返回首页</Back>
      <Title focus={focus}>薪资浏览器</Title>
      <p className="lead">澳洲 IT 与数据类 {ds.roles.length} 个职业的工薪收入（<span className="nowrap">ATO {ds.meta.atoYear}</span>）。</p>
      <p className="meta">含兼职，非全职等价年薪。标「估算」的岗位：区间拟合未通过检验，只提供官方中位数和平均。</p>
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
      <ul className="cards salaries">
        {shown.slice(0, n).map(({ role, stat }) => (
          <li key={role.id}>
            <a className="card" href={`#/role/${role.id}`}>
              <span className="grow"><RoleName role={role} /><span className="meta">{role.industry}</span></span>
              {stat ? <span className="money"><b>{fmt(stat.salary.median)}</b><span className="meta">年薪中位数</span>{stat.salary.estimated && <Est />}</span> : <span className="meta">暂无薪资</span>}
            </a>
          </li>
        ))}
      </ul>
      {more}
    </>
  );
}

export function RoleDetail({ role, ds, names, focus }: Ctx & { role: Role }) {
  return (
    <>
      <Back href="#/salaries">全部薪资</Back>
      <Title focus={focus}>{roleNames(role.name).zh}</Title>
      <p className="meta"><span lang="en">{roleNames(role.name).en}</span> · {role.industry} · ANZSCO {role.anzsco[0]}</p>
      <Lead role={role} />
      <p><a className="button primary" href={`#/from/${role.id}`}>从这个岗位出发转岗 →</a></p>
      <h2>薪资（ATO {ds.meta.atoYear}）</h2>
      <div className="panel"><PayChart rows={[{ key: 'r', label: '工薪收入中位数', stat: roleSalary(ds, role.id), tone: 'goal' }]} /></div>
      <h2>每天做什么</h2>
      <TaskList role={role} />
      <h2>门槛</h2>
      <Thresholds role={role} />
      <h2>技能（{role.skills.length}）</h2>
      {role.skills.length
        ? <ul className="skills">{role.skills.map((s) => { const name = names.get(s.skillId) ?? s.skillId; return <li key={s.skillId}><span className="skill-name">{name}<Level importance={s.importance} /></span><Sources skill={s} name={name} /></li>; })}</ul>
        : <p className="empty">暂无带出处的技能。</p>}
      {role.pending.length > 0 && <section className="pending" aria-labelledby="pending-h"><h2 id="pending-h">还没有覆盖的内容</h2><ul>{role.pending.map((p) => <li key={p}>{p}</li>)}</ul></section>}
    </>
  );
}

export function About(ctx: Ctx) {
  const { ds, cfg, focus } = ctx;
  return (
    <>
      <Back href="#/">返回首页</Back>
      <Title focus={focus}>数据来源与说明</Title>
      <h2>免责声明</h2>
      <p>本站是独立项目，与澳大利亚政府、ATO、ABS 无关联，也未获其背书。内容仅供一般参考，不构成职业、财务、移民或签证建议。薪资不代表任何人实际能拿到的报酬，做决定前请查阅原始资料并结合自身情况。</p>
      <h2>薪资怎么算</h2>
      <ul>
        <li>中位数与平均：ATO {ds.meta.atoYear} 年度个人报税数据（Table 15A），按 ANZSCO 6 位职业，取工薪收入（salary or wage income），包含兼职和只工作部分时间的人，<b>不是全职等价年薪</b>。</li>
        <li>区间：ATO 不发布职业分位数。本站用职业组（ANZSCO 4 位）的应税收入分档人数（Table 14A）拟合对数正态分布，只有同时满足：分档分布总变差距离 ≤ 0.15、拟合中位数与公布值相差 ≤ 10%、本职业中位数落在区间内，才显示区间；否则标「估算」并只给中位数和平均。</li>
      </ul>
      <h2>工作内容与技能怎么来</h2>
      <ul>
        <li>日常任务与概述：ABS OSCA 2024 原文；OSCA 里没有单独条目的职业用 ANZSCO 2022 职业描述和职业组任务。中文是本站整理翻译，非官方，以英文原文为准。</li>
        <li>「核心」技能：该职业的 OSCA 2024 main tasks 与 ANZSCO 2022 职业描述。OSCA 与 ANZSCO 的对应取自 ABS 官方对照表，只部分对应的标「部分对应」。</li>
        <li>「加分」：ANZSCO 单元组（同一职业组）共有的任务，以及原文写明 “May …” 的可选项。</li>
        <li>技能的中文名称与归并是人工整理，可能有偏差；任务上的「你有相关技能」也由这套归并推出。招聘要求、具体工具与认证尚未覆盖。</li>
      </ul>
      <h2>许可与署名</h2>
      <ul>
        {ds.meta.attributions.map((x) => (
          <li key={x.name}><External href={x.url}>{x.name}</External>（<a href={x.licenceUrl} target="_blank" rel="noreferrer">{x.licence}</a>）：{x.text}</li>
        ))}
      </ul>
      <h2>隐私</h2>
      <p>不需要账号。你勾选的技能、现岗位与上次查看的方向、收藏、「想先做」和备注，都保存在这台设备的浏览器里，下次打开还在，不会上传；可随时清除。和别人共用设备时，对方能看到。招聘网站链接只带职业名。{cfg.analyticsEndpoint
        ? '本站会向统计服务发送匿名事件（事件类型、本次访问的随机编号、时间），不含岗位或技能。'
        : '本站目前不向任何服务器发送使用数据。'}</p>
      <ClearSaved ctx={ctx} />
      <p className="meta">数据版本 {ds.meta.dataVersion}</p>
    </>
  );
}
