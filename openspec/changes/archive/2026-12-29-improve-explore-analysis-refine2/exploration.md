# 探索：继续优化 explore 探索分析能力（口径统一 / 多项目探测 / 决策证据链 / 协议拆分）

## Background

用户确认完整实施复查提出的 4 项优化：

1. 统一 1.2.1 / 1.2.2 / 1.2.3 与 1.2.2.5 深度分级及查询复用口径；
2. 修复多项目扫描用 `.codegraph/` 目录存在性判可用性的违规；
3. 探索决策证据链自检（每条 `D<n>` 带证据位置或推断标记）；
4. 探索协议渐进披露拆分（`exploration-protocol.md` 739 行 / 29KB → 核心流程 + 按步骤子 references）。

## 项目规则基线

`.iagent/config.yaml` / `AGENTS.md`（always）、`.iagent/rules/spec.md`（phase）、`coding-rules.md` / `testing-rules.md`（on-demand）已按三层读取；核心约束：单一源、模板改动后 `pnpm build && pnpm generate:skills`、主文件预算、门白名单 5 类、防漂移断言不放宽。

## 项目技能基线

6 个设计阶段技能（domain / architecture / data-contracts / integration / testing / build-release）均 `exists=true`、`status=ok`。

## 提示词基线 (Prompt Baseline)

**原始提示词**: 继续优化 explore 探索分析能力 → 确认完整实施 1-4
**确认后的提示词基线**: 实施 4 项优化：查询复用与深度分级口径统一；多项目扫描改主通道探测（禁止目录存在性判可用性）；决策级证据链自检；探索协议拆分渐进披露（保留旧路径与引用兼容）。不新增阻塞门、不改门白名单与 grill ≤2 批。

## 术语表 (NEW)

无新术语

## 架构决策 (NEW)

无 ADR

## 边界场景 (NEW)

- 存量探索文件 / 旧引用仍按 `references/exploration-protocol.md` 路径读取；拆分后协议保留 1.1-1.8 骨架与指针。
- 可选 CodeGraph 工具缺失 / 多项目不可用：主通道失败即该项目降级 Glob/Grep + WARN。
- 存量 Decisions 无证据链：记 WARN / 缺项并入既有门，不回溯迁移。
- 主文件尺寸不变；子 references 按需读取；既有回归锁保持。

## Decisions

- **D1**: 统一口径：1.2.1 任务级上下文默认复用已有广查询（仅缺口增量）；1.2.2 / 1.2.3 触发统一由 1.2.2.5 深度分级决定（深度/标准执行，轻量跳过留痕）。
- **D2**: 多项目扫描改为对每个项目以 `projectPath` 走 `codegraph_explore` 主通道；不再用 `.codegraph/` 目录存在性判定可用性；失败/busy/锁冲突仅对该项目降级 Glob/Grep + WARN。
- **D3**: 决策证据链自检：`## Decisions` 每条 `D<n>` 必须带 `文件:行`（或类.方法）证据或 `[推断]` / `[待确认]` 标记；缺失列为缺项并入既有流程最终确认门呈现。
- **D4**: 协议渐进披露拆分：新增 `references/exploration-baseline.md`（规则/技能基线步骤）、`references/exploration-structure.md`（结构化模板）、`references/exploration-codegraph.md`（1.2.1-1.2.4 扫描与深度分析）；`exploration-protocol.md` 保留 1.1-1.8 流程骨架与指针，旧路径/引用兼容。

## 硬约束 (NEW)

- 不新增阻塞确认门，不改门白名单 — source: D1
- grill 仍至多 2 个批量确认轮次 — source: D1
- 同一符号不重复发起 CodeGraph 查询；跳过/降级留痕 — source: D1
- 不得用 `.codegraph/` 目录存在性判定索引可用性 — source: D2
- 决策证据链缺项并入既有门呈现，不新增阻塞门 — source: D3
- 拆分后保留 `references/exploration-protocol.md` 路径与既有测试断言；主文件预算不变 — source: D4

## Pending (enhanced)

### For Phase 2 Impact Analysis

- `spec-explore.ts` / `explore-analysis.ts` / 相关测试与规格

## 功能流程图

```mermaid
flowchart TD
    N1[探索前序：文件/基线/提示词门/深度分级] --> N2[CodeGraph 主通道扫描与深度分析（复用/缺口增量）]
    N2 --> N3[1.4 类目分析 + 跟进问题并入批量]
    N3 --> N4[写入探索产物：Decisions 证据链 / 硬约束 / 边界 / 实现细节 / Exploration Depth]
    N4 --> N5[1.5.5 自检（含决策证据链）+ 纸迹 + 流程最终确认门]
    N5 --> N6[探索回执]
```

| 节点 | 操作 | 触发条件 | 证据位置 | 异常路径 |
| :--- | :--- | :--- | :--- | :--- |
| N1 | 前序检查点与深度分级 | delegated 探索入口 | `spec-explore.ts:48`、`explore-analysis.ts:243` | 源缺失记不存在不阻断 |
| N2 | CodeGraph 主通道扫描与复用 | 1.2.1 / 1.2.3 / 多项目扫描 | `spec-explore.ts:390`、`references/exploration-codegraph.md` | 失败/busy/锁冲突降级 Glob/Grep + WARN；不判目录存在性 |
| N3 | 1.4 类目分析 | 关键词命中 | `spec-explore.ts:822`、`explore-analysis.ts` | 未命中类目记「无」 |
| N4 | 产物写入含决策证据链 | 1.5 更新 | `spec-explore.ts:514` | 信息不足入 Pending |
| N5 | 1.5.5 自检与门 | 1.5.5 前置 | `explore-analysis.ts:295`、`spec-explore.ts:538` | 缺项并入既有门呈现 |
| N6 | 探索回执 | 探索收束 | `spec-explore.ts:687` | 回执缺字段父级不推进 |

> 流程最终确认门：已确认（用户确认完整实施 1-4）— `flowBaselineConfirmed=true`。
