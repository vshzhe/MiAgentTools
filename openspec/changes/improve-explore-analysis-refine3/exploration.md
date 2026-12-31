# 探索：继续优化 explore 探索分析能力（指引对齐 / 协议收敛 / 记忆注入增强 / 硬约束一致性）

## Background

用户确认完整实施复查提出的 4 项优化：

1. `exploration-guidance.md` 与当前协议对齐；
2. 协议核心 1.1.2 / 1.5.5 改为按需指针（prompt/flowchart 共享 refs），清理「需求发散」旧词；
3. 1.2.0.5 能力级探索记忆注入增强（多能力匹配 / 过时与冲突处理 / 注入要点限制）；
4. 1.6.6 聚合一致性门扩展 `## 硬约束` 冲突检查（默认直通不变）。

## 项目规则基线

`.iagent/config.yaml` / `AGENTS.md`（always）、`.iagent/rules/spec.md`（phase）、`coding-rules.md` / `testing-rules.md`（on-demand）已按三层读取。

## 项目技能基线

6 个设计阶段技能（domain / architecture / data-contracts / integration / testing / build-release）均 `exists=true`、`status=ok`。

## 提示词基线 (Prompt Baseline)

**原始提示词**: 继续优化 explore 探索分析能力 → 确认完整实施 1-4
**确认后的提示词基线**: 实施 4 项优化：指引与协议对齐；协议核心门规则改按需指针并清理旧词；能力记忆注入增强；聚合一致性门扩展硬约束冲突检查。不新增阻塞门、不改门白名单与 grill ≤2 批。

## 术语表 (NEW)

无新术语

## 架构决策 (NEW)

无 ADR

## 边界场景 (NEW)

- 无匹配能力记忆 / 多个能力命中：分别记「未匹配」或按能力分组注入要点。
- 历史记忆过时/与代码冲突：过时段落仅作参考；冲突记入 `## Pending` 待裁决，不静默采信。
- 协议改指针后 `references/prompt-gate.md` / `flowchart-gate.md` 仍为按需细则；主文件与旧引用兼容。
- 硬约束无 `source` / 硬约束互斥：按既有聚合门默认直通规则，仅硬冲突暂停；不新增门。

## Decisions

- **D1**: `exploration-guidance.md` 重写为当前 iagent 协议摘要（立场 / 可以做的事 / 当前流程要点 / 入口形态 / 结束探索），移除旧 OpenSpec/旧探测冲突描述。
- **D2**: `EXPLORATION_PROTOCOL_FULL` 1.1.2 / 1.5.5 移除内联 `PROMPT_GATE_FULL` / `FLOWCHART_FULL` 全文，改为共享源 + `references/prompt-gate.md` / `references/flowchart-gate.md` 按需指针；清理「需求发散」旧词为「影响面推理镜头」。
- **D3**: 1.2.0.5 能力级探索记忆注入：按主题关键词 + 变更涉及文件匹配多个能力；仅注入相关 Decisions/术语/边界要点（不整文件粘贴）；过时段落仅历史参考；与代码事实冲突记入 `## Pending` 待裁决，注明能力名与来源路径。
- **D4**: 1.6.6 聚合一致性门在 Decisions 三类硬冲突之外，补充 `## 硬约束` 来源一致性与硬约束互斥/与决策矛盾检查；保持默认直通语义与三类硬冲突口径，不新增阻塞门。

## 硬约束 (NEW)

- 不新增阻塞确认门，不改门白名单 — source: D1
- grill 仍至多 2 个批量确认轮次 — source: D1
- 协议门引用共享源，不另写手写副本；旧 references 路径兼容 — source: D2
- 历史记忆冲突必须入 `## Pending` 待裁决，不得静默采信 — source: D3
- 聚合一致性门默认直通语义不变，仅硬冲突暂停 — source: D4

## Pending (enhanced)

### For Phase 2 Impact Analysis

- `spec-explore.ts` / 相关测试与规格

## 功能流程图

```mermaid
flowchart TD
    N1[探索前序与深度分级] --> N2[能力记忆注入（多能力/过时/冲突处理）]
    N2 --> N3[CodeGraph 主通道扫描与 1.4 类目分析]
    N3 --> N4[grill 批量 1/2 与探索产物写入]
    N4 --> N5[1.5.5 自检与门（引用共享门源）]
    N5 --> N6[1.6.6 聚合一致性门（含硬约束冲突）→ 探索回执]
```

| 节点 | 操作 | 触发条件 | 证据位置 | 异常路径 |
| :--- | :--- | :--- | :--- | :--- |
| N1 | 前序与深度分级 | delegated 探索入口 | `spec-explore.ts:48`、`explore-analysis.ts` | 源缺失记不存在不阻断 |
| N2 | 能力记忆注入增强 | 1.2.0.5 | `spec-explore.ts` protocol 1.2.0.5 | 无记忆 / 无匹配记「全新探索」；冲突入 Pending |
| N3 | CodeGraph 与 1.4 分析 | 扫描 / 关键词命中 | `references/exploration-codegraph.md`、`deep-analysis.md` | 失败降级 Glob/Grep + WARN |
| N4 | grill 与产物写入 | 1.3 / 1.5 | `spec-explore.ts:729`、`:514` | 信息不足入 Pending |
| N5 | 1.5.5 自检与门 | 1.5.5 前置 | `explore-analysis.ts` 自检、`references/prompt-gate.md` / `flowchart-gate.md` 指针 | 缺项并入既有门 |
| N6 | 聚合一致性门与回执 | 1.6.6 | `spec-explore.ts` protocol 1.6.6 / 1.8 | 硬冲突暂停用户裁决；默认直通 |

> 流程最终确认门：已确认（用户确认完整实施 1-4）— `flowBaselineConfirmed=true`。
