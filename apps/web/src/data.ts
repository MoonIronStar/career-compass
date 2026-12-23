// 按需加载：职业详情（文件名带内容指纹）与任务中文整理翻译。
import { useCallback, useEffect, useState } from 'react';
import type { Detail, Occupation } from '@cc/shared';

export const detailUrl = (o: Pick<Occupation, 'id' | 'hash'>) => `data/occ/${o.id}.${o.hash}.json`;

const cache = new Map<string, unknown>();
type Loaded<T> = { data?: T; error?: string; retry: () => void };

function useJson<T>(url: string, valid: (x: unknown) => boolean): Loaded<T> {
  const [state, setState] = useState<{ url: string; data?: T; error?: string }>({ url, data: cache.get(url) as T | undefined });
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    const hit = cache.get(url) as T | undefined;
    if (hit) { setState({ url, data: hit }); return; }
    let live = true;
    setState({ url });
    fetch(url)
      .then((r) => { if (!r.ok) throw new Error(String(r.status)); return r.json() as Promise<unknown>; })
      .then((data) => { if (!valid(data)) throw new Error('内容不完整'); cache.set(url, data); if (live) setState({ url, data: data as T }); })
      .catch((e: Error) => { if (live) setState({ url, error: e.message }); });
    return () => { live = false; };
  }, [url, attempt]);
  const retry = useCallback(() => setAttempt((n) => n + 1), []);
  return state.url === url ? { data: state.data, error: state.error, retry } : { data: cache.get(url) as T | undefined, retry };
}

const isDetail = (x: unknown) => { const d = x as Partial<Detail> | null; return !!d && Array.isArray(d.tasks) && Array.isArray(d.links) && Array.isArray(d.skills); };
export const useDetail = (o: Occupation): Loaded<Detail> => useJson<Detail>(detailUrl(o), isDetail);
export type DetailState = Loaded<Detail>;

export type Translations = Record<string, { lead: string; tasks: string[] }>;
/** 翻译缺了也能用：页面退回英文原文 */
export const useTranslations = (): Translations =>
  useJson<Translations>('data/task-zh.json', (x) => !!x && typeof x === 'object').data ?? {};
