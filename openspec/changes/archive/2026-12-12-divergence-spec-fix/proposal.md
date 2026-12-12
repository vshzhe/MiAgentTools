## Why

审查 `skill-divergence-integrate`（提交 `4a1985a`）时发现：就绪门第 5 判定「影响承接」的规格描述与实际实现不符。

变更合并进主规格的原文为「**skip_specs / legacyJson**：维持既有豁免口径（proposal 或 specs 缺失时 `skipped`）」，但实现（`src/core/spec/validation/readiness.ts:362-387`）在 `proposal` 缺失时判 `fail`，`skipSpecs` / `legacyJson` 并不使其降级为 `skipped`。

核对基线 `ce0a1c7` 确认：改造前的 `checkDivergence` 读 `explorationRaw`，其「缺失」不等于 proposal 缺失，因此该描述在改造前就不成立；**实现行为与基线一致（fail-safe），错的是规格文本**。故本变更只修规格，不改代码。

## What Changes

- 修正 `divergence-analysis` 主规格「就绪门第 5 判定 divergence」中 `skip_specs / legacyJson` 的描述，明确其不影响本判定、proposal 缺失按 fail-safe 判 `fail`
- 新增 Scenario「skip_specs 声明不使判定降级」，把该行为固化为可核对契约
- 同步 `spec-readiness-gate` 主规格第 5 判定同一条描述

## Capabilities

### Modified Capabilities

- `divergence-analysis`: 就绪门第 5 判定中 `skip_specs` / `legacyJson` 的豁免口径描述
- `spec-readiness-gate`: 第 5 判定同一条描述

## Impact

### Impact Analysis

| 符号 | 位置 | 直接上游影响 | 波及的测试面 | 改动要求 |
| :--- | :--- | :--- | :--- | :--- |
| `checkDivergence` | `src/core/spec/validation/readiness.ts:362` | `buildReadiness` | `test/divergence-analysis.test.ts:200` | 无需改码：实现已与修正后的规格一致 |
| `findImpactHandoffGaps` | `src/core/spec/validation/divergence-check.ts:124` | `checkDivergence` | `test/divergence-analysis.test.ts` | 无需改码 |

### 直接影响的文件

- `openspec/specs/divergence-analysis/spec.md`: 修正 `skip_specs` 描述并新增一条 Scenario
- `openspec/specs/spec-readiness-gate/spec.md`: 同步同一条描述

### 向后兼容

无破坏性变更。仅规格文本修正，不改任何实现、CLI 输出或判定行为。

### 影响承接

| 影响类别 | 影响条目 | 承接需求 / 任务 |
| :--- | :--- | :--- |
| 直接影响 | 两份主规格的 `skip_specs` 描述行 | `divergence-analysis` 修正需求；任务 1.1、1.2 |
| 间接影响 | 已归档 delta `2026-12-10-skill-divergence-integrate` 保留旧文本（只读不回写） | 归档只读约定；任务 2.2 |
| 契约影响 | 无：判定 `id`、`checks` 项数、诊断码均不变 | 向后兼容段 |
| 同类场景 | `spec-readiness-gate` 主规格存在同一句错误描述 | 任务 1.2 |
| 非功能影响 | 无 | — |
