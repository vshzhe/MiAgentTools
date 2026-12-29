## Why

上一轮优化（`improve-explore-analysis`）后，复查仍发现四处可继续改进的缺口：

- **grill 口径冲突**：`explore-analysis` 的 1.3.2 仍写「一次一个：一次只问一个问题，等回答」（`spec-explore.ts:767`），与 1.3.4 两批批量确认（`:805` / `:825`）冲突。
- **1.5.5 自检覆盖不足**：现有自检只检查 Decisions `D<n>`、关键结论 `文件:行` 与术语同步（`src/core/templates/explore-analysis.ts:295`）；未检查 `## 硬约束` 的 `source: D<n>` 来源有效性、`## Pending` / `Unresolved Decisions` 未决项是否在门中呈现、功能流程图节点与 `## 功能实现细节` 的证据一致性。
- **1.4 遗留规则**：`DEEP_ANALYSIS_FULL` 仍含「（NEW）」标记与伪代码 `Algorithm: generateFollowUpQuestions(analysisResults)`（`spec-explore.ts:929-974`），且未明文并入 grill 批量轮次。
- **深度分级下游未消费**：`depthTier` / `## Analysis > ### Exploration Depth` 仅写入探索产物与回执；`spec-propose` 未读取，分级结论没有实际影响提案范围。

## What Changes

- **D1**：修正 `GRILL_PLAYBOOK_FULL` 1.3.2，将「一次一个」改为与两批批量确认一致的「同批逐条列出、逐项可裁决、整批一次确认」。
- **D2**：增强 `renderExploreSelfCheckRules()` 与 1.5.5 前置呈现：新增硬约束来源匹配、Pending/Unresolved Decisions 逐条呈现、流程图节点证据与功能实现细节覆盖一致性核对；缺项并入既有流程最终确认门（补写 / 显式声明无），`无硬约束` 为合法终态。
- **D3**：清理 `DEEP_ANALYSIS_FULL`：移除 `（NEW）` 与 `Algorithm: generateFollowUpQuestions(analysisResults)` 伪代码，改写为可执行的「分析驱动跟进问题」清单，并明文并入当前 grill 批量轮次、不新增确认停顿。
- **D4**：在 `spec-propose.ts` Step 0.7 增加最小只读指针：读取 `exploration.md` 的 `## Analysis > ### Exploration Depth` 的 `tier` 作为提案规模与验证强度参考；缺失 WARN 按 `standard` 处理；MUST NOT 改写该段或新增确认门。
- 增补测试与规格，刷新 `skills/` 快照；`spec-propose` 主文件文本增长按规格依据更新冻结基线。

## Capabilities

### New Capabilities

无新增独立能力。

### Modified Capabilities

- `spec-workflow-skills`: 探索 grill 追问批量口径一致、1.5.5 自检增强、1.4 跟进规则清理、`spec-propose` 消费 `Exploration Depth`。

## Impact

### Impact Analysis

| 符号 | 位置 | 直接上游影响 | 波及的测试面 | 改动要求 |
| :--- | :--- | :--- | :--- | :--- |
| `GRILL_PLAYBOOK_FULL` | `src/core/templates/workflows/spec-explore.ts:729` | 生成 `references/grill-playbook.md`；1.3.2 / 1.3.4 消费 | `test/grill-paper-trail.test.ts`、`test/template-consistency.test.ts` | 1.3.2 改为批量口径一致，保留 ≤2 批规则 |
| `renderExploreSelfCheckRules` | `src/core/templates/explore-analysis.ts:295` | 插入 `EXPLORATION_PROTOCOL_FULL` 1.5.5 前置 | `test/explore-analysis.test.ts`、`test/grill-paper-trail.test.ts` | 新增硬约束来源 / Pending / 流程图-实现细节一致性自检 |
| `DEEP_ANALYSIS_FULL` | `src/core/templates/workflows/spec-explore.ts:929` | 生成 `references/deep-analysis.md` | `test/explore-analysis.test.ts`、`test/grill-paper-trail.test.ts` | 移除 `NEW` 与伪代码，改为可执行清单并入批量 |
| `getSpecProposeSkillTemplate` | `src/core/templates/workflows/spec-propose.ts:83` | 生成 `spec-propose` 主 SKILL / 指令 | `test/template-consistency.test.ts`、`test/skill-size-budget.test.ts` | Step 0.7 增加 Exploration Depth 最小只读指针；更新冻结基线 |
| `spec-workflow-skills` 主规格 | `openspec/specs/spec-workflow-skills/spec.md` | 归档合并与验证 | `test/grill-paper-trail.test.ts`、`test/explore-analysis.test.ts` | 追加 4 条 Requirement 与 Scenario |

### 直接影响的文件

- `src/core/templates/explore-analysis.ts`: 增强产物自检渲染规则。
- `src/core/templates/workflows/spec-explore.ts`: 1.3.2 口径、1.4 清理与 1.5.5 自检。
- `src/core/templates/workflows/spec-propose.ts`: 最小只读消费 `Exploration Depth`。
- `test/explore-analysis.test.ts`、`test/grill-paper-trail.test.ts`、`test/template-consistency.test.ts`、`test/skill-size-budget.test.ts`: 回归锁与冻结基线。
- `skills/`、`package.json`、`CHANGELOG.md`、`README.md`: 快照刷新与版本更新。

### 向后兼容

- 新增自检缺项并入既有流程最终确认门呈现，不新增阻塞门；`无硬约束` 保持合法。
- 存量探索文件不含 `Exploration Depth` 时 `spec-propose` WARN 按 `standard` 处理，不回溯迁移、不阻断。
- 门白名单 5 类、grill ≤2 批、既有主 SKILL 预算（`spec_explore` ≤250 行）与既有回归锁语义保持不变。
