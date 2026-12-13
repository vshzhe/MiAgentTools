## MODIFIED Requirements

### Requirement: 实现一致性三层判定

系统 SHALL 提供实现一致性判定，覆盖三个层次：**规划层**（每个 Requirement 至少一个任务覆盖，每个 Scenario 至少一个任务与至少一个 `[测试]` 任务覆盖，或由变更级「不测清单」显式豁免）、**实现层**（每个已勾选的 `[代码]` 任务具备可核验的产出文件或 `文件:行` 证据）、**测试层**（每个可测 Scenario 至少一个 `[测试]` 任务，且其测试证据在测试门中被执行）。

判定 MUST 基于 tasks.md 的 `Spec Ref` / `Scenario Ref` 与复选框状态，MUST NOT 用任务描述的关键词语义猜测替代缺失的追溯引用。

**变更级不测清单（新增覆盖证据）**：`tasks.md` MAY 含一节「不测清单」，逐条列出**不可测** Scenario 的结论与依据（`<capability> / <Requirement> / <Scenario> — 依据`）。判定 SHALL 接受该清单条目作为对应 Scenario 的**合法覆盖证据**：

- 命中不测清单的 Scenario MUST NOT 报 `scenario-without-test`；
- 清单条目 MUST 能被确定性解析（按 `<capability> / <Requirement> / <Scenario>` 三段匹配），MUST NOT 依赖语义推断；
- 清单条目不存在的 Scenario 仍 MUST 有 `[测试]` 任务覆盖，否则照常报 `scenario-without-test`；
- 清单为**可选**结构：不存在时判定行为与引入前完全一致。

不测清单是**变更级汇总**，替代逐 Scenario 产出 `[测试]` 占位任务；该替代 MUST NOT 降低可测 Scenario 的测试要求，也 MUST NOT 使「未评估」与「评估后判定无需测试」不可区分。

#### Scenario: 任务已勾选但缺少产出证据

- **WHEN** 某 `[代码]` 任务标记为 `- [x]`，但在 `git diff`、`产出:` 字段与 handoff 包 `## 已产出` 中均找不到对应文件
- **THEN** 判定输出 `missing-implementation-evidence`，一致性结果为 `fail`，报告列出任务 id 与期望产出

#### Scenario: Scenario 缺少测试任务

- **WHEN** 某 `#### Scenario:` 有实现任务覆盖，但没有任何带该 `Scenario Ref` 的 `[测试]` 任务，且该 Scenario 不在不测清单中
- **THEN** 判定输出 `scenario-without-test`，一致性结果为 `fail`（严格模式）或 warning（默认模式）

#### Scenario: 三层全部覆盖

- **WHEN** 所有 Requirement / Scenario 均有任务与测试任务覆盖（或由不测清单豁免），且所有已勾选代码任务的产出证据可解析
- **THEN** 一致性结果为 `pass`，矩阵逐行记录 Requirement / Scenario / 覆盖任务 / 任务状态 / 证据位置

#### Scenario: 缺少追溯引用不猜测

- **WHEN** 某任务描述在语义上覆盖某 Requirement，但该任务没有 `Spec Ref`
- **THEN** 判定 MUST NOT 按语义判为覆盖，输出 `requirement-without-task`（或 `scenario-without-test`）并要求补追溯引用

#### Scenario: 大变更矩阵分批

- **WHEN** 变更任务数超过 50
- **THEN** 判定 SHALL 分批生成矩阵并完整落盘到证据文件，MUST NOT 因上下文限制截断或静默跳过条目

#### Scenario: 不测清单命中时不报缺测试

- **WHEN** 某 Scenario 无 `[测试]` 任务，但在 tasks.md 的「不测清单」中有 `<capability> / <Requirement> / <Scenario>` 条目与依据
- **THEN** 判定 MUST NOT 输出 `scenario-without-test`
- **AND** 矩阵该行 `status` SHALL 记为已覆盖并注明「不测清单豁免」

#### Scenario: 不测清单不豁免可测 Scenario

- **WHEN** 某 Scenario 既可测又未出现在不测清单中
- **THEN** 判定 SHALL 仍要求 `[测试]` 任务覆盖，缺失时报 `scenario-without-test`
- **AND** 不测清单 MUST NOT 被用作跳过测试的通用出口

#### Scenario: 无清单时行为不变

- **WHEN** tasks.md 不含「不测清单」段
- **THEN** 判定行为 SHALL 与引入本能力前完全一致
