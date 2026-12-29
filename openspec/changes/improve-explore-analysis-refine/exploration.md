# 探索：继续优化 explore 探索分析能力（Pending 消歧 / 遗留清理 / 类目分析清单 / 重复去重）

## Background

用户确认完整实施复查提出的 4 项优化：

1. Pending 未决语义与 1.6 完成检测消歧（`For Phase 2 Impact Analysis` 是交接输入，不是未决项）；
2. 清理遗留 `(NEW)` 结构标签与旧 CodeGraph 工具表述（`codegraph_files` / `codegraph_search` / `codegraph_context` 统一到 `codegraph_explore` 主通道 + 可选工具）；
3. 1.4 类目分析可执行清单（Security / Architecture / Business / Impact）；
4. 主文件与 `exploration-protocol.md` 重复规则轻量去重（提示词门 / 功能流程图引用共享单一源）。

## 项目规则基线

- `.iagent/config.yaml`（always）：TS 5.9 / Node ≥20.19 / Commander 14 / Vitest 3；模板 → 生成 → 命令；改模板后 `pnpm build && pnpm generate:skills`。
- `AGENTS.md`（always）：守则 1/2 模板与白名单；守则 7-10 单一源与门白名单；主 SKILL 预算。
- `.iagent/rules/spec.md`（phase）：Markdown-first；validate；就绪门五判定。
- `.iagent/rules/coding-rules.md` / `testing-rules.md`（on-demand）：零猜测、模板单一源、防漂移断言不放宽。

## 项目技能基线

6 个设计阶段技能（domain / architecture / data-contracts / integration / testing / build-release）均为 `exists=true`、`status=ok`。

## 提示词基线 (Prompt Baseline)

**原始提示词**: 继续优化 explore 探索分析能力 → 确认完整实施 1-4
**确认后的提示词基线**: 完整实施已确认的 4 项优化（Pending 语义消歧 / 遗留 NEW 与 CodeGraph 口径清理 / 1.4 类目分析清单 / 主文件与 protocol 去重），不新增阻塞门、不改门白名单与 grill ≤2 批，保持主文件与既有回归锁。

## 术语表 (NEW)

无新术语

## 架构决策 (NEW)

无 ADR

## 边界场景 (NEW)

- `## Pending` 仅含 `### For Phase 2 Impact Analysis` 时视为完成（无未决项），不得阻断完成。
- 存量探索文件无 `## Exploration Depth` / 旧结构标签：不迁移、不报错。
- 宿主未暴露 `codegraph_files` / `codegraph_search` / `codegraph_context`：不判索引不可用，以 `codegraph_explore` 主通道完成任务。
- 去重后既有门预算 / 纸迹校验 / 自检断言保持不变；`references/prompt-gate.md` 与 `references/flowchart-gate.md` 仍为按需细则。

## Decisions

- **D1**: Pending 语义消歧：1.6 完成检测与自检「Pending 呈现」仅将 `### Unresolved Decisions` 非空、未回答的 `### Business Validation`、未消解的 `[待确认]` 视为未决项；`### For Phase 2 Impact Analysis` 符号清单为 Phase 2 交接输入，不要求回答、不阻断完成。
- **D2**: 遗留清理：移除探索结构模板 7 处 `(NEW)` 标签；将 multi-project-scan / exploration-guidance / deep-analysis / protocol 1.2.1.5 中强制的 `codegraph_files` / `codegraph_search` / `codegraph_context` 命令示例统一为「`codegraph_explore` 主通道（含 projectPath）+ 宿主暴露时可选用具名工具、缺失不判不可用」。
- **D3**: 1.4 类目分析可执行清单：在共享模块新增 `renderExploreCategoryAnalysisRules()`，为 Security / Architecture / Business / Impact 四类目提供具体检查项与证据要求（输出入既有 `## Analysis` / `## Pending` / `## Decisions` / `## 功能实现细节`，不新增门）。
- **D4**: 轻量去重：`EXPLORATION_PROTOCOL_FULL` 的 1.1.2 提示词门与 1.5.5 功能流程图规则改用共享 `PROMPT_GATE_FULL` / `FLOWCHART_FULL`（单一源），保留本地执行要求；主文件保持现有 compact 摘要与交互行为。

## 硬约束 (NEW)

- 不新增阻塞确认门，不改门白名单（探索阶段唯一流程级阻塞门仍为流程最终确认门） — source: D1
- grill 仍至多 2 个批量确认轮次 — source: D1
- `### For Phase 2 Impact Analysis` 符号清单不得被判为未决项或阻断完成 — source: D1
- CodeGraph 可选工具缺失不得判索引不可用，不得反复调用缺失工具 — source: D2
- 类目分析清单不得新增独立确认门或确认轮次 — source: D3
- 去重不得改变既有门预算 / 纸迹校验 / 自检语义与主文件尺寸预算 — source: D4

## Pending (enhanced)

### For Phase 2 Impact Analysis

- `spec-explore.ts` / `explore-analysis.ts` / 相关测试与规格

## 功能流程图

```mermaid
flowchart TD
    N1[探索前序检查点与深度分级] --> N2[1.2.1 主通道 codegraph_explore 扫描 + 可选具名工具]
    N2 --> N3[1.4 类目分析清单（Security/Architecture/Business/Impact）+ 共享关键词 + 结果复用]
    N3 --> N4[grill 批量 1/2 与探索产物写入（Pending 语义区分交接符号/未决项）]
    N4 --> N5[1.5.5 自检 + 纸迹校验 + 流程最终确认门（protocol 引用共享门源）]
    N5 --> N6[探索回执 → spec-propose 消费]
```

| 节点 | 操作 | 触发条件 | 证据位置 | 异常路径 |
| :--- | :--- | :--- | :--- | :--- |
| N1 | 前序检查点与深度分级 | delegated 探索入口 | `spec-explore.ts:48`、`explore-analysis.ts:243` | 源缺失记不存在不阻断 |
| N2 | CodeGraph 主通道扫描 | 1.2.1 / 1.2.1.5 | `spec-explore.ts:390`、`:709` | 不可用/busy/锁冲突降级 Glob/Grep + WARN；可选工具缺失不判不可用 |
| N3 | 1.4 类目分析清单 | 1.4 关键词命中 | `[新建]` `renderExploreCategoryAnalysisRules()` | 未命中类目记「无」；不可用工具跳过留痕 |
| N4 | grill 与产物写入 | 1.3 / 1.5 | `spec-explore.ts:729`、`:514` | 未决项按语义区分；信息不足入 Pending |
| N5 | 1.5.5 自检与门 | 1.5.5 前置 | `explore-analysis.ts:295`、`spec-explore.ts:538` | 缺项并入既有门呈现，不新增门 |
| N6 | 探索回执与 propose 消费 | 探索收束 | `spec-explore.ts:687`、`spec-propose.ts:83` | 回执缺字段父级不推进 |

> 流程最终确认门：已确认（用户确认完整实施 1-4）— `flowBaselineConfirmed=true`。
