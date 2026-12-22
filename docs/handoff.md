# 交接（2026-12-22）

会话须挂 `MoonIronStar/career-compass`（原 SMG562），与南伴球无关。开工先读 CLAUDE.md、README.md、docs/brief.md、docs/decisions.md。

当前状态见下；已定事项以 `docs/decisions.md` 为准。

## 当前状态（2026-12-22，收尾版）
**已完成（本地端到端验证：真实浏览器走完整流程，指标脚本读到落库数据；`npm run check` 15 个测试通过）**
- 决定：IT 与数据类、24 个有 ANZSCO 码的职业、技术栈、技能源方案（均记入 decisions.md；仍标「代拟」的可推翻）
- 数据：`data/salaries.yaml`（ATO 2023–24，24 条）、`data/roles`+`data/skills`（24 岗位 / 75 技能，每条技能带 ABS 原文出处，CI 校验引用必须是原文子串）
- 后端：Hono 接口（meta/roles/gap/events/feedback）、SQLite 持久化、限流、`/healthz`、托管前台、`npm run metrics`
- 前台：薪资浏览器（搜索/类别/排序）→ 选现岗位（预填核心技能）→ 选目标 → 差距清单+薪资变化+出处 → 反馈；含数据口径说明
- 流水线：`data:abs`、`data:salaries`、`data:roles`、`data:build` 均可复现（见 README）

**参考**：总方案 https://claude.ai/artifact/6dbeR32g32qW3xMQhHDJhW ；原型 https://claude.ai/artifact/AAV72uwTFiBSGS8mWvvoaY （未读）。

**未做 / 需所有者**
1. **上线部署**：Dockerfile 仍未构建验证（合并时容器里有 Docker，但 Docker Hub 返回 429，拉不到基础镜像）；需选托管（Fly/Render/VPS 等）、域名、挂载 `/app/var` 持久卷——需所有者决定与账号
2. **种子用户内测**：招募约 3 个月内的种子用户，用 `npm run metrics` 对照 ≥60% / ≥70%（样本 <30 时数字仅供参考）
3. **技能深度**：现为 ABS 官方描述级（同组岗位靠岗位描述区分）。人工补充（岗位 JD 样本、认证大纲、JSA 职业档案）后置——JSA 站点本会话访问超时；补充时在 `abs-skill-map.yaml` 之外另建带出处的人工映射，保持「无出处不入库」
4. **TVD 薪资区间**：ATO 只给粗收入区间表，拟合区间可信度低；当前只展示中位数，`estimated` 字段留作将来
5. **并入 `main`**：分支 `claude/affectionate-heisenberg-r1hn5e` 已合好 `main` 与 v1（`claude/zealous-mccarthy-ytfaoj`）并解完冲突；等所有者点头后快进 `main`。CI 只在 `main` 和 PR 上跑，v1 代码还没经过 CI。下个会话请挂 `MoonIronStar/career-compass`
6. 转移清单（`docs/transfer-checklist.md`）第二、四节核对仍由所有者勾选
7. 无独立 ANZSCO 码的细分岗（数据工程师、ML 工程师、产品经理等）已后置，见 roles-candidates.md

**环境提示**：本会话已切到网络环境 `career-compass-gov-data`（放行 abs.gov.au、data.gov.au；www.ato.gov.au 返回 403 但数据文件在 data.gov.au 可取）。Node 的 fetch 不走代理，脚本在沙箱里用 curl/本地文件入口。
8. 技术栈待确认：`main` 上代拟的是纯静态站 + 第三方统计，现有代码是单进程 Node + SQLite（也是代拟）
