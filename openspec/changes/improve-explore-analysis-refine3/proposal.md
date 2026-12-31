## Why

当前 `spec-explore` 存在四处可继续优化的问题：

- `references/exploration-guidance.md` 仍是早期上游指南（「OpenSpec 感知」、旧 CodeGraph 说明），未覆盖深度分级、grill 批量确认、术语批量确认、探索自检与 `## 功能实现细节` 等当前协议，易与 `exploration-protocol.md` 冲突。
- 协议 1.1.2 / 1.5.5 仍内联 `PROMPT_GATE_FULL` / `FLOWCHART_FULL` 全文，与独立 `references/prompt-gate.md` / `flowchart-gate.md` 重复，协议体积偏大（422 行 / 15.4KB）；且残留「需求发散」旧词。
- 1.2.0.5 能力级探索记忆注入未定义多能力匹配、过时/冲突处理与注入体量限制。
- 1.6.6 聚合一致性门只扫描 `## Decisions` 三类硬冲突，未核对 `## 硬约束` 来源一致性与硬约束互斥。

## What Changes

- **D1**：重写 `EXPLORATION_GUIDANCE` 为当前 iagent 协议摘要（立场 / 探索动作 / 当前流程要点 / 入口形态 / 结束探索），移除旧 OpenSpec/旧探测冲突描述。
- **D2**：协议核心 1.1.2 / 1.5.5 移除内联 `PROMPT_GATE_FULL` / `FLOWCHART_FULL` 全文，改为共享源 + `Read references/prompt-gate.md` / `Read references/flowchart-gate.md` 指针；清理「需求发散」旧词。
- **D3**：1.2.0.5 能力记忆注入增强：按主题关键词 + 变更涉及文件匹配多个能力；只注入相关 Decisions/术语/边界要点；`已过时` 段落仅历史参考；与当前代码事实冲突记入 `## Pending > ### Unresolved Decisions` 待裁决，注明能力名与来源路径。
- **D4**：1.6.6 聚合一致性门增加 `## 硬约束` 来源一致性与硬约束互斥 / 与决策矛盾检查；保持默认直通与三类硬冲突口径，不新增阻塞门。
- 同步测试、规格与 `skills/` 快照。

## Capabilities

### New Capabilities

无新增独立能力。

### Modified Capabilities

- `spec-workflow-skills`: 探索指引对齐、协议按需指针与旧词清理、能力记忆注入增强、聚合一致性门硬约束检查。

## Impact

### Impact Analysis

| 符号 | 位置 | 直接上游影响 | 波及的测试面 | 改动要求 |
| :--- | :--- | :--- | :--- | :--- |
| `EXPLORATION_GUIDANCE` | `src/core/templates/workflows/spec-explore.ts` | 生成 `references/exploration-guidance.md` | `test/skill-size-budget.test.ts`、`test/template-language.test.ts` | 重写为当前协议摘要，去旧描述 |
| `EXPLORATION_PROTOCOL_FULL` | `src/core/templates/workflows/spec-explore.ts:52` | 生成 `references/exploration-protocol.md` | `test/template-consistency.test.ts`、`test/skill-size-budget.test.ts` | 1.1.2 / 1.5.5 改按需指针；1.2.0.5 / 1.6.6 增强；清理旧词 |
| `references/prompt-gate.md` / `flowchart-gate.md` | `src/core/templates/prompt-gate.ts` / `flowchart-gate.ts` | 共享门源与按需读取 | `test/template-consistency.test.ts` | 保持单一源与既有内容不变 |
| `spec-workflow-skills` 主规格 | `openspec/specs/spec-workflow-skills/spec.md` | 归档合并与验证 | 相关测试 | 追加 4 条 Requirement 与 Scenario |

### 直接影响的文件

- `src/core/templates/workflows/spec-explore.ts`（guidance、protocol 1.1.2 / 1.5.5 / 1.2.0.5 / 1.6.6、旧词清理）。
- `test/explore-analysis.test.ts`、`test/grill-paper-trail.test.ts`、`test/template-consistency.test.ts`、`test/skill-size-budget.test.ts`。
- `skills/`、`package.json`、`CHANGELOG.md`、`README.md`。

### 向后兼容

- `references/prompt-gate.md` / `flowchart-gate.md` 与 `references/exploration-protocol.md` 路径保留；协议级指针不改变门预算/出口。
- 无能力记忆 / 无匹配时记「全新探索」不阻断；硬约束冲突仍遵循默认直通，仅硬冲突暂停。
- 不新增门 / 确认轮次；主 SKILL 预算与既有回归锁保持。
