# Tasks: improve-explore-analysis-refine3

## 1. 探索指引与协议对齐

- [x] 1.1 [代码] 重写 `EXPLORATION_GUIDANCE` 为当前 iagent 协议摘要，保留立场式探索与入口形态，移除旧 OpenSpec/旧探测冲突描述 [N1]
  - 文件：`src/core/templates/workflows/spec-explore.ts`
  - 验证：`pnpm build` 通过；`references/exploration-guidance.md` 含当前流程要点且无旧强制探测描述
  - Spec Ref：spec-workflow-skills / 探索指引与当前协议对齐

- [x] 1.2 [测试][单元][P0] 指引覆盖当前协议要点且保持立场式定位 [N1]
  - 文件：`test/template-consistency.test.ts`
  - 验证：`pnpm test -- test/template-consistency.test.ts`
  - Spec Ref：spec-workflow-skills / 探索指引与当前协议对齐
  - Scenario Ref：指引覆盖当前协议要点

- [x] 1.3 [测试][单元][P1] 指引保持自由探索立场与「提议保存发现、用户决定」纪律 [N1]
  - 文件：`test/explore-analysis.test.ts`
  - 验证：`pnpm test -- test/explore-analysis.test.ts`
  - Spec Ref：spec-workflow-skills / 探索指引与当前协议对齐
  - Scenario Ref：指引保持立场式定位

## 2. 协议收敛与门语义增强

- [x] 2.1 [代码] protocol 1.1.2 / 1.5.5 移除内联 `PROMPT_GATE_FULL` / `FLOWCHART_FULL` 全文，改为共享源 + `Read references/prompt-gate.md` / `flowchart-gate.md` 指针；清理「需求发散」旧词 [N5] [N6]
  - 文件：`src/core/templates/workflows/spec-explore.ts`
  - 验证：`pnpm build` 通过；协议体积下降且保留本地执行要求/纸迹/自检/设计审查段
  - Spec Ref：spec-workflow-skills / 协议门规则按需引用共享源

- [x] 2.2 [代码] 1.2.0.5 能力记忆注入增强：多能力匹配、要点注入、过时/冲突处理与来源标注 [N2]
  - 文件：`src/core/templates/workflows/spec-explore.ts`
  - 验证：`pnpm build` 通过；protocol 1.2.0.5 含多能力/过时/冲突/要点限制
  - Spec Ref：spec-workflow-skills / 能力级探索记忆注入增强

- [x] 2.3 [代码] 1.6.6 聚合一致性门增加 `## 硬约束` 来源一致性、互斥与决策矛盾检查（默认直通不变） [N6]
  - 文件：`src/core/templates/workflows/spec-explore.ts`
  - 验证：`pnpm build` 通过；protocol 1.6.6 含硬约束检查且默认直通/三类硬冲突口径保留
  - Spec Ref：spec-workflow-skills / 聚合一致性门硬约束冲突检查

- [x] 2.4 [测试][单元][P0] protocol 提示词门只保留指针与本地要求，不内联 full gate [N5]
  - 文件：`test/template-consistency.test.ts`
  - 验证：`pnpm test -- test/template-consistency.test.ts`
  - Spec Ref：spec-workflow-skills / 协议门规则按需引用共享源
  - Scenario Ref：protocol 提示词门只保留指针与本地要求

- [x] 2.5 [测试][单元][P0] protocol 功能流程图门只保留指针与本地要求且无旧词「需求发散」 [N5]
  - 文件：`test/template-consistency.test.ts`
  - 验证：`pnpm test -- test/template-consistency.test.ts`
  - Spec Ref：spec-workflow-skills / 协议门规则按需引用共享源
  - Scenario Ref：protocol 功能流程图门只保留指针与本地要求

- [x] 2.6 [测试][单元][P0] 多能力记忆匹配与要点注入（注明能力名/来源路径） [N2]
  - 文件：`test/explore-analysis.test.ts`
  - 验证：`pnpm test -- test/explore-analysis.test.ts`
  - Spec Ref：spec-workflow-skills / 能力级探索记忆注入增强
  - Scenario Ref：多能力匹配与要点注入

- [x] 2.7 [测试][单元][P0] 过时记忆仅参考、与代码冲突入 Pending 不静默采信 [N2]
  - 文件：`test/grill-paper-trail.test.ts`
  - 验证：`pnpm test -- test/grill-paper-trail.test.ts`
  - Spec Ref：spec-workflow-skills / 能力级探索记忆注入增强
  - Scenario Ref：过时与冲突记忆处理

- [x] 2.8 [测试][单元][P0] 聚合门检查硬约束来源/互斥/与决策矛盾且硬冲突暂停 [N6]
  - 文件：`test/grill-paper-trail.test.ts`
  - 验证：`pnpm test -- test/grill-paper-trail.test.ts`
  - Spec Ref：spec-workflow-skills / 聚合一致性门硬约束冲突检查
  - Scenario Ref：硬约束来源与互斥检查

- [x] 2.9 [测试][单元][P0] 无硬冲突默认直通且门预算 / 三类硬冲突口径不变 [N6]
  - 文件：`test/template-consistency.test.ts`
  - 验证：`pnpm test -- test/template-consistency.test.ts`
  - Spec Ref：spec-workflow-skills / 聚合一致性门硬约束冲突检查
  - Scenario Ref：默认直通与门预算不变

- [x] 2.10 [代码] 保持 1.4 类目分析清单与 CodeGraph 主通道/复用既有行为不变 [N3]
  - 文件：`src/core/templates/workflows/spec-explore.ts`
  - 验证：`pnpm build` 通过；相关 references 仍正确引用
  - Spec Ref：spec-workflow-skills / 探索指引与当前协议对齐

- [x] 2.11 [代码] 保持 grill 批量确认与探索产物写入既有行为不变 [N4]
  - 文件：`src/core/templates/workflows/spec-explore.ts`
  - 验证：`pnpm build` 通过；既有回归锁通过
  - Spec Ref：spec-workflow-skills / 探索指引与当前协议对齐

## 3. 回归锁、快照与交付

- [x] 3.1 [代码] 同步既有回归锁（模板语言 / 尺寸预算 / 引用断言；spec_explore +3 在冻结基线登记）且不放宽既有断言 [N1]
  - 文件：`test/template-language.test.ts`、`test/skill-size-budget.test.ts`、`test/template-consistency.test.ts`
  - 验证：`pnpm test -- test/template-language.test.ts test/skill-size-budget.test.ts test/template-consistency.test.ts`
  - Spec Ref：spec-workflow-skills / 协议门规则按需引用共享源

- [x] 3.2 [代码] 执行 `pnpm build && pnpm generate:skills` 刷新 `skills/` 快照并使全量测试通过 [N1]
  - 文件：`skills/**`
  - 验证：`pnpm test` 全绿；`test/skills-parity.test.ts` 通过
  - Spec Ref：spec-workflow-skills / 协议门规则按需引用共享源

- [x] 3.3 [代码] 按实际实现影响面递增版本号并更新 CHANGELOG / README 版本示例 [N1]
  - 文件：`package.json`、`CHANGELOG.md`、`README.md`
  - 验证：`node bin/iagent.js version --json` 与写回结果一致
  - Spec Ref：spec-workflow-skills / 协议门规则按需引用共享源

### Caller Updates

| 影响模块 | 承接任务 |
| :--- | :--- |
| `src/core/templates/workflows/spec-explore.ts` | 1.1 / 2.1 / 2.2 / 2.3 |
| `test/explore-analysis.test.ts` / `grill-paper-trail.test.ts` / `template-consistency.test.ts` | 1.2-1.3 / 2.4-2.9 / 3.1 |
| `test/template-language.test.ts` / `skill-size-budget.test.ts` | 3.1 |
| `skills/**` | 3.2 |
| `package.json`、`CHANGELOG.md`、`README.md` | 3.3 |

## 不测清单

无（全部 Scenario 均可测）
