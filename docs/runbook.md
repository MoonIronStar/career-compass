# 运维手册

## 平时
- `data-watch` 每周一跑一次（也可在 Actions 页手动触发）。来源没变就结束；变了会生成 `data/update-…` 分支和 PR。
- 看 PR 里的差异报告，确认无误后合并。合并后 `ci` 部署并做线上核验。
- 告警都是 issue（同标题只开一个，复发追加评论），标题前缀是工作流名。

## 出问题时
| 情况 | 现象 | 处理 |
|---|---|---|
| 来源改版 | 日志写「表头中找不到唯一的列 …」「行数 … 超出预期」「未知收入档」 | 打开原表核对，改 `pipeline/parse/`，用 `npx tsx pipeline/make-fixtures.ts` 更新夹具，补测试 |
| 漂移被拦 | 「漂移超阈值，未写入」+ 放行键 | 核对 ATO 原表；确认是真实变化就在 `data/curated/drift-waivers.yaml` 写 `key/year/reason`，推到 `main` 后手动跑 `data-watch` |
| 网站拒绝访问 | curl 403 或返回错误页 | 不换身份、不绕过。浏览器下载后 `npm run data:fetch -- --from <id>=路径`，再 `npm run data:update`，看 diff 后提交 |
| 原文件被官方撤下 | 404 | 从 Releases 取回：`gh release download raw-xxxxxxxx`（标签说明里有对应清单），再用 `--from` |
| 新版 OSCA | issue「ABS 发布了新版本的 OSCA」 | 人工迁移：用官方对照表换码，`data/curated/occupation-ids.json` 里沿用原 id；并掉的职业在 `aliases.json` 加跳转；补中文名；改 `data/sources.yaml` 的网址 |
| 出现新职业码或新分类 | 闸门报「缺少中文名」 | 在 `data/authoring/zh-names.txt` 补一行 |
| 闸门阻断 | `npm run data:build` 逐条列出问题 | 按提示修数据或映射；不要为了过而放宽闸门 |
| 线上核验失败 | issue「main 检查、部署或线上核验失败」 | 先重跑失败的 job（CDN 缓存）；仍失败就回滚 |

## 回滚
`git revert <提交>` 后推 `main`，CI 通过即自动重新部署。数据与代码都在仓库里，输出确定，回滚后的站点与当时一致。不 force push。

## 定时任务停用
公开仓库 60 天无任何活动，GitHub 会停用定时工作流（会发邮件）。到 Actions 页点 `data-watch` → Enable workflow 即可。不用空提交保活。

## 密钥
目前没有任何仓库密钥。技能打标需要的模型密钥见 handoff。

## 演练记录（2026-12-23，本地临时克隆）
| 演练 | 做法 | 结果 |
|---|---|---|
| 无变化 | 原缓存跑 `data:update` | `data/` 无 diff |
| 模拟新版本 | Table 15 中一个职业中位数 +5%，`--from` 投放 | 只有清单与该条薪资变化；差异报告列出 `261313 +5.0%` |
| 漂移 | 同上 +30% | 拦下，未写入，给出放行键 |
| 表结构变化 | 改中位数列名 | 失败：`Table 15A: 表头中找不到唯一的列 median` |
| 回滚 | `git revert` 模拟更新后重建 | `salaries.json` 与更新前逐字节一致 |

## 技能打标（P3）
前提：仓库 Settings → Secrets and variables → Actions 里有 `ANTHROPIC_API_KEY`。模型与价格见 `pipeline/label/core.ts`，默认 `claude-opus-5-6`。
按顺序在 Actions → `label-skills` 手动运行（本机用 `npm run label -- …`，参数相同）：
1. `estimate`：只算费用，不需要密钥。现有 111 项词表下：试点 874 条任务约 2 美元，全部 6,790 条约 15 美元（估计值；词表扩大后要重算）。
2. `propose`：按试点次大类提词表候选 → PR 里的 `data/labeling/candidates.jsonl`。人审后把要的搬进 `vocabulary.yaml`。
3. 人工标 `data/labeling/gold.jsonl`：填 `skills`（词表 id，没有合适的填 `[]`）和 `annotator`。不要先看模型结果。
4. `gold`：给样本打标并评测，门槛精确率 ≥0.90、召回 ≥0.80 → `eval-report.json`。
5. `pilot`：打试点次大类。达标且所有者认可后，再做接入发布层和页面（尚未实现）。

故障：预算用完或中途报错，已打完的批次仍在缓存里（工作流照样带出 PR），合并后重跑只补缺的。改词表、提示词或换模型，缓存全部失效，必须重新评测。
撤下：技能层目前不影响线上页面。
