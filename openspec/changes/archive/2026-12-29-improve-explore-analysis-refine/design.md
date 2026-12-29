## Context

当前 `spec-explore` 已完成关键词统一、深度分级、查询复用、自检增强与 grill 批量口径一致（上两轮）。本轮在既有共享模块与 references 下沉结构上继续解决四处收尾问题：

- `EXPLORATION_PROTOCOL_FULL` 1.6 完成检测与自检「Pending 呈现」需区分 `### For Phase 2 Impact Analysis`（Phase 2 交接输入）与未决项；
- 结构模板 7 处 `(NEW)` 标签与旧 CodeGraph 工具名（`codegraph_files` / `codegraph_search` / `codegraph_context`）与主通道纪律不一致；
- 1.4 只有「自动分析」声明，缺少四类目的可执行检查清单；
- `EXPLORATION_PROTOCOL_FULL` 与主文件各自维护提示词门 / 功能流程图规则，存在重复与漂移。

### 架构影响

| 受影响模块 | 模块职责 | 本变更的影响 | 断裂风险 |
| :--- | :--- | :--- | :--- |
| `src/core/templates/explore-analysis.ts` | 探索分析规则单一源 | 扩展自检 Pending 语义；新增类目分析清单渲染 | 纯文本 / 纯函数扩展，无副作用 |
| `src/core/templates/workflows/spec-explore.ts` | 探索技能模板与 references 装配 | 1.6/1.2.1.5/1.4/1.5.5/结构模板与 guidance 调整；引用 `PROMPT_GATE_FULL` / `FLOWCHART_FULL` | 必须保留既有测试标识句与主文件预算 |
| `test/*`、`skills/*` | 回归锁与快照 | 新增断言与快照刷新 | 防漂移断言不得放宽；`skills-parity` 通过 |

## Goals / Non-Goals

**Goals**:

- 区分 `For Phase 2 Impact Analysis` 与未决项，消除 1.6 / 自检 Pending 语义矛盾（D1）。
- 清理 7 处 `(NEW)` 标签，统一 CodeGraph 主通道与可选工具口径（D2）。
- 为 1.4 四类目分析提供可执行清单与证据要求（D3）。
- 提示词门 / 功能流程图规则引用共享单一源，减少重复与漂移（D4）。
- 不新增阻塞门 / 确认轮次，主文件预算与既有回归锁保持。

**Non-Goals**:

- 不改 `resolveExploreDepthTier` 规则、关键词表内容与 `spec-propose` 消费逻辑。
- 不改 `debug` / `workflow` / `auto-workflow` / `spec-update`。
- 不新增 CLI 命令或门白名单条目。

## Decisions

### DD1: Pending 语义消歧（对应探索 D1）

- **选择**: 1.6 完成检测条件改为「`## Pending` 中未决项（`### Unresolved Decisions` 非空、`### Business Validation` 存在未回答问题、正文含未消解 `[待确认]`）均已回答或为空」；显式声明 `### For Phase 2 Impact Analysis` 为 Phase 2 交接输入，不要求回答、不阻断完成。自检「Pending 呈现」同步只列未决项，不列 Phase 2 符号。
- **理由**: 消除现有「Pending 段为空」与必填符号段的逻辑矛盾，避免探索被误判未完成。
- **备选**: 删除 Phase 2 符号段（破坏下游影响分析，否决）。

### DD2: 清理遗留标签与 CodeGraph 主通道口径（对应探索 D2）

- **选择**: 结构模板 7 处 `(NEW)` 移除；`MULTI_PROJECT_SCAN_FULL` / `EXPLORATION_GUIDANCE` / `DEEP_ANALYSIS_FULL` 中的 `codegraph_files` / `codegraph_search` / `codegraph_context` / `codegraph_callers` / `codegraph_callees` 统一为「`codegraph_explore` 主通道（含 `projectPath`）；具名可选工具仅在宿主暴露时追加，缺失不判不可用、不重复调用」；删除伪 CLI 示例（`codegraph_context --task` 等）。
- **理由**: 与 `codegraph-protocol.ts` 的探测顺序/调用纪律统一，避免技能在可选工具缺失的宿主上误报失败。
- **备选**: 仅删除旧工具名不补主通道说明（丢失功能，否决）。

### DD3: 1.4 类目分析可执行清单（对应探索 D3）

- **选择**: 在 `explore-analysis.ts` 新增 `EXPLORE_CATEGORY_ANALYSIS`（Security / Architecture / Business / Impact 四类，各 4 条检查项 + 证据要求）与 `renderExploreCategoryAnalysisRules()`；在 `DEEP_ANALYSIS_FULL`「分析自动执行」后注入。结果写入既有 `## Analysis` / `## Pending` / `## Decisions` / `## 功能实现细节`，不新增门。
- **理由**: 让 1.4 类目检测真正可执行、可核对，与三层镜头 / 影响面镜头互补。
- **备选**: 在 `deep-analysis.md` 手写四段清单（违反单一源与 references 演进约定，否决）。

### DD4: 提示词门 / 功能流程图引用共享源（对应探索 D4）

- **选择**: `EXPLORATION_PROTOCOL_FULL` 1.1.2 用 `${PROMPT_GATE_FULL}` 替换手写提示词门规则（保留「门的校验对象」与本地执行要求）；1.5.5 用 `${FLOWCHART_FULL}` 替换手写功能流程图规则（保留纸迹校验 / 自检 / 设计审查段）。主文件 `${PROMPT_GATE}` / `${FLOWCHART}` compact 摘要保持不变。
- **理由**: 单一源、减少漂移与重复维护；主文件与交互模式行为不变。
- **备选**: 删除主文件摘要只留 reference 指针（交互模式需常驻门信息，否决）。

## Risks / Trade-offs

| 风险 | 缓解 |
| :--- | :--- |
| 去重后 protocol 大小变化影响断言 | 运行 `template-consistency` / `skill-size-budget` / `template-language` / `grill-paper-trail` 回归锁 |
| 类目清单新增英文术语触发语言测试 | 检查项以中文描述 + 必要标识词；运行 `test/template-language.test.ts` |
| Pending 语义修改被误读为放宽完成条件 | 仅豁免 `For Phase 2 Impact Analysis`；`Unresolved Decisions` / 未回答问题 / `[待确认]` 仍严格要求 |
| 旧工具名清理遗漏 | 全局搜索 `codegraph_files|codegraph_search|codegraph_context`，仅在可选说明中保留必要工具名 |

## 流程基准

来源：`exploration.md` 的 `## 功能流程图`（N1-N6，用户确认完整实施 1-4）。

| 节点 | 对应设计决策 | 承接任务 |
| :--- | :--- | :--- |
| N1 / N4 / N6 | 既有流程（不变） | tasks 2.x |
| N2 | DD2 | tasks 2.x |
| N3 | DD3 | tasks 1.x / 2.x |
| N5 | DD1 / DD4 | tasks 1.x / 2.x |
