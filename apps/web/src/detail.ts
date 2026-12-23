// 职业详情按需加载。文件名带内容指纹，可以放心缓存。
import { useCallback, useEffect, useState } from 'react';
import type { Detail, Occupation } from '@cc/shared';

const cache = new Map<string, Detail>();
export const detailUrl = (o: Pick<Occupation, 'id' | 'hash'>) => `data/occ/${o.id}.${o.hash}.json`;

export type DetailState = { detail?: Detail; error?: string; retry: () => void };

export function useDetail(o: Occupation): DetailState {
  const url = detailUrl(o);
  const [state, setState] = useState<{ url: string; detail?: Detail; error?: string }>({ url, detail: cache.get(url) });
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    const hit = cache.get(url);
    if (hit) { setState({ url, detail: hit }); return; }
    let live = true;
    setState({ url });
    fetch(url).then((r) => { if (!r.ok) throw new Error(String(r.status)); return r.json() as Promise<Detail>; })
      .then((detail) => { cache.set(url, detail); if (live) setState({ url, detail }); })
      .catch((e: Error) => { if (live) setState({ url, error: e.message }); });
    return () => { live = false; };
  }, [url, attempt]);
  const retry = useCallback(() => setAttempt((n) => n + 1), []);
  return state.url === url ? { detail: state.detail, error: state.error, retry } : { detail: cache.get(url), retry };
}
