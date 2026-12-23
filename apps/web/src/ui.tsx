import { useEffect, useRef, useState, type ReactNode } from 'react';
import type { Occupation, RoleSkill, Source } from '@cc/shared';
import type { Ctx } from './context';
import type { DetailState } from './data';
import { isEmpty, toggleShortlist, type Pair } from './lib';

/** 页面标题：切换页面后把焦点移到这里，读屏与键盘用户能知道换页了 */
export function Title({ children, focus = true }: { children: string; focus?: boolean }) {
  const ref = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    document.title = `${children} · Career Compass`;
    if (focus) ref.current?.focus({ preventScroll: true });
    window.scrollTo(0, 0);
  }, [children, focus]);
  return <h1 ref={ref} tabIndex={-1}>{children}</h1>;
}

export const Back = ({ href, children }: { href: string; children: ReactNode }) => <p className="back"><a href={href}>‹ {children}</a></p>;

export const RoleName = ({ role }: { role: Pick<Occupation, 'zh' | 'en'> }) =>
  <><span className="name">{role.zh}</span><span className="meta" lang="en">{role.en}</span></>;

/** 加载中 / 失败可重试；成功后渲染 children */
export function Loaded({ state, children }: { state: DetailState; children: (d: NonNullable<DetailState['data']>) => ReactNode }) {
  if (state.data) return <>{children(state.data)}</>;
  if (state.error) return <p role="alert" className="notice">详情加载失败（{state.error}）。<button type="button" onClick={state.retry}>重试</button></p>;
  return <p className="meta" role="status">正在加载详情…</p>;
}

/** 核心技能已有/还差的格子；旁边一定有同样意思的文字，所以对读屏隐藏 */
export const Pips = ({ have, total }: { have: number; total: number }) => (
  <span className="pips" aria-hidden="true">{Array.from({ length: total }, (_, i) => <i key={i} className={i < have ? 'on' : ''} />)}</span>
);

export const Est = () => <span className="chip est">估算</span>;

export const Level = ({ importance }: { importance: RoleSkill['importance'] }) =>
  <span className={`chip ${importance}`}>{importance === 'core' ? '核心' : '加分'}</span>;

const KIND: Record<Source['kind'], string> = {
  'osca-task': 'ABS OSCA 2024 职业任务',
  'anzsco-description': 'ABS ANZSCO 2022 职业描述',
  'anzsco-unit-task': 'ABS ANZSCO 2022 职业组任务',
};

export const External = ({ href, children, className }: { href: string; children: ReactNode; className?: string }) =>
  <a href={href} target="_blank" rel="noopener noreferrer" className={className}>{children}<span className="sr">（新窗口打开）</span></a>;

export function Sources({ skill, name }: { skill: RoleSkill; name: string }) {
  return (
    <details className="sources">
      <summary>官方原文<span className="sr">：{name}</span></summary>
      <ul>
        {skill.sources.map((s, i) => (
          <li key={i}>
            <External href={s.url}>{KIND[s.kind]} {s.ref}</External>
            {s.partial && <span className="chip est">部分对应</span>}
            <q lang="en">{s.quote}</q>
          </li>
        ))}
      </ul>
    </details>
  );
}

export function StarButton({ pair, name, ctx, small }: { pair: Pair; name: string; ctx: Ctx; small?: boolean }) {
  const on = ctx.isListed(pair);
  return (
    <button type="button" className={`star${small ? ' small' : ''}`} aria-pressed={on} aria-label={`${on ? '已收藏' : '收藏'}：${name}`} onClick={() => ctx.update((s) => toggleShortlist(s, pair))}>
      <span aria-hidden="true">{on ? '★' : '☆'}</span> {on ? '已收藏' : '收藏'}
    </button>
  );
}

export function ClearSaved({ ctx }: { ctx: Ctx }) {
  const [done, setDone] = useState(false);
  const has = !isEmpty(ctx.saved);
  return (
    <p>
      {has && <button type="button" className="quiet" onClick={() => { ctx.clearSaved(); setDone(true); }}>清除本机保存的记录</button>}
      <span role="status" className="meta">{done && !has ? '已清除' : ''}</span>
    </p>
  );
}

/** 列表太长时分批显示 */
export function useMore(total: number, step: number) {
  const [n, setN] = useState(step);
  return { n, more: total > n ? <button type="button" className="more" onClick={() => setN(n + step)}>再看 {Math.min(step, total - n)} 个（共 {total}）</button> : null };
}
