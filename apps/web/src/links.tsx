import type { SalaryLink, SalaryStat } from '@cc/shared';
import { fmt } from './lib';
import { Est } from './ui';

function SalaryDetail({ stat }: { stat: SalaryStat }) {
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
          : <dd><Est /><span className="meta">{fit ? '区间拟合未通过检验' : '这个职业组的收入分档不完整'}，只显示官方中位数和平均。</span></dd>}
      </div>
    </dl>
  );
}

const UNAVAILABLE: Record<NonNullable<SalaryLink['unavailable']>, string> = {
  'small-sample': '样本不足 100 人，不显示', 'no-median': 'ATO 没有给出中位数', 'not-in-ato': 'ATO 表里没有这个职业码',
};

/** 每个薪资来源单独列出，不合并成一个数字 */
export function Links({ links, primary }: { links: SalaryLink[]; primary?: string }) {
  if (!links.length) return <p>暂无薪资数据。</p>;
  return (
    <>
      {links.map((l) => (
        <section className="link" key={l.anzsco}>
          <h3><span lang="en">{l.title}</span> <span className="meta">ANZSCO {l.anzsco}{links.length > 1 && l.anzsco === primary ? ' · 列表里用的这个' : ''}</span></h3>
          {l.partial && <p className="meta">ABS 对照表标为只部分对应。</p>}
          {l.sharedWith > 0 && <p className="meta">合并口径：同一个数字还覆盖另外 {l.sharedWith} 个职业。</p>}
          {l.stat ? <SalaryDetail stat={l.stat} /> : <p className="meta">{UNAVAILABLE[l.unavailable ?? 'not-in-ato']}。</p>}
        </section>
      ))}
    </>
  );
}
