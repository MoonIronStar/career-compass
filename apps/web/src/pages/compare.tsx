import type { ReactNode } from 'react';
import type { Occupation } from '@cc/shared';
import { isTagged, payDelta } from '@cc/shared/gap';
import { statOf } from '../charts';
import type { Ctx } from '../context';
import { useDetail, type DetailState } from '../data';
import { fmt, fmtDelta, noPayText, pairKey, QUALITY_NOTE, taskFit, type Pair } from '../lib';
import { Back, Est, Pips, StarButton, Title } from '../ui';

const MAX = 3;
type Col = { pair: Pair; from: Occupation; to: Occupation };

/** 需要详情的格子各自按需加载 */
function WithDetail({ occ, children }: { occ: Occupation; children: (d: NonNullable<DetailState['data']>) => ReactNode }) {
  const state = useDetail(occ);
  if (state.data) return <>{children(state.data)}</>;
  return state.error ? <button type="button" onClick={state.retry}>加载失败，重试</button> : <>…</>;
}

export function Compare(ctx: Ctx) {
  const { index, byId, saved, focus, have, names } = ctx;
  const all = (saved.shortlist ?? []).flatMap((p) => { const from = byId.get(p.from), to = byId.get(p.to); return from && to ? [{ pair: p, from, to }] : []; });
  const shown = all.slice(-MAX);
  const comparable = (c: Col) => isTagged(c.from) && isTagged(c.to);
  const rows: [string, (c: Col) => ReactNode][] = [
    ['从哪出发', (c) => c.from.zh],
    ['年薪中位数', (c) => <>{c.to.pay ? <>{fmt(c.to.pay.median)} {c.to.pay.estimated && <Est />}</> : noPayText(c.to)}{QUALITY_NOTE[c.to.quality] && <span className="meta quote">{QUALITY_NOTE[c.to.quality]}</span>}</>],
    ['和现在的差', (c) => { const d = payDelta(c.from, c.to); return d == null ? '暂无' : <b className={d >= 0 ? 'pos' : 'neg'}>{fmtDelta(d)}</b>; }],
    ['25–75 分位（职业组拟合）', (c) => <WithDetail occ={c.to}>{(d) => { const s = statOf(c.to, d)?.salary; return s && !s.estimated && s.p25 != null && s.p75 != null ? `${fmt(s.p25)} – ${fmt(s.p75)}` : '无区间'; }}</WithDetail>],
    ['样本人数', (c) => <WithDetail occ={c.to}>{(d) => statOf(c.to, d)?.individuals?.toLocaleString('en-AU') ?? '暂无'}</WithDetail>],
    ['核心技能', (c) => {
      const core = comparable(c) ? c.to.core ?? [] : [], h = have(c.from.id);
      const got = core.filter((s) => h.has(s)).length;
      return core.length ? <>已有 {got} / 共 {core.length}<Pips have={got} total={core.length} /></> : '暂无';
    }],
    ['日常任务', (c) => <WithDetail occ={c.to}>{(d) => {
      if (!d.tasks.length) return '暂无清单';
      const h = have(c.from.id);
      return comparable(c) ? `${d.tasks.length} 条，${d.tasks.filter((t) => ['have', 'part'].includes(taskFit(d.skills, t, h) ?? '')).length} 条相关` : `${d.tasks.length} 条`;
    }}</WithDetail>],
    ['技能等级', (c) => `第 ${c.to.level} 级`],
    ['注册或执照', (c) => (c.to.licensed ? '可能需要' : 'OSCA 未列出')],
    ['想先做的', (c) => (saved.focus?.[pairKey(c.pair)] ?? []).flatMap((id) => names.get(id) ?? []).join('、') || '还没定'],
  ];
  return (
    <>
      <Back href="#/">回首页</Back>
      <Title focus={focus}>方向比较</Title>
      {all.length < 2 && <p className="empty">收藏两个以上方向，就能并排比较。{all.length === 1 ? '现在只有 1 个。' : '现在还没有收藏。'}</p>}
      {all.length > MAX && <p className="meta">共收藏 {all.length} 个，这里比最近的 {MAX} 个。取消收藏可以换别的进来。</p>}
      {shown.length > 2 && <p className="meta swipe">表格可以左右滑动。</p>}
      {shown.length > 0 && (
        <div className="table-wrap" role="region" aria-label="比较表，可左右滑动" tabIndex={0}>
          <table style={{ minWidth: `${7 + shown.length * 9}rem` }}>
            <thead><tr><td />{shown.map((c) => <th scope="col" key={pairKey(c.pair)}><a href={`#/gap/${c.pair.from}/${c.pair.to}`}>{c.to.zh}</a></th>)}</tr></thead>
            <tbody>
              {rows.map(([label, cell]) => <tr key={label}><th scope="row">{label}</th>{shown.map((c) => <td key={pairKey(c.pair)}>{cell(c)}</td>)}</tr>)}
              <tr><th scope="row">收藏</th>{shown.map((c) => <td key={pairKey(c.pair)}><StarButton ctx={ctx} pair={c.pair} name={c.to.zh} small /></td>)}</tr>
            </tbody>
          </table>
        </div>
      )}
      <p className="meta">薪资是 ATO {index.meta.atoYear} 工薪收入中位数，含兼职，非全职等价年薪。没有综合分：哪个更合适取决于你看重什么。</p>
      <p><a href="#/">找更多方向</a></p>
    </>
  );
}
