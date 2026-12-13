# ADR-0007：proposal / design 的职责边界与 design 触发判据

## 状态

已接受（2026-12-13，变更 `improve-proposal-apply-pipeline`）

## 背景

`SPEC_DRIVEN_SCHEMA` 将 `design` 声明为**可选制品**（`tasks.requires = ['specs', 'design?']`，`src/core/spec/schema.ts:47-87`），语义是「仅跨切面、依赖、性能或迁移复杂度需要时创建」。

实际使用与声明脱节：

- 归档 85 个变更中 **82 个**产出 `design.md`（`openspec/changes/archive/*/design.md` 计数）。
- `proposal.md` 的 `## Why` 与 `design.md` 的 `## Context` 复述同一背景（样例 `2026-12-13-doctor-docs-drift`）。
- `proposal.md` 的 `### Impact Analysis` 与 `design.md` 的 `### 架构影响` 列同一批模块与影响。

同时，验证侧依赖 `design` 的两个锚点（`### 架构影响`）与 `proposal` 的 `### Impact Analysis`，因此**不能**简单取消 design——需要的是明确分工，而非删除文件。

## 决策

1. **保留四文件与 OpenSpec 互认**：`proposal → specs/design → tasks` 的依赖图与 `design?` 可选依赖语义**不变**。
2. **proposal 是唯一符号级影响面真源**：`## Impact` 下的 `### Impact Analysis`（符号 / 位置 / 直接上游影响 / 波及测试面 / 改动要求）为唯一一份，MUST NOT 在 design 重复。
3. **design 只承担架构视角**：`### 架构影响` 只写「受影响模块 / 模块职责 / 本变更影响 / 断裂风险」并引用 proposal 的影响结论；`## Context` MUST NOT 复述 proposal 的 `## Why`。
4. **design 触发判据收紧（确定性）**：仅当满足下列任一条件时产出 design——
   - 触及跨模块 / 跨层契约（接口签名、数据结构、外部依赖）；
   - 涉及数据迁移 / 库表结构变更；
   - 涉及性能敏感路径或并发；
   - 引入或更换依赖 / 框架 / 运行时。
   纯配置、纯文档、单模块内部改动**不产** design；判据不可得（信息不足）时按「需要 design」fail-safe 处理，且结论须在生成报告留痕。
5. **就绪门兼容不变**：`design` 缺失时 `### 架构影响` 锚点判定跳过（`readiness.ts` 既有 `hasDesignAnchor` 返回 true），不需要改判定逻辑。

## 后果

- 纯文档 / 配置变更的提案体积下降，且不再产出无信息量的 design。
- `proposal.md` 成为影响面的单一真源，验证侧 D2/D3 引用口径更清晰。
- 不做任何文件合并，OpenSpec 互认与 85 个存量变更的只读兼容性保持不变。
- 若未来出现「需要 design 但判据漏判」的情况，fail-safe 方向是多产 design（安全侧），而非少产。

## 备选与否决理由

| 备选 | 否决理由 |
| :--- | :--- |
| 合并 proposal + design 为单文件 | 破坏 OpenSpec 互认与 `design?` 依赖语义，需迁移 `### 架构影响` 锚点，85 个存量变更不兼容 |
| 仅收紧触发、不去重内容 | 消除文件数膨胀但不消除内容重复，收益有限 |
| 取消 design 制品 | 验证侧 `### 架构影响` 锚点失去承载，属能力收缩 |
