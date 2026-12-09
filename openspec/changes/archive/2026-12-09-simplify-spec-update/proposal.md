# 提案：简化 spec-update 为既有提案的增量修订通道

## Why

用户原始诉求（`exploration.md` §提示词基线，2026-12-09 经确认）：

> 1）当前 update 功能太重，需要简化整体体量和 SKILL 内容，让 SKILL 更轻同时能满足对已有功能更新处理
> 2）update 应该是对原有提案的读取和实现优化，理解已有提案及功能实现，不用整体复制已有提案再处理，可以简化 update 实现提案文档流程，最后完成回写，不在生成新的提案

现状缺口（探索阶段 `exploration.md` §Codebase Findings / §决策 D1–D11，证据 `文件:行`）：

1. **正文体量与运行时都偏重**：`iagent-spec-update` 现有 11 个 Step（Step 0–9 + 破坏性改动确认门），主 SKILL.md 150 行；委派四项技能（`spec-apply` / `spec-verify` / `test` / `debug`，`src/core/profiles.ts:70`），随装注入 4 项依赖（连带 `test`）。用户测试后常见的「提案方向对、实现有偏差」场景要跑完整 apply 管线（handoff 包 / 批调度 / 分支隔离 / 编译门 / 测试门），成本远超问题本身。
2. **提案处理是「整体搬运」而非「读懂再改」**：已归档变更必须先 `cpSync` 整体复制为 `update-<原名>-<YYYYMMDD>`（`src/core/templates/workflows/spec-update.ts:99-105`）再修订；修订本身按「四制品全量改写」口径书写（同文件 `:126-131`）。这与「读取既有提案 → 最小改动 → 回写」的目标形态相反。
3. **验证面重复**：`capability-comparison.md`（修复前后能力对比，`spec-update.ts:14-64` 模板 + `:144-149` 步骤）与 `iagent_spec_verify` 三维度口径长期并行，对同一份修复产出两份结论；而 `iagent_debug` 的 Phase 6「同步提案」（`src/core/templates/workflows/debug.ts:452`）早已是「最小回写既有制品」的轻量口径，两技能口径分裂。

## What Changes

把 `iagent_spec_update` 从「四环节 + 复活复制 + 全量改写 + 能力对比」的重型闭环，改造为**既有提案的增量修订通道**：

1. **执行形态改为完全内联**（D1）：移除 `spec-apply` / `spec-verify` / `test` / `debug` 四项委派；`DEPS['spec-update']`（`src/core/profiles.ts:70`）删除，`CONDITIONAL_DELEGATIONS['spec-update']`（`src/core/host-orchestration/render.ts:170`）删除。实现修复、编译检查、受影响测试均由 update 内联完成。
2. **提案处理改为读取 + 最小回写**（D2 / D3）：以既有 `proposal.md` / `specs/**` / `design.md` / `tasks.md` 为**读取基线**，只改写**受影响章节**；不再整体重写四份制品。
3. **删除归档复活复制**（D5）：目标变更位于 `openspec/changes/archive/` 时**阻断并提示新建变更提案**；移除 `cpSync` 与 `update-<原名>-<YYYYMMDD>` 命名。归档目录保持只读。
4. **删除能力对比制品**（D4）：移除 `capability-comparison.md` 及其模板；修复前后证据由 `revision.md` 追加条目的「回归证据」行承载。`revision.md` 保留（追加写入，含根因 / 修订点 / 影响制品 / 回归证据 / 来源）。
5. **验证口径改为编译 + 受影响测试**（D6）：修复后跑项目编译命令（与 `spec-apply` 同一探测口径）+ 受影响测试，结论写入 `revision.md`；不产出独立验证报告文件。
6. **回归测试补齐**（D7）：修复涉及行为变更时 MUST 补回归测试（tasks.md `[测试]` 任务 + 代码）；纯文档 / 注释类改动免补并在 `revision.md` 说明理由。
7. **保留分支隔离**（D8）：内联实现前自查分支准入（`iagent/update-<change>`，脏工作区三出口），验证 PASS 后自动合并；复用 `src/core/templates/branch-isolation.ts` 的现有渲染器，不新写正文。
8. **失败处置**（D9）：编译 / 测试失败 → 代码改动**不回滚**（保留供裁决），制品按写前快照回滚，暂停报告；MUST NOT 自动 `git checkout` / `reset --hard`。
9. **根因无结论出口**（D10）：暂停并给三出口（补充证据 / 改用 `iagent-debug` / 返回），不委派 debug、不改任何制品。
10. **门不变**（D11）：保留 `⛔ 破坏性改动确认门`（`destructive-change`，不可豁免），触发点为回写清单呈现后。

**BREAKING**：

- 移除「已归档变更复活复制为 `update-<原名>-<YYYYMMDD>`」这一已发布行为（改为阻断）。
- 移除 `capability-comparison.md` 制品与其模板。
- `spec-update` 的随装依赖从 4 项降为 0 项（不再自动注入 `spec-apply` / `spec-verify` / `test` / `debug`）。

技能名 `iagent_spec_update`、宿主技能 ID `iagent-spec-update`、canonical workflowId `/iagent:spec-update` 与 `DEFAULT_WORKFLOWS` 归属**均不变**。

## Capabilities

### New Capabilities

无。

### Modified Capabilities

- `spec-update`: 能力语义从「四环节修复闭环（含复活复制 + 能力对比）」改为「既有提案的增量修订通道（读取 → 偏差定位 → 门 → 最小回写 → 内联修复与验证 → 修订记录）」。受影响 Requirement：前置校验（新增归档阻断分支）、已归档变更的复活复制（**整条 REMOVED**）、双轨根因定位（改为内联证据优先 + 三出口）、破坏性改动确认门（保留，触发点不变）、原地改写与修订记录追加（改为章节级回写，revision.md 字段扩充）、改写失败回滚（拆分为制品回滚 + 代码不回滚）、再实现优化与能力测试对比（改为内联修复 + 编译与受影响测试，**capability-comparison 移除**）、四环节编排形态与结构化回执（改为六步内联）、新增变更级制品的归档边界（仅 `revision.md`）、依赖注入与随装补全（**四项依赖清空**）；并新增「读取既有提案与实现作为修订基线」「偏差定位与三出口」「内联修复、验证与回归测试补齐」「分支隔离与验证后自动合并」「六步内联编排与结构化回执」「零依赖与零委派面」六条需求。


## Impact

### Impact Analysis

| 符号 | 位置 | 直接上游影响 | 波及的测试面 | 改动要求 |
| :--- | :--- | :--- | :--- | :--- |
| `getSpecUpdateSkillTemplate` | `src/core/templates/workflows/spec-update.ts:69` | `registry.ts` 的 `WORKFLOW_PAIRS`；`skills/` 快照；`.claude/` dogfood 产物 | `test/spec-update-skill.test.ts`（全量重写断言） | 正文重写为六步内联；`allowedTools` 去掉四项 `Skill(...)`；`references` 去掉 `branch-isolation.md` 之外的三套模板正文 |
| `UPDATE_PROTOCOL_FULL` | `src/core/templates/workflows/spec-update.ts:14` | `references/update-protocol.md` | 同上 | 只保留「回写清单」与「revision.md 条目」两套模板；删除 `capability-comparison.md` 模板 |
| `DEPS['spec-update']` | `src/core/profiles.ts:70` | `resolveWorkflows` 的随装补全；`iagent init` / `update` 的注入提示 | `test/spec-update-skill.test.ts:225`、`test/profiles.test.ts` | 删除该条目（4 → 0） |
| `CONDITIONAL_DELEGATIONS['spec-update']` | `src/core/host-orchestration/render.ts:170` | `deriveOrchestrationDelegations`；Pi 的 `allowed_subagents` | `test/spec-update-skill.test.ts:232`、`test/host-orchestration.test.ts:771`、`test/allowed-tools.test.ts:331` | 删除该条目；三个测试的期望集合移除 `spec-update` |
| `GATE_WHITELIST`（只读） | `src/core/host-orchestration/protocol.ts:98` | — | `test/spec-update-skill.test.ts:113` | **零改动**（门类别仍为 5 类） |
| `SPEC_DRIVEN_SCHEMA`（只读） | `src/core/spec/schema.ts:47` | — | `test/spec-update-skill.test.ts:169` | **零改动**（`revision.md` 仍不登记） |
| `getDebugSkillTemplate` 的 description | `src/core/templates/workflows/debug.ts:231` | 技能路由排歧 | `test/spec-update-skill.test.ts:68` | 排歧句**保持不变**（边界仍成立：update 是提案修订，debug 是孤立缺陷） |

### 直接影响的文件

- `src/core/templates/workflows/spec-update.ts`：技能正文重写（目标 ≤80 行 SKILL 主文件）、`UPDATE_PROTOCOL_FULL` 精简、`allowedTools` 去掉委派条目。
- `src/core/profiles.ts`：删除 `DEPS['spec-update']` 条目与相邻注释。
- `src/core/host-orchestration/render.ts`：删除 `CONDITIONAL_DELEGATIONS['spec-update']` 条目与相邻注释。
- `src/core/templates/prompt-gate.ts`：首注释中「被内联进 5 个技能正文」的技能名单核对（若 update 仍用 `GATE_PROTOCOL_PREAMBLE` 则无需改动）。
- `test/spec-update-skill.test.ts`：按新契约重写（步骤段序、门、回写粒度、失败处置、无委派面）。
- `test/branch-isolated-workflow.test.ts`：update 侧断言沿用 `renderAutoMergeSection` 文案（若步骤标签变化则同步）。
- `test/allowed-tools.test.ts` / `test/host-orchestration.test.ts`：委派技能集合移除 `spec-update`（8 → 7）。
- `test/skill-size-budget.test.ts`：新增 update 主文件行数收紧断言（可选，建议 ≤80）。
- `openspec/specs/spec-update/spec.md`：8 条 Requirement 重写（1 条 REMOVED，其余 MODIFIED）。
- `openspec/specs/spec-update/explorations.md`：追加变更历史行。
- `openspec/specs/branch-isolated-workflow/spec.md`：update 侧措辞随步骤编号调整（语义不变）。
- `README.md:191-221`：spec-update 章节改写（去掉能力对比与复活复制）；注意 `test/doc-anchors.test.ts` 锚点校验。
- `docs/skills-manual.md:35,115`：技能表行改写。
- `docs/getting-started.md:115`：说明行改写。
- `package.json` / `CHANGELOG.md` / `README.md` 版本示例：major 递增至 5.0.0。

### 向后兼容

**BREAKING**（major）：

- 已归档变更不再支持「复活复制为 `update-<原名>-<YYYYMMDD>`」，改为阻断并提示新建变更提案。用户若有此用法需改走 `/iagent:spec-propose`（或手工移回活动区）。
- `capability-comparison.md` 不再生成。既有变更目录中已存在的该文件**不会被删除**，归档时随目录整体移动。
- `spec-update` 不再随装注入 `spec-apply` / `spec-verify` / `test` / `debug`。用户的 `workflows` 配置若只靠注入获得这些技能，安装集将缩小 —— `iagent init` / `update` 的注入提示会相应变化。

**非破坏**：技能 id / 指令 id / 门类别 / `DEFAULT_WORKFLOWS` 归属 / `revision.md` 载体 / 分支隔离语义 均不变。

### 需求发散承接

| 能力 / 影响类别 | 影响条目 | 承接需求 / 任务 |
| :--- | :--- | :--- |
| 直接影响 | 技能正文与 references 重写；`DEPS` / `CONDITIONAL_DELEGATIONS` 条目删除；`allowedTools` 去委派 | `spec-update / 技能注册与形态`、`spec-update / 依赖注入与随装补全`；任务 1.x / 2.x |
| 间接影响 | 4 个回归锁测试；3 处用户文档；`branch-isolated-workflow` 措辞 | 任务 4.x（测试）/ 5.x（文档 / 规格） |
| 契约影响 | 移除归档复活复制与能力对比（BREAKING）；技能 id 不变 | `spec-update / 已归档变更的阻断`（REMOVED 复活复制）；任务 3.x |
| 同类场景 | 与 `iagent_debug` Phase 6「同步提案」的最小回写口径对齐，不另立第二套 | `spec-update / 双轨根因定位与降级委派` → 改为「证据优先定位与三出口」；任务 1.3 |
| 非功能影响 | SKILL 主文件 ≤80 行；随装依赖 4 → 0；会话权限 `Skill(...)` 条目归零 | 任务 1.1 / 2.1；`test/skill-size-budget.test.ts` 收紧断言（任务 4.3） |
