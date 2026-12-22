# 首批岗位候选清单：IT 与数据类（草案，代拟）

范围：IT 与数据类（所有者 2026-12-22 选定）。

## 核实结果（已对官方来源）
- **ANZSCO 2022 码**：核对自 ABS `anzsco 2022 structure 062023.xlsx`（abs.gov.au）。
- **ATO 2023–24 职业表直接使用同一版 6 位码**（Table 15A 含 261316 Devops Engineer 等 2022 版新增码），所以岗位↔薪资是一对一映射，不需要近似映射。
- 薪资快照 `data/salaries.yaml` 由 `npm run data:salaries` 从 ATO Table 15A 生成（24 条，全部通过）。
- 口径提醒：ATO 数字是**全体个人（含兼职）的工薪收入中位数/平均**，不是全职等价年薪；页面须写明。

## 候选：以 ANZSCO 职业为岗位（24 个）
**数据**：Data Analyst 224114、Data Scientist 224115、Statistician 224116、Database Administrator 262111
**软件**：Software Engineer 261313、Developer Programmer 261312、Analyst Programmer 261311、Web Developer 261212、Software Tester 261314、DevOps Engineer 261316、Multimedia Specialist 261211
**基础设施**：Systems Administrator 262113、Computer Network and Systems Engineer 263111、Network Administrator 263112、Network Analyst 263113、ICT Support Engineer 263212、ICT Quality Assurance Engineer 263211
**安全**：Cyber Security Engineer 261315、Cyber Security Analyst 262116、Cyber Security Architect 262117
**业务与产品**：ICT Business Analyst 261111、Systems Analyst 261112、User Experience Designer 261113、ICT Project Manager 135112

## 与第一版草案的差别（需所有者知情）
ANZSCO 没有独立职业码的岗位：数据工程师、机器学习工程师、BI 分析师、云工程师、前端/后端/全栈/移动开发、产品经理、Scrum Master、技术文档工程师。它们**没有对应的 ATO 薪资**。
代拟处理：v1 只做有官方码的 24 个；上述岗位以后可作为「细分方向」挂在最近的 ANZSCO 职业下（如数据工程师→Developer Programmer / Database Administrator，需单独核实，且薪资标近似），不在 v1。

## 技能与出处（未完成，下一步）
公共职业技能源（如 Jobs and Skills Australia 的职业档案、SFIA 等）具体取哪个、能否按职业给出技能粒度，待核实后再录入 `data/skills`、`data/roles`；没有出处的技能不入库。

## 待所有者确认
- 是否接受「v1 只做有 ANZSCO 码的 24 个职业，数据工程师等细分岗后置」
