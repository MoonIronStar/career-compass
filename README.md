# Career Compass

澳洲 OSCA 全部 1,156 个职业：选现职业，比薪资（ATO 2023–24）、入行要求与官方任务；ICT 与数据类 21 个职业另给技能差距清单（可打勾，进度存本机，每条技能带官方原文）。纯静态站，无后端、无账号。

线上：https://moonironstar.github.io/career-compass/

手机截图：`docs/screenshots/`。界面规范：`docs/design.md`。当前状态与待办：`docs/handoff.md`。

## 运行
需要 Node 22。
```bash
npm ci
npm run dev        # 开发：http://localhost:5173
npm run build      # 产物在 apps/web/dist（可放任意静态托管、任意子路径）
npm run preview    # 预览产物：http://localhost:4173
```

## 测试
```bash
npm run check      # 类型检查 + 数据校验与构建 + 单元测试
npm run test:e2e   # Playwright：桌面 / 手机 / 320px，含无障碍扫描与手机截图
```
首次在新机器跑端到端需 `npx playwright install --with-deps chromium`（云端会话容器已预装，跳过）。

## 更新数据
来源、网址、年度、许可只写在 `data/sources.yaml`。下载缓存在 `var/cache`（不入库），指纹记在 `data/manifest.json`（入库）。

```bash
npm run data:update   # 下载 → OSCA → 薪资 → 岗位 → 闸门与打包；之后 npm run check 并看 git diff
```

| 命令 | 来源 → 产物 |
|---|---|
| `npm run data:fetch` | 登记的官方文件 → `var/cache`、`data/manifest.json` |
| `npm run data:osca` | OSCA 描述表与对照表 → `data/source/osca.json`（全部职业；给新职业分配页面 id） |
| `npm run data:salaries` | ATO Table 14、15 → `data/salaries.json`（全部职业码，不取用的带原因；超漂移阈值则不写入） |
| `npm run data:roles` | 人工整理的技能 `data/authoring/abs-skill-map.yaml` + 原文 → `data/roles`、`data/skills` |
| `npm run data:build` | 组装、过闸门（含体积预算）→ `apps/web/public/data/` |

- 技能打标（`npm run label`、工作流 `label-skills`，需模型密钥）见 `docs/runbook.md`；结果目前不上线。
- 平时不用手动跑：`data-watch` 每周检查来源，有新内容时开数据 PR 由所有者合并。出问题看 `docs/runbook.md`。
- 输出是确定的：来源没变就没有 diff。
- 官方站点拒绝自动下载时，人工下载后走同一检查：`npm run data:fetch -- --from ato-table15=路径`。
- 换 ATO 年度：改 `data/sources.yaml` 的 `atoYear` 与两个网址。漂移被拦时核对原表，确认无误后在 `data/curated/drift-waivers.yaml` 写理由。
- 表结构变了会指出缺哪一列；需要更新测试夹具时运行 `npx tsx pipeline/make-fixtures.ts`。
- `data/source/abs-anzsco.json` 是冻结快照（ANZSCO 已停止维护），改动会被指纹闸门拦住。

## 统计与问卷（默认关闭）
`apps/web/public/config.json`：`analyticsEndpoint`（接收匿名事件 `{sessionId,type,at}` 的 https 地址）、`surveyUrl`（问卷 https 链接）。留空则不发任何请求、不显示问卷链接。构建后也可直接改产物里的 `config.json`。

## 数据许可与署名
| 数据 | 许可 |
|---|---|
| ATO Taxation statistics 2023–24 | CC BY 2.5 AU |
| ABS OSCA 2024 v1.0 | CC BY 4.0 |
| ABS ANZSCO 2022 | CC BY 4.0 |

站内「出处与说明」页和页脚已带署名、加工说明与免责声明，改版时不要去掉。

## 目录
- `apps/web` React 静态前台；`packages/shared` 数据 schema、差距计算、分档规则、区间拟合
- `pipeline` 数据流水线（下载、解析、派生、闸门）；`data` 来源登记与指纹、原文、映射、岗位与薪资
- `tests` 数据校验与前台单元测试；`e2e` 端到端
- `docs` 简报、决定记录、架构、交接
- `CLAUDE.md` 给 Claude 的项目约定
