import { z } from 'zod';

const DATE = /^\d{4}-\d{2}-\d{2}$/;

export const SourceSchema = z.object({
  /** osca-task：OSCA 职业 main task；anzsco-description：ANZSCO 职业描述；anzsco-unit-task：ANZSCO 单元组任务 */
  kind: z.enum(['osca-task', 'anzsco-description', 'anzsco-unit-task']),
  /** OSCA 职业码 / ANZSCO 职业码 / ANZSCO 单元组码 */
  ref: z.string().regex(/^\d{4,6}$/),
  url: z.string().url(),
  /** 官方原文 */
  quote: z.string().min(1),
  /** ABS 对照表标注 OSCA 与 ANZSCO 职业只部分对应 */
  partial: z.boolean().optional(),
  retrievedAt: z.string().regex(DATE),
});

export const SalarySchema = z.object({
  median: z.number().int().positive(),
  mean: z.number().int().positive().optional(),
  p25: z.number().int().positive().nullable().optional(),
  p75: z.number().int().positive().nullable().optional(),
  /** 区间拟合不过关（如 TVD>0.15）时为 true：只有中位数/平均，不得带 p25/p75 */
  estimated: z.boolean(),
}).refine((s) => !s.estimated || (s.p25 == null && s.p75 == null), {
  message: 'estimated salary must not carry p25/p75',
});

export const SkillSchema = z.object({
  id: z.string().regex(/^[a-z0-9-]+$/),
  name: z.string().min(1),
  category: z.string().optional(),
});

export const RoleSkillSchema = z.object({
  skillId: z.string(),
  importance: z.enum(['core', 'plus']),
  /** 没有出处的技能不入库 */
  sources: z.array(SourceSchema).min(1),
});

export const RoleSchema = z.object({
  id: z.string().regex(/^[a-z0-9-]+$/),
  name: z.string().min(1),
  industry: z.string().min(1),
  summary: z.string().optional(),
  anzsco: z.array(z.string().regex(/^\d{6}$/)).min(1),
  osca: z.object({ id: z.string().regex(/^\d{6}$/), title: z.string(), match: z.enum(['exact', 'partial', 'split']), url: z.string().url() }).optional(),
  skills: z.array(RoleSkillSchema),
  /** 尚未核实、没有官方出处因而未列出的内容 */
  pending: z.array(z.string()).default([]),
});

export const SalaryStatSchema = z.object({
  anzsco: z.string().regex(/^\d{6}$/),
  year: z.string(),
  salary: SalarySchema,
  /** 样本人数（ATO 个人数） */
  individuals: z.number().int().positive().optional(),
  /** ATO 表中的职业名称 */
  atoTitle: z.string().optional(),
  /** 数据来源 URL */
  source: z.string().url().optional(),
  /** 区间拟合记录（单元组级应税收入分档） */
  fit: z.object({
    unitGroup: z.string().regex(/^\d{4}$/),
    unitGroupTitle: z.string(),
    bins: z.array(z.number().int().nonnegative()).length(5),
    groupMedianTaxableIncome: z.number().int().positive(),
    tvd: z.number().min(0).max(1),
    fittedMedian: z.number().int().positive(),
    passed: z.boolean(),
    reason: z.enum(['tvd', 'median', 'outside']).optional(),
  }).optional(),
});

export type Source = z.infer<typeof SourceSchema>;
export type Salary = z.infer<typeof SalarySchema>;
export type Skill = z.infer<typeof SkillSchema>;
export type RoleSkill = z.infer<typeof RoleSkillSchema>;
export type Role = z.infer<typeof RoleSchema>;
export type SalaryStat = z.infer<typeof SalaryStatSchema>;

export const DatasetSchema = z.object({
  meta: z.object({ dataVersion: z.string(), atoYear: z.string(), builtAt: z.string() }),
  skills: z.array(SkillSchema),
  roles: z.array(RoleSchema),
  salaries: z.array(SalaryStatSchema),
});
export type Dataset = z.infer<typeof DatasetSchema>;

export const GapRequestSchema = z.object({
  fromRoleId: z.string(),
  toRoleId: z.string(),
  haveSkillIds: z.array(z.string()).max(200),
});
export type GapRequest = z.infer<typeof GapRequestSchema>;

export const EventSchema = z.object({
  sessionId: z.string().uuid(),
  type: z.enum(['started', 'gap_viewed', 'completed']),
});
export const FeedbackSchema = z.object({
  sessionId: z.string().uuid(),
  useful: z.boolean(),
  comment: z.string().max(500).optional(),
});
