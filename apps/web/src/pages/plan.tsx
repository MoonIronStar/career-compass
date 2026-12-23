import { useRef, useState } from 'react';
import type { Role } from '@cc/shared';
import { computeGap, roleSalary } from '@cc/shared/gap';
import type { Ctx } from '../context';
import { fmt, fmtDelta, jobSearchLinks, pairKey, roleNames, taskFit } from '../lib';
import { Back, External, Title } from '../ui';

/** 可带走的一页总结：打印、存 PDF 或复制文字 */
export function Plan({ from, to, ...ctx }: Ctx & { from: Role; to: Role }) {
  const { ds, names, have, saved, focus } = ctx;
  const checked = have(from.id);
  const gap = computeGap(ds, from.id, to.id, checked)!;
  const a = roleNames(from.name), b = roleNames(to.name);
  const skill = (id: string) => names.get(id) ?? id;
  const missing = gap.missing.filter((s) => s.importance === 'core');
  const plusMissing = gap.missing.filter((s) => s.importance === 'plus');
  const focusIds = (saved.focus?.[pairKey({ from: from.id, to: to.id })] ?? []).filter((id) => to.skills.some((s) => s.skillId === id));
  const fresh = (to.detail?.tasks ?? []).filter((t) => taskFit(to, t.en, checked) === 'new');
  const sa = roleSalary(ds, from.id), sb = roleSalary(ds, to.id);
  const pay = (s: typeof sa) => (s ? `${fmt(s.salary.median)}${s.salary.estimated ? '（估算：无区间）' : ''}` : '暂无');
  const delta = gap.salaryChange.deltaMedian;
  const notes = to.skills.filter((s) => saved.notes?.[s.skillId]);

  const blocks: { title: string; lines: string[] }[] = [
    { title: '想先做的', lines: focusIds.length ? focusIds.map((id) => `${skill(id)}${checked.has(id) ? '（已打勾）' : ''}`) : ['还没定'] },
    { title: '已经带着的', lines: gap.matched.length ? gap.matched.map((s) => skill(s.skillId)) : ['（无）'] },
    { title: '还缺的核心技能', lines: missing.length ? missing.map((s) => skill(s.skillId)) : ['（无）'] },
    ...(plusMissing.length ? [{ title: '加分项', lines: plusMissing.map((s) => skill(s.skillId)) }] : []),
    ...(fresh.length ? [{ title: '对我是新的日常任务（中文为整理翻译）', lines: fresh.map((t) => t.zh ?? t.en) }] : []),
    { title: `收入（ATO ${ds.meta.atoYear} 中位数，含兼职，非全职等价）`, lines: [`现在：${pay(sa)}`, `目标：${pay(sb)}`, ...(delta == null ? [] : [`差额：${fmtDelta(delta)}（不是个人涨幅）`])] },
    { title: '门槛', lines: [`注册或执照：${to.detail?.licensing ?? (to.detail?.licensingChecked ? 'OSCA 没有列出' : '未核实')}`, `官方技能等级：${to.detail?.skillLevel ? `第 ${to.detail.skillLevel} 级（共 5 级，1 最高）` : '暂无'}`] },
    ...(notes.length ? [{ title: '我的备注', lines: notes.map((s) => `${skill(s.skillId)}：${saved.notes![s.skillId]}`) }] : []),
  ];
  const footer = '数据：ABS OSCA 2024、ANZSCO 2022（CC BY 4.0）；ATO Taxation statistics（CC BY 2.5 AU）。技能归并与中文为本站整理。仅供一般参考，不构成职业、财务或移民建议。';
  const text = [`${a.zh} → ${b.zh}（${a.en} → ${b.en}）`, ...blocks.map((x) => `\n【${x.title}】\n${x.lines.map((l) => `- ${l}`).join('\n')}`), `\n${footer}`].join('\n');

  const [status, setStatus] = useState('');
  const [fallback, setFallback] = useState(false);
  const area = useRef<HTMLTextAreaElement>(null);
  const copy = async () => {
    try { await navigator.clipboard.writeText(text); setStatus('已复制'); setFallback(false); }
    catch { setStatus('不能自动复制，请在下面的框里全选复制'); setFallback(true); setTimeout(() => area.current?.select()); }
  };

  return (
    <article className="sheet">
      <div className="no-print"><Back href={`#/gap/${from.id}/${to.id}`}>回到这个方向</Back></div>
      <Title focus={focus}>{`转岗总结：${a.zh} → ${b.zh}`}</Title>
      <p className="meta" lang="en">{a.en} → {b.en}</p>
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
      <p className="meta">{footer}</p>
      <p className="meta no-print">总结里有你的备注时，发给别人前请看一遍。</p>
    </article>
  );
}
