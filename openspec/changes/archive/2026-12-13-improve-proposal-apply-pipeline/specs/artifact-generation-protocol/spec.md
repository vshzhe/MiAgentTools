## MODIFIED Requirements

### Requirement: Shared Markdown artifact generation protocol

项目 SHALL 在 `.iagent/rules/spec.md`（目标项目侧投影）与源仓协议文件提供供 `iagent_spec_propose`、`iagent_workflow` 和 `iagent_auto_workflow` 共用的 Markdown-first 生成协议。协议 SHALL 按 proposal → specs/design → tasks 的依赖顺序创建 Markdown 文件，写入后运行确定性校验，并在每个 artifact 后重新读取最新文件。协议 MUST 明确 context/rules 是 AI 约束，不得复制进制品。

**design 触发判定（新增）**：协议 SHALL 在起草 `design.md` 前执行确定性**触发判定**，仅当变更满足下列任一条件时产出 design：

- 触及跨模块 / 跨层契约（接口签名、数据结构、外部依赖）；
- 涉及数据迁移 / 库表结构变更；
- 涉及性能敏感路径或并发；
- 引入或更换依赖 / 框架 / 运行时。

纯配置、纯文档、单模块内部改动 SHALL NOT 强制产出 `design.md`；判定不可得（信息不足）时 SHALL 按「需要 design」fail-safe 处理。判定结论 SHALL 在生成报告留痕（产 / 不产 design 与依据）。

**制品职责去重（新增）**：proposal 的 `### Impact Analysis` SHALL 为**唯一**符号级影响表；`design.md` 的 `### 架构影响` MUST 只写模块职责 / 本变更影响 / 断裂风险，并**引用** proposal 的影响结论，MUST NOT 重复 `## Why` 背景与符号级影响表。`design.md` 的 `## Context` MUST NOT 复述 proposal 的 `## Why`。

**不测清单（新增）**：生成 `tasks.md` 时，不可测 Scenario SHALL 汇总到变更级「不测清单」段（逐条：`<capability> / <Requirement> / <Scenario> — 依据`），MUST NOT 逐个 Scenario 产出 `[测试]` 占位任务。可测 Scenario 仍 MUST 产出 `[测试]` 任务。

**锚点产出**：协议 SHALL 要求生成的制品包含验证侧消费的全部锚点（`### Impact Analysis` / `## Context` 下 `### 架构影响` / `### Caller Updates` / 任务 `[N<id>]` 标注），锚点定义 MUST 来自单一源（见 `spec-verify-anchors` 能力）。design 未产出时，`### 架构影响` 锚点判定 SHALL 按「可选制品缺失」跳过（既有 `readiness` 行为）。

**终检顺序（MUST NOT 重排）**：`validate --partial`（逐制品）→ `validate --ready`（就绪门）→ strict `validate` → handoff 包产出。

**真源与投影的关系**：协议要点经 `iagent init` 蒸馏进目标项目的 `.iagent/rules/spec.md`。生成模板在**目标项目**运行时的协议引用 SHALL 指向项目侧 `.iagent/rules/spec.md`，MUST NOT 假设目标项目存在 `openspec/rules/` 目录；项目侧文件缺失时 SHALL 降级为内联协议要点并记 WARN，MUST NOT 阻断制品生成。

#### Scenario: Generate artifacts in dependency order

- **WHEN** workflow 或 spec-propose 进入制品生成阶段
- **THEN** SHALL 创建 `proposal.md`，再创建对应 specs/design Markdown，最后创建 `tasks.md`
- **AND** 每个文件写入后 SHALL 运行结构校验并重新读取文件

#### Scenario: 制品包含验证锚点

- **WHEN** 生成 `proposal.md` / `design.md` / `tasks.md`
- **THEN** 三者 SHALL 分别包含 `### Impact Analysis` / `### 架构影响` / `### Caller Updates` 与任务 `[N<id>]` 标注
- **AND** 锚点文本 SHALL 与 `anchors.ts` 常量一致

#### Scenario: 终检按固定顺序执行

- **WHEN** 全部 `applyRequires` 制品定稿
- **THEN** 执行顺序 SHALL 为 partial 校验 → 就绪门 → strict 终检 → handoff 包
- **AND** 就绪门 FAIL 时 MUST NOT 产出 handoff 包，MUST NOT 向后阶段传递 applyReady

#### Scenario: Generation protocol is shared

- **WHEN** workflow、auto-workflow 和 spec-propose 生成制品
- **THEN** 三条路径 SHALL 引用同一份协议
- **AND** MUST NOT 分别维护冲突的生成步骤或 JSON 真源规则

#### Scenario: 目标项目缺项目侧协议文件时降级

- **WHEN** 目标项目无 `.iagent/rules/spec.md`
- **THEN** 生成路径 SHALL 使用内联协议要点并记 WARN，制品生成 MUST NOT 被阻断

#### Scenario: Validation failure is actionable

- **WHEN** Markdown artifact 校验失败
- **THEN** 协议 SHALL 要求根据文件路径、行号和错误内容修复源 Markdown 后重试
- **AND** MUST NOT 自动生成另一份 JSON 或静默跳过错误

#### Scenario: 纯文档变更不产 design

- **WHEN** 变更仅修改文档或配置，未触及契约 / 迁移 / 性能 / 依赖
- **THEN** 协议 SHALL NOT 强制产出 `design.md`
- **AND** 生成报告 SHALL 标注「未产 design：<依据>」

#### Scenario: 跨契约变更产 design 且职责去重

- **WHEN** 变更触及跨模块接口签名变更
- **THEN** 协议 SHALL 产出 `design.md`
- **AND** `### 架构影响` SHALL 只写模块职责 / 影响 / 断裂风险并引用 proposal 影响表，MUST NOT 复制 `## Why` 与符号级影响表

#### Scenario: 不可测场景汇总为不测清单

- **WHEN** 某 Scenario 判定不可测
- **THEN** 协议 SHALL 在 tasks.md 末尾「不测清单」段记录该 Scenario 与依据
- **AND** MUST NOT 为该 Scenario 单独产出 `[测试]` 占位任务
