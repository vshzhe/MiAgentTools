## ADDED Requirements

### Requirement: 探索完成检测的 Pending 未决语义

`iagent_spec_explore` 的 1.6 探索完成检测与 1.5.5 自检「Pending 呈现」SHALL 将 `### For Phase 2 Impact Analysis` 符号清单视为 Phase 2 交接输入，MUST NOT 要求其回答、MUST NOT 列入未决项或阻断完成（D1）。未决项仅指 `### Unresolved Decisions` 非空、`### Business Validation` 存在未回答问题、或正文含未消解的 `[待确认]`。

#### Scenario: 仅含 Phase 2 符号时视为完成

- **WHEN** `## Pending` 仅包含 `### For Phase 2 Impact Analysis` 的符号清单，其余未决项为空
- **THEN** 1.6 完成检测 SHALL 判定歧义已消解
- **AND** `For Phase 2 Impact Analysis` MUST NOT 被列为未决项或阻断完成

#### Scenario: 未决项仍在门中呈现

- **WHEN** `### Unresolved Decisions` 非空、`### Business Validation` 存在未回答问题，或正文存在未消解的 `[待确认]`
- **THEN** 自检 SHALL 将其列为未决项并在流程最终确认门逐条呈现
- **AND** MUST NOT 在未决项未处置时静默视为完成

### Requirement: 遗留结构标签与 CodeGraph 主通道口径统一

`iagent_spec_explore` 的探索结构模板 SHALL 移除遗留 `(NEW)` 标签（D2）；`multi-project-scan`、`exploration-guidance`、`deep-analysis` 与协议 1.2.1.5 中 CodeGraph 使用口径 SHALL 统一为：`codegraph_explore`（含 `projectPath`）为主通道；`codegraph_files` / `codegraph_search` / `codegraph_context` / `codegraph_callers` / `codegraph_callees` 为宿主暴露时的可选通道，缺失时 MUST NOT 判为索引不可用，MUST NOT 反复调用缺失工具，缺失或 busy/失败按既有出口降级 Glob/Grep + WARN。

#### Scenario: 结构模板无遗留 NEW 标签

- **WHEN** 生成 `references/exploration-protocol.md`
- **THEN** 探索结构模板 MUST NOT 包含 `(NEW)` 标签
- **AND** 既有结构段落名保持不变

#### Scenario: 可选 CodeGraph 工具缺失不判索引不可用

- **WHEN** 宿主仅提供 `codegraph_explore`（无 `codegraph_files` / `codegraph_search` / `codegraph_context`）
- **THEN** 探索 SHALL 使用 `codegraph_explore` 主通道完成基础扫描、深度分析、业务分析与多项目扫描
- **AND** MUST NOT 判索引不可用或反复调用缺失工具

#### Scenario: 多项目扫描使用主通道

- **WHEN** 探索上下文含其他项目路径且检测到 CodeGraph 可用
- **THEN** 主 agent SHALL 对每个项目以 `projectPath` 切换并调用 `codegraph_explore` 一次广查询
- **AND** 仅在宿主暴露时追加可选用具名工具，缺失时继续主通道

### Requirement: 1.4 类目分析可执行清单

`iagent_spec_explore` 的 1.4 分析 SHALL 引用共享模块 `explore-analysis.ts` 的 `renderExploreCategoryAnalysisRules()`，为 Security / Architecture / Business / Impact 四类目提供可执行检查项与证据要求（D3）；结果写入既有 `## Analysis` / `## Pending` / `## Decisions` / `## 功能实现细节` 容器，MUST NOT 新增独立确认门或确认轮次。

#### Scenario: 四类目分析清单生成

- **WHEN** 生成 `references/deep-analysis.md`
- **THEN** 内容 SHALL 包含 Security / Architecture / Business / Impact 四类目的可执行检查项与证据要求
- **AND** 清单 SHALL 来自 `renderExploreCategoryAnalysisRules()` 单一源

#### Scenario: 类目分析结果归入既有容器

- **WHEN** 1.4 类目分析产生发现
- **THEN** 结果 SHALL 写入既有 `## Analysis` / `## Pending` / `## Decisions` / `## 功能实现细节` 容器
- **AND** MUST NOT 新增确认门或确认轮次

### Requirement: 提示词门与功能流程图规则共享单一源

`EXPLORATION_PROTOCOL_FULL` 的 1.1.2 提示词校验门与 1.5.5 功能流程图规则 SHALL 分别引用共享源 `PROMPT_GATE_FULL`（`prompt-gate.ts`）与 `FLOWCHART_FULL`（`flowchart-gate.ts`）渲染结果（D4），MUST NOT 在协议正文维护第三份手写副本；主文件保留既有 compact 摘要与交互行为，既有门预算 / 纸迹校验 / 自检语义不变。

#### Scenario: protocol 提示词门引用共享源

- **WHEN** 生成 `references/exploration-protocol.md`
- **THEN** 1.1.2 提示词门规则 SHALL 与 `references/prompt-gate.md` 来自同一共享源
- **AND** MUST NOT 出现协议正文手写第三份提示词门规则副本

#### Scenario: protocol 功能流程图引用共享源

- **WHEN** 生成 `references/exploration-protocol.md`
- **THEN** 1.5.5 功能流程图规则 SHALL 与 `references/flowchart-gate.md` 来自同一共享源
- **AND** 纸迹校验 / 自检 / 流程最终确认门语义与门预算保持不变
