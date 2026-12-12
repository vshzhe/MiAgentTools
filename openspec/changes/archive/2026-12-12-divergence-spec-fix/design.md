## Context

### 架构影响

| 受影响模块 | 模块职责 | 本变更的影响 | 断裂风险 |
| :--- | :--- | :--- | :--- |
| `openspec/specs/divergence-analysis/spec.md` | 影响面推理镜头能力规格 | 修正 `skip_specs` 豁免口径描述 + 新增一条 Scenario | 无（纯文本修正） |
| `openspec/specs/spec-readiness-gate/spec.md` | 就绪门能力规格 | 同步同一条描述 | 无（纯文本修正） |
| `src/core/spec/validation/readiness.ts` | 就绪门判定实现 | 无改动 —— 实现已与修正后规格一致 | 无 |

### 关键设计选择

| 编号 | 选择 | 备选 | 理由 |
| :--- | :--- | :--- | :--- |
| DD1 | 只改规格，不改代码 | 改代码使 `skip_specs` 真豁免 | 基线 `ce0a1c7` 的 `checkDivergence` 在 proposal 缺失时同样判 fail，fail-safe 是既有设计意图；改成豁免会放松就绪门 |
| DD2 | 回写归档 delta 的方式改为新建修正变更 | 直接改 `openspec/changes/archive/...` 的 delta 再 sync | AGENTS.md 规定已归档变更只读，MUST NOT 为改规格回写归档；新建变更可在不破坏历史的前提下让修正进版本库 |
| DD3 | 新增 Scenario 固化行为 | 只改 bullet 描述 | 描述易被后续改写，Scenario 是可核对契约，且能进入 conformance 追溯 |

## Goals / Non-Goals

**Goals**:
- 规格文本与实现行为一致，消除「文档说 skipped、代码判 fail」的冲突
- 修正通过 `iagent spec sync` 正常合并进主规格并随变更入库

**Non-Goals**:
- 不改变任何判定行为、诊断码、`checks` 项数
- 不回写已归档变更目录

## Decisions

### DD1: 只修规格，不改实现

- **选择**: 保留实现现状（proposal 缺失 → `fail`），修正规格描述
- **理由**: 核对基线 `ce0a1c7` 的 `checkDivergence` —— 其读取 `explorationRaw`，proposal 缺失时同样落到 `fail` 分支。fail-safe 是既有意图；改为 `skipped` 会放松就绪门，与本项目「缺失即更严格」的一贯取向相反
- **备选**: 改实现使 `skip_specs` 豁免（会放松判定）

### DD2: 用新建修改变更承载，而非回写归档 delta

- **选择**: `iagent spec new divergence-spec-fix` 创建 delta，走 sync 合并
- **理由**: 归档目录按项目约定只读；直接改归档 delta 会连历史记录一起改，破坏可追溯性
- **备选**: 回写归档 delta（违反只读约定）

### DD3: 补 Scenario 固化该行为

- **选择**: 在 `divergence-analysis` 新增「skip_specs 声明不使判定降级」场景
- **理由**: 原描述只是一条 bullet，出现过一次语义漂移；固化为 Scenario 后可被 conformance 追溯，后续改动有测试锚点

## Risks / Trade-offs

| 风险 | 缓解 |
| :--- | :--- |
| 归档 delta 与新主规格文本不一致 | 归档目录按只读约定保留原样；主规格为当前有效契约，差异由本变更记录说明 |
| 后续有人按归档 delta 重跑 sync 会把旧文本写回 | 已知风险并已实测确认；本变更入库后，主规格文本为准，且新增 Scenario 可识别漂移 |
| 本变更本身无代码改动，可能被误认为空变更 | proposal 明确列出「无需改码」的理由与基线核对证据 |
