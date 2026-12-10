# ADR-0005: 技能蒸馏以维度而非侧别分域

- 状态：已接受（2026-12-10，变更 `skill-distill-coverage`）
- 相关：`openspec/changes/archive/2026-12-10-skill-distill-coverage/exploration.md` D1 / D2；`design.md` DD1 / DD2 / DD6

## Context

`iagent_project_init` 第 11 步技能蒸馏原以「前端 / 后端」两侧为文件粒度：每侧产出 `<side>-design.md`，复杂时再拆 `<side>-implement.md`。该形态有两个实证失效：

1. **纯 CLI / 库 / 工具类项目两侧都不成立**：本仓 dogfood 产物只有 `backend-design.md` / `backend-implement.md`，前端侧整侧缺失，且 doc 索引记录「数据库 / API 不适用」。
2. **侧别无法表达「覆盖哪些方面」**：领域模型、集成面、测试策略、构建发布、架构边界都不属于任何一侧，固定散文清单（前端 8 条 / 后端 6 条）也覆盖不到；同一蒸馏协议在 TypeScript CLI 项目产出 65 行、在 Next.js 全栈项目产出 197 行，覆盖度取决于「扫描时恰好想到什么」。

同时「全量覆盖」无法验收：蒸馏只产出人读报告，`skills-not-read` 仅存在于技能正文约定，`src/core/spec/validation/conformance.ts` 无任何 skills 实现 —— 没有任何确定性机制回答「该生成的维度是否都生成了」。

## Decision

技能以**维度**为分域单位（8 个：`domain` / `architecture` / `data-contracts` / `frontend` / `service` / `integration` / `testing` / `build-release`），产物为维度技能族；项目类型由确定性纯函数判定并驱动覆盖矩阵；覆盖清单落盘 `.iagent/skill-coverage.json` 供复核。

`scope`（frontend/backend/both）保留在 frontmatter 作为角色组归属与筛选字段，不再决定文件粒度；存量侧别技能保留、不改写，由覆盖复核归入 `legacy`。

## Consequences

**正面**

- 覆盖对象由「侧别」变为「方面」，CLI / 库 / 全栈都能得到贴合自身的维度集
- 「全量覆盖」成为可核对项（覆盖清单 + `iagent skills --json` 的 `coverage`）
- 与既有「确定性内核 + AI 消费」模式同构（`rule-selection.ts` / `readiness.ts`），可单测、可复现

**负面 / 成本**

- 维度数（最多 8）多于侧别数（最多 2），蒸馏耗时与 token 上升；靠「不适用维度不做后续步骤」+ 扫描基线复用 + 按维度筛选缓解
- 维度技能内容易流于空泛；靠 C1-C6 证据锚点 + 维度关注点逐条回答 + 反幻觉纪律约束
- 引入第二种文件粒度，存量项目会同时存在侧别技能与维度技能；靠 `legacy` 归类与逐份确认处理，不做自动迁移

## Alternatives considered

| 备选 | 否决理由 |
| :--- | :--- |
| 保留侧别，只扩充固定清单 | 清单继续膨胀，且仍然不可核对；维度错配问题不解决 |
| 纯维度、删除 `scope` | 破坏存量配置与 `--scope` / `skills-not-read` 消费语义，成本高于收益 |
| 由 AI 在蒸馏时语义判定项目类型 | 不可复现、不可核对，违反「证据驱动零猜测」 |
| 每个维度各建一个生成侧技能 | 技能模板与 `DEPS` 膨胀，跨切维度也难独立调用 |
