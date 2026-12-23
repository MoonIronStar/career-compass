# 架构（2026-12-22，v1 实现）

纯静态站 + 仓库内 JSON（技术栈 A）。TypeScript、React 18、Vite。无后端、无账号、无数据库。

```
data/sources.yaml ─pipeline/fetch─▶ var/cache + data/manifest.json（指纹）
缓存文件 ─pipeline/{osca,salaries}（按表头解析）─▶ data/source、data/salaries.json（漂移闸门）
data/authoring（人工映射） ─pipeline/roles─▶ data/roles、data/skills
data/* ─pipeline/build（assemble + validate/gates）─▶ apps/web/public/data.json ─vite─▶ 静态产物
```

- 差距计算在浏览器里做（`packages/shared/src/gap.ts`）。
- 路由用 `#/…`，任何静态托管都不需要改写规则。页面：`/` 问现岗位、`/from/:id` 能去哪、`/gap/:from/:to` 差距清单、`/salaries` 薪资浏览器、`/role/:id`、`/about`；旧链接 `/start`、`/skills/:from` 仍可用。
- 勾选与上次查看的岗位存在浏览器 `localStorage`（键 `cc.saved`），可清除、不上传；分享 `/gap` 链接时对方看到的是自己本机的勾选（没有则为默认预填）。
- 统计与问卷由 `config.json` 开关，默认关闭。
- 将来需要自己持有用户数据时，升级到 C（边缘函数 + 轻量存储）。

## 数据模型
岗位以 ANZSCO 2022 六位码为主键；薪资按该码取 ATO；逐职业任务经 ABS 官方对照表取 OSCA 2024（`data/mapping/anzsco-osca.yaml`）。
每条技能至少一条出处 `{kind, ref, url, quote, partial?, retrievedAt}`，构建与测试都核对 `quote` 能在对应条目原文中找到。
