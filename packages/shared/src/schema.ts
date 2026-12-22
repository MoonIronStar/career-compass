import { z } from 'zod';

export const SourceSchema = z.object({
  url: z.string().url(),
  note: z.string().optional(),
  retrievedAt: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
});

export const SalarySchema = z.object({
  median: z.number().int().positive(),
  mean: z.number().int().positive().optional(),
  p25: z.number().int().positive().nullable().optional(),
  p75: z.number().int().positive().nullable().optional(),
  /** 区间拟合不过关（TVD>0.15）时为 true，此时不得带 p25/p75 */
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
  skills: z.array(RoleSkillSchema),
});

export const SalaryStatSchema = z.object({
  anzsco: z.string().regex(/^\d{6}$/),
  year: z.string(),
  salary: SalarySchema,
  /** 样本人数（ATO 个人数） */
  individuals: z.number().int().positive().optional(),
  /** 数据来源 URL */
  source: z.string().url().optional(),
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
