# Career Compass

澳洲 IT 与数据类职业：看薪资（ATO 2023–24），选现岗位与目标岗位，得到技能差距清单与薪资变化。技能均带 ABS ANZSCO 2022 原文出处。

## 状态
v1 功能完整可本地运行：24 个 ANZSCO 职业、75 项技能（ABS 任务基线 + 岗位级描述）、薪资浏览器、差距清单、匿名事件/反馈与指标。
未做：上线部署、真实用户内测、岗位 JD/认证类技能出处、TVD 薪资区间（见 `docs/handoff.md`）。

## 运行
```bash
npm install
npm run check          # 类型检查 + 数据校验 + 测试
npm run build:web && npm start   # http://localhost:8787 （API + 前台，SQLite 存 var/cc.db）
npm run metrics        # 完成率 / 满意度（目标 ≥60% / ≥70%）
```
开发前台：`npm -w @cc/web run dev`（代理到 :8787）。

## 数据流水线（可复现）
| 命令 | 作用 |
|---|---|
| `npm run data:abs` | 抓 ABS ANZSCO 单元组页 → `data/source/abs-anzsco.json`（沙箱里加 `ABS_CURL=1`） |
| `npm run data:salaries` | ATO Table 15A → `data/salaries.yaml`（沙箱里设 `ATO_T15_FILE` 指向已下载文件） |
| `npm run data:roles` | `data/authoring/abs-skill-map.yaml`（人工映射）+ ABS 原文 → `data/roles`、`data/skills`，引用必须是原文子串 |
| `npm run data:build` | 校验并构建 `dist/data.json`（技能必有出处、引用合法、ABS 引用在原文中） |

## 目录
- `apps/api` Hono 接口；`apps/web` React 前台；`packages/shared` schema 与差距计算
- `docs/brief.md` 简报；`docs/decisions.md` 决定记录；`docs/architecture.md` 架构；`docs/api/openapi.yaml` 接口；`docs/handoff.md` 交接与待办
- `CLAUDE.md` 给 Claude 的项目约定
