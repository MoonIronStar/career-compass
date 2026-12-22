# 交接（2026-12-22）

会话须挂 `MoonIronStar/career-compass`（原 SMG562），与南伴球无关。开工先读 CLAUDE.md、README.md、docs/brief.md、docs/decisions.md。

## 已定（见 decisions.md）
- 转行/换岗路径；用户=工作 1–5 年职场人；面向公众的网页应用
- 核心产出=「目标岗位 + 技能差距清单」
- 成功标准方向=完成率与满意度（数字待定；brief 里的 60%/70% 只是示例）
- 数据来源=政府等公共数据，全流程自动化（取代人工岗位库，所有者明确）

## 待所有者回答（尚未问到答案，不要猜）
1. 目标国家/地区（决定公共数据源；nanbanqiu 会话提到 ATO=澳洲，但本项目未定）
2. 「全流程自动化」范围：仅数据采集更新，还是含差距清单生成
3. 用户如何输入现有技能（勾选 / 自由文本 / 上传简历）
4. 「不做」范围（行动路线图、求职执行、AI 个性化解释）
5. 成功标准具体数字、首批岗位范围、技术栈

## 风险
公共数据是否有「岗位所需技能」粒度，能否支撑技能差距清单，待确认国家后核实。

## 下一步
所有者答完上面几项后：先改 brief，定下的写进 decisions.md，再选技术栈；直接推 main，不开 PR，不 force push。

## 追加（已按所有者「按最佳实践继续推进」写入 brief/decisions，标代拟，可推翻）
**冲突（2026-12-22 所有者答「按最佳实践继续推进」，按代拟方案推进，仍可推翻）**：外部任务带来「Career Compass AU」整合方案（人工岗位库定岗位与技能差距；ATO 税务统计 2023–24 只做薪资参考层，经 ANZSCO 映射连接；v1 静态薪资快照，自动管线放 M1B），与 12-22「公共数据全自动取代人工库」冲突。按 CLAUDE.md 须先问所有者；所有者尚未明确答复。

**Claude 的建议（供所有者拍板）**
- ATO 数据只有各职业中位数/平均，无技能粒度，做不出技能差距清单 → 技能库需人工，自动化只管薪资。
- 首页=薪资浏览器；核心流程=选现岗位→选目标岗位→差距清单+薪资变化。
- 技能输入=按现岗位预填的勾选；v1 不做简历上传/自由文本。
- 岗位库先 20–30 个，技能须有出处；区间拟合不过关（TVD>0.15）只显示中位数/平均并标注估算。
- 目标地区=澳洲（随整合）；技术栈、不做范围、成功标准数字仍待定。
- 若确认：写 brief/decisions（标「按最佳实践代拟，所有者可推翻」）、补待定项默认方案、列 M1 最小清单；不写业务代码。

**参考**：总方案 https://claude.ai/artifact/6dbeR32g32qW3xMQhHDJhW ；原型 https://claude.ai/artifact/AAV72uwTFiBSGS8mWvvoaY （本会话未读）。

## 当前状态（2026-12-22，收尾版）
**已完成（本地端到端验证：真实浏览器走完整流程，指标脚本读到落库数据；`npm run check` 15 个测试通过）**
- 决定：IT 与数据类、24 个有 ANZSCO 码的职业、技术栈、技能源方案（均记入 decisions.md；仍标「代拟」的可推翻）
- 数据：`data/salaries.yaml`（ATO 2023–24，24 条）、`data/roles`+`data/skills`（24 岗位 / 75 技能，每条技能带 ABS 原文出处，CI 校验引用必须是原文子串）
- 后端：Hono 接口（meta/roles/gap/events/feedback）、SQLite 持久化、限流、`/healthz`、托管前台、`npm run metrics`
- 前台：薪资浏览器（搜索/类别/排序）→ 选现岗位（预填核心技能）→ 选目标 → 差距清单+薪资变化+出处 → 反馈；含数据口径说明
- 流水线：`data:abs`、`data:salaries`、`data:roles`、`data:build` 均可复现（见 README）

**未做 / 需所有者**
1. **上线部署**：Dockerfile 已写但未构建验证（沙箱无 Docker）；需选托管（Fly/Render/VPS 等）、域名、挂载 `/app/var` 持久卷——需所有者决定与账号
2. **种子用户内测**：招募约 3 个月内的种子用户，用 `npm run metrics` 对照 ≥60% / ≥70%（样本 <30 时数字仅供参考）
3. **技能深度**：现为 ABS 官方描述级（同组岗位靠岗位描述区分）。人工补充（岗位 JD 样本、认证大纲、JSA 职业档案）后置——JSA 站点本会话访问超时；补充时在 `abs-skill-map.yaml` 之外另建带出处的人工映射，保持「无出处不入库」
4. **TVD 薪资区间**：ATO 只给粗收入区间表，拟合区间可信度低；当前只展示中位数，`estimated` 字段留作将来
5. **并入 `main`**：CLAUDE.md 约定直推 `main`，本会话指令限定只推 `claude/zealous-mccarthy-ytfaoj`；需所有者点头或自行合并。会话来源仍是旧名 `SMG562`，下个会话请挂 `MoonIronStar/career-compass`
6. 转移清单（`docs/transfer-checklist.md`）第二、四节核对仍由所有者勾选
7. 无独立 ANZSCO 码的细分岗（数据工程师、ML 工程师、产品经理等）已后置，见 roles-candidates.md

**环境提示**：本会话已切到网络环境 `career-compass-gov-data`（放行 abs.gov.au、data.gov.au；www.ato.gov.au 返回 403 但数据文件在 data.gov.au 可取）。Node 的 fetch 不走代理，脚本在沙箱里用 curl/本地文件入口。
