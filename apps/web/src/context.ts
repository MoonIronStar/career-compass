import type { Index, Occupation } from '@cc/shared';
import type { Translations } from './data';
import type { Config, Filter, Pair, Saved } from './lib';

export type MapState = { sort: 'near' | 'pay'; wideOpen: boolean; q: string };
export type Ctx = {
  index: Index; byId: Map<string, Occupation>; names: Map<string, string>; coreUse: Map<string, number>; zh: Translations;
  cfg: Config; sessionId: string;
  /** 用户在站内换过页：标题接管焦点 */
  focus: boolean;
  filter: Filter; setFilter: (f: Filter) => void;
  map: MapState; setMap: (m: MapState) => void;
  saved: Saved; update: (next: (s: Saved) => Saved) => void;
  /** 浏览器不让写本机存储 */
  storageBlocked: boolean;
  have: (id: string) => Set<string>; setHave: (id: string, s: Set<string>) => void;
  isListed: (p: Pair) => boolean;
  clearSaved: () => void;
};
