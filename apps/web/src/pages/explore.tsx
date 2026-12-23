import { useEffect } from 'react';
import type { Role } from '@cc/shared';
import { prefillSkills, rankTargets, roleSalary, type Target } from '@cc/shared/gap';
import { MiniPay } from '../charts';
import type { Ctx } from '../context';
import { fmt, fmtDelta, matchRole, roleNames, scaleFor, taskOverview, track } from '../lib';
import { Back, Est, Level, Pips, RoleName, Sources, StarButton, Title, useMore } from '../ui';

function Cards({ ctx, from, items, scale, now }: { ctx: Ctx; from: Role; items: Target[]; scale: ReturnType<typeof scaleFor>; now?: number }) {
  const { n, more } = useMore(items.length, 12);
  const have = ctx.have(from.id);
  return (
    <>
      <ul className="cards targets">
        {items.slice(0, n).map((t) => {
          const tasks = taskOverview(t.role, have);
          return (
            <li className="card" key={t.role.id}>
              <a className="row" href={`#/gap/${from.id}/${t.role.id}`}>
                <span className="grow"><RoleName role={t.role} /></span>
                <span className="money">
                  {t.deltaMedian != null && <b className={t.deltaMedian >= 0 ? 'pos' : 'neg'}>{fmtDelta(t.deltaMedian)}</b>}
                  {t.salary ? <span className="meta">中位数 {fmt(t.salary.salary.median)}</span> : <span className="meta">暂无薪资</span>}
                  {t.salary?.salary.estimated && <Est />}
                </span>
                <span className="facts-line">
                  <span className="meta">{t.coreTotal ? (t.coreHave ? `核心 ${t.coreTotal} 项，你已有 ${t.coreHave} 项` : `核心 ${t.coreTotal} 项`) : '暂无可比较的技能'}</span>
                  <Pips have={t.coreHave} total={t.coreTotal} />
                  <span className="meta">{tasks.total ? `日常任务 ${tasks.total} 条，${tasks.related} 条和你相关` : '暂无任务清单'}</span>
                </span>
                <MiniPay scale={scale} now={now} goal={t.salary?.salary.median} />
              </a>
              <StarButton ctx={ctx} pair={{ from: from.id, to: t.role.id }} name={roleNames(t.role.name).zh} small />
            </li>
          );
        })}
      </ul>
      {more}
    </>
  );
}

export function From({ role, ...ctx }: Ctx & { role: Role }) {
  const { ds, names, have, setHave, map, setMap, focus, cfg, sessionId, update } = ctx;
  useEffect(() => { track(cfg, sessionId, 'started'); }, [cfg, sessionId]);
  useEffect(() => { update((s) => (s.from === role.id ? s : { ...s, from: role.id })); }, [role.id]);
  const checked = have(role.id);
  const toggle = (id: string, on: boolean) => {
    const next = new Set(checked);
    if (on) next.add(id); else next.delete(id);
    setHave(role.id, next);
  };
  const targets = rankTargets(ds, role.id, checked, map.sort);
  const shown = targets.filter((t) => matchRole(t.role, map.q));
  const of = (g: Target['group']) => shown.filter((t) => t.group === g);
  const base = of('base'), near = of('near'), wide = of('wide');
  const stat = roleSalary(ds, role.id);
  const now = stat?.salary.median;
  const scale = scaleFor([...targets.flatMap((t) => (t.salary ? [t.salary.salary.median] : [])), ...(now ? [now] : [])]);
  const cards = (items: Target[]) => <Cards key={`${map.sort}/${map.q}`} ctx={ctx} from={role} items={items} scale={scale} now={now} />;
  const count = role.skills.filter((s) => checked.has(s.skillId)).length;
  return (
    <>
      <Back href="#/">换岗位</Back>
      <Title focus={focus}>{`从${roleNames(role.name).zh}出发`}</Title>
      <p className="meta">{stat ? <>现岗位年薪中位数 {fmt(stat.salary.median)} {stat.salary.estimated && <Est />}</> : '现岗位暂无薪资数据，下面不算差额。'}</p>
      {role.skills.length > 0 ? (
        <details className="panel adjust">
          <summary>按你带着 {count} 项技能计算 · 改一下</summary>
          <p className="meta">已按本岗位的核心技能替你选好，请按实际情况增减。勾得越准，下面的结果越准。</p>
          <p className="actions">
            <button type="button" onClick={() => setHave(role.id, new Set(prefillSkills(ds, role.id)))}>恢复预填</button>
            <button type="button" onClick={() => setHave(role.id, new Set())}>全部取消</button>
          </p>
          <fieldset>
            <legend className="sr">{roleNames(role.name).zh}的技能</legend>
            <ul className="skills two">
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
      ) : <p className="notice">这个岗位还没有整理出技能，下面只能比较任务和薪资。</p>}
      {role.skills.filter((s) => s.importance === 'core').length < 3 && role.skills.length > 0 && <p className="notice">这个岗位的官方任务描述很少，下面的重合比较参考价值有限。</p>}
      <div className="controls">
        <div className="toggle" role="group" aria-label="排序">
          <button type="button" aria-pressed={map.sort === 'near'} onClick={() => setMap({ ...map, sort: 'near' })}>按接近程度</button>
          <button type="button" aria-pressed={map.sort === 'pay'} onClick={() => setMap({ ...map, sort: 'pay' })}>按薪资变化</button>
        </div>
        <input type="search" aria-label="在方向里搜索" placeholder="在方向里搜索" value={map.q} onChange={(e) => setMap({ ...map, q: e.target.value })} />
      </div>
      {now != null && <ul className="legend" aria-label="图例"><li><i className="dot now" aria-hidden="true" />现在的中位数</li><li><i className="dot goal" aria-hidden="true" />这个方向的中位数</li></ul>}
      {!shown.length && <p className="empty">没有匹配的方向。</p>}
      {base.length > 0 && <><h2>有现成基础（{base.length}）</h2><p className="meta">目标岗位的核心技能里，你已经有一部分。</p>{cards(base)}</>}
      {near.length > 0 && <><h2>相邻方向（{near.length}）</h2><p className="meta">同一官方职业小类，或只有加分技能重合。</p>{cards(near)}</>}
      {wide.length > 0 && (
        <details className="fold wide" open={map.wideOpen || map.q !== ''} onToggle={(e) => { const open = e.currentTarget.open; if (!map.q && open !== map.wideOpen) setMap({ ...map, wideOpen: open }); }}>
          <summary>跨度更大的方向（{wide.length}）</summary>
          <p className="meta">官方任务描述里没找到同名技能，不代表经验完全用不上。</p>
          {(map.wideOpen || map.q !== '') && cards(wide)}
        </details>
      )}
      <p className="meta">金额是两个岗位中位数之差，不是你换岗后能拿到的涨幅。标「估算」的岗位：区间拟合未通过检验，只有官方中位数和平均。</p>
    </>
  );
}
