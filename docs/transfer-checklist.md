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

## 实测记录（2026-12-22，Claude 会话挂 `MoonIronStar/career-compass`；未勾选任何项，勾选仍由所有者做）
- 改名提交已在 `main`：`git log main..origin/claude/busy-tesla-k0gbjn` 为空，`git diff main origin/claude/busy-tesla-k0gbjn --stat` 为空；该分支已是 `origin/main` 祖先（与 `main` 同为 `c99fcae`）。
- 本会话以新名启动成功，`git pull origin main` 正常；`gh api repos/MoonIronStar/career-compass` 正常，默认分支 `main`，权限 admin/push=true，`main` 无分支保护。
- 第二节第 3 条（Claude GitHub App 覆盖）：上面那条「以新名创建会话被拒」是较早的实测；本会话现已能以新名读写，现状似乎已变，是否更新该条由所有者决定（App 授权设置需组织 owner 在 GitHub 操作，Claude 无法代查）。
- 旧分支 `claude/busy-tesla-k0gbjn` 保留，待所有者确认后再删。
- 更新（所有者在 Org settings 给 Claude App 开了 Repository access 之后）：`git push origin HEAD:main` 成功（`c99fcae..b1fc51d`，无 force），推后 `git pull origin main` 正常、本地与 `origin/main` 一致。授权缺失时的报错为 403「Claude doesn't have GitHub access to MoonIronStar/career-compass」。第二节第 3 条、第四节是否勾选，仍由所有者决定。
