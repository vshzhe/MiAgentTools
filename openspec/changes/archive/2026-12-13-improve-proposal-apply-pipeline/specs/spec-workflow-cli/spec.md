## MODIFIED Requirements

### Requirement: Markdown task instructions and apply context
`iagent spec instructions tasks` SHALL 返回 `tasks.md` 模板、解析规则和任务标签约束；`instructions apply` SHALL 返回 Markdown 路径、解析后的 taskList 和进度摘要，不得要求 Agent 写 tasks.json。

`taskList` 的每一项 SHALL 在既有 `text` / `checked` / `indent` 三字段**保持不变**的基础上，增补以下**可选**结构化字段（来自 `src/core/spec/parser/task-parser.ts` 的 `ParsedTask`，MUST NOT 另立第二套解析器）：

- `id`：稳定任务编号（如 `1.1`）；
- `kind`：类型标签（`代码` / `测试` / `DB脚本` / `使用说明`，无标签时为 `null`）；
- `testLevel` / `priority`：`[测试]` 子标注（`单元`/`功能`、`P0`/`P1`/`P2`）；
- `specRefs` / `scenarioRefs`：规范形态追溯引用；
- `dependencies`：`依赖:` 字段解析出的任务编号；
- `files` / `outputs`：目标文件与产出路径；
- `group`：所属 `## N` 任务组标题；
- `nodeRefs`：流程图节点标注（`[N<id>]`）。

字段为**可选增强**：既有字段语义 MUST NOT 改变；缺失这些字段的消费方 MUST NOT 报错。

`instructions apply --json` SHALL 另行返回起草期状态语义（内部复用 `getChangeStatus` + `adjustStatusForSkipSpecs`，MUST NOT 另行实现一套状态判定）：

- `artifacts[]`：每个 artifact 的 `id` / `outputPath` / `status`（`done` / `ready` / `blocked` / `invalid` / `optional` / `skipped` / `conflict`）/ `requires` / `missingDeps?` / `diagnostics?`；
- `applyRequires[]` 与 `isPlanningComplete`；
- `planningHome` 与 `artifactPaths`（形状与 `status --json` 一致）；
- `batchPlan?`：确定性批调度计划（见能力 `apply-scheduling`），**可选**，派生失败时缺省。

两处命令返回的 `artifacts` / `applyRequires` / `skip_specs` 语义 MUST 一致；技能 MUST 能用 `instructions apply --json` 替代独立 `status --json` 作为起草期状态来源。

`instructions <artifact-id> --json` 的 `resolvedOutputPath` SHALL 指向**可直接写入的目标**：`specs` SHALL 为 `<changeRoot>/specs` 目录（MUST NOT 含 `**/*.md` 一类 glob 片段），其余制品 SHALL 为单文件绝对路径；该字段与 `status --json` 的 `artifactPaths.<id>.resolvedOutputPath` SHALL 语义一致，技能据此写入时 MUST NOT 再做 glob 展开或路径猜测。

#### Scenario: Task instructions use Markdown
- **WHEN** 用户请求 tasks instructions
- **THEN** outputPath SHALL 为 `tasks.md`，template SHALL 是 OpenSpec Markdown 模板
- **AND** instruction SHALL 要求直接维护 checkbox、依赖、Spec Ref 和验证信息

#### Scenario: Apply context uses Markdown
- **WHEN** Agent 获取 apply 上下文
- **THEN** contextFiles SHALL 指向 proposal.md、design.md、specs 目录和 tasks.md
- **AND** taskList SHALL 从 tasks.md 解析生成

#### Scenario: apply JSON 返回 artifacts 与 applyRequires

- **WHEN** 运行 `iagent spec instructions apply --change "<name>" --json`
- **THEN** 输出 SHALL 含 `artifacts`（数组，每项含 `id` / `status` / `requires`）、`applyRequires`、`planningHome` 与 `artifactPaths`
- **AND** `artifacts` 中每一项的 `status` SHALL 与同一变更的 `iagent spec status --json` 结果一致

#### Scenario: apply 与 status 的 skip_specs 语义一致

- **WHEN** 变更声明 `skip_specs: true` 且 `specs/` 下无文件
- **THEN** `instructions apply --json` 的 `artifacts` 中 `specs` 的 `status` SHALL 为 `skipped`
- **AND** 该结果 SHALL 与 `iagent spec status --json` 的 `artifacts[specs].status` 相同

#### Scenario: instructions 的 resolvedOutputPath 可直接写入

- **WHEN** 运行 `iagent spec instructions specs --change "<name>" --json`
- **THEN** `resolvedOutputPath` SHALL 为 `<changeRoot>/specs` 目录绝对路径，MUST NOT 含 `**/*.md` glob 片段
- **AND** 对 `proposal` / `design` / `tasks` 运行同一命令时，`resolvedOutputPath` SHALL 为对应单文件绝对路径
- **AND** 同一制品的 `status --json` 的 `artifactPaths.<id>.resolvedOutputPath` SHALL 与之语义一致

#### Scenario: taskList 回显结构化字段

- **WHEN** tasks.md 含 `- [ ] [测试][单元][P0] 1.2 <描述>` 且带 `Spec Ref` / `Scenario Ref` / `依赖:` / `文件:`
- **THEN** 对应 `taskList` 项 SHALL 含 `id="1.2"`、`kind="测试"`、`testLevel="单元"`、`priority="P0"`、非空 `specRefs` / `scenarioRefs` / `dependencies` / `files`
- **AND** 既有 `text` / `checked` / `indent` 字段 SHALL 保持原语义

#### Scenario: 结构化字段缺失不影响既有消费方

- **WHEN** 某任务无类型标签、无 Spec Ref
- **THEN** 对应字段 SHALL 缺省（`kind: null` / 空数组），MUST NOT 报错
- **AND** 仅消费 `text` / `checked` / `indent` 的既有调用方 SHALL 行为不变

#### Scenario: batchPlan 随 apply 上下文返回

- **WHEN** tasks.md 任务含可用的 `group` 与 `依赖:` 信息
- **THEN** `instructions apply --json` SHALL 含 `batchPlan`（单元 / 批次 / 串行约束）
- **AND** 派生失败时该字段 SHALL 缺省，MUST NOT 使命令失败
