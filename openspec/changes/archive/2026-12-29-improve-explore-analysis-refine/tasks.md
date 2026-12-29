# Tasks: improve-explore-analysis-refine

## 1. 共享探索分析规则

- [x] 1.1 [代码] 在 `explore-analysis.ts` 细化 `renderExploreSelfCheckRules()` Pending 呈现语义，并新增 `EXPLORE_CATEGORY_ANALYSIS` / `renderExploreCategoryAnalysisRules()` 四类目可执行分析清单 [N3] [N5]
  - 文件：`src/core/templates/explore-analysis.ts`
  - 验证：`pnpm build` 通过；导出函数供 `spec-explore.ts` 引用
  - Spec Ref：spec-workflow-skills / 1.4 类目分析可执行清单

- [x] 1.2 [测试][单元][P0] 自检 Pending 仅列未决项且不将 Phase 2 符号判为未决 [N5]
  - 文件：`test/explore-analysis.test.ts`
  - 验证：`pnpm test -- test/explore-analysis.test.ts`
  - Spec Ref：spec-workflow-skills / 探索完成检测的 Pending 未决语义
  - Scenario Ref：未决项仍在门中呈现

- [x] 1.3 [测试][单元][P0] 四类目分析清单来自共享单一源且含检查项 / 证据要求 [N3]
  - 文件：`test/explore-analysis.test.ts`
  - 验证：`pnpm test -- test/explore-analysis.test.ts`
  - Spec Ref：spec-workflow-skills / 1.4 类目分析可执行清单
  - Scenario Ref：四类目分析清单生成

- [x] 1.4 [测试][单元][P0] 类目分析结果归入既有容器且不新增确认门 [N3]
  - 文件：`test/grill-paper-trail.test.ts`
  - 验证：`pnpm test -- test/grill-paper-trail.test.ts`
  - Spec Ref：spec-workflow-skills / 1.4 类目分析可执行清单
  - Scenario Ref：类目分析结果归入既有容器

## 2. spec-explore 模板集成

- [x] 2.1 [代码] 1.6 完成检测与 1.5.5 自检 Pending 语义消歧：区分 `For Phase 2 Impact Analysis` 与未决项 [N4] [N5]
  - 文件：`src/core/templates/workflows/spec-explore.ts`
  - 验证：`pnpm build` 通过；protocol 1.6 与自检文本更新
  - Spec Ref：spec-workflow-skills / 探索完成检测的 Pending 未决语义

- [x] 2.2 [代码] 移除结构模板 7 处 `(NEW)` 标签；清理 multi-project-scan / exploration-guidance / deep-analysis / 协议 1.2.1.5 中旧 CodeGraph 工具口径，统一为 `codegraph_explore` 主通道 + 可选具名工具 [N2]
  - 文件：`src/core/templates/workflows/spec-explore.ts`
  - 验证：`pnpm build` 通过；生成 references 不含强制旧工具名或伪 CLI 示例
  - Spec Ref：spec-workflow-skills / 遗留结构标签与 CodeGraph 主通道口径统一

- [x] 2.3 [代码] 在 `DEEP_ANALYSIS_FULL` 注入 `${renderExploreCategoryAnalysisRules()}` [N3]
  - 文件：`src/core/templates/workflows/spec-explore.ts`
  - 验证：`pnpm build` 通过；`references/deep-analysis.md` 含四类目清单
  - Spec Ref：spec-workflow-skills / 1.4 类目分析可执行清单

- [x] 2.4 [代码] protocol 1.1.2 与 1.5.5 改用 `${PROMPT_GATE_FULL}` / `${FLOWCHART_FULL}` 共享源，保留本地执行要求；主文件 compact 摘要不变 [N5]
  - 文件：`src/core/templates/workflows/spec-explore.ts`
  - 验证：`pnpm build` 通过；protocol 与 prompt-gate / flowchart-gate 引用同源
  - Spec Ref：spec-workflow-skills / 提示词门与功能流程图规则共享单一源

- [x] 2.5 [测试][单元][P0] 仅含 Phase 2 符号时视为完成、未决项仍进门呈现 [N5]
  - 文件：`test/grill-paper-trail.test.ts`
  - 验证：`pnpm test -- test/grill-paper-trail.test.ts`
  - Spec Ref：spec-workflow-skills / 探索完成检测的 Pending 未决语义
  - Scenario Ref：仅含 Phase 2 符号时视为完成

- [x] 2.6 [测试][单元][P0] 结构模板无 `(NEW)` 标签且既有段落名保持 [N5]
  - 文件：`test/template-consistency.test.ts`
  - 验证：`pnpm test -- test/template-consistency.test.ts`
  - Spec Ref：spec-workflow-skills / 遗留结构标签与 CodeGraph 主通道口径统一
  - Scenario Ref：结构模板无遗留 NEW 标签

- [x] 2.7 [测试][单元][P0] 可选 CodeGraph 工具缺失时使用主通道不判索引不可用 [N2]
  - 文件：`test/template-consistency.test.ts`
  - 验证：`pnpm test -- test/template-consistency.test.ts`
  - Spec Ref：spec-workflow-skills / 遗留结构标签与 CodeGraph 主通道口径统一
  - Scenario Ref：可选 CodeGraph 工具缺失不判索引不可用

- [x] 2.8 [测试][单元][P0] 多项目扫描使用 `codegraph_explore` + `projectPath` 并保留可选工具降级 [N2]
  - 文件：`test/explore-analysis.test.ts`
  - 验证：`pnpm test -- test/explore-analysis.test.ts`
  - Spec Ref：spec-workflow-skills / 遗留结构标签与 CodeGraph 主通道口径统一
  - Scenario Ref：多项目扫描使用主通道

- [x] 2.9 [测试][单元][P0] protocol 1.1.2 与 1.5.5 使用共享门源（与 prompt-gate / flowchart-gate 同源） [N5]
  - 文件：`test/template-consistency.test.ts`
  - 验证：`pnpm test -- test/template-consistency.test.ts`
  - Spec Ref：spec-workflow-skills / 提示词门与功能流程图规则共享单一源
  - Scenario Ref：protocol 提示词门引用共享源

- [x] 2.10 [测试][单元][P0] protocol 1.5.5 功能流程图共享源且门预算 / 纸迹语义不变 [N5]
  - 文件：`test/template-consistency.test.ts`
  - 验证：`pnpm test -- test/template-consistency.test.ts`
  - Spec Ref：spec-workflow-skills / 提示词门与功能流程图规则共享单一源
  - Scenario Ref：protocol 功能流程图引用共享源

- [x] 2.11 [代码] 保持探索回执字段（含 depthTier / paperTrailStatus / flowBaselineConfirmed）与 spec-propose 只读消费既有行为不变 [N6]
  - 文件：`src/core/templates/workflows/spec-explore.ts`、`src/core/templates/workflows/spec-propose.ts`
  - 验证：`pnpm build` 通过；相关回归锁通过
  - Spec Ref：spec-workflow-skills / 探索完成检测的 Pending 未决语义

## 3. 回归锁、快照与交付

- [x] 3.1 [代码] 同步既有回归锁（模板语言 / 尺寸预算 / skills 快照）并确保既有断言语义不放宽 [N1]
  - 文件：`test/skill-size-budget.test.ts`、`test/template-language.test.ts`、`test/skills-parity.test.ts`
  - 验证：`pnpm test -- test/skill-size-budget.test.ts test/template-language.test.ts test/skills-parity.test.ts`
  - Spec Ref：spec-workflow-skills / 提示词门与功能流程图规则共享单一源

- [x] 3.2 [代码] 执行 `pnpm build && pnpm generate:skills` 刷新 `skills/` 快照并使全量测试通过 [N1]
  - 文件：`skills/**`
  - 验证：`pnpm test` 全绿；`test/skills-parity.test.ts` 通过
  - Spec Ref：spec-workflow-skills / 1.4 类目分析可执行清单

- [x] 3.3 [代码] 按实际实现影响面递增版本号并更新 CHANGELOG / README 版本示例 [N1]
  - 文件：`package.json`、`CHANGELOG.md`、`README.md`
  - 验证：`node bin/iagent.js version --json` 与写回结果一致
  - Spec Ref：spec-workflow-skills / 1.4 类目分析可执行清单

### Caller Updates

| 影响模块 | 承接任务 |
| :--- | :--- |
| `src/core/templates/explore-analysis.ts` | 1.1 |
| `src/core/templates/workflows/spec-explore.ts` | 2.1 / 2.2 / 2.3 / 2.4 |
| `test/explore-analysis.test.ts` / `grill-paper-trail.test.ts` / `template-consistency.test.ts` | 1.2-1.4 / 2.5-2.10 / 3.1 |
| `test/skill-size-budget.test.ts` / `template-language.test.ts` | 3.1 |
| `skills/**` | 3.2 |
| `package.json`、`CHANGELOG.md`、`README.md` | 3.3 |

## 不测清单

无（全部 Scenario 均可测）
