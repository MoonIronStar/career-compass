import { useEffect, useState } from 'react';
import type { Dataset, Role, RoleSkill } from '@cc/shared';
import { computeGap, coreUseCount, prefillSkills, rankTargets, roleSalary, type Target } from '@cc/shared/gap';
import { Est, Level, Pips, RoleList, RoleName, SalaryDetail, SkillList, Sources, Title } from './components';
import { filterRoles, fmt, fmtDelta, roleNames, track, type Config, type Filter, type Saved } from './lib';

export type MapState = { sort: 'near' | 'pay'; wideOpen: boolean };
export type Ctx = {
  ds: Dataset; names: Map<string, string>; cfg: Config; sessionId: string; focus: boolean;
  filter: Filter; setFilter: (f: Filter) => void;
  map: MapState; setMap: (m: MapState) => void;
  have: (roleId: string) => Set<string>; setHave: (roleId: string, s: Set<string>) => void;
  last: Saved['last']; setLast: (from: string, to: string) => void;
  hasSaved: boolean; clearSaved: () => void;
};

function ClearSaved({ hasSaved, clearSaved }: Pick<Ctx, 'hasSaved' | 'clearSaved'>) {
  const [done, setDone] = useState(false);
  return (
    <p>
      {hasSaved && <button type="button" className="quiet" onClick={() => { clearSaved(); setDone(true); }}>清除本机保存的记录</button>}
      <span role="status" className="meta">{done && !hasSaved ? '已清除' : ''}</span>
    </p>
  );
}

export function Home({ ds, filter, setFilter, focus, last }: Ctx) {
  const shown = filterRoles(ds, { q: filter.q, industry: '', sort: 'name' }).map((x) => x.role);
  const industries = [...new Set(ds.roles.map((r) => r.industry))];
  const from = ds.roles.find((r) => r.id === last?.from);
  const to = ds.roles.find((r) => r.id === last?.to);
  return (
    <>
      <Title focus={focus}>你现在做什么？</Title>
      <p className="lead">选一个最接近的岗位，看看能往哪走、差几项。覆盖澳洲 IT 与数据类 {ds.roles.length} 个职业。</p>
      {from && to && (
        <a className="resume" href={`#/gap/${from.id}/${to.id}`}>
          <span className="meta">接着上次</span><b>{roleNames(from.name).zh} → {roleNames(to.name).zh}</b>
        </a>
      )}
      <input type="search" className="search" placeholder="搜索，例如 测试、analyst" aria-label="搜索岗位" value={filter.q} onChange={(e) => setFilter({ ...filter, q: e.target.value })} />
      <p className="sr" role="status">{shown.length ? `${shown.length} 个岗位` : '没有符合条件的岗位'}</p>
      {!shown.length && <p className="meta" aria-hidden="true">没有匹配的岗位。目前只覆盖 IT 与数据类。</p>}
      {industries.map((industry) => {
        const roles = shown.filter((r) => r.industry === industry);
        if (!roles.length) return null;
        return (
          <section key={industry}>
            <h2 className="group">{industry}</h2>
            <ul className="rows">
              {roles.map((r) => <li key={r.id}><a className="row pick" href={`#/from/${r.id}`}><span className="grow"><RoleName role={r} /></span></a></li>)}
            </ul>
          </section>
        );
      })}
      <p><a href="#/salaries">只想看薪资 →</a></p>
    </>
  );
}

export function Salaries({ ds, filter, setFilter, focus }: Ctx) {
  return (
    <>
      <p className="back"><a href="#/">‹ 返回首页</a></p>
      <Title focus={focus}>薪资浏览器</Title>
      <p className="lead">澳洲 IT 与数据类 {ds.roles.length} 个职业的工薪收入（<span className="nowrap">ATO {ds.meta.atoYear}</span>）。</p>
      <p className="meta">标「估算」的岗位：区间拟合未通过检验，只提供官方中位数和平均。</p>
      <RoleList ds={ds} filter={filter} setFilter={setFilter} href={(r) => `#/role/${r.id}`} />
    </>
  );
}

function Pending({ role }: { role: Role }) {
  return (
    <section className="pending" aria-labelledby="pending-h">
      <h2 id="pending-h">还没有覆盖的内容</h2>
      <ul>{role.pending.map((p) => <li key={p}>{p}</li>)}</ul>
    </section>
  );
}

export function RoleDetail({ role, ds, names, focus }: Ctx & { role: Role }) {
  return (
    <>
      <p className="back"><a href="#/salaries">‹ 全部薪资</a></p>
      <Title focus={focus}>{roleNames(role.name).zh}</Title>
      <p className="meta"><span lang="en">{roleNames(role.name).en}</span> · {role.industry} · ANZSCO {role.anzsco[0]}</p>
      {role.summary && <p lang="en">{role.summary}</p>}
      <p><a className="button primary" href={`#/from/${role.id}`}>从这个岗位出发转岗 →</a></p>
      <h2>薪资（ATO {ds.meta.atoYear}）</h2>
      <SalaryDetail stat={roleSalary(ds, role.id)} />
      <h2>技能（{role.skills.length}）</h2>
      <SkillList items={role.skills} names={names} empty="暂无带出处的技能。" />
      <Pending role={role} />
    </>
  );
}

function TargetRow({ from, t }: { from: Role; t: Target }) {
  return (
    <li>
      <a className="row" href={`#/gap/${from.id}/${t.role.id}`}>
        <span className="grow">
          <RoleName role={t.role} />
          <span className="meta">{t.coreHave ? `核心 ${t.coreTotal} 项，你已有 ${t.coreHave} 项` : `核心 ${t.coreTotal} 项`}</span>
          <Pips have={t.coreHave} total={t.coreTotal} />
        </span>
        <span className="money">
          {t.deltaMedian != null && <b className={t.deltaMedian >= 0 ? 'pos' : 'neg'}>{fmtDelta(t.deltaMedian)}</b>}
          {t.salary ? <span className="meta">中位数 {fmt(t.salary.salary.median)}</span> : <span className="meta">暂无薪资</span>}
          {t.salary?.salary.estimated && <Est />}
        </span>
      </a>
    </li>
  );
}

export function From({ role, ds, names, have, setHave, map, setMap, focus, cfg, sessionId }: Ctx & { role: Role }) {
  useEffect(() => { track(cfg, sessionId, 'started'); }, [cfg, sessionId]);
  const checked = have(role.id);
  const toggle = (id: string, on: boolean) => {
    const next = new Set(checked);
    if (on) next.add(id); else next.delete(id);
    setHave(role.id, next);
  };
  const targets = rankTargets(ds, role.id, checked, map.sort);
  const of = (g: Target['group']) => targets.filter((t) => t.group === g);
  const base = of('base'), near = of('near'), wide = of('wide');
  const stat = roleSalary(ds, role.id);
  const list = (items: Target[]) => <ul className="rows">{items.map((t) => <TargetRow key={t.role.id} from={role} t={t} />)}</ul>;
  const count = role.skills.filter((s) => checked.has(s.skillId)).length;
  return (
    <>
      <p className="back"><a href="#/">‹ 换岗位</a></p>
      <Title focus={focus}>{`从${roleNames(role.name).zh}出发`}</Title>
      {stat && <p className="meta">现岗位年薪中位数 {fmt(stat.salary.median)} {stat.salary.estimated && <Est />}</p>}
      <details className="panel adjust">
        <summary>按你带着 {count} 项技能计算 · 改一下</summary>
        <p className="meta">已按本岗位的核心技能替你选好，请按实际情况增减。</p>
        <p className="actions">
          <button type="button" onClick={() => setHave(role.id, new Set(prefillSkills(ds, role.id)))}>恢复预填</button>
          <button type="button" onClick={() => setHave(role.id, new Set())}>全部取消</button>
        </p>
        <fieldset>
          <legend className="sr">{roleNames(role.name).zh}的技能</legend>
          <ul className="skills">
            {role.skills.map((s) => {
              const name = names.get(s.skillId) ?? s.skillId;
              return (
                <li key={s.skillId}>
                  <label><input type="checkbox" checked={checked.has(s.skillId)} onChange={(e) => toggle(s.skillId, e.target.checked)} /><span>{name}<Level importance={s.importance} /></span></label>
                  <Sources skill={s} name={name} />
                </li>
              );
            })}
          </ul>
        </fieldset>
      </details>
      {role.skills.filter((s) => s.importance === 'core').length < 3 && <p className="notice">这个岗位的官方任务描述很少，下面的重合比较参考价值有限。</p>}
      <div className="toggle" role="group" aria-label="排序">
        <button type="button" aria-pressed={map.sort === 'near'} onClick={() => setMap({ ...map, sort: 'near' })}>按接近程度</button>
        <button type="button" aria-pressed={map.sort === 'pay'} onClick={() => setMap({ ...map, sort: 'pay' })}>按薪资变化</button>
      </div>
      {base.length > 0 && <><h2>有现成基础（{base.length}）</h2><p className="meta">目标岗位的核心技能里，你已经有一部分。</p>{list(base)}</>}
      {near.length > 0 && <><h2>相邻方向（{near.length}）</h2><p className="meta">同一官方职业小类，或只有加分技能重合。</p>{list(near)}</>}
      {wide.length > 0 && (
        <details className="fold" open={map.wideOpen} onToggle={(e) => { const open = e.currentTarget.open; if (open !== map.wideOpen) setMap({ ...map, wideOpen: open }); }}>
          <summary>跨度更大的方向（{wide.length}）</summary>
          <p className="meta">官方任务描述里没找到同名技能，不代表经验完全用不上。</p>
          {list(wide)}
        </details>
      )}
      <p className="meta">金额是两个岗位中位数之差，不是你换岗后能拿到的涨幅。标「估算」的岗位：区间拟合未通过检验，只有官方中位数和平均。</p>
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

function SalaryCompare({ ds, from, to }: { ds: Dataset; from: Role; to: Role }) {
  const a = roleSalary(ds, from.id), b = roleSalary(ds, to.id);
  const max = Math.max(a?.salary.median ?? 0, b?.salary.median ?? 0, 1);
  const delta = a && b ? b.salary.median - a.salary.median : null;
  const sides = [{ label: '现在', role: from, stat: a }, { label: '目标', role: to, stat: b }];
  return (
    <section aria-labelledby="pay-h">
      <h2 id="pay-h">薪资</h2>
      <div className="panel">
        <p className="delta"><span className="meta">年薪中位数变化</span><b className={delta == null ? '' : delta >= 0 ? 'pos' : 'neg'}>{delta == null ? '暂无' : fmtDelta(delta)}</b></p>
        {sides.map(({ label, role, stat }) => (
          <div className="pay" key={label}>
            <p><span>{label} · {roleNames(role.name).zh}</span><b>{stat ? fmt(stat.salary.median) : '暂无'}</b></p>
            <span className="track" aria-hidden="true"><i className={label === '目标' ? 'to' : ''} style={{ width: `${((stat?.salary.median ?? 0) / max) * 100}%` }} /></span>
            {stat && (!stat.salary.estimated && stat.salary.p25 != null && stat.salary.p75 != null
              ? <p className="meta">25–75 分位 {fmt(stat.salary.p25)} – {fmt(stat.salary.p75)}（按职业组应税收入拟合，非本职业单独数字）</p>
              : <p className="meta"><Est /> 区间拟合未通过检验，只显示官方中位数和平均。</p>)}
          </div>
        ))}
        <p className="meta">ATO {ds.meta.atoYear} 工薪收入中位数，含兼职，非全职等价年薪。两数之差不是个人涨幅。</p>
      </div>
      {sides.map(({ label, stat }) => (
        <details className="fold" key={label}>
          <summary>{label}岗位的更多薪资数字</summary>
          <SalaryDetail stat={stat} />
        </details>
      ))}
    </section>
  );
}

export function Gap(ctx: Ctx & { from: Role; to: Role }) {
  const { from, to, ds, names, have, setHave, setLast, cfg, sessionId, focus } = ctx;
  const checked = have(from.id);
  const gap = computeGap(ds, from.id, to.id, checked)!;
  // 分组按进页时的状态固定，打勾时条目不跳走、焦点不丢
  const [before] = useState(() => new Set(checked));
  useEffect(() => { track(cfg, sessionId, 'gap_viewed'); }, [cfg, sessionId, from.id, to.id]);
  useEffect(() => { setLast(from.id, to.id); }, [from.id, to.id]);
  const [copied, setCopied] = useState('');

  const core = to.skills.filter((s) => s.importance === 'core');
  const coreHave = core.filter((s) => checked.has(s.skillId)).length;
  const todo = core.filter((s) => !before.has(s.skillId))
    .map((s) => ({ s, used: coreUseCount(ds, s.skillId) })).sort((a, b) => b.used - a.used).map((x) => x.s);
  const plus = to.skills.filter((s) => s.importance === 'plus' && !before.has(s.skillId));
  const had = to.skills.filter((s) => before.has(s.skillId));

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
        return (
          <li key={s.skillId}>
            <label>
              <input type="checkbox" checked={checked.has(s.skillId)} onChange={(e) => toggle(s.skillId, e.target.checked)} />
              <span className="grow">{numbered && <span className="num">{i + 1}</span>}{name}</span>
            </label>
            {used > 1 && <p className="meta">共 {used} 个岗位把它列为核心</p>}
            <Sources skill={s} name={name} />
          </li>
        );
      })}
    </ul>
  );
  const copy = async () => {
    const text = `${from.name} → ${to.name}\n要补的技能：\n${gap.missing.map((s) => `- ${names.get(s.skillId)}（${s.importance === 'core' ? '核心' : '加分'}）`).join('\n') || '（无）'}\n${location.href}`;
    try { await navigator.clipboard.writeText(text); setCopied('已复制'); } catch { setCopied('复制失败，请手动选择文字'); }
  };
  const a = roleNames(from.name), b = roleNames(to.name);
  return (
    <>
      <p className="back"><a href={`#/from/${from.id}`}>‹ 其他方向</a></p>
      <Title focus={focus}>{`${a.zh} → ${b.zh}`}</Title>
      <p className="meta" lang="en">{a.en} → {b.en}</p>
      <div className="panel summary">
        {gap.matched.length
          ? <><p><b>你已经带着 {gap.matched.length} 项</b></p><ul className="tags">{gap.matched.map((s) => <li key={s.skillId}>{names.get(s.skillId)}</li>)}</ul></>
          : <p><b>这是一个跨度较大的方向</b></p>}
        <p role="status">核心 {core.length} 项：已有 {coreHave}，还差 {core.length - coreHave}</p>
        <Pips have={coreHave} total={core.length} />
        <p className="meta">会了一项就打勾。进度只保存在这台设备的浏览器里。</p>
      </div>

      {todo.length > 0 ? (
        <section aria-labelledby="todo-h">
          <h2 id="todo-h">先看这 {Math.min(3, todo.length)} 项</h2>
          <p className="meta">按通用程度排：越多岗位列为核心的越靠前。不代表难度或学习顺序。</p>
          {items(todo.slice(0, 3), true)}
          {todo.length > 3 && <details className="fold"><summary>其余 {todo.length - 3} 项核心</summary>{items(todo.slice(3))}</details>}
        </section>
      ) : <p className="notice">该岗位列出的核心技能你都已具备。</p>}
      {plus.length > 0 && <details className="fold"><summary>加分项（{plus.length}）</summary>{items(plus)}</details>}
      {had.length > 0 && <details className="fold"><summary>已经带着的（{had.length}），可核对或取消</summary>{items(had)}</details>}

      <SalaryCompare ds={ds} from={from} to={to} />
      <Pending role={to} />
      <p><button type="button" className="primary" onClick={copy}>复制清单</button> <span role="status" className="meta">{copied}</span></p>
      <Feedback cfg={cfg} />
      <ClearSaved hasSaved={ctx.hasSaved} clearSaved={ctx.clearSaved} />
      <p><a href="#/">重新开始</a></p>
    </>
  );
}

export function About({ ds, cfg, focus, hasSaved, clearSaved }: Ctx) {
  return (
    <>
      <p className="back"><a href="#/">‹ 返回首页</a></p>
      <Title focus={focus}>数据来源与说明</Title>
      <h2>免责声明</h2>
      <p>本站是独立项目，与澳大利亚政府、ATO、ABS 无关联，也未获其背书。内容仅供一般参考，不构成职业、财务、移民或签证建议。薪资不代表任何人实际能拿到的报酬，做决定前请查阅原始资料并结合自身情况。</p>
      <h2>薪资怎么算</h2>
      <ul>
        <li>中位数与平均：ATO {ds.meta.atoYear} 年度个人报税数据（Table 15A），按 ANZSCO 6 位职业，取工薪收入（salary or wage income），包含兼职和只工作部分时间的人，<b>不是全职等价年薪</b>。</li>
        <li>区间：ATO 不发布职业分位数。本站用职业组（ANZSCO 4 位）的应税收入分档人数（Table 14A）拟合对数正态分布，只有同时满足：分档分布总变差距离 ≤ 0.15、拟合中位数与公布值相差 ≤ 10%、本职业中位数落在区间内，才显示区间；否则标「估算」并只给中位数和平均。</li>
      </ul>
      <h2>技能怎么来</h2>
      <ul>
        <li>「核心」：该职业的 OSCA 2024 main tasks 与 ANZSCO 2022 职业描述。OSCA 与 ANZSCO 的对应取自 ABS 官方对照表，只部分对应的标「部分对应」。</li>
        <li>「加分」：ANZSCO 单元组（同一职业组）共有的任务，以及原文写明 “May …” 的可选项。</li>
        <li>技能的中文名称与归并是人工整理，可能有偏差；每条都附英文原文。招聘要求、具体工具与认证尚未覆盖。</li>
      </ul>
      <h2>许可与署名</h2>
      <ul>
        {ds.meta.attributions.map((x) => (
          <li key={x.name}><a href={x.url} target="_blank" rel="noreferrer">{x.name}</a>（<a href={x.licenceUrl} target="_blank" rel="noreferrer">{x.licence}</a>）：{x.text}</li>
        ))}
      </ul>
      <h2>隐私</h2>
      <p>不需要账号。你勾选的技能和上次查看的岗位保存在这台设备的浏览器里，下次打开还在，不会上传；可随时清除。和别人共用设备时，对方能看到。{cfg.analyticsEndpoint
        ? '本站会向统计服务发送匿名事件（事件类型、本次访问的随机编号、时间），不含岗位或技能。'
        : '本站目前不向任何服务器发送使用数据。'}</p>
      <ClearSaved hasSaved={hasSaved} clearSaved={clearSaved} />
      <p className="meta">数据版本 {ds.meta.dataVersion}</p>
    </>
  );
}
