# Tasks: improve-explore-analysis-followup

## 1. 探索分析规则与自检增强

- [x] 1.1 [代码] 扩展 `renderExploreSelfCheckRules()`：硬约束 `source: D<n>` 来源校验、Pending / Unresolved Decisions 未决项门呈现、流程图节点与功能实现细节证据一致性（`无硬约束` 合法；缺项并入既有门） [N6] [N7]
  - 文件：`src/core/templates/explore-analysis.ts`
  - 验证：`pnpm build` 通过；自检文本被 `exploration-protocol.md` 引用
  - Spec Ref：spec-workflow-skills / 探索产物自检增强（硬约束 / Pending / 流程图-实现细节）

- [x] 1.2 [测试][单元][P0] 自检规则包含硬约束来源、Pending 呈现与流程图-实现细节一致性且不新增阻塞门 [N6]
  - 文件：`test/explore-analysis.test.ts`
  - 验证：`pnpm test -- test/explore-analysis.test.ts`
  - Spec Ref：spec-workflow-skills / 探索产物自检增强（硬约束 / Pending / 流程图-实现细节）
  - Scenario Ref：硬约束来源校验

- [x] 1.3 [测试][单元][P0] Pending / Unresolved Decisions 未决项在门中逐条呈现 [N7]
  - 文件：`test/grill-paper-trail.test.ts`
  - 验证：`pnpm test -- test/grill-paper-trail.test.ts`
  - Spec Ref：spec-workflow-skills / 探索产物自检增强（硬约束 / Pending / 流程图-实现细节）
  - Scenario Ref：Pending 未决项在门中呈现

- [x] 1.4 [测试][单元][P0] 功能流程图节点证据与功能实现细节一致性核对 [N6]
  - 文件：`test/explore-analysis.test.ts`
  - 验证：`pnpm test -- test/explore-analysis.test.ts`
  - Spec Ref：spec-workflow-skills / 探索产物自检增强（硬约束 / Pending / 流程图-实现细节）
  - Scenario Ref：流程图节点与功能实现细节一致性

## 2. spec-explore 与 spec-propose 模板集成

- [x] 2.1 [代码] 修正 `GRILL_PLAYBOOK_FULL` 1.3.2 追问原语：同批逐条列出、可逐项裁决、整批一次确认，移除「一次一个」 [N2] [N3]
  - 文件：`src/core/templates/workflows/spec-explore.ts`
  - 验证：`pnpm build` 通过；`references/grill-playbook.md` 1.3.2 口径更新
  - Spec Ref：spec-workflow-skills / Grill 追问口径与批量确认一致

- [x] 2.2 [代码] 清理 `DEEP_ANALYSIS_FULL`：移除两处 `（NEW）` 与 `Algorithm: generateFollowUpQuestions(...)` 伪代码，改写为可执行跟进问题清单并并入当前 grill 批量轮次 [N4] [N5]
  - 文件：`src/core/templates/workflows/spec-explore.ts`
  - 验证：`pnpm build` 通过；`references/deep-analysis.md` 无 `（NEW）` / `Algorithm:`
  - Spec Ref：spec-workflow-skills / 1.4 分析驱动跟进规则可执行化

- [x] 2.3 [代码] 在 `spec-propose.ts` Step 0.7 增加 `### Exploration Depth` / `tier` 最小只读消费指针（缺失 WARN 按 `standard`，不新增门） [N9]
  - 文件：`src/core/templates/workflows/spec-propose.ts`
  - 验证：`pnpm build` 通过；主流程与门结构不变
  - Spec Ref：spec-workflow-skills / spec-propose 消费探索深度分级结论

- [x] 2.4 [测试][单元][P0] 1.3.2 口径与批量确认一致且无「一次只问一个问题」表述 [N2]
  - 文件：`test/template-consistency.test.ts`
  - 验证：`pnpm test -- test/template-consistency.test.ts`
  - Spec Ref：spec-workflow-skills / Grill 追问口径与批量确认一致
  - Scenario Ref：批量确认口径一致

- [x] 2.5 [测试][单元][P0] 术语 / 追问不新增独立停点，总确认轮次不超过 2 批 [N2]
  - 文件：`test/template-consistency.test.ts`
  - 验证：`pnpm test -- test/template-consistency.test.ts`
  - Spec Ref：spec-workflow-skills / Grill 追问口径与批量确认一致
  - Scenario Ref：不新增逐问停顿

- [x] 2.6 [测试][单元][P0] deep-analysis 无 `（NEW）` / `Algorithm:` 且包含可执行跟进问题清单 [N4]
  - 文件：`test/explore-analysis.test.ts`
  - 验证：`pnpm test -- test/explore-analysis.test.ts`
  - Spec Ref：spec-workflow-skills / 1.4 分析驱动跟进规则可执行化
  - Scenario Ref：1.4 遗留标记与伪代码清理

- [x] 2.7 [测试][单元][P0] HIGH 跟进问题并入当前 grill 批量轮次（不新增停顿） [N4]
  - 文件：`test/grill-paper-trail.test.ts`
  - 验证：`pnpm test -- test/grill-paper-trail.test.ts`
  - Spec Ref：spec-workflow-skills / 1.4 分析驱动跟进规则可执行化
  - Scenario Ref：跟进问题并入当前批量

- [x] 2.8 [测试][单元][P0] spec-propose Step 0.7 读取 Exploration Depth 作为参考且不改写 / 不新增门 [N8] [N9]
  - 文件：`test/template-consistency.test.ts`
  - 验证：`pnpm test -- test/template-consistency.test.ts`
  - Spec Ref：spec-workflow-skills / spec-propose 消费探索深度分级结论
  - Scenario Ref：提案消费 Exploration Depth

- [x] 2.9 [测试][单元][P0] spec-propose 缺失 Exploration Depth 时 WARN 按 `standard` 不阻断 [N9]
  - 文件：`test/template-consistency.test.ts`
  - 验证：`pnpm test -- test/template-consistency.test.ts`
  - Spec Ref：spec-workflow-skills / spec-propose 消费探索深度分级结论
  - Scenario Ref：缺失 Exploration Depth 时降级

## 3. 回归锁、快照与交付

- [x] 3.1 [代码] 同步既有回归锁与冻结基线（`spec-propose` 文本增长 +175 在冻结基线登记并注明规格依据） [N1]
  - 文件：`test/skill-size-budget.test.ts`、`test/grill-paper-trail.test.ts`、`test/template-consistency.test.ts`
  - 验证：`pnpm test -- test/skill-size-budget.test.ts test/grill-paper-trail.test.ts test/template-consistency.test.ts`
  - Spec Ref：spec-workflow-skills / spec-propose 消费探索深度分级结论

- [x] 3.2 [代码] 执行 `pnpm build && pnpm generate:skills` 刷新 `skills/` 静态快照并使全量测试通过 [N1]
  - 文件：`skills/**`
  - 验证：`pnpm test` 全绿；`test/skills-parity.test.ts` 通过
  - Spec Ref：spec-workflow-skills / Grill 追问口径与批量确认一致

- [x] 3.3 [代码] 按实际实现影响面递增版本号并更新 CHANGELOG / README 版本示例（随功能提交） [N1]
  - 文件：`package.json`、`CHANGELOG.md`、`README.md`
  - 验证：`node bin/iagent.js version --json` 与写回结果一致
  - Spec Ref：spec-workflow-skills / Grill 追问口径与批量确认一致

### Caller Updates

| 影响模块 | 承接任务 |
| :--- | :--- |
| `src/core/templates/explore-analysis.ts` | 1.1 |
| `src/core/templates/workflows/spec-explore.ts` | 2.1 / 2.2 |
| `src/core/templates/workflows/spec-propose.ts` | 2.3 |
| `test/explore-analysis.test.ts` / `grill-paper-trail.test.ts` / `template-consistency.test.ts` | 1.2-1.4 / 2.4-2.9 / 3.1 |
| `test/skill-size-budget.test.ts` | 3.1 |
| `skills/**` | 3.2 |
| `package.json`、`CHANGELOG.md`、`README.md` | 3.3 |

## 不测清单

无（全部 Scenario 均可测）
