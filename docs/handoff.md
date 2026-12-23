# 交接（2026-12-23）

会话须挂 `MoonIronStar/career-compass`，与南伴球无关。开工先读 CLAUDE.md、README.md、docs/brief.md、docs/decisions.md。

## 界面改版（2026-12-23，所有者同意上线，已合进 `main`）
内容：选现岗位直接给「能去哪」、差距清单可打勾并存本机、首页只问现岗位、新界面规范（`docs/design.md`）。下面「当前状态」里的流程描述是改版前的，以本节为准。
未做：分享链接带勾选、技能归并（P3；改版时 24 个岗位的 552 组里 422 组核心技能零重合，见 `docs/redesign/proposal.md`）。内测要验证的判断也在该文件。

## 决定体验升级 v3（2026-12-23，所有者同意上线，已合进 `main`）
内容：首页显示自己的进展；详情页按「每天做什么 → 带得走什么 → 值不值 → 门槛 → 下一步」；收藏与并排比较（最多 3 个）；个人计划（打勾、备注、想先做 3 项）；一页总结（复制/打印）；招聘网站搜索外链；新视觉「海图」。
数据：新增 `data/authoring/task-zh.yaml`（任务中文整理翻译，只覆盖有技能清单的 21 个职业；原文指纹对不上就不显示）→ 构建出 `data/task-zh.json`。
下面「界面改版」里的页面描述是上一版的，以本节为准。
预览（仅所有者可见）：https://claude.ai/artifact/TarRacC8WCKP8hqEs15U52 。预览版把 1,156 个详情分片合成一个文件（打包脚本不进仓库），其余与构建一致。预览里打印按钮会被拦，用「复制全文」。
待所有者抽查：`decisions.md` 里 v3 的「代拟」条目、任务中文翻译。要回退就 revert 合并带来的提交再推 `main`。
没做：其余 1,135 个职业的任务翻译与技能清单（技能等 P3）；分享链接带勾选；真机。

## 当前状态
v1（M1）开发完成，在 `main`；CI 跑类型检查、单元与数据校验、端到端（含 Firefox、WebKit、iPhone 视口）。**已公开部署**：https://moonironstar.github.io/career-compass/ （2026-12-23，推到 `main` 且测试通过后自动发布）。2026-12-23 改版发布后已在云端会话里用 Chromium 打开线上站点走通主流程（需环境网络放行 `moonironstar.github.io`，`career-compass-gov-data` 环境已放行）。

- 数据：见下面 P2；薪资为 ATO 2023–24 中位数/平均，区间只在通过检验时显示
- 质量：手机与 320px 宽可用；axe WCAG A/AA 扫描通过（深浅色）；手机截图在 `docs/screenshots/`

## 数据流程改造（方案 `docs/data-pipeline-plan.md`，2026-12-23 起）
所有者授权自主推进到收尾、中途不问、做完统一汇报（见 decisions.md）。

- [x] **P0 打底**：`scripts/` → `pipeline/`；来源登记与指纹清单；按表头解析；漂移闸门与发布闸门；契约、坏样本、闸门注入测试；输出确定。迁移对照只有时间戳类字段差异。
- [x] **P1 自动化**：`data-watch`（每周）、`data-update`（生成与完整检查后开数据 PR，附差异报告）、原始文件归档 Releases、失败 issue、部署后线上核验（`version.json` + 浏览器冒烟）、Action 按 SHA 固定、Dependabot、`docs/runbook.md`。本地演练：无变化、模拟新版本、表结构变化、漂移、回滚（记录见 runbook）。
- [x] **P2 全量**：1,156 个 OSCA 职业（分档 A 13、B 677、C 380、D 86）；ATO 1,179 个职业码 = 1,027 条记录 + 152 个带原因排除；索引 gzip 约 67 KB、详情按需加载；搜索（中、英、官方别名）与类别浏览、对比页（无技能时比薪资/入行要求/官方任务）、执照提示与技能等级、旧链接跳转与本机勾选迁移、全部职业渲染烟测。技能差距清单仍只覆盖原有 ICT 与数据类 21 个职业。
- [ ] **P3 技能**（程序部分完成，打标未开始）：封闭词表、打标程序（按内容哈希缓存、预算上限）、词表候选、300 条空白金标准、评测脚本、手动工作流 `label-skills`、假模型测试。**没做**：任何一次真实模型调用、词表扩充、金标准标注、试点、接入页面。要继续需要：①仓库密钥 `ANTHROPIC_API_KEY`；②人工审词表候选、标 `data/labeling/gold.jsonl` 的 300 条；步骤见 runbook「技能打标」。
- [ ] P4（JSA 需求信号需对方授权；行业交叉；NST）不做，只记录。

## 需要所有者做的事
1. **打开线上站点走一遍**（最好用手机真机），确认正常。
2. **统计与问卷**：注册任一匿名统计与问卷服务，把地址填进 `apps/web/public/config.json`。统计端要能接收 POST 的 JSON `{sessionId,type,at}`（跨域 sendBeacon）；现成服务若格式不同，要改 `apps/web/src/lib.ts` 的 `track`。
3. **种子用户内测**：目标 ≥60% 走完（有 `gap_viewed` / 有 `started`）、≥70% 认为有用。直接打开分享链接的访问只有 `gap_viewed`，算完成率时按同一 `sessionId` 有 `started` 的来算。
4. **上线前过目**：免责声明与署名文字（「出处与说明」页）；`decisions.md` 里标「代拟」的条目；技能中文名与归并（`data/authoring/abs-skill-map.yaml`，尤其与你熟悉的岗位）；职业中文名（`data/authoring/zh-names.txt`，AI 翻译未审）。
5. `docs/transfer-checklist.md` 仍由你勾选。

## 没做完 / 未核实
- 职业中文名是 AI 翻译，未抽审
- 71 个职业有薪资来源但来自多个旧职业码、没有同名者，列表里写「多个薪资口径」，详情分别列出
- 招聘要求、编程语言与工具、认证：没有可引用的官方来源，未收录（页面标「待核实」）。要补需另定来源（如招聘样本），并确认使用许可
- 区间是职业组的应税收入拟合值，不是单个职业的官方分位数；对数正态只用五档人数，精度有限
- 没有找到 ATO 说明其职业码对应 ANZSCO 哪一版的页面（www.ato.gov.au 对自动访问返回 403，2026-12-22 复试仍是），口径依据是 xlsx 表注与实际码值
- jobsandskills.gov.au 网络已放行，但站点拒绝自动访问（403/空响应，2026-12-22 复试）；Australian Skills Classification 的停用状态仍只来自搜索结果摘要。要核实需在浏览器里打开
- 没有在真机上试过。CI 已跑 Chromium、Firefox、WebKit 与 iPhone 视口（均通过），但 WebKit 不等于真机 Safari
- `npm audit` 已清零（2026-12-22：vitest 5、zod 4，`overrides` 固定 unzipper、exceljs 的 uuid）
- 模拟新版本只在本地演练过；线上还没出现过真实的新数据，`data-update` 的开 PR 一步未在 GitHub 上实跑

## 环境提示
云端会话网络放行 abs.gov.au、data.gov.au。下载走 curl（读代理），缓存在 `var/cache`。

## 本轮结束状态（2026-12-23）
P0、P1、P2 完成并上线；P3 只有程序部分。提交 `2b60e52` 的 CI（含 Firefox、WebKit、iPhone 视口）、部署、线上核验全绿。GitHub 上实跑过：`data-watch`（P1 时）、`data-update`（build 通过，publish 结果 no-change）、`label-skills` 的 `estimate`。

没验证到：有新数据时机器人开 PR（仓库是否允许 Actions 开 PR 查不到）；`label-skills` 的调用模型与开 PR；任何真实模型调用；真机。

需要所有者：
1. 加仓库密钥 `ANTHROPIC_API_KEY`，按 runbook「技能打标」走；人工标 300 条金标准。
2. Settings → Actions → General 勾选 “Allow GitHub Actions to create and approve pull requests”；建议给 `main` 开“必须通过 CI”。
3. 抽审中文职业名（`data/authoring/zh-names.txt`，AI 翻译）和 decisions.md 里标“代拟”的决定（含三个旧页面并入别页）。
4. 手机真机走一遍线上站点；找几位种子用户内测。
5. GitHub 定时任务 60 天无活动会停用，留意 `data-watch` 是否还在跑。
6. 可选：JSA 数据授权（P4）；统计与问卷地址（`config.json`）。

另：另一会话在 `v3/decision` 分支做界面升级，合并时 decisions.md、handoff.md 可能需各自保留段落。

## 技能层免费试点（2026-12-23）
会话内 AI 归并次大类 26、27、36（874 条任务，未经评测、未上线）：`data/labeling/session/`，结果与抽查表 `docs/pilot/skills-pilot.md`。已合并过细技能一轮（`data/labeling/session/merge.yaml`）。所有者决定先不上线（2026-12-23）；下一步可先请懂行的人看 8 组对比。
