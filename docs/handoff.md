# 交接（2026-12-23）

会话须挂 `MoonIronStar/career-compass`，与南伴球无关。开工先读 CLAUDE.md、README.md、docs/brief.md、docs/decisions.md。

## 界面改版（2026-12-23，所有者同意上线，已合进 `main`）
内容：选现岗位直接给「能去哪」、差距清单可打勾并存本机、首页只问现岗位、新界面规范（`docs/design.md`）。下面「当前状态」里的流程描述是改版前的，以本节为准。
未做：分享链接带勾选、技能归并（552 组岗位对里 422 组核心技能零重合，见 `docs/redesign/proposal.md`）。内测要验证的判断也在该文件。

## 当前状态
v1（M1）开发完成，在 `main`；CI 跑类型检查、单元与数据校验、端到端（含 Firefox、WebKit、iPhone 视口）。**已公开部署**：https://moonironstar.github.io/career-compass/ （2026-12-23，推到 `main` 且测试通过后自动发布）。2026-12-23 改版发布后已在云端会话里用 Chromium 打开线上站点走通主流程（需环境网络放行 `moonironstar.github.io`，`career-compass-gov-data` 环境已放行）。

- 数据：24 个职业；112 项技能，每条带 ABS 官方原文与链接；薪资为 ATO 2023–24 中位数/平均，20 个职业另有拟合区间，4 个标「估算」
- 功能：薪资浏览器、岗位详情、选现岗位 → 勾技能 → 选目标 → 差距清单 + 薪资变化、复制清单、出处与说明页
- 质量：手机与 320px 宽可用；axe WCAG A/AA 扫描通过（深浅色）；手机截图在 `docs/screenshots/`

## 数据流程改造（方案 `docs/data-pipeline-plan.md`，2026-12-23 起）
所有者授权自主推进到收尾、中途不问、做完统一汇报（见 decisions.md）。

- [x] **P0 打底**：`scripts/` → `pipeline/`；来源登记与指纹清单；按表头解析；漂移闸门与发布闸门；契约、坏样本、闸门注入测试；输出确定。迁移对照只有时间戳类字段差异。
- [x] **P1 自动化**：`data-watch`（每周）、`data-update`（生成与完整检查后开数据 PR，附差异报告）、原始文件归档 Releases、失败 issue、部署后线上核验（`version.json` + 浏览器冒烟）、Action 按 SHA 固定、Dependabot、`docs/runbook.md`。本地演练：无变化、模拟新版本、表结构变化、漂移、回滚（记录见 runbook）。
- [ ] **P2 全量**：OSCA 6 位码为主键、旧链接跳转（`data/curated/legacy-ids.json`）、ATO 全职业、`exact/shared/partial/none` 薪资链接与 A–D 分档、样本 <100 不显示、分档不完整（`parseBins().suppressed`）标估算、数据分片与体积预算、搜索与按类别浏览、执照提示与技能等级、中文名、全量渲染烟测。在已上线的改版（`docs/design.md`）之上做；本机保存的勾选按岗位/技能 id，id 不能变或要迁移。「能去哪」分组在千级职业下要重新设计性能与信息量。
- [ ] **P3 技能**：封闭词表、打标程序（结果按哈希缓存，CI 不调模型）、300 条金标准与门槛（精确率 ≥0.90、召回 ≥0.80）、试点 3 个次大类。**需要所有者的模型 API 密钥**：没有密钥就做到程序、缓存格式、评测脚本和假模型测试为止，不用会话内手工打标冒充。
- [ ] P4（JSA 需求信号需对方授权；行业交叉；NST）不做，只记录。

## 需要所有者做的事
1. **打开线上站点走一遍**（最好用手机真机），确认正常。
2. **统计与问卷**：注册任一匿名统计与问卷服务，把地址填进 `apps/web/public/config.json`。统计端要能接收 POST 的 JSON `{sessionId,type,at}`（跨域 sendBeacon）；现成服务若格式不同，要改 `apps/web/src/lib.ts` 的 `track`。
3. **种子用户内测**：目标 ≥60% 走完（有 `gap_viewed` / 有 `started`）、≥70% 认为有用。直接打开分享链接的访问只有 `gap_viewed`，算完成率时按同一 `sessionId` 有 `started` 的来算。
4. **上线前过目**：免责声明与署名文字（「出处与说明」页）；`decisions.md` 里标「代拟」的条目；技能中文名与归并（`data/authoring/abs-skill-map.yaml`，尤其与你熟悉的岗位）。
5. `docs/transfer-checklist.md` 仍由你勾选。

## 没做完 / 未核实
- 261311 分析程序员、261312 开发程序员、263113 网络分析师：OSCA 没有独立职业，只有 ANZSCO 描述与组任务，技能较少
- 招聘要求、编程语言与工具、认证：没有可引用的官方来源，未收录（页面标「待核实」）。要补需另定来源（如招聘样本），并确认使用许可
- 区间是职业组的应税收入拟合值，不是单个职业的官方分位数；对数正态只用五档人数，精度有限
- 没有找到 ATO 说明其职业码对应 ANZSCO 哪一版的页面（www.ato.gov.au 对自动访问返回 403，2026-12-22 复试仍是），口径依据是 xlsx 表注与实际码值
- jobsandskills.gov.au 网络已放行，但站点拒绝自动访问（403/空响应，2026-12-22 复试）；Australian Skills Classification 的停用状态仍只来自搜索结果摘要。要核实需在浏览器里打开
- 没有在真机上试过。CI 已跑 Chromium、Firefox、WebKit 与 iPhone 视口（均通过），但 WebKit 不等于真机 Safari
- `npm audit` 已清零（2026-12-22：vitest 5、zod 4，`overrides` 固定 unzipper、exceljs 的 uuid）
- 模拟新版本只在本地演练过；线上还没出现过真实的新数据，`data-update` 的开 PR 一步未在 GitHub 上实跑

## 环境提示
云端会话网络放行 abs.gov.au、data.gov.au。下载走 curl（读代理），缓存在 `var/cache`。
