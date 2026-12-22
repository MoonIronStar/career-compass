import { useEffect, useState } from 'react';
import type { Dataset, Role } from '@cc/shared';
import { computeGap, prefillSkills, roleSalary } from '@cc/shared/gap';
import { Level, RoleList, SalaryDetail, SkillList, Sources, Title } from './components';
import { fmt, fmtDelta, track, type Config, type Filter } from './lib';

export type Ctx = {
  ds: Dataset; names: Map<string, string>; cfg: Config; sessionId: string; focus: boolean;
  filter: Filter; setFilter: (f: Filter) => void;
  have: (roleId: string) => Set<string>; setHave: (roleId: string, s: Set<string>) => void;
};

export function Home({ ds, filter, setFilter, focus }: Ctx) {
  return (
    <>
      <Title focus={focus}>薪资浏览器</Title>
      <p>澳洲 IT 与数据类 {ds.roles.length} 个职业的工薪收入（<span className="nowrap">ATO {ds.meta.atoYear}</span>）。想转行？选好现在和想去的岗位，看要补哪些技能。</p>
      <p><a className="button primary" href="#/start">看技能差距 →</a></p>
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
      <p><a href="#/">← 全部岗位</a></p>
      <Title focus={focus}>{role.name}</Title>
      <p className="meta">{role.industry} · ANZSCO {role.anzsco[0]}</p>
      {role.summary && <p lang="en">{role.summary}</p>}
      <p><a className="button primary" href={`#/skills/${role.id}`}>从这个岗位出发转岗 →</a></p>
      <h2>薪资（ATO {ds.meta.atoYear}）</h2>
      <SalaryDetail stat={roleSalary(ds, role.id)} />
      <h2>技能（{role.skills.length}）</h2>
      <SkillList items={role.skills} names={names} empty="暂无带出处的技能。" />
      <Pending role={role} />
    </>
  );
}

export function PickFrom({ ds, filter, setFilter, focus, cfg, sessionId }: Ctx) {
  useEffect(() => { track(cfg, sessionId, 'started'); }, [cfg, sessionId]);
  return (
    <>
      <p><a href="#/">← 返回首页</a></p>
      <Title focus={focus}>第 1 步：你现在的岗位</Title>
      <RoleList ds={ds} filter={filter} setFilter={setFilter} href={(r) => `#/skills/${r.id}`} />
    </>
  );
}

export function Skills({ role, ds, names, have, setHave, filter, setFilter, focus, cfg, sessionId }: Ctx & { role: Role }) {
  // 从岗位详情页直接进来的也算「开始」；完成率按 sessionId 去重
  useEffect(() => { track(cfg, sessionId, 'started'); }, [cfg, sessionId]);
  const checked = have(role.id);
  const toggle = (id: string, on: boolean) => {
    const next = new Set(checked);
    if (on) next.add(id); else next.delete(id);
    setHave(role.id, next);
  };
  return (
    <>
      <p><a href="#/start">← 重选现岗位</a></p>
      <Title focus={focus}>第 2 步：确认你已有的技能</Title>
      <p>已按「{role.name}」的核心技能预填，请按实际情况增减。</p>
      <p>
        <button type="button" onClick={() => setHave(role.id, new Set(prefillSkills(ds, role.id)))}>恢复预填</button>{' '}
        <button type="button" onClick={() => setHave(role.id, new Set())}>全部取消</button>
      </p>
      <fieldset>
        <legend>{role.name} 的技能（已勾 {role.skills.filter((s) => checked.has(s.skillId)).length}/{role.skills.length}）</legend>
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
      <h2>第 3 步：想去的岗位</h2>
      <RoleList ds={ds} filter={filter} setFilter={setFilter} exclude={role.id} href={(r) => `#/gap/${role.id}/${r.id}`} />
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

export function Gap({ from, to, ds, names, have, cfg, sessionId, focus }: Ctx & { from: Role; to: Role }) {
  const gap = computeGap(ds, from.id, to.id, have(from.id))!;
  const { from: a, to: b, deltaMedian } = gap.salaryChange;
  useEffect(() => { track(cfg, sessionId, 'gap_viewed'); }, [cfg, sessionId, from.id, to.id]);
  const [copied, setCopied] = useState('');
  const copy = async () => {
    const text = `${from.name} → ${to.name}\n要补的技能：\n${gap.missing.map((s) => `- ${names.get(s.skillId)}（${s.importance === 'core' ? '核心' : '加分'}）`).join('\n') || '（无）'}\n${location.href}`;
    try { await navigator.clipboard.writeText(text); setCopied('已复制'); } catch { setCopied('复制失败，请手动选择文字'); }
  };
  return (
    <>
      <p><a href={`#/skills/${from.id}`}>← 改技能或目标</a></p>
      <Title focus={focus}>{`${from.name} → ${to.name}`}</Title>
      <div className="stat">
        <div><span className="meta">目标岗位核心技能覆盖率</span><b>{Math.round(gap.coverage * 100)}%</b></div>
        <div>
          <span className="meta">年薪中位数变化</span>
          <b className={deltaMedian == null ? '' : deltaMedian >= 0 ? 'pos' : 'neg'}>{deltaMedian == null ? '暂无' : fmtDelta(deltaMedian)}</b>
          <span className="meta">{a && b ? `${fmt(a.salary.median)} → ${fmt(b.salary.median)}` : ''}</span>
        </div>
      </div>
      <h2>还需要补的技能（{gap.missing.length}）</h2>
      <SkillList items={gap.missing} names={names} empty="你已覆盖该岗位列出的全部技能。" />
      <h2>已具备（{gap.matched.length}）</h2>
      <SkillList items={gap.matched} names={names} empty="还没有与目标岗位重合的技能。" />
      <h2>目标岗位薪资</h2>
      <SalaryDetail stat={b} />
      <h2>现岗位薪资</h2>
      <SalaryDetail stat={a} />
      <Pending role={to} />
      <p><button type="button" onClick={copy}>复制清单</button> <span role="status" className="meta">{copied}</span></p>
      <Feedback cfg={cfg} />
      <p><a href="#/start">重新开始</a></p>
    </>
  );
}

export function About({ ds, cfg, focus }: Ctx) {
  return (
    <>
      <p><a href="#/">← 返回首页</a></p>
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
      <p>不需要账号。勾选的技能只留在你的浏览器里（本次会话）。{cfg.analyticsEndpoint
        ? '本站会向统计服务发送匿名事件（事件类型、本次访问的随机编号、时间），不含岗位或技能。'
        : '本站目前不向任何服务器发送使用数据。'}</p>
      <p className="meta">数据版本 {ds.meta.dataVersion}</p>
    </>
  );
}
