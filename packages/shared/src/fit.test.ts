import { describe, expect, it } from 'vitest';
import { assessRange, binProbs, fitLogNormal, normalCdf, quartiles, tvd } from './fit.js';

describe('normalCdf', () => {
  it('对照已知值', () => {
    expect(normalCdf(0)).toBeCloseTo(0.5, 6);
    expect(normalCdf(1.959963984540054)).toBeCloseTo(0.975, 6);
    expect(normalCdf(-1)).toBeCloseTo(0.158655254, 6);
  });
});

describe('tvd', () => {
  it('相同为 0，完全不重叠为 1', () => {
    expect(tvd([0.5, 0.5], [0.5, 0.5])).toBe(0);
    expect(tvd([1, 0], [0, 1])).toBe(1);
  });
  it('长度不一致报错', () => expect(() => tvd([1], [0, 1])).toThrow());
});

describe('fitLogNormal', () => {
  const truth = { mu: Math.log(100000), sigma: 0.5 };
  const counts = binProbs(truth).map((p) => Math.round(p * 100000));
  it('从理论分档人数还原参数', () => {
    const m = fitLogNormal(counts);
    expect(m.mu).toBeCloseTo(truth.mu, 2);
    expect(m.sigma).toBeCloseTo(truth.sigma, 2);
  });
  it('分档概率之和为 1', () => expect(binProbs(truth).reduce((a, b) => a + b, 0)).toBeCloseTo(1, 10));
  it('非法输入报错', () => {
    expect(() => fitLogNormal([1, 2])).toThrow();
    expect(() => fitLogNormal([0, 0, 0, 0, 0])).toThrow();
    expect(() => fitLogNormal([1, -1, 1, 1, 1])).toThrow();
  });
});

describe('assessRange 展示规则', () => {
  const truth = { mu: Math.log(100000), sigma: 0.5 };
  const counts = binProbs(truth).map((p) => Math.round(p * 100000));
  it('拟合好且中位数一致 → 给区间', () => {
    const r = assessRange(counts, 100000, 105000);
    expect(r.passed).toBe(true);
    expect(r.p25).toBeCloseTo(Math.round(quartiles(truth).p25 / 1000) * 1000, -3);
    expect(r.p25).toBeLessThan(r.p75);
  });
  it('双峰分布 TVD 超 0.15 → 不给区间', () => {
    const r = assessRange([0, 50000, 0, 50000, 0], 100000, 100000);
    expect(r).toMatchObject({ passed: false, reason: 'tvd' });
    expect(r.tvd).toBeGreaterThan(0.15);
  });
  it('拟合中位数偏离公布值 → 不给区间', () => expect(assessRange(counts, 140000, 100000).reason).toBe('median'));
  it('职业中位数落在组区间外 → 不给区间', () => expect(assessRange(counts, 100000, 300000).reason).toBe('outside'));
});
