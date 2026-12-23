# Career Compass

澳洲 IT 与数据类 24 个职业：选现岗位，看能往哪走、差几项技能与薪资变化；差距清单可打勾，进度存本机；另可单独浏览薪资（ATO 2023–24）。每条技能带官方原文出处。纯静态站，无后端、无账号。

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
下载缓存在 `var/cache`（不入库）；要强制重下，删掉该目录。按顺序执行，之后 `npm run check` 并看 `git diff`。

| 命令 | 来源 → 产物 |
|---|---|
| `npm run data:abs` | ABS ANZSCO 2022 网页 → `data/source/abs-anzsco.json` |
| `npm run data:osca` | ABS OSCA 2024 数据立方与官方对照表 → `data/source/osca.json`（并校验映射表） |
| `npm run data:salaries` | ATO Table 14、15（data.gov.au）→ `data/salaries.json` |
| `npm run data:roles` | 人工映射 `data/authoring/abs-skill-map.yaml` + 原文 → `data/roles`、`data/skills` |
| `npm run data:build` | 校验并打包 → `apps/web/public/data.json` |

换年度数据时，脚本里的下载地址与年份要改（`scripts/build-ato-salaries.ts`、`scripts/build-data.ts`）。OSCA 下一版 ABS 预告 2027 年 3 月发布。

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
- `apps/web` React 静态前台；`packages/shared` 数据 schema、差距计算、区间拟合
- `scripts` 数据流水线；`data` 来源原文、映射、岗位与薪资
- `tests` 数据校验与前台单元测试；`e2e` 端到端
- `docs` 简报、决定记录、架构、交接
- `CLAUDE.md` 给 Claude 的项目约定
