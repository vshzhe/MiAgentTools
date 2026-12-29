# 探索：继续优化 explore 探索分析能力（grill 口径一致 / 自检增强 / 1.4 清理 / depthTier 下游消费）

## Background

用户确认完整实施上一轮复查提出的 4 项优化：

1. 修正 `1.3.2`「一次一个」与 1.3.4 两批批量确认口径冲突；
2. 增强 1.5.5 探索产物自检（硬约束 `source: D<n>`、`Pending` / `Unresolved Decisions` 未决项、流程图与 `功能实现细节` 证据一致性）；
3. 清理 1.4 遗留分析规则（移除 `（NEW）` 与 `Algorithm: generateFollowUpQuestions(...)` 伪代码，改为并入批量轮次的可执行清单）；
4. `spec-propose` 最小只读消费 `Exploration Depth` / `depthTier`（缺失 WARN 按 `standard`）。

## 项目规则基线

- `.iagent/config.yaml`（always）：TypeScript 5.9 / Node ≥20.19 / Commander 14 / Vitest 3；模板层 → 生成层 → 命令层；模板改动后 `pnpm build && pnpm generate:skills`。
- `AGENTS.md`（always）：守则 1/2 模板与白名单约束；守则 7-10 单一源与门白名单；主 SKILL ≤500 行 / ≤24,000 字符（`spec_explore` ≤250 行）。
- `.iagent/rules/spec.md`（phase）：Markdown-first 变更制品；`iagent spec validate`；就绪门五判定。
- `.iagent/rules/coding-rules.md` / `.iagent/rules/testing-rules.md`（on-demand）：零猜测、模板单一源、改模板后 build + generate:skills、防漂移断言不得放宽。

## 项目技能基线

- domain / architecture / data-contracts / integration / testing / build-release：6 项 `exists=true`、`validation.status=ok`（`iagent skills --json --phase design`）。

## 提示词基线 (Prompt Baseline)

**原始提示词**: 继续优化 explore 探索分析能力 → 确认完整实施 1-4
**确认后的提示词基线**: 按已确认的 4 项优化完整实施：1.3.2 grill 追问口径与批量确认一致；1.5.5 自检覆盖硬约束/Pending/流程图与实现细节一致性；1.4 清理遗留 `NEW` 与伪代码规则；`spec-propose` 最小只读消费探索深度分级结论。不新增阻塞门、不改门白名单与 grill ≤2 批；主 SKILL 预算内。

## 术语表 (NEW)

无新术语

## 架构决策 (NEW)

无 ADR

## 边界场景 (NEW)

- 纯文档/概念探讨：沿用轻量深度与显式「无」，自检缺项并入既有门。
- `## 硬约束` 为 `无硬约束`（合法终态）：不判缺项。
- 存量探索文件无 `Exploration Depth` 子节：spec-propose WARN 按 `standard` 处理，不阻断。
- `spec-propose` 文本增长触发冻结字符基线：在 tasks 登记并同步 `test/skill-size-budget.test.ts`。
- 既有回归锁（grill ≤2 批、门白名单 5 类、主 SKILL 预算、无 `NEW`/`Algorithm:` 断言）保持。

## Decisions

- **D1**: 修正 `GRILL_PLAYBOOK_FULL` 1.3.2：去掉「一次一个：一次只问一个问题，等回答」，改为「同批内逐条列出、可逐项裁决、整批一次确认；批次数仍受 ≤2 批规则约束」。
- **D2**: 增强 `renderExploreSelfCheckRules()` 与 1.5.5 呈现：新增 ① `## 硬约束` 每行带 `source: D<n>` 且 `D<n>` 存在于 `## Decisions`（`无硬约束` 合法）；② `## Pending` / `### Unresolved Decisions` 未决项在流程最终确认门逐条列出；③ 功能流程图节点证据位置齐备且与 `## 功能实现细节` 覆盖一致；缺项并入既有门（补写/显式声明无），不新增阻塞门。
- **D3**: 清理 `DEEP_ANALYSIS_FULL` 1.4：移除「（NEW）」与 `Algorithm: generateFollowUpQuestions(analysisResults)` 伪代码，改为「分析驱动跟进问题」可执行清单，并明文并入当前 grill 批量轮次、不新增确认停顿。
- **D4**: `spec-propose.ts` Step 0.7 增加最小只读指针：读取 `exploration.md` 的 `## Analysis > ### Exploration Depth` 的 `tier`（`light` / `standard` / `deep`）作为提案规模与验证强度参考；缺失 WARN 按 `standard` 处理；MUST NOT 改写或新增确认门。

## 硬约束 (NEW)

- 不新增阻塞确认门，不改门白名单（探索阶段唯一流程级阻塞门仍为流程最终确认门） — source: D1
- grill 仍至多 2 个批量确认轮次 — source: D1
- 自检缺项并入既有流程最终确认门呈现，不新增阻塞门 — source: D2
- `无硬约束` 为合法终态，不得判缺项 — source: D2
- 1.4 跟进问题并入当前 grill 批量轮次，不新增确认停顿 — source: D3
- `spec-propose` 缺失 Exploration Depth 时 WARN 按 `standard`，不得阻断 — source: D4
- 主 SKILL 预算：≤500 行且 ≤24,000 字符，`spec_explore` ≤250 行 — source: D4

## Pending (enhanced)

无未决事项

## 功能流程图

```mermaid
flowchart TD
    N1[探索前序检查点：文件/基线/提示词门/深度分级] --> N2[grill 批量 1：逐条列出、整批一次确认 + 三层镜头 + 术语随批确认]
    N2 --> N3[grill 批量 2：L4 一致性 + L5 边界 + 影响面五维]
    N3 --> N4[1.4 分析：共享关键词 + 结果复用 + 分析驱动跟进问题并入当前批次]
    N4 --> N5[写入探索产物：Decisions / 硬约束 / 边界 / 功能实现细节 / Exploration Depth]
    N5 --> N6[1.5.5 前置自检：纸迹 + 实现细节完整性 + 硬约束来源 / Pending / 流程图-实现细节一致性]
    N6 --> N7[流程最终确认门：缺项并入呈现（补写/显式声明无）]
    N7 --> N8[探索回执（含 depthTier）]
    N8 --> N9[spec-propose 最小只读消费 Exploration Depth（缺失 WARN 按 standard）]
```

| 节点 | 操作 | 触发条件 | 证据位置 | 异常路径 |
| :--- | :--- | :--- | :--- | :--- |
| N1 | 探索前序检查点 | delegated 探索入口 | `src/core/templates/workflows/spec-explore.ts:48` 等 | 源缺失记不存在不阻断 |
| N2 | grill 批量 1 口径修正 | 进入 1.3 | `spec-explore.ts:767`、`:805` | 修改后重呈；提前结束记 user-shortened |
| N3 | grill 批量 2 | N2 确认 | `spec-explore.ts:729` | 硬冲突暂停裁决；无冲突直通 |
| N4 | 1.4 规则清理与跟进问题并入批次 | N3 完成 | `spec-explore.ts:929-974` | 无法判定则按当前批次收敛 |
| N5 | 写入探索产物 | N4 完成 | `spec-explore.ts:514` / `explore-analysis.ts` | 信息不足入 Pending |
| N6 | 1.5.5 自检增强 | N5 完成 | `src/core/templates/explore-analysis.ts:295` | 缺项并入 N7 呈现 |
| N7 | 流程最终确认门 | N6 完成 | `spec-explore.ts:563` | 拒绝/未表态记录未确认 |
| N8 | 探索回执 | N7 出口 | `spec-explore.ts:687` | 回执缺字段父级不推进 |
| N9 | spec-propose 消费 Exploration Depth | 提案阶段 | `src/core/templates/workflows/spec-propose.ts:83` | 缺失 WARN 按 standard 不阻断 |

> 流程最终确认门：已确认（用户确认完整实施 1-4）— `flowBaselineConfirmed=true`。
