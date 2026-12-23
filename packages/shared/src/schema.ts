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

/** 样本少于这个人数的薪资不显示 */
export const MIN_INDIVIDUALS = 100;

/** exact：一对一；shared：几个职业共用一个 ANZSCO 薪资；partial：官方只部分对应或来自多个 ANZSCO；none：没有可显示的薪资 */
export const QualitySchema = z.enum(['exact', 'shared', 'partial', 'none']);
/** A：精确薪资+任务+技能；B：精确薪资+任务；C：薪资为合并口径或缺失；D：官方没有任务原文 */
export const GradeSchema = z.enum(['A', 'B', 'C', 'D']);
const ID = z.string().regex(/^[a-z0-9-]+$/);
const OSCA = z.string().regex(/^\d{6}$/);

/** 搜索与列表用的一行；详情在 data/occ/<id>.<hash>.json 里按需加载 */
export const OccupationSchema = z.strictObject({
  id: ID,
  code: OSCA,
  en: z.string().min(1),
  zh: z.string().min(1),
  alt: z.array(z.string()).optional(),
  level: z.number().int().min(1).max(5),
  licensed: z.literal(true).optional(),
  grade: GradeSchema,
  quality: QualitySchema,
  /** 列表与比较用的那一个薪资来源；多个来源口径且没有同名者时不给 */
  pay: z.strictObject({ median: z.number().int().positive(), anzsco: z.string().regex(/^\d{6}$/), estimated: z.literal(true).optional() }).optional(),
  core: z.array(ID).optional(),
  plus: z.array(ID).optional(),
  hash: z.string().regex(/^[0-9a-f]{8}$/),
});

export const SalaryLinkSchema = z.strictObject({
  anzsco: z.string().regex(/^\d{6}$/),
  title: z.string(),
  /** 官方对照表标了部分对应 */
  partial: z.boolean(),
  /** 同一个 ANZSCO 还对应几个别的 OSCA 职业 */
  sharedWith: z.number().int().nonnegative(),
  stat: SalaryStatSchema.nullable(),
  unavailable: z.enum(['small-sample', 'no-median', 'not-in-ato']).optional(),
});

export const DetailSchema = z.strictObject({
  id: ID,
  code: OSCA,
  lead: z.string(),
  licensing: z.string().nullable(),
  url: z.url(),
  tasks: z.array(z.string()),
  links: z.array(SalaryLinkSchema),
  skills: z.array(RoleSkillSchema),
});

export const IndexSchema = z.object({
  meta: z.object({
    dataVersion: z.string(), atoYear: z.string(),
    salaryRetrievedAt: z.string(), skillsRetrievedAt: z.string(),
    attributions: z.array(z.object({ name: z.string(), licence: z.string(), text: z.string(), url: z.url(), licenceUrl: z.url() })),
  }),
  /** 1–3 位分类码 → 名称 */
  groups: z.record(z.string(), z.strictObject({ en: z.string(), zh: z.string().optional() })),
  skills: z.array(SkillSchema),
  aliases: z.record(ID, ID),
  occupations: z.array(OccupationSchema),
});

export type Source = z.infer<typeof SourceSchema>;
export type Salary = z.infer<typeof SalarySchema>;
export type Skill = z.infer<typeof SkillSchema>;
export type RoleSkill = z.infer<typeof RoleSkillSchema>;
export type SalaryStat = z.infer<typeof SalaryStatSchema>;

export type Quality = z.infer<typeof QualitySchema>;
export type Grade = z.infer<typeof GradeSchema>;
export type Occupation = z.infer<typeof OccupationSchema>;
export type SalaryLink = z.infer<typeof SalaryLinkSchema>;
export type Detail = z.infer<typeof DetailSchema>;
export type Index = z.infer<typeof IndexSchema>;
