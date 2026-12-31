## Context

经过四轮优化，`spec-explore` 已具备共享关键词/深度分级/类目分析/自检与拆分后的协议 references。本轮继续做四处收尾：对齐探索指引、将协议门规则进一步改为按需指针、增强能力记忆注入、扩展聚合一致性门硬约束检查。

### 架构影响

| 受影响模块 | 模块职责 | 本变更的影响 | 断裂风险 |
| :--- | :--- | :--- | :--- |
| `src/core/templates/workflows/spec-explore.ts` | 探索模板与 references 装配 | 重写 `EXPLORATION_GUIDANCE`；修改 protocol 1.1.2 / 1.5.5 / 1.2.0.5 / 1.6.6；清理旧词 | 保留既有门引用与断言；协议体积再降 |
| `test/*`、`skills/*` | 回归锁与快照 | 更新断言与快照 | `skills-parity` / 语言 / 预算保持通过 |

## Goals / Non-Goals

**Goals**:

- `exploration-guidance.md` 与当前协议一致，无旧 OpenSpec/旧探测冲突（D1）。
- protocol 1.1.2 / 1.5.5 只保留本地执行要求与按需指针，共享源仍单一（D2）。
- 1.2.0.5 支持多能力记忆、过时/冲突处理与要点注入（D3）。
- 1.6.6 扩展硬约束来源 / 互斥 / 与决策矛盾检查，默认直通不变（D4）。
- 不新增阻塞门 / 确认轮次，主文件预算与既有回归锁保持。

**Non-Goals**:

- 不改关键词表 / 深度分级 / 类目清单 / 自检规则。
- 不改其它技能（debug / workflow / auto-workflow / spec-propose）。
- 不新增 CLI 命令或门白名单条目。

## Decisions

### DD1: 指引对齐（探索 D1）

- **选择**: 重写 `EXPLORATION_GUIDANCE` 为简洁的当前协议摘要：立场 / 探索动作 / 当前流程要点（规则技能基线、提示词门、深度分级、CodeGraph 复用、grill ≤2 批与术语批量、产物自检、功能流程图门、聚合门）/ 入口形态 / 结束探索；删除旧 OpenSpec ASCII 展示与旧 CodeGraph 探测描述。
- **理由**: 消除 interactive 指引与 delegated 协议冲突，降低 references 体积与语言噪声。
- **备选**: 仅局部改几行（旧内容仍冲突，否决）。

### DD2: 协议门规则按需指针（探索 D2）

- **选择**: `EXPLORATION_PROTOCOL_FULL` 1.1.2 / 1.5.5 删除 `${PROMPT_GATE_FULL}` / `${FLOWCHART_FULL}` 内联全文，改为「共享源 `prompt-gate.ts` / `flowchart-gate.ts`，执行前 Read `references/prompt-gate.md` / `references/flowchart-gate.md`」指针；保留本地执行要求（入口校验对象、位置、四条出口、纸迹/自检/设计审查段）。同步清理协议及模板中「需求发散」旧词为「影响面推理镜头」。
- **理由**: 避免同内容在 protocol 与独立 references 重复，协议体积再降；共享源仍单一。
- **备选**: 保持内联全文（重复与体积问题仍在，否决）。

### DD3: 能力记忆注入增强（探索 D3）

- **选择**: 更新 1.2.0.5：按主题关键词 + 变更涉及文件匹配多个能力；逐个读取命中能力的 `explorations.md`，只提取 Decisions / 术语 / 边界场景 / Codebase Findings 要点（不整文件粘贴）；`已过时（由 <change-name> 取代）` 段落仅作参考；与当前代码事实冲突的历史结论记入 `## Pending > ### Unresolved Decisions` 待裁决；摘要写入 `## Codebase Findings > ### Capability Exploration Memory (injected)` 并注明能力名/来源路径；无匹配记「全新探索」。
- **理由**: 提升历史上下文相关性与准确性，避免过时记忆污染分析。
- **备选**: 保持现状（无多能力与冲突处理，否决）。

### DD4: 聚合一致性门硬约束检查（探索 D4）

- **选择**: 在 1.6.6 三类硬冲突检查后增加：读取 `## 硬约束`，校验每行 `source: D<n>` 指向存在的决策、硬约束之间互斥（顺序/否定/数值默认值冲突）、硬约束与来源决策矛盾；发现硬冲突同样暂停呈现，默认直通语义与门预算不变。
- **理由**: 让硬约束与 Decisions 保持一致，防止探索产物内部矛盾流入提案。
- **备选**: 仅校验 Decisions（硬约束矛盾到 propose 才暴露，否决）。

## Risks / Trade-offs

| 风险 | 缓解 |
| :--- | :--- |
| 指引重写丢失 interactive 立场 | 保留「立场 / 可做的事 / 入口形态 / 结束探索」核心并保持无固定步骤定位 |
| 协议改指针后技能未读 references | 保留 `Read references/...` 必须指引与本地执行要求；测试检查指针存在 |
| 能力记忆注入增加上下文体积 | 只注入要点摘要并限制相关能力；不整文件粘贴 |
| 聚合门扩展误伤正常探索 | 仅硬冲突暂停，默认直通；软不一致仅记录 |

## 流程基准

来源：`exploration.md` 的 `## 功能流程图`（N1-N6，用户确认完整实施 1-4）。

| 节点 | 对应设计决策 | 承接任务 |
| :--- | :--- | :--- |
| N1 / N4 / N5 | 既有流程（N5 含指针调整） | tasks 2.x |
| N2 | DD3 | tasks 2.x |
| N3 | 既有流程（不变） | tasks 2.x |
| N5 | DD2 | tasks 2.x |
| N6 | DD2 / DD4 | tasks 2.x |
