## Why

propose → verify → apply 管线存在三类**确定性缺陷**与两项**结构冗余**，它们不是风格问题，而是每一轮变更都在付的重复成本（证据来自本次探索 `exploration.md` 的 F1-F14）：

1. **配置载体失联（P0）**：`spec-apply` 的批调度读 `openspec/config.yaml` 的 `apply.concurrency` / `apply.mergeAdjacent`（`src/core/templates/workflows/spec-apply.ts:50,55`），但本工具**从不生成该文件**（`src/core/spec/new-change.ts:32-67` 只写 `.openspec.yaml`），权威配置在 `.iagent/config.yaml` 且没有 `apply` 段 —— 这两个配置项**永远取默认值**，用户无任何可配置面。
2. **结构化数据被丢弃（P0）**：`parseTasks` 已解析出 `specRefs` / `scenarioRefs` / `dependencies` / `files` / `outputs` / `group`（`src/core/spec/parser/task-parser.ts:24-160`），但 `instructions apply` 的 `taskList` 只回 `text` / `checked` / `indent`（`src/commands/spec.ts:96-103,1320-1345`）。批计划因此只能由 AI 从 `design.md` 文本推断、且只按 `group` 聚合（`spec-apply.ts:395`）—— 调度是**非确定性**的。
3. **配置项空转**：任务 `依赖:` 字段在 84 个归档 `tasks.md` 中仅 5 个使用；「不可测场景」逐条产出 `[测试]` 占位任务 26 处（`spec-propose.ts:289` 强制），近期变更 13~60 个任务，清单被形式化条目膨胀。
4. **内审职责重叠**：编排已声明「一次内联合并 D1-D10 + B1-B7、不派生两验证技能」（`workflow.ts:30,83,324`；`auto-workflow.ts:90`），却仍注入两个验证技能（`src/core/profiles.ts:59-70`）；`proposal-review` 自称「不重复 D1-DN 量化评分」（`proposal-review.ts:431`），其 Phase 8 却定义完整量化评分（`:210-233`）。90% 阈值以字面量散落 30 处，唯一源 `VERIFY_THRESHOLD` 形同虚设。
5. **制品内容重复**：design 声明为「仅跨切面需要」可选（`src/core/spec/schema.ts:47-87`），但归档 85 个变更中 82 个都产了 `design.md`；`proposal.md` 的 `## Why` 与 `design.md` 的 `## Context` 复述同一背景，`### Impact Analysis` 与 `### 架构影响` 列同一批模块。

**为什么是现在**：管线每轮都在付这些成本；P0 两条使「批调度可配置」「调度可确定性复算」两个已声明能力实际不可用，继续叠加功能只会放大偏差。

## What Changes

- **新增 `apply` 配置段**（`.iagent/config.yaml`）：`concurrency`（每批单元数，默认 3）/ `mergeAdjacent`（默认 true）/ `maxParallelSubagents`（默认 1 = 关闭派发）。`openspec/config.yaml` 的同名字段只读一次并 WARN，MUST NOT 双源。
- **`instructions apply` 增补结构化字段**：`taskList` 每一项增补 `id` / `kind` / `testLevel` / `priority` / `specRefs` / `scenarioRefs` / `dependencies` / `files` / `outputs` / `group` / `nodeRefs`（既有 `text` / `checked` / `indent` 保持不变）；**新增可选 `batchPlan`**（按 group 聚合、按 `依赖:` 与文件集合冲突推导批次与串行约束）。
- **批调度改为消费确定性 batchPlan**：模板不再从 design 文本推断依赖；batchPlan 缺失时回退按 group 串行（既有行为）。
- **条件多 agent**：仅当宿主声明 `delegate` **且** 本批单元数 ≥ 3 **且** 各单元目标文件集合两两不相交时，按单元派发子代理（Stage Envelope + 四列回执），主 agent 串行合并；任一条件不满足 / 派发失败 / 能力降级 → 立即回退内联。
- **变更级「不测清单」**：不可测场景不再逐条产出 `[测试]` 占位任务，改为 `tasks.md` 末尾一段「不测清单」（结论 + 依据 + 覆盖的 Scenario 列表）；`scenario-without-test` 口径接受该清单作为合法覆盖证据。
- **内审收敛**：确定性可判项全部由 `--ready` / `--conformance` 承担；`spec-verify-proposal` 只保留语义评分；`proposal-review` 删除 Phase 8 量化评分，改为只读消费前者的 `reportPath` 做增量深度复查。
- **阈值与清单插值单一源**：90% 阈值与 D1-D10 / B1-B7 清单正文经 `verify-checklist.ts` 插值，MUST NOT 在技能正文另写字面量。
- **design 触发收紧 + 职责去重**：仅跨模块契约 / 数据迁移 / 性能 / 依赖变化时产出 design；proposal 的 `### Impact Analysis` 为唯一符号级影响表，design 的 `### 架构影响` 只写模块职责 / 本变更影响 / 断裂风险并引用 proposal，`## Context` 不复述 Why。

破坏性变更：**无**。`instructions apply` 仅**增补**可选字段（既有字段语义不变）；`apply:` 段缺省取默认值；存量变更（含 85 个已归档）只读兼容，不产 design 的变更由就绪门对缺失 design 跳过「架构影响」判定。

## Capabilities

### New Capabilities

- `apply-scheduling`: 批调度配置契约（`.iagent/config.yaml` 的 `apply:` 段）、确定性 `batchPlan` 派生、条件多 agent 判定与 fail-safe 降级、并行安全边界。

### Modified Capabilities

- `spec-workflow-cli`: `instructions apply` 的 `taskList` 增补结构化字段，并新增可选 `batchPlan`。
- `spec-conformance`: 三层一致性判定接受变更级「不测清单」作为 Scenario 覆盖证据。
- `artifact-generation-protocol`: design 触发条件收紧与制品职责去重；tasks 生成变更级「不测清单」段。
- `spec-verify-proposal`: 收敛为纯语义评分层，确定性判定下沉 CLI。
- `spec-workflow-skills`: proposal-review 深度复查不重复量化评分；spec-propose 生成期 design 触发判定与不测清单；spec-apply 消费确定性 batchPlan 与条件派发。
- `verify-checklist-single-source`: 90% 阈值与维度编号 MUST 经插值渲染，禁止技能正文字面量。

## Impact

### Impact Analysis

| 符号 | 位置 | 直接上游影响 | 波及的测试面 | 改动要求 |
| :--- | :--- | :--- | :--- | :--- |
| `ApplyInstructionsResult.taskList` | `src/commands/spec.ts:114-119` | `spec-apply` Step 3/5.5 批计划 | `test/spec-instructions-apply.test.ts` | 增补结构化字段（可选，缺省不破坏既有断言） |
| `parseTaskList` | `src/commands/spec.ts:1320` | `getApplyInstructions` | 同上 | 改为复用 `parseTasks` 的完整 `ParsedTask` 字段投影 |
| `getApplyInstructions` / `ApplyInstructionsResult` | `src/commands/spec.ts:1245` | 全部 apply 调用方 | `test/spec-instructions-apply.test.ts`、`test/spec-workflow-contract.test.ts` | 新增 `batchPlan?: BatchPlan` 字段与派生函数 |
| `compileCheck` 配置解析（相邻） | `src/core/project-config.ts:115,225-249` | `spec-apply` Step 8 | `test/project-config.test.ts` | 新增 `apply:` 段解析、默认值、非法回退，与 `compileCheck` 同模式 |
| `APPLY_PHASE.requiredCapabilities` | `src/core/host-orchestration/workflows.ts` | `evaluatePhaseTransition`、宿主渲染 | `test/host-orchestration.test.ts` | 条件多 agent 需 `delegate`；缺失时仅允许 inline（不得 strict 阻断） |
| `getSpecApplyChangeSkillTemplate` 批调度段 | `src/core/templates/workflows/spec-apply.ts:27-152` | 生成技能正文与 `allowedTools` | `test/spec-workflow-contract.test.ts`、`test/allowed-tools.test.ts` | 改读 `.iagent` 的 `apply:` 段；消费 batchPlan；条件派发段 + `${SUBAGENT_DISPATCH}` |
| `getSpecVerifyProposalSkillTemplate` | `src/core/templates/workflows/spec-verify-proposal.ts` | 生成技能正文 | `test/verify-checklist-single-source.test.ts` | 删除与 CLI 重复的结构判定细则；阈值改插值 |
| `getProposalReviewSkillTemplate` Phase 8 | `src/core/templates/workflows/proposal-review.ts:210-233` | 生成技能正文 | 同上一行 | 删除量化评分段，改为消费 `reportPath` |
| `getSpecProposeSkillTemplate` Step 4c | `src/core/templates/workflows/spec-propose.ts:157-190` | 生成技能正文 | `test/spec-workflow-contract.test.ts` | design 触发判定 + 不测清单生成规则 |
| `DESIGN_TEMPLATE` / `PROPOSAL_TEMPLATE` / `TASKS_TEMPLATE` | `src/core/spec/templates/index.ts` | 全部 propose 生成 | `test/templates.test.ts`、`test/doc-anchors.test.ts` | design 去重；tasks 增不测清单段；锚点不变 |
| `buildConformance` | `src/core/spec/validation/conformance.ts:91` | `--ready` 覆盖判定、`conformance` 命令 | `test/spec-conformance.test.ts`、`test/spec-readiness-gate.test.ts` | 接受不测清单作为 Scenario 覆盖证据（新增可选入参） |
| `renderVerifyChecklist` / `VERIFY_THRESHOLD` | `src/core/templates/verify-checklist.ts:49-103` | 五个验证/编排技能 | `test/verify-checklist-single-source.test.ts` | 扩展守护：阈值不得以字面量出现在技能正文 |

### 直接影响的文件

- `src/commands/spec.ts`: `taskList` 结构化投影 + `batchPlan` 派生
- `src/core/project-config.ts`: 新增 `apply:` 段解析与默认值
- `src/core/project-config.ts`（默认模板）: 补 `apply:` 注释段
- `src/core/host-orchestration/workflows.ts`: `APPLY_PHASE` 能力声明与条件派发放行
- `src/core/templates/workflows/spec-apply.ts`: 配置读取、batchPlan 消费、条件派发、白名单
- `src/core/templates/workflows/spec-propose.ts`: design 触发判定、不测清单
- `src/core/templates/workflows/spec-verify-proposal.ts`: 收敛为语义评分层
- `src/core/templates/workflows/proposal-review.ts`: 删除 Phase 8 重复评分
- `src/core/templates/workflows/workflow.ts` / `auto-workflow.ts` / `debug.ts`: 阈值改插值
- `src/core/spec/templates/index.ts`: design / tasks 模板去重与新增段
- `src/core/spec/validation/conformance.ts`: 不测清单证据入参
- `src/core/templates/verify-checklist.ts`: 阈值渲染与守护口径
- `src/core/spec/schema.ts`: design 触发判据（若需结构化常量）
- `AGENTS.md`: 分级执行与配置载体表述同步

### 向后兼容

无破坏性变更。`instructions apply` 只增补可选字段；`apply:` 段缺省取默认值；`openspec/config.yaml` 旧字段只读一次 WARN；不产 design 的变更在就绪门跳过「架构影响」；存量变更为只读，MUST NOT 回写已归档目录。条件多 agent 默认关闭（`maxParallelSubagents=1`），既有内联行为完全不变。
