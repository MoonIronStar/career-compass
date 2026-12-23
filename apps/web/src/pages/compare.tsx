import type { Role } from '@cc/shared';
import { computeGap, roleSalary } from '@cc/shared/gap';
import type { Ctx } from '../context';
import { fmt, fmtDelta, pairKey, roleNames, taskOverview, type Pair } from '../lib';
import { Back, Est, Pips, StarButton, Title } from '../ui';

const MAX = 3;

export function Compare(ctx: Ctx) {
  const { ds, saved, focus, have, names } = ctx;
  const role = (id: string) => ds.roles.find((r) => r.id === id);
  const all = (saved.shortlist ?? []).flatMap((p) => { const from = role(p.from), to = role(p.to); return from && to ? [{ pair: p, from, to }] : []; });
  const shown = all.slice(-MAX);
  type Col = { pair: Pair; from: Role; to: Role };
  const rows: [string, (c: Col) => React.ReactNode][] = [
    ['从哪出发', (c) => roleNames(c.from.name).zh],
    ['年薪中位数', (c) => { const s = roleSalary(ds, c.to.id); return s ? <>{fmt(s.salary.median)} {s.salary.estimated && <Est />}</> : '暂无'; }],
    ['和现在的差', (c) => { const d = computeGap(ds, c.from.id, c.to.id, [])!.salaryChange.deltaMedian; return d == null ? '暂无' : <b className={d >= 0 ? 'pos' : 'neg'}>{fmtDelta(d)}</b>; }],
    ['25–75 分位（职业组拟合）', (c) => { const s = roleSalary(ds, c.to.id)?.salary; return s && !s.estimated && s.p25 != null && s.p75 != null ? `${fmt(s.p25)} – ${fmt(s.p75)}` : '无区间'; }],
    ['样本人数', (c) => roleSalary(ds, c.to.id)?.individuals?.toLocaleString('en-AU') ?? '暂无'],
    ['核心技能', (c) => {
      const core = c.to.skills.filter((s) => s.importance === 'core'), h = have(c.from.id);
      const got = core.filter((s) => h.has(s.skillId)).length;
      return core.length ? <>已有 {got} / 共 {core.length}<Pips have={got} total={core.length} /></> : '暂无';
    }],
    ['日常任务', (c) => { const t = taskOverview(c.to, have(c.from.id)); return t.total ? `${t.total} 条，${t.related} 条相关` : '暂无清单'; }],
    ['技能等级', (c) => c.to.detail?.skillLevel ? `第 ${c.to.detail.skillLevel} 级` : '暂无'],
    ['注册或执照', (c) => c.to.detail?.licensing ? '可能需要' : c.to.detail?.licensingChecked ? 'OSCA 未列出' : '未核实'],
    ['想先做的', (c) => (saved.focus?.[pairKey(c.pair)] ?? []).map((id) => names.get(id) ?? id).join('、') || '还没定'],
  ];
  return (
    <>
      <Back href="#/">回首页</Back>
      <Title focus={focus}>方向比较</Title>
      {all.length < 2 && <p className="empty">收藏两个以上方向，就能并排比较。{all.length === 1 ? '现在只有 1 个。' : '现在还没有收藏。'}</p>}
      {all.length > MAX && <p className="meta">共收藏 {all.length} 个，这里比最近的 {MAX} 个。取消收藏可以换别的进来。</p>}
      {shown.length > 0 && (
        <div className="table-wrap" role="region" aria-label="比较表，可左右滑动" tabIndex={0}>
          <table style={{ minWidth: `${7 + shown.length * 9}rem` }}>
            <thead><tr><td />{shown.map((c) => <th scope="col" key={pairKey(c.pair)}><a href={`#/gap/${c.pair.from}/${c.pair.to}`}>{roleNames(c.to.name).zh}</a></th>)}</tr></thead>
            <tbody>
              {rows.map(([label, cell]) => <tr key={label}><th scope="row">{label}</th>{shown.map((c) => <td key={pairKey(c.pair)}>{cell(c)}</td>)}</tr>)}
              <tr><th scope="row">收藏</th>{shown.map((c) => <td key={pairKey(c.pair)}><StarButton ctx={ctx} pair={c.pair} name={roleNames(c.to.name).zh} small /></td>)}</tr>
            </tbody>
          </table>
        </div>
      )}
      <p className="meta">薪资是 ATO {ds.meta.atoYear} 工薪收入中位数，含兼职，非全职等价年薪。没有综合分：哪个更合适取决于你看重什么。</p>
      <p><a href="#/">找更多方向</a></p>
    </>
  );
}
