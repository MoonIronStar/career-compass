import type { Role } from '@cc/shared';
import { taskFit, type Fit } from './lib';
import { External } from './ui';

const FIT: Record<Fit, string> = { have: '你有相关技能', part: '部分相关', new: '对你是新的' };

export function Lead({ role }: { role: Role }) {
  const lead = role.detail?.lead;
  if (!lead) return role.summary ? <p lang="en">{role.summary}</p> : null;
  if (!lead.zh) return <p className="lead" lang="en">{lead.en}</p>;
  return (
    <div className="lead-block">
      <p className="lead">{lead.zh}</p>
      <details className="sources"><summary>英文原文<span className="sr">：职业概述</span></summary><p lang="en" className="meta">{lead.en}</p></details>
    </div>
  );
}

/** 官方任务清单。给了 have 就标出对用户熟不熟 */
export function TaskList({ role, have }: { role: Role; have?: Set<string> }) {
  const d = role.detail;
  if (!d || !d.tasks.length) {
    return <p className="empty">官方没有给出这份工作的任务清单。{d && <> <External href={d.url}>看 ABS 的职业页面</External></>}</p>;
  }
  return (
    <>
      {d.taskScope === 'unit-group' && <p className="notice">这个职业在 OSCA 里没有单独条目，下面是它所在 ANZSCO 职业组共有的任务，不是这一个职业专属的。</p>}
      <ol className="tasks">
        {d.tasks.map((t, i) => {
          const fit = have ? taskFit(role, t.en, have) : null;
          return (
            <li key={t.en} className={fit ? `fit-${fit}` : ''}>
              {fit && <span className="tag">{FIT[fit]}</span>}
              <span className="task-text" lang={t.zh ? undefined : 'en'}>{t.zh ?? t.en}</span>
              {t.zh && <details className="sources"><summary>英文原文<span className="sr">：第 {i + 1} 条任务</span></summary><p lang="en" className="meta">{t.en}</p></details>}
            </li>
          );
        })}
      </ol>
      <p className="meta">出处：<External href={d.url}>{d.taskScope === 'occupation' ? 'ABS OSCA 2024 职业任务' : 'ABS ANZSCO 2022 职业组任务'}</External>（CC BY 4.0）。中文为本站整理翻译，非官方，以英文为准。</p>
    </>
  );
}

export function Thresholds({ role }: { role: Role }) {
  const d = role.detail;
  if (!d) return <p className="empty">暂时没有这个职业的门槛信息。</p>;
  return (
    <dl className="thresholds">
      <div>
        <dt>注册或执照</dt>
        <dd>
          {d.licensing
            ? <><b className="warn">可能需要</b><span lang="en" className="meta">{d.licensing}</span></>
            : d.licensingChecked
              ? <><b>OSCA 没有列出</b><span className="meta">不等于雇主或行业没有要求，请看招聘广告。</span></>
              : <><b>未核实</b><span className="meta">这个职业在 OSCA 里没有单独条目。</span></>}
        </dd>
      </div>
      <div>
        <dt>官方技能等级</dt>
        <dd>
          {d.skillLevel
            ? <><b>第 {d.skillLevel} 级</b><span className="scale" aria-hidden="true">{['1', '2', '3', '4', '5'].map((x) => <i key={x} className={x === d.skillLevel ? 'on' : ''}>{x}</i>)}</span><span className="meta">共 5 级，第 1 级要求最高。这是 ABS 对整个职业的分级，不是某个岗位的招聘条件。</span></>
            : <b>暂无</b>}
        </dd>
      </div>
    </dl>
  );
}
