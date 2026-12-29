## Context

上一轮 `improve-explore-analysis` 已把中英文关键词、探索深度分级、查询复用与基础产物自检下沉到 `src/core/templates/explore-analysis.ts`，并接入 `spec-explore.ts` 的三个 references。本轮继续在相同单一源与 references 下沉范式下补齐四处收尾缺口：

- `spec-explore.ts:767` 的「一次一个」与 `:805` / `:825` 两批批量确认口径不一致；
- `renderExploreSelfCheckRules`（`explore-analysis.ts:295`）未覆盖硬约束来源、Pending 未决项与流程图-实现细节一致性；
- `DEEP_ANALYSIS_FULL`（`spec-explore.ts:929-974`）仍含 `（NEW）` 与伪代码 `Algorithm: generateFollowUpQuestions(analysisResults)`；
- `spec-propose.ts` 尚未消费 `## Analysis > ### Exploration Depth`。

### 架构影响

| 受影响模块 | 模块职责 | 本变更的影响 | 断裂风险 |
| :--- | :--- | :--- | :--- |
| `src/core/templates/explore-analysis.ts` | 探索分析规则单一源 | 扩展 `renderExploreSelfCheckRules()` 自检清单 | 仅文本规则扩展，保持纯函数与无副作用 |
| `src/core/templates/workflows/spec-explore.ts` | 探索技能模板与 references 装配 | 1.3.2 口径修正、1.4 清理（引用同一 DEEP_ANALYSIS_FULL） | 既有断言（批量 ≤2、纸迹、功能实现细节）必须保持通过 |
| `src/core/templates/workflows/spec-propose.ts` | 提案生成技能模板 | Step 0.7 增加最小只读消费指针 | 主 SKILL 文本增长需登记并同步冻结基线 |
| `test/*`、`skills/*` | 回归锁与生成快照 | 新增断言与快照刷新 | 不得放宽既有断言；`skills-parity` 必须通过 |

## Goals / Non-Goals

**Goals**:

- 消除 grill 追问「一次一个」与批量确认的口径矛盾（D1）。
- 1.5.5 前置自检覆盖硬约束来源、Pending 未决项、流程图与功能实现细节一致性，缺项并入既有门（D2）。
- 清理 1.4 遗留 `NEW` / 伪代码，将跟进问题并入当前批量轮次（D3）。
- `spec-propose` 最小只读消费 `Exploration Depth`，缺失 WARN 按 `standard`（D4）。
- 不新增阻塞门/确认轮次，保持主文件预算与回归锁。

**Non-Goals**:

- 不改动 `debug` / `workflow` / `auto-workflow` / `spec-archive`。
- 不改变既有 `resolveExploreDepthTier` 判定规则与关键词表内容。
- 不新增 CLI 命令、不改变门白名单 `GATE_WHITELIST`。

## Decisions

### DD1: 1.3.2 追问口径对齐批量确认（对应探索 D1）

- **选择**: 将 `GRILL_PLAYBOOK_FULL` 1.3.2 的「一次一个：一次只问一个问题，等回答」替换为「同批逐条列出、可逐项裁决、整批一次确认；批次数受 ≤2 批规则约束」。
- **理由**: 消除与 1.3.4 两批确认的内在矛盾，保持门预算与用户停顿上限不变。
- **备选**: 保留「一次一个」并删除批量确认（违反门预算，否决）。

### DD2: 1.5.5 自检增强（对应探索 D2）

- **选择**: 在 `renderExploreSelfCheckRules()` 增加三项：
  1. `## 硬约束` 每行带 `source: D<n>` 且 `D<n>` 存在于 `## Decisions`；显式 `无硬约束` 合法；
  2. `## Pending` / `### Unresolved Decisions` 中未决项必须在流程最终确认门逐条列出；
  3. 功能流程图每个节点证据位置非空，且与 `## 功能实现细节` 按功能点的证据一致（缺对应行须显式声明「无」）。
  缺项仍并入既有流程最终确认门呈现（补写 / 显式声明无），`paperTrailStatus` 语义不变。
- **理由**: 补齐产物完整性与可追溯性的确定性核对，不外扩门预算。
- **备选**: 新增独立自检门（违反门预算，否决）。

### DD3: 1.4 清理遗留规则（对应探索 D3）

- **选择**: 从 `DEEP_ANALYSIS_FULL` 移除两处 `（NEW）` 标记与 `Algorithm: generateFollowUpQuestions(analysisResults)` 伪代码块，改为「分析驱动跟进问题（可执行清单）」：HIGH 安全 / 架构 / 业务发现自动生成跟进问题并并入当前 grill 批量轮次；MEDIUM/LOW 仅在用户要求时展开；不新增确认停顿。
- **理由**: 规则可执行、减少自相矛盾与伪代码噪声；保持既有分析覆盖。
- **备选**: 删除整个跟进问题小节（丢失分析深化能力，否决）。

### DD4: `spec-propose` 最小只读消费 `Exploration Depth`（对应探索 D4）

- **选择**: 在 `spec-propose.ts` Step 0.7 追加只读指针：当 `exploration.md` 含 `## Analysis > ### Exploration Depth` 时读取 `tier` 作为提案规模与验证强度参考；缺失时记 WARN 按 `standard` 处理；MUST NOT 改写该段或新增确认门。主文件文本增长在 tasks 与 `test/skill-size-budget.test.ts` 冻结基线登记。
- **理由**: 让探索深度分级结论实际影响提案，且改动最小、向下兼容。
- **备选**: 不做消费（分级结论停在探索文件，否决）；强制要求该段（破坏存量兼容，否决）。

## Risks / Trade-offs

| 风险 | 缓解 |
| :--- | :--- |
| 1.3.2 文案修改破坏既有回归断言 | 运行 `test/grill-paper-trail.test.ts` / `test/template-consistency.test.ts`，保留既有批量≤2 批与最低 L3 断言 |
| 自检新增核对项导致门内容膨胀 | 缺项仅列「缺项 + 补写/显式声明无」处置，不新增门、不生成新停点 |
| `spec-propose` 主文件字符上涨 | 仅在冻结基线登记说明（任务 3.x）；测试 `test/skill-size-budget.test.ts` 同步 |
| 存量探索文件缺 `Exploration Depth` | `spec-propose` WARN 按 `standard` 处理，不阻断 |

## 流程基准

来源：`exploration.md` 的 `## 功能流程图` 段（N1-N9，用户确认完整实施 1-4）。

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

| 节点 | 对应设计决策 | 承接任务 |
| :--- | :--- | :--- |
| N1 / N3 / N5 / N8 | 既有流程（不变） | tasks 2.x |
| N2 | DD1 | tasks 2.x |
| N4 | DD3 | tasks 2.x |
| N6 / N7 | DD2 | tasks 1.x / 2.x |
| N9 | DD4 | tasks 2.x / 3.x |
