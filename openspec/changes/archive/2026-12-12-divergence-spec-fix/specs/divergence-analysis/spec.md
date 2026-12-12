## MODIFIED Requirements

### Requirement: 就绪门第 5 判定 divergence

`buildReadiness`（`src/core/spec/validation/readiness.ts`）SHALL 保留第 5 判定 `divergence`，语义改为**影响承接**：

- **判定内容**：`proposal.md` 的 `## Impact` 下存在承接内容 —— `### Impact Analysis` 小节含非占位的符号级条目，或 `### 直接影响的文件` 含条目
- **输出**：`ReadinessCheck` 的 `id='divergence'`（保留，避免下游断链）、`label='影响承接'`、`status='pass'|'fail'|'skipped'`
- **MUST NOT** 读取或校验 `exploration.md` 的 `## 需求发散` 段
- **严格度**：新变更缺承接记 `error` 并使 `valid=false`；存量变更记 WARN 并 `status='skipped'`
- **skip_specs / legacyJson**：不影响本判定 —— proposal 缺失时按 `fail` 处理（fail-safe，与改造前一致）；声明 `skip_specs` 不使本判定降级为 `skipped`
- **MUST NOT** 改变 D1-D10 维度编号、90% 阈值或总分公式

#### Scenario: 新变更缺影响承接判 fail

- **WHEN** `created >= 2026-11-22` 的变更 proposal `## Impact` 下无任何承接内容
- **THEN** `divergence` 判定 SHALL 为 `fail`，`valid=false`，诊断指明缺失的承接位置

#### Scenario: 存量变更缺承接不阻断

- **WHEN** 存量变更 `## Impact` 下无承接内容
- **THEN** `divergence` 判定 SHALL 为 `skipped` 并记 WARN，`valid` 不受影响

#### Scenario: 判定 id 保持稳定

- **WHEN** 审阅 `validate --ready` 的 JSON 输出
- **THEN** `checks` SHALL 仍含 `structure` / `coverage` / `anchors` / `capabilities` / `divergence` 五项，`id` 字面量 MUST NOT 更名

#### Scenario: 新变更缺发散段判 fail

- **WHEN** 新变更的 proposal `## Impact` 下无任何承接内容
- **THEN** 第 5 判定 SHALL 为 `fail`，并以 `impact-handoff-missing` 诊断指明缺失位置

#### Scenario: 存量变更缺发散段不阻断

- **WHEN** 存量变更的 proposal `## Impact` 下无任何承接内容
- **THEN** 第 5 判定 SHALL 为 `skipped` 并记 `impact-handoff-missing-legacy` WARN，`valid` 不受影响

#### Scenario: 五维齐备判 pass

- **WHEN** proposal `## Impact` 下存在 `### Impact Analysis` 非占位条目或 `### 直接影响的文件` 条目
- **THEN** 第 5 判定 SHALL 为 `pass`

#### Scenario: skip_specs 声明不使判定降级

- **WHEN** 变更声明 `skip_specs: true` 且 `proposal.md` 缺失或 `## Impact` 下无承接内容
- **THEN** `divergence` 判定 SHALL 仍按 fail-safe 判 `fail`，MUST NOT 因 `skip_specs` 降级为 `skipped`
