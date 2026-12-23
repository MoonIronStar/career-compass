// 薪资链接的质量分档与职业分档：管线生成与闸门复核用同一套规则。
import type { Grade, Quality, SalaryLink } from './schema.js';

export function quality(links: Pick<SalaryLink, 'partial' | 'sharedWith' | 'stat'>[]): Quality {
  if (!links.some((l) => l.stat)) return 'none';
  if (links.length === 1 && !links[0]!.partial) return links[0]!.sharedWith ? 'shared' : 'exact';
  return 'partial';
}

export function grade(q: Quality, hasTasks: boolean, hasSkills: boolean): Grade {
  if (!hasTasks) return 'D';
  if (q !== 'exact') return 'C';
  return hasSkills ? 'A' : 'B';
}

/** 列表与比较用哪个来源：人工指定的；否则 ANZSCO 名称与职业同名者；否则只有一个来源时用它；否则不挑。只挑一个，从不合并 */
export function primaryLink(title: string, links: SalaryLink[], chosen?: string): SalaryLink | undefined {
  if (chosen) return links.find((l) => l.anzsco === chosen && l.stat);
  const same = links.find((l) => l.title.toLowerCase() === title.toLowerCase());
  if (same) return same.stat ? same : undefined;
  return links.length === 1 && links[0]!.stat ? links[0] : undefined;
}
