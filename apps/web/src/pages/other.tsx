import { useState } from 'react';
import type { Occupation } from '@cc/shared';
import { isTagged } from '@cc/shared/gap';
import { PayChart, statOf } from '../charts';
import type { Ctx } from '../context';
import { useDetail } from '../data';
import { filterList, fmt, groupName, noPayText, QUALITY_NOTE, subMajors, type Sort } from '../lib';
import { Links } from '../links';
import { Lead, TaskList, Thresholds } from '../tasks';
import { Back, ClearSaved, Est, Level, Loaded, RoleName, Sources, Title } from '../ui';

function Pay({ occ }: { occ: Occupation }) {
  if (!occ.pay) return <span className="meta">{noPayText(occ)}</span>;
  return (
    <span className="money">
      <b>{fmt(occ.pay.median)}</b>
      <span className="meta">年薪中位数{occ.pay.estimated && <Est />}{occ.quality === 'shared' && <span className="chip">合并口径</span>}{occ.quality === 'partial' && <span className="chip">部分对应</span>}</span>
    </span>
  );
}

export function Browse({ index, group, focus }: Ctx & { group: string }) {
  if (!group) {
    return (
      <>
        <Back href="#/">返回首页</Back>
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
      <Back href="#/browse">全部类别</Back>
      <Title focus={focus}>{groupName(index, group)}</Title>
      <p className="meta" lang="en">{index.groups[group]?.en}</p>
      {minors.map((m) => (
        <section key={m}>
          <h2 className="group">{groupName(index, m)}</h2>
          <ul className="rows">
            {list.filter((o) => o.code.startsWith(m)).map((o) => (
              <li key={o.id}><a className="row pick" href={`#/role/${o.id}`}><span className="grow"><RoleName role={o} /></span><Pay occ={o} /></a></li>
            ))}
          </ul>
        </section>
      ))}
    </>
  );
}

export function Salaries({ index, filter, setFilter, focus }: Ctx) {
  const shown = filterList(index, filter);
  const key = `${filter.q}|${filter.group}|${filter.sort}`;
  const [page, setPage] = useState({ key, n: 50 });
  const n = page.key === key ? page.n : 50;
  const more = shown.length > n && <button type="button" className="more" onClick={() => setPage({ key, n: n + 50 })}>再显示一些（还有 {shown.length - n} 个）</button>;
  return (
    <>
      <Back href="#/">返回首页</Back>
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
      <ul className="cards salaries">
        {shown.slice(0, n).map((o) => (
          <li key={o.id}>
            <a className="card" href={`#/role/${o.id}`}>
              <span className="grow"><RoleName role={o} /><span className="meta">{groupName(index, o.code.slice(0, 2))}</span></span>
              <Pay occ={o} />
            </a>
          </li>
        ))}
      </ul>
      {more}
    </>
  );
}

export function RoleDetail({ occ, index, names, focus, zh }: Ctx & { occ: Occupation }) {
  const state = useDetail(occ);
  const group = occ.code.slice(0, 2);
  return (
    <>
      <Back href={`#/browse/${group}`}>{groupName(index, group)}</Back>
      <Title focus={focus}>{occ.zh}</Title>
      <p className="meta"><span lang="en">{occ.en}</span> · OSCA {occ.code}</p>
      <Loaded state={state}>{(d) => <Lead detail={d} zh={zh} />}</Loaded>
      <p><a className="button primary" href={`#/from/${occ.id}`}>从这个职业出发看转岗 →</a></p>
      <h2>每天做什么</h2>
      {state.data && <TaskList detail={state.data} zh={zh} />}
      <h2>门槛</h2>
      <Thresholds occ={occ} licensing={state.data?.licensing} />
      <h2>薪资（ATO {index.meta.atoYear}）</h2>
      {QUALITY_NOTE[occ.quality] && <p className="notice">{QUALITY_NOTE[occ.quality]}。</p>}
      {occ.pay && <div className="panel"><PayChart rows={[{ key: 'r', label: '工薪收入中位数', stat: statOf(occ, state.data), tone: 'goal', empty: '加载中' }]} /></div>}
      {state.data && <details className="fold" open><summary>薪资来源明细</summary><Links links={state.data.links} primary={occ.pay?.anzsco} /></details>}
      {isTagged(occ) && state.data && (
        <>
          <h2>技能（{state.data.skills.length}）</h2>
          <ul className="skills">{state.data.skills.map((s) => { const name = names.get(s.skillId) ?? s.skillId; return <li key={s.skillId}><span className="skill-name">{name}<Level importance={s.importance} /></span><Sources skill={s} name={name} /></li>; })}</ul>
        </>
      )}
      <section className="pending" aria-labelledby="pending-h">
        <h2 id="pending-h">还没有覆盖的内容</h2>
        <ul>{!isTagged(occ) && <li>技能归并：这个职业还没有整理，暂时给不出差距清单</li>}<li>招聘要求、编程语言与工具、认证：尚无可引用的官方来源（待核实）</li></ul>
      </section>
    </>
  );
}

export function About(ctx: Ctx) {
  const { index, cfg, focus } = ctx;
  return (
    <>
      <Back href="#/">返回首页</Back>
      <Title focus={focus}>数据来源与说明</Title>
      <h2>免责声明</h2>
      <p>本站是独立项目，与澳大利亚政府、ATO、ABS 无关联，也未获其背书。内容仅供一般参考，不构成职业、财务、移民或签证建议。薪资不代表任何人实际能拿到的报酬，做决定前请查阅原始资料并结合自身情况。</p>
      <h2>职业与名称</h2>
      <ul>
        <li>职业、类别、任务、技能等级与执照提示：ABS OSCA 2024。任务与概述的中文是本站整理翻译（目前只覆盖有技能清单的职业），非官方，以英文原文为准。</li>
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
        <li>技能的中文名称与归并是整理得出，可能有偏差；任务上的「你有相关技能」也由这套归并推出。每条技能都附英文原文。招聘要求、具体工具与认证尚未覆盖。</li>
      </ul>
      <h2>许可与署名</h2>
      <ul>
        {index.meta.attributions.map((x) => (
          <li key={x.name}><a href={x.url} target="_blank" rel="noreferrer">{x.name}</a>（<a href={x.licenceUrl} target="_blank" rel="noreferrer">{x.licence}</a>）：{x.text}</li>
        ))}
      </ul>
      <h2>隐私</h2>
      <p>不需要账号。你勾选的技能、现职业与上次查看的方向、收藏、「想先做」和备注都保存在这台设备的浏览器里，下次打开还在，不会上传；可随时清除。和别人共用设备时，对方能看到。招聘网站链接只带职业名。{cfg.analyticsEndpoint
        ? '本站会向统计服务发送匿名事件（事件类型、本次访问的随机编号、时间），不含职业或技能。'
        : '本站目前不向任何服务器发送使用数据。'}</p>
      <ClearSaved ctx={ctx} />
      <p className="meta">数据版本 {index.meta.dataVersion}</p>
    </>
  );
}
