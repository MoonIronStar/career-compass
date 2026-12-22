# 仓库转移清单：SMG562 → MoonIronStar

状态：转移已由所有者完成（2026-12-22）。本文件记录核对项，勾选只由所有者/核对人做。

## 现状（已核实）
- 仓库极小：无 CI、无 `.github/`、无代码、无密钥；转移风险低。
- 旧名 `SMG562/career-compass` 仍可访问（GitHub 重定向）。

## 一、不可逆/易踩的坑（先看）
- 不要在 `SMG562` 下新建同名仓库：会使重定向失效，旧链接和旧克隆会指向错误仓库。
- 不要把旧名当长期地址，所有文档、书签、会话来源改用新名。

## 二、所有者在 GitHub 上核对（本会话无新名权限，无法代查）
- [ ] 新仓库默认分支仍为 `main`
- [ ] 本人在组织内对该仓库有 Admin/Write 权限；成员/团队权限符合预期
- [ ] 组织已安装 Claude GitHub App 并授权本仓库（否则新会话读写被拒）——**2026-12-22 实测：以新名创建会话被拒，App 尚未覆盖本仓库**；需组织 owner 在 GitHub → Org settings → GitHub Apps → Claude → Repository access 添加
- [ ] 旧仓库的 webhook / Deploy key / Secrets：本仓库原本没有，确认新仓库也没有多余项
- [ ] 如有分支保护：确认允许直接推 `main`（与 CLAUDE.md 约定一致），否则先商量再改约定

## 三、代码侧（已做/待做）
- [x] `CLAUDE.md`、`docs/handoff.md`、`docs/decisions.md` 改用新名
- [ ] 把上述提交并入 `main`（需所有者点头：当前在 `claude/busy-tesla-k0gbjn`）
- [ ] 新会话以 `MoonIronStar/career-compass` 为来源启动（旧会话因同名目录冲突无法再挂新名）
- [ ] 本机旧克隆执行：`git remote set-url origin https://github.com/MoonIronStar/career-compass.git`

## 四、验收
- [ ] 新会话能 `git pull` 与 `git push` 新名
- [ ] 一次小提交推到 `main` 成功后，旧会话、旧分支 `claude/busy-tesla-k0gbjn` 可删
