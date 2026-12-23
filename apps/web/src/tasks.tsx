import type { Detail, Occupation } from '@cc/shared';
import type { Translations } from './data';
import { taskFit, type Fit } from './lib';
import { External } from './ui';

const FIT: Record<Fit, string> = { have: '你有相关技能', part: '部分相关', new: '对你是新的' };

export function Lead({ detail, zh }: { detail: Detail; zh: Translations }) {
  const t = zh[detail.code]?.lead;
  if (!detail.lead) return null;
  if (!t) return <p className="lead" lang="en">{detail.lead}</p>;
  return (
    <div className="lead-block">
      <p className="lead">{t}</p>
      <details className="sources"><summary>英文原文<span className="sr">：职业概述</span></summary><p lang="en" className="meta">{detail.lead}</p></details>
    </div>
  );
}

/** 官方任务清单。给了 have 就标出对用户熟不熟 */
export function TaskList({ detail, zh, have }: { detail: Detail; zh: Translations; have?: Set<string> }) {
  if (!detail.tasks.length) {
    return <p className="empty">官方没有给这类「未另分类（nec）」职业列任务。 <External href={detail.url}>看 ABS 的职业页面</External></p>;
  }
  const t = zh[detail.code]?.tasks;
  return (
    <>
      {!t && <p className="meta">这个职业的任务还没有中文整理，下面是官方英文原文。</p>}
      <ol className="tasks">
        {detail.tasks.map((task, i) => {
          const fit = have ? taskFit(detail.skills, task, have) : null;
          return (
            <li key={task} className={fit ? `fit-${fit}` : ''}>
              {fit && <span className="tag">{FIT[fit]}</span>}
              <span className="task-text" lang={t ? undefined : 'en'}>{t?.[i] ?? task}</span>
              {t && <details className="sources"><summary>英文原文<span className="sr">：第 {i + 1} 条任务</span></summary><p lang="en" className="meta">{task}</p></details>}
            </li>
          );
        })}
      </ol>
      <p className="meta">出处：<External href={detail.url}>ABS OSCA 2024 职业任务 {detail.code}</External>（CC BY 4.0）。{t && '中文为本站整理翻译，非官方，以英文为准。'}</p>
    </>
  );
}

/** 官方技能等级与注册/执照提示：只给技能清单会让人以为补齐技能就能入行 */
export function Thresholds({ occ, licensing }: { occ: Occupation; licensing: string | null | undefined }) {
  return (
    <dl className="thresholds">
      <div>
        <dt>注册或执照</dt>
        <dd>
          {occ.licensed
            ? <><b className="warn">可能需要注册或执照</b>{licensing ? <span lang="en" className="meta">{licensing}</span> : <span className="meta">正在加载官方说明…</span>}</>
            : <><b>OSCA 没有列出</b><span className="meta">不等于雇主或行业没有要求，请看招聘广告。</span></>}
        </dd>
      </div>
      <div>
        <dt>官方技能等级</dt>
        <dd>
          <b>第 {occ.level} 级</b>
          <span className="scale" aria-hidden="true">{[1, 2, 3, 4, 5].map((x) => <i key={x} className={x === occ.level ? 'on' : ''}>{x}</i>)}</span>
          <span className="meta">OSCA 分 1–5 级，1 级要求最高。这是对整个职业的分级，不是某个岗位的招聘条件。</span>
        </dd>
      </div>
    </dl>
  );
}
