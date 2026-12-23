import type { Detail, Occupation, SalaryStat } from '@cc/shared';
import { fmt, fmtShort, scaleFor } from './lib';
import { Est } from './ui';

export type PayRow = { key: string; label: string; stat: SalaryStat | null; tone: 'now' | 'goal'; empty?: string; note?: string };
/** 列表用的那一个薪资来源的完整数字 */
export const statOf = (o: Occupation, d?: Detail): SalaryStat | null => d?.links.find((l) => l.anzsco === o.pay?.anzsco)?.stat ?? null;
const values = (s: SalaryStat | null) => (s ? [s.salary.median, s.salary.p25, s.salary.p75].filter((x): x is number => x != null) : []);
const hasRange = (s: SalaryStat) => !s.salary.estimated && s.salary.p25 != null && s.salary.p75 != null;

/** 共用刻度的区间图：条=职业组拟合的 25–75 分位，点=本职业中位数。数字都有文字，图形对读屏隐藏 */
export function PayChart({ rows }: { rows: PayRow[] }) {
  const scale = scaleFor(rows.flatMap((r) => values(r.stat)));
  const anyRange = rows.some((r) => r.stat && hasRange(r.stat));
  return (
    <figure className="paychart">
      <ul className="legend" aria-label="图例">
        <li><i className="dot" aria-hidden="true" />圆点：本职业中位数</li>
        {anyRange && <li><i className="bar" aria-hidden="true" />25–75 分位（职业组拟合）</li>}
      </ul>
      {rows.map(({ key, label, stat, tone, empty, note }) => (
        <div className={`pay ${tone}`} key={key}>
          <p className="pay-head"><span>{label}</span><b>{stat ? fmt(stat.salary.median) : empty ?? '暂无薪资'}</b></p>
          {note && <p className="meta">{note}。</p>}
          {stat && (
            <>
              <span className="plot" aria-hidden="true">
                {hasRange(stat) && <i className="range" style={{ left: `${scale.pos(stat.salary.p25!)}%`, width: `${scale.pos(stat.salary.p75!) - scale.pos(stat.salary.p25!)}%` }} />}
                <i className="med" style={{ left: `${scale.pos(stat.salary.median)}%` }} />
              </span>
              <p className="meta">
                {hasRange(stat) ? `25–75 分位 ${fmt(stat.salary.p25!)} – ${fmt(stat.salary.p75!)}（按职业组应税收入拟合，非本职业单独数字）` : <><Est /> 区间拟合未通过检验，只有官方中位数和平均。</>}
              </p>
              <p className="meta">{stat.salary.mean != null && `平均 ${fmt(stat.salary.mean)}`}{stat.salary.mean != null && stat.individuals != null && ' · '}{stat.individuals != null && `样本 ${stat.individuals.toLocaleString('en-AU')} 人`}</p>
            </>
          )}
        </div>
      ))}
      <div className="axis" aria-hidden="true">{scale.ticks.map((t) => <span key={t} style={{ left: `${scale.pos(t)}%` }}>{fmtShort(t)}</span>)}</div>
    </figure>
  );
}

/** 列表里的小标尺：同一刻度上「现在」和「这个方向」的中位数 */
export function MiniPay({ scale, now, goal }: { scale: ReturnType<typeof scaleFor>; now?: number; goal?: number }) {
  return (
    <span className="mini" aria-hidden="true">
      {now != null && <i className="now" style={{ left: `${scale.pos(now)}%` }} />}
      {goal != null && <i className="goal" style={{ left: `${scale.pos(goal)}%` }} />}
      {now != null && goal != null && <i className="link" style={{ left: `${Math.min(scale.pos(now), scale.pos(goal))}%`, width: `${Math.abs(scale.pos(goal) - scale.pos(now))}%` }} />}
    </span>
  );
}
