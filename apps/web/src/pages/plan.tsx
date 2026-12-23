import { useRef, useState } from 'react';
import type { Occupation } from '@cc/shared';
import { computeGap, isTagged, payDelta } from '@cc/shared/gap';
import type { Ctx } from '../context';
import { useDetail } from '../data';
import { fmt, fmtDelta, jobSearchLinks, noPayText, pairKey, QUALITY_NOTE, taskFit } from '../lib';
import { Back, External, Loaded, Title } from '../ui';

/** 可带走的一页总结：打印、存 PDF 或复制文字 */
export function Plan({ from, to, ...ctx }: Ctx & { from: Occupation; to: Occupation }) {
  const { index, names, have, saved, focus, zh } = ctx;
  const detail = useDetail(to);
  const [status, setStatus] = useState('');
  const [fallback, setFallback] = useState(false);
  const area = useRef<HTMLTextAreaElement>(null);
  const checked = have(from.id);
  const comparable = isTagged(from) && isTagged(to);
  const gap = computeGap(to, checked);
  const skill = (id: string) => names.get(id) ?? id;
  const core = to.core ?? [];
  const focusIds = (saved.focus?.[pairKey({ from: from.id, to: to.id })] ?? []).filter((id) => core.includes(id) || (to.plus ?? []).includes(id));
  const notes = [...core, ...(to.plus ?? [])].filter((id) => saved.notes?.[id]);
  const tasksZh = detail.data && zh[detail.data.code]?.tasks;
  const fresh = detail.data ? detail.data.tasks.flatMap((t, i) => (!comparable || taskFit(detail.data!.skills, t, checked) === 'new' ? [tasksZh?.[i] ?? t] : [])) : [];
  const pay = (o: Occupation) => (o.pay ? `${fmt(o.pay.median)}${o.pay.estimated ? '（估算：无区间）' : ''}${QUALITY_NOTE[o.quality] ? `（${QUALITY_NOTE[o.quality]}）` : ''}` : noPayText(o));
  const delta = payDelta(from, to);

  const blocks: { title: string; lines: string[] }[] = [
    ...(comparable ? [
      { title: '想先做的', lines: focusIds.length ? focusIds.map((id) => `${skill(id)}${checked.has(id) ? '（已打勾）' : ''}`) : ['还没定'] },
      { title: '已经带着的', lines: gap.matched.length ? gap.matched.map(skill) : ['（无）'] },
      { title: '还缺的核心技能', lines: gap.missing.some((s) => core.includes(s)) ? gap.missing.filter((s) => core.includes(s)).map(skill) : ['（无）'] },
      ...(gap.missing.some((s) => !core.includes(s)) ? [{ title: '加分项', lines: gap.missing.filter((s) => !core.includes(s)).map(skill) }] : []),
    ] : []),
    ...(fresh.length ? [{ title: `${comparable ? '对我是新的日常任务' : '目标工作的日常任务'}${tasksZh ? '（中文为整理翻译）' : ''}`, lines: fresh }] : []),
    { title: `收入（ATO ${index.meta.atoYear} 中位数，含兼职，非全职等价）`, lines: [`现在：${pay(from)}`, `目标：${pay(to)}`, ...(delta == null ? [] : [`差额：${fmtDelta(delta)}（不是个人涨幅）`])] },
    { title: '门槛', lines: [`注册或执照：${to.licensed ? detail.data?.licensing ?? '可能需要' : 'OSCA 没有列出'}`, `官方技能等级：第 ${to.level} 级（共 5 级，1 最高）`] },
    ...(notes.length ? [{ title: '我的备注', lines: notes.map((id) => `${skill(id)}：${saved.notes![id]}`) }] : []),
  ];
  const footer = '数据：ABS OSCA 2024、ANZSCO 2022（CC BY 4.0）；ATO Taxation statistics（CC BY 2.5 AU）。技能归并与中文为本站整理。仅供一般参考，不构成职业、财务或移民建议。';
  const text = [`${from.zh} → ${to.zh}（${from.en} → ${to.en}）`, ...blocks.map((x) => `\n【${x.title}】\n${x.lines.map((l) => `- ${l}`).join('\n')}`), `\n${footer}`].join('\n');

  const copy = async () => {
    try { await navigator.clipboard.writeText(text); setStatus('已复制'); setFallback(false); }
    catch { setStatus('不能自动复制，请在下面的框里全选复制'); setFallback(true); setTimeout(() => area.current?.select()); }
  };

  return (
    <article className="sheet">
      <div className="no-print"><Back href={`#/gap/${from.id}/${to.id}`}>回到这个方向</Back></div>
      <Title focus={focus}>{`转岗总结：${from.zh} → ${to.zh}`}</Title>
      <p className="meta" lang="en">{from.en} → {to.en}</p>
      {!detail.data && <Loaded state={detail}>{() => null}</Loaded>}
      <p className="actions no-print">
        <button type="button" className="primary" onClick={copy}>复制全文</button>
        <button type="button" onClick={() => window.print()}>打印 / 存 PDF</button>
        <span role="status" className="meta">{status}</span>
      </p>
      {fallback && <textarea ref={area} className="no-print" aria-label="总结全文" readOnly rows={8} value={text} />}
      <div className="sheet-grid">
        {blocks.map((x) => <section key={x.title}><h2>{x.title}</h2><ul>{x.lines.map((l, i) => <li key={i}>{l}</li>)}</ul></section>)}
      </div>
      <h2 className="no-print">找招聘广告对一对</h2>
      <p className="actions no-print">{jobSearchLinks(to).map((l) => <External key={l.name} className="button" href={l.url}>{l.name}</External>)}</p>
      <p className="meta no-print">打印按钮没反应时（有些预览环境会拦），用「复制全文」。</p>
      <p className="meta">{footer}</p>
      {notes.length > 0 && <p className="meta no-print">总结里有你的备注，发给别人前请看一遍。</p>}
    </article>
  );
}
