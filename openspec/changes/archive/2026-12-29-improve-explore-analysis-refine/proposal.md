## Why

前两轮优化后，`iagent_spec_explore` 仍存在四处可继续改进的问题：

- **Pending 语义冲突**：1.6 完成检测写「Pending 段为空，或所有条目都有答案」（`spec-explore.ts:601`），但 `### For Phase 2 Impact Analysis` 必须保留符号清单，二者矛盾；自检的「Pending 呈现」也未区分交接输入与未决项（`explore-analysis.ts`）。
- **遗留标签与旧 CodeGraph 表述**：探索结构模板有 7 处 `(NEW)` 标签（`spec-explore.ts:263-322`）；`multi-project-scan.md`、`exploration-guidance.md`、`deep-analysis.md` 与协议 1.2.1.5 仍强制或示例 `codegraph_files` / `codegraph_search` / `codegraph_context`（`spec-explore.ts:709`、`:873`、`:1022`），与 `codegraph_explore` 主通道纪律冲突。
- **1.4 类目分析缺少可执行清单**：当前只声明「检测到类目自动分析」，没有 Security / Architecture / Business / Impact 的具体检查项与证据要求。
- **规则重复**：主文件与 `exploration-protocol.md` 各自维护提示词门 / 功能流程图规则，存在重复与漂移风险。

## What Changes

- **D1**：Pending 语义消歧：1.6 完成检测与自检仅将 `### Unresolved Decisions` 非空、未回答的 `### Business Validation`、未消解的 `[待确认]` 视为未决项；`### For Phase 2 Impact Analysis` 是 Phase 2 交接输入，不要求回答、不阻断完成，也不列入未决项门清单。
- **D2**：清理 7 处 `(NEW)` 结构标签；统一 CodeGraph 口径：`codegraph_explore`（含 `projectPath`）为主通道；`codegraph_files` / `codegraph_search` / `codegraph_context` / `codegraph_callers` / `codegraph_callees` 等仅在宿主暴露时可选，缺失不判不可用、不重复调用；修正 guidance、deep-analysis、multi-project-scan 与协议 1.2.1.5。
- **D3**：在 `explore-analysis.ts` 新增 `renderExploreCategoryAnalysisRules()`（Security / Architecture / Business / Impact 可执行检查项与证据要求），注入 `DEEP_ANALYSIS_FULL`；结果写入既有 `## Analysis` / `## Pending` / `## Decisions` / `## 功能实现细节` 容器，不新增门。
- **D4**：`EXPLORATION_PROTOCOL_FULL` 的 1.1.2 提示词门与 1.5.5 功能流程图规则改为插值共享源 `PROMPT_GATE_FULL` / `FLOWCHART_FULL`，保留本地执行要求；主文件保留 compact 摘要与既有交互行为。
- 同步测试、规格与 `skills/` 快照。

## Capabilities

### New Capabilities

无新增独立能力。

### Modified Capabilities

- `spec-workflow-skills`: 探索完成检测 Pending 语义消歧、CodeGraph 主通道口径统一、1.4 类目分析可执行清单、prompt/flowchart 门规则单一源去重。

## Impact

### Impact Analysis

| 符号 | 位置 | 直接上游影响 | 波及的测试面 | 改动要求 |
| :--- | :--- | :--- | :--- | :--- |
| `EXPLORATION_PROTOCOL_FULL` | `src/core/templates/workflows/spec-explore.ts:51` | 生成 `references/exploration-protocol.md` | `test/grill-paper-trail.test.ts`、`test/template-consistency.test.ts`、`test/skill-size-budget.test.ts`、`test/template-language.test.ts` | 1.6 Pending 语义 / 1.5.5 引用共享门源 / 结构标签清理 |
| `MULTI_PROJECT_SCAN_FULL` / `EXPLORATION_GUIDANCE` / `DEEP_ANALYSIS_FULL` | `src/core/templates/workflows/spec-explore.ts:709` / `:1022` / `:822` | 生成对应 references | `test/explore-analysis.test.ts`、`test/grill-paper-trail.test.ts`、`test/template-consistency.test.ts` | CodeGraph 主通道/可选工具口径统一；deep-analysis 注入类目分析清单 |
| `renderExploreSelfCheckRules` / `renderExploreCategoryAnalysisRules` | `src/core/templates/explore-analysis.ts:295` `[新建函数]` | 插入 protocol / deep-analysis references | `test/explore-analysis.test.ts`、`test/grill-paper-trail.test.ts` | Pending 未决语义细化；新增四类目可执行分析清单 |
| `spec-workflow-skills` 主规格 | `openspec/specs/spec-workflow-skills/spec.md` | 归档合并与验证 | `test/explore-analysis.test.ts`、`test/grill-paper-trail.test.ts` | 追加 4 条 Requirement 与 Scenario |

### 直接影响的文件

- `src/core/templates/explore-analysis.ts`: Pending 自检语义与类目分析清单渲染。
- `src/core/templates/workflows/spec-explore.ts`: 1.6 Pending 语义、1.2.1.5 / 1.4 / guidance 清理、protocol 1.1.2 / 1.5.5 共享门源引用、结构模板标签清理。
- `test/explore-analysis.test.ts`、`test/grill-paper-trail.test.ts`、`test/template-consistency.test.ts`、`test/skill-size-budget.test.ts`、`test/template-language.test.ts`: 回归锁。
- `skills/`、`package.json`、`CHANGELOG.md`、`README.md`: 快照与版本。

### 向后兼容

- 不新增阻塞门、不改门白名单与 grill ≤2 批；`For Phase 2 Impact Analysis` 从完成判定/未决项清单中排除，存量探索文件不迁移。
- 可选 CodeGraph 工具缺失不判索引不可用；主 SKILL 预算不变（所有改动在 references / 共享模块）。
- 去重后既有门提示词、纸迹校验、自检与模板语言断言保持通过。
