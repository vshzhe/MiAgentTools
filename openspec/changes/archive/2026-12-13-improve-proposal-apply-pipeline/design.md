## Context

propose → verify → apply 管线的现状证据（详见 `exploration.md` 的 F1-F14 与 `proposal.md` 的 Why）：

- 批调度配置读一个本工具不生成的 `openspec/config.yaml`（`src/core/templates/workflows/spec-apply.ts:50,55`；`src/core/spec/new-change.ts:32-67` 只写 `.openspec.yaml`），配置永远取默认值。
- `instructions apply` 的 `taskList` 只回 `text/checked/indent`（`src/commands/spec.ts:96-103,1320-1345`），丢弃 `parseTasks` 已解析的 `specRefs` / `scenarioRefs` / `dependencies` / `files` / `outputs` / `group`（`src/core/spec/parser/task-parser.ts:24-160`）。
- 双内审技能职责重叠：编排已声明单轮内联（`workflow.ts:30,83,324`；`auto-workflow.ts:90`），却仍注入两验证技能（`src/core/profiles.ts:59-70`）；`proposal-review` Phase 8 与「不重复评分」自相矛盾（`proposal-review.ts:431,210-233`）。
- 90% 阈值字面量散落 30 处，唯一源 `VERIFY_THRESHOLD` 形同虚设（`src/core/templates/verify-checklist.ts:49`）。
- 覆盖判定四实现重叠（`readiness.ts:159-185`、`conformance.ts:117-175`、`traceability.ts:127-173`、`artifact-validator.ts:26-45`）。
- design 声明可选，实际 82/85 全产（`src/core/spec/schema.ts:47-87`）。

### 架构影响

| 受影响模块 | 模块职责 | 本变更的影响 | 断裂风险 |
| :--- | :--- | :--- | :--- |
| `src/commands/spec.ts` | `instructions apply` 数据出口 | `taskList` 增补可选结构化字段；新增 `batchPlan` 派生 | 中：既有字段语义不变，仅增补；测试需覆盖缺省路径 |
| `src/core/project-config.ts` | `.iagent` 配置解析与默认值 | 新增 `apply:` 段解析（与 `compileCheck` 同模式） | 低：缺段取默认，非法值回退告警 |
| `src/core/spec/validation/conformance.ts` | 三层一致性判定 | 接受不测清单作为 Scenario 覆盖证据（可选入参） | 中：`scenario-without-test` 判定口径变更，须保证无清单时行为不变 |
| `src/core/host-orchestration/workflows.ts` | 阶段能力声明 | `APPLY_PHASE` 条件派发（`delegate` 缺失仅允许 inline，不得 strict 阻断） | 中：能力协商与 strict 语义需与既有 `evaluatePhaseTransition` 一致 |
| `src/core/templates/workflows/spec-apply.ts` | apply 技能正文与白名单 | 改读 `.iagent` 的 `apply:` 段；消费 batchPlan；条件派发段 + `${SUBAGENT_DISPATCH}` | 高：正文改动须过尺寸预算与 `allowed-tools` 守护 |
| `src/core/templates/workflows/spec-propose.ts` | propose 技能正文 | design 触发判定 + 不测清单规则 | 中：正文增长须受 24,000 字符预算约束 |
| `src/core/templates/workflows/spec-verify-proposal.ts` | 提案验证门技能 | 收敛为语义评分层 | 中：须删除与 CLI 重复细则，避免与「唯一真源」需求冲突 |
| `src/core/templates/workflows/proposal-review.ts` | 深度复查技能 | 删除 Phase 8 量化评分 | 低：正文缩减 |
| `src/core/spec/templates/index.ts` | 制品模板 | design 去重；tasks 增不测清单段 | 中：锚点文本必须保持与 `anchors.ts` 一致 |
| `src/core/templates/verify-checklist.ts` | 阈值与清单单一源 | 扩展为阈值插值 + 守护口径 | 低：常量不变，只增加渲染与守护方式 |

> 本变更**不**改 `SPEC_DRIVEN_SCHEMA` 的制品图（`proposal → specs/design → tasks` 与 `design?` 可选依赖保持），仅改生成期的触发判据与内容分工——避免破坏 OpenSpec 互认与 85 个存量变更。

## Goals / Non-Goals

**Goals**:
- 修复两条确定性缺陷（配置载体失联、结构化任务数据被丢弃）。
- 让批调度可确定性复算，消除「AI 从 design 文本推断依赖」这一非确定性来源。
- 收敛双内审职责与阈值单一源，消除人为重复。
- 收紧 design 触发，消除 proposal/design 内容重复。
- 为条件多 agent 建立明确、可降级的安全边界（默认关闭）。

**Non-Goals**:
- 不改 OpenSpec 制品图与 `design?` 可选依赖语义。
- 不合并 proposal / design 为单文件（破坏性，已否决）。
- 不删除任一内审技能的入口（保留双入口，仅收敛职责）。
- 不改 D1-D10 维度编号、90% 阈值数值或总分公式。
- 不改缓存 / 归档 / 提交语义。
- 不启用全量多 agent（4.5.0 已否决）。

## Decisions

### DD1: `apply:` 配置段落在 `.iagent/config.yaml`，与 `compileCheck` 同模式解析
- **选择**：新增 `apply.concurrency` / `apply.mergeAdjacent` / `apply.maxParallelSubagents`；复用 `project-config.ts` 的段解析、默认值与非法值回退；`openspec/config.yaml` 旧字段只读一次 WARN。
- **理由**：`.iagent/config.yaml` 已是唯一权威配置载体（`compileCheck` 先例）；`openspec/config.yaml` 本工具从不生成，不存在用户可配置面。
- **备选**：改为生成 `openspec/config.yaml` —— 新增第二份可执行配置源，违反配置载体单一性，否决。
- **证据**：`src/core/project-config.ts:395-410` 的 `compileCheck` 注释段即模式样板。

### DD2: `taskList` 增补结构化字段 + 可选 `batchPlan`
- **选择**：`TaskListItem` 增补 `id` / `kind` / `testLevel` / `priority` / `specRefs` / `scenarioRefs` / `dependencies` / `files` / `outputs` / `group` / `nodeRefs`；新增 `BatchPlan` 类型与派生函数；`batchPlan` 为可选字段，派生失败缺省。
- **理由**：`parseTasks` 已产出全部信息，丢弃属纯浪费；派生 `batchPlan` 是纯函数，可单测，符合「确定性内核」的既有风格（`buildConformance` / `buildReadiness`）。
- **备选**：在技能侧用 AI 解析 tasks.md —— 即现状，非确定性，否决。
- **证据**：`src/commands/spec.ts:1320-1345` 当前投影只保留三字段。

### DD3: 条件多 agent 的判定顺序与 fail-safe
- **选择**：`delegate` 能力 → 单元数 ≥ 3 → 文件两两不相交，三者同时满足才派发；任一失败立即内联；`maxParallelSubagents` 缺省 1 时完全关闭。
- **理由**：与既有「分级执行」原则一致（默认内联，条件升级）；文件不交叉是并行写安全的最强必要条件；缺省关闭避免改变既有行为。
- **备选**：全量多 agent（4.5.0 已否决，成本与冲突最高）。
- **证据**：`src/core/host-orchestration/workflows.ts` 的 `APPLY_PHASE.execution.allowed` 已为 `['inline','subagent']` 兼容窗。

### DD4: 不测清单为变更级汇总，替代逐条占位任务
- **选择**：`tasks.md` 末尾固定「不测清单」段（`<capability> / <Requirement> / <Scenario> — 依据`）；`buildConformance` 接受其作为覆盖证据（可选入参）；无清单时行为不变。
- **理由**：26 处占位任务的形式负担高、信息密度低；汇总清单保留「已评估」的可区分性，同时不降低可测 Scenario 的要求。
- **备选**：保留逐条占位（现状）；删除占位但无汇总（丢失「已评估」语义，否决）。
- **证据**：`src/core/spec/templates/index.ts` TASKS_TEMPLATE；`spec-propose.ts:289`。

### DD5: 双内审保留入口、收敛职责与阈值插值
- **选择**：确定性判定下沉 `--ready` / `--conformance`；verify-proposal 只做语义评分；proposal-review 删除 Phase 8，消费 `reportPath`；阈值与清单经 `verify-checklist.ts` 插值。
- **理由**：避免改 `DEPS` 与已安装工作流（零死引用），同时消除重复评分与阈值漂移。
- **备选**：合并为单技能 —— 需兼容窗与 alias，列为后续 breaking，本次不做。
- **证据**：`src/core/profiles.ts:59-70`；`proposal-review.ts:431,210-233`。

### DD6: design 触发收紧 + 职责去重（不改制品图）
- **选择**：`artifact-generation-protocol` 增加确定性触发判据（跨契约 / 数据迁移 / 性能并发 / 依赖变化）；proposal 的 `### Impact Analysis` 为唯一符号级影响表，design 的 `### 架构影响` 只写模块职责 / 影响 / 断裂风险并引用 proposal；不改 schema 的 `design?` 可选依赖。
- **理由**：消 82/85 全产 design 的事实漂移与内容重复，同时保持 OpenSpec 互认与就绪门对缺失 design 的既有跳过行为。
- **备选**：合并文件（破坏性，否决）；仅收紧触发不动内容（收益有限，否决）。
- **证据**：`src/core/spec/schema.ts:47-87`；`readiness.ts:234`（design 缺失跳过 `架构影响`）。

## Risks / Trade-offs

| 风险 | 缓解 |
| :--- | :--- |
| `conformance` 口径变更致存量变更误报 | 不测清单为可选结构，无清单时行为完全不变；由测试守护「无清单 = 旧行为」 |
| 条件派发引入子代理带回执不一致 | 四列回执 + 主 agent 串行合并；任一异常立即内联重做，MUST NOT 重试派发 |
| 技能正文增长超出 24,000 字符预算 | 新规则优先下沉 `references/`；改动后必须 `pnpm build && pnpm generate:skills` 并跑尺寸预算测试 |
| design 触发判据过严致必要设计缺失 | 判据不可得时按「需要 design」fail-safe；纯配置 / 文档变更已有就绪门跳过路径 |
| 删 proposal-review Phase 8 后深度复查失去量化锚点 | 明确改为消费 verify-proposal 的 `reportPath`；报告缺失时降级全量语义复查并 WARN |
| 阈值插值改动触及五个技能 | `verify-checklist-single-source.test.ts` 守护；`pnpm generate:skills` 后比对快照 |
| 存量归档变更被误判 | 本次为纯规格 + 模板 + CLI 增补，不改归档制品；`MUST NOT` 回写 archive |
