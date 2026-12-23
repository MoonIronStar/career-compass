# 架构（2026-12-22，v1 实现）

纯静态站 + 仓库内 JSON（技术栈 A）。TypeScript、React 18、Vite。无后端、无账号、无数据库。

```
data/sources.yaml ─pipeline/fetch─▶ var/cache + data/manifest.json（指纹）
缓存文件 ─pipeline/{osca,salaries}（按表头解析）─▶ data/source/osca.json、data/salaries.json（漂移闸门）
data/authoring（人工技能、中文名） ─pipeline/roles─▶ data/roles、data/skills
data/* ─pipeline/build（assemble + validate/gates）─▶ apps/web/public/data/{index.json, occ/<id>.<指纹>.json} ─vite─▶ 静态产物
```

- 首屏只取 `index.json`（gzip 预算 150 KB）；职业详情按需加载（单个 ≤20 KB），超预算构建失败。
- 差距计算在浏览器里做（`packages/shared/src/gap.ts`）；分档与薪资口径规则在 `classify.ts`，管线生成、闸门复算共用。
- 路由用 `#/…`。页面：`/`、`/browse[/次大类]`、`/from/:id`、`/gap/:from/:to`（任一方无技能时为对比页）、`/salaries`、`/role/:id`、`/about`；旧链接 `/start`、`/skills/:id` 与并掉的职业 id 会跳转。
- 勾选与上次查看的职业存在浏览器 `localStorage`（键 `cc.saved`），可清除、不上传。
- 统计与问卷由 `config.json` 开关，默认关闭。
- 自动化：`.github/workflows/` 的 `ci`（检查、部署、线上核验）、`data-watch`、`data-update`；逻辑在 `pipeline/`，见 `docs/runbook.md`。
- 技能打标：`pipeline/label.ts`（`label/` 下为缓存、评测、模型接口），数据在 `data/labeling/`，手动工作流 `label-skills`；与发布数据未连接。

## 数据模型
职业以 OSCA 2024 六位码为主键（页面 id 登记在 `data/curated/occupation-ids.json`，只追加）。ANZSCO 只是薪资的编码：经 ABS 官方对照表连接，每个来源单独保存，标明部分对应与合并口径。
每条技能至少一条出处 `{kind, ref, url, quote, partial?, retrievedAt}`，构建与测试都核对 `quote` 能在对应条目原文中找到。
