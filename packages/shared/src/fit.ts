/** 用应税收入档人数拟合对数正态分布，并用总变差距离（TVD）判断拟合是否可用 */

/** 分档上界（澳元）。最后一档无上界。与 ATO Table 14A 的 a–e 档一致 */
export const BRACKET_UPPERS = [18200, 45000, 120000, 180000] as const;
export const TVD_LIMIT = 0.15;
/** 拟合中位数与 ATO 公布的该职业组中位数允许的最大相对偏差 */
export const MEDIAN_TOLERANCE = 0.1;

// 标准正态 CDF（Abramowitz–Stegun 26.2.17，误差 < 7.5e-8）
export function normalCdf(z: number): number {
  const t = 1 / (1 + 0.2316419 * Math.abs(z));
  const poly = t * (0.319381530 + t * (-0.356563782 + t * (1.781477937 + t * (-1.821255978 + t * 1.330274429))));
  const upper = Math.exp((-z * z) / 2) / Math.sqrt(2 * Math.PI) * poly;
  return z >= 0 ? 1 - upper : upper;
}

export type LogNormal = { mu: number; sigma: number };

export function binProbs({ mu, sigma }: LogNormal, uppers: readonly number[] = BRACKET_UPPERS): number[] {
  const cdf = uppers.map((u) => normalCdf((Math.log(u) - mu) / sigma));
  return [...cdf, 1].map((c, i) => c - (i === 0 ? 0 : cdf[i - 1]!));
}

export function tvd(a: number[], b: number[]): number {
  if (a.length !== b.length) throw new Error('分布长度不一致');
  return a.reduce((s, x, i) => s + Math.abs(x - b[i]!), 0) / 2;
}

/** 分组数据极大似然：从粗网格出发，做步长减半的坐标搜索（确定性，无随机） */
export function fitLogNormal(counts: number[], uppers: readonly number[] = BRACKET_UPPERS): LogNormal {
  const n = counts.reduce((a, b) => a + b, 0);
  if (counts.length !== uppers.length + 1 || n <= 0 || counts.some((c) => c < 0)) throw new Error('分档人数不合法');
  const nll = (p: LogNormal) => -binProbs(p, uppers).reduce((s, q, i) => s + counts[i]! * Math.log(Math.max(q, 1e-12)), 0) / n;
  let best: LogNormal = { mu: Math.log(80000), sigma: 0.6 };
  let bestV = nll(best);
  for (let step = 0.8; step > 1e-5; ) {
    let moved = false;
    for (const [dm, ds] of [[step, 0], [-step, 0], [0, step], [0, -step], [step, step], [-step, -step], [step, -step], [-step, step]] as const) {
      const c = { mu: best.mu + dm, sigma: best.sigma + ds };
      if (c.sigma <= 0.02) continue;
      const v = nll(c);
      if (v < bestV - 1e-12) { best = c; bestV = v; moved = true; }
    }
    if (!moved) step /= 2;
  }
  return best;
}

/** 标准正态 0.75 分位数 */
const Z75 = 0.6744897501960817;
export const quartiles = ({ mu, sigma }: LogNormal) => ({
  p25: Math.exp(mu - Z75 * sigma), median: Math.exp(mu), p75: Math.exp(mu + Z75 * sigma),
});

export type FitResult = { tvd: number; fittedMedian: number; p25: number; p75: number; passed: boolean; reason?: 'tvd' | 'median' | 'outside' };

/**
 * 拟合并判定是否可展示区间。任一条不满足即不展示：
 * 1) 分档分布 TVD ≤ 0.15；2) 拟合中位数与组公布中位数偏差 ≤ 10%；3) 该职业中位数落在区间内。
 */
export function assessRange(counts: number[], groupMedian: number, occupationMedian: number): FitResult {
  const model = fitLogNormal(counts);
  const n = counts.reduce((a, b) => a + b, 0);
  const d = tvd(counts.map((c) => c / n), binProbs(model));
  const q = quartiles(model);
  const p25 = Math.round(q.p25 / 1000) * 1000, p75 = Math.round(q.p75 / 1000) * 1000;
  const reason = d > TVD_LIMIT ? 'tvd' as const
    : Math.abs(q.median / groupMedian - 1) > MEDIAN_TOLERANCE ? 'median' as const
    : occupationMedian < p25 || occupationMedian > p75 ? 'outside' as const
    : undefined;
  return { tvd: Math.round(d * 1e4) / 1e4, fittedMedian: Math.round(q.median), p25, p75, passed: !reason, ...(reason ? { reason } : {}) };
}
