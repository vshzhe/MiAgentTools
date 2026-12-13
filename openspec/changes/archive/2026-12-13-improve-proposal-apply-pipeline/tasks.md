# Tasks: improve-proposal-apply-pipeline

## 1. apply 配置契约（`.iagent/config.yaml`）

- [x] 1.1 [代码] 新增 `apply:` 段解析：`concurrency` / `mergeAdjacent` / `maxParallelSubagents`，缺段取默认值，与 `compileCheck` 同模式 [N19]
  - 文件：`src/core/project-config.ts`
  - 验证：`node bin/iagent.js config show` 展示生效值；非法值回退告警
  - Spec Ref：apply-scheduling / apply 批调度配置契约
  - Scenario Ref：配置段缺失取默认值

- [x] 1.2 [代码] `openspec/config.yaml` 旧字段只读一次并 WARN，不采用其取值 [N19]
  - 文件：`src/core/project-config.ts`
  - 验证：单测断言旧位置读取后输出 WARN 且生效值来自默认
  - 依赖：1.1
  - Spec Ref：apply-scheduling / apply 批调度配置契约
  - Scenario Ref：旧配置位置只读告警

- [x] 1.3 [测试][单元][P0] 配置解析：缺段默认值、非法值回退（concurrency 0/负数/非整数、mergeAdjacent 非布尔）、旧位置 WARN [N19]
  - 文件：`test/project-config-apply.test.ts`
  - 验证：`pnpm test -- test/project-config-apply.test.ts`
  - 依赖：1.2
  - Spec Ref：apply-scheduling / apply 批调度配置契约
  - Scenario Ref：配置段缺失取默认值
  - Scenario Ref：非法配置值回退并告警
  - Scenario Ref：旧配置位置只读告警

- [x] 1.4 [使用说明] `.iagent/config.yaml` 默认模板补 `apply:` 注释段 [N19]
  - 文件：`src/core/project-config.ts`
  - 产出：`src/core/project-config.ts`
  - 验证：模板含 `apply:` 三字段注释且不改变既有字段
  - Spec Ref：apply-scheduling / apply 批调度配置契约
  - Scenario Ref：配置段缺失取默认值

## 2. CLI 结构化 taskList 与 batchPlan

- [x] 2.1 [代码] `TaskListItem` 增补结构化字段投影（`id` / `kind` / `testLevel` / `priority` / `specRefs` / `scenarioRefs` / `dependencies` / `files` / `outputs` / `group` / `nodeRefs`），复用 `parseTasks` [N16]
  - 文件：`src/commands/spec.ts`
  - 验证：`node bin/iagent.js spec instructions apply --change <name> --json` 输出含新字段
  - Spec Ref：spec-workflow-cli / Markdown task instructions and apply context
  - Scenario Ref：taskList 回显结构化字段
  - Scenario Ref：结构化字段缺失不影响既有消费方

- [x] 2.2 [代码] 新增 `BatchPlan` 类型与确定性派生函数：按 group 聚合、按 `依赖:` 与文件冲突划批、标串行约束 [N16]
  - 文件：`src/commands/spec.ts`
  - 验证：`instructions apply --json` 含可选 `batchPlan`；派生失败缺省
  - 依赖：2.1
  - Spec Ref：apply-scheduling / 确定性 batchPlan 派生
  - Scenario Ref：按依赖与文件冲突划分批次
  - Scenario Ref：无依赖信息时回退串行
  - Scenario Ref：batchPlan 缺失不阻断

- [x] 2.3 [测试][单元][P0] `taskList` 结构断言：测试/代码任务标签、Spec/Scenario Ref、依赖、文件、缺失字段缺省；既有 text/checked/indent 不变 [N16]
  - 文件：`test/spec-instructions-apply.test.ts`
  - 验证：`pnpm test -- test/spec-instructions-apply.test.ts`
  - 依赖：2.1
  - Spec Ref：spec-workflow-cli / Markdown task instructions and apply context
  - Scenario Ref：taskList 回显结构化字段
  - Scenario Ref：结构化字段缺失不影响既有消费方
  - Scenario Ref：batchPlan 随 apply 上下文返回

- [x] 2.4 [测试][单元][P1] `batchPlan` 派生断言：依赖分批、文件冲突串行、无依赖回退串行、缺失不抛错 [N16]
  - 文件：`test/spec-batch-plan.test.ts`
  - 验证：`pnpm test -- test/spec-batch-plan.test.ts`
  - 依赖：2.2
  - Spec Ref：apply-scheduling / 确定性 batchPlan 派生
  - Scenario Ref：按依赖与文件冲突划分批次
  - Scenario Ref：无依赖信息时回退串行
  - Scenario Ref：batchPlan 缺失不阻断

- [x] 2.5 [测试][功能][P1] 既有 Markdown 任务指令与 apply 上下文场景回归（五条既有场景） [N16]
  - 文件：`test/spec-instructions-apply.test.ts`
  - 验证：`pnpm test -- test/spec-instructions-apply.test.ts`
  - 依赖：2.3
  - Spec Ref：spec-workflow-cli / Markdown task instructions and apply context
  - Scenario Ref：Task instructions use Markdown
  - Scenario Ref：Apply context uses Markdown
  - Scenario Ref：apply JSON 返回 artifacts 与 applyRequires
  - Scenario Ref：apply 与 status 的 skip_specs 语义一致
  - Scenario Ref：instructions 的 resolvedOutputPath 可直接写入

## 3. 一致性判定接受不测清单

- [x] 3.1 [代码] `buildConformance` 新增可选入参：解析 tasks.md「不测清单」段，命中 Scenario 记为合法覆盖 [N10][N24]
  - 文件：`src/core/spec/validation/conformance.ts`
  - 验证：无清单时行为与引入前一致
  - Spec Ref：spec-conformance / 实现一致性三层判定
  - Scenario Ref：不测清单命中时不报缺测试
  - Scenario Ref：不测清单不豁免可测 Scenario

- [x] 3.2 [代码] 矩阵行 `status` 与报告注明「不测清单豁免」 [N10][N24]
  - 文件：`src/core/spec/validation/conformance.ts`
  - 验证：`iagent spec conformance --json` 矩阵含豁免标记
  - 依赖：3.1
  - Spec Ref：spec-conformance / 实现一致性三层判定
  - Scenario Ref：不测清单命中时不报缺测试

- [x] 3.3 [测试][单元][P0] 不测清单命中 / 可测场景不豁免 / 无清单行为不变 [N10][N24]
  - 文件：`test/spec-conformance.test.ts`
  - 验证：`pnpm test -- test/spec-conformance.test.ts`
  - 依赖：3.2
  - Spec Ref：spec-conformance / 实现一致性三层判定
  - Scenario Ref：不测清单命中时不报缺测试
  - Scenario Ref：不测清单不豁免可测 Scenario
  - Scenario Ref：无清单时行为不变

- [x] 3.4 [测试][功能][P1] 既有三层判定场景回归（缺证据 / 缺测试 / 三层覆盖 / 不猜测 / 大变更分批） [N10][N24]
  - 文件：`test/spec-conformance.test.ts`
  - 验证：`pnpm test -- test/spec-conformance.test.ts`
  - 依赖：3.3
  - Spec Ref：spec-conformance / 实现一致性三层判定
  - Scenario Ref：任务已勾选但缺少产出证据
  - Scenario Ref：Scenario 缺少测试任务
  - Scenario Ref：三层全部覆盖
  - Scenario Ref：缺少追溯引用不猜测
  - Scenario Ref：大变更矩阵分批

## 4. 制品生成协议与模板

- [x] 4.1 [代码] `TASKS_TEMPLATE` 增「不测清单」段说明；design 模板去重（`### 架构影响` 只写职责/影响/风险并引用 proposal） [N4][N5][N7][N8]
  - 文件：`src/core/spec/templates/index.ts`
  - 验证：`iagent spec instructions tasks --json` 模板含不测清单段；锚点不变
  - Spec Ref：artifact-generation-protocol / Shared Markdown artifact generation protocol
  - Scenario Ref：不可测场景汇总为不测清单
  - Scenario Ref：跨契约变更产 design 且职责去重

- [x] 4.2 [代码] `spec-propose` Step 4c 增加 design 触发判定与不测清单生成规则 [N4][N5][N7][N8]
  - 文件：`src/core/templates/workflows/spec-propose.ts`
  - 验证：生成正文含触发判据；尺寸预算内
  - 依赖：4.1
  - Spec Ref：artifact-generation-protocol / Shared Markdown artifact generation protocol
  - Scenario Ref：纯文档变更不产 design
  - Scenario Ref：跨契约变更产 design 且职责去重
  - Scenario Ref：不可测场景汇总为不测清单

- [x] 4.3 [测试][功能][P1] 协议与模板断言：依赖顺序、三锚点、终检顺序、协议共享、缺项目侧文件降级、校验失败可行动 [N4][N5][N7][N8]
  - 文件：`test/templates.test.ts`
  - 验证：`pnpm test -- test/templates.test.ts`
  - 依赖：4.1
  - Spec Ref：artifact-generation-protocol / Shared Markdown artifact generation protocol
  - Scenario Ref：Generate artifacts in dependency order
  - Scenario Ref：制品包含验证锚点
  - Scenario Ref：终检按固定顺序执行
  - Scenario Ref：Generation protocol is shared
  - Scenario Ref：目标项目缺项目侧协议文件时降级
  - Scenario Ref：Validation failure is actionable
  - Scenario Ref：纯文档变更不产 design
  - Scenario Ref：跨契约变更产 design 且职责去重
  - Scenario Ref：不可测场景汇总为不测清单

## 5. 内审技能收敛与阈值插值

- [x] 5.1 [代码] `spec-verify-proposal` 收敛为语义评分层：删除与 CLI 重复的结构判定细则，阈值与清单改插值 [N13]
  - 文件：`src/core/templates/workflows/spec-verify-proposal.ts`
  - 验证：正文含「确定性判定由 CLI 承担」；无独立阈值字面量作权威
  - Spec Ref：spec-verify-proposal / 提案验证门收敛为语义评分层
  - Scenario Ref：消费 CLI 确定性结论
  - Scenario Ref：确定性结论优先于语义
  - Scenario Ref：阈值来自单一源

- [x] 5.2 [代码] `proposal-review` 删除 Phase 8 量化评分，改为消费 `reportPath` [N13]
  - 文件：`src/core/templates/workflows/proposal-review.ts`
  - 验证：正文无独立评分阶段/总分公式副本
  - Spec Ref：spec-verify-proposal / proposal-review 深度复查不重复量化评分
  - Scenario Ref：消费 verify-proposal 报告
  - Scenario Ref：无独立评分阶段
  - Scenario Ref：报告缺失时降级

- [x] 5.3 [代码] `verify-checklist.ts` 阈值插值渲染 + 导出守护口径 [N13]
  - 文件：`src/core/templates/verify-checklist.ts`
  - 验证：`renderVerifyChecklist()` 输出含 `VERIFY_THRESHOLD` 数值
  - Spec Ref：verify-checklist-single-source / 验证清单单一源
  - Scenario Ref：阈值文本源自插值
  - Scenario Ref：阈值为单一可执行源

- [x] 5.4 [测试][功能][P0] 五处技能正文引用同一清单源；阈值文本与 `VERIFY_THRESHOLD` 一致；维度编号与公式不变 [N13]
  - 文件：`test/verify-checklist-single-source.test.ts`
  - 验证：`pnpm test -- test/verify-checklist-single-source.test.ts`
  - 依赖：5.1、5.2、5.3
  - Spec Ref：verify-checklist-single-source / 验证清单单一源
  - Scenario Ref：五个技能引用同一清单源
  - Scenario Ref：清单内容改动只改一处
  - Scenario Ref：阈值与编号保持不变
  - Scenario Ref：阈值文本源自插值
  - Scenario Ref：阈值为单一可执行源

- [x] 5.5 [测试][功能][P1] 内审收敛断言：verify-proposal 不重写结构判定、proposal-review 无 Phase 8 评分副本、报告缺失降级 [N13]
  - 文件：`test/proposal-review-convergence.test.ts`
  - 验证：`pnpm test -- test/proposal-review-convergence.test.ts`
  - 依赖：5.1、5.2
  - Spec Ref：spec-verify-proposal / 提案验证门收敛为语义评分层
  - Scenario Ref：spec-verify-proposal / 提案验证门收敛为语义评分层 / 消费 CLI 确定性结论
  - Scenario Ref：spec-verify-proposal / 提案验证门收敛为语义评分层 / 确定性结论优先于语义
  - Scenario Ref：spec-verify-proposal / 提案验证门收敛为语义评分层 / 阈值来自单一源
  - Spec Ref：spec-verify-proposal / proposal-review 深度复查不重复量化评分
  - Scenario Ref：spec-verify-proposal / proposal-review 深度复查不重复量化评分 / 消费 verify-proposal 报告
  - Scenario Ref：spec-verify-proposal / proposal-review 深度复查不重复量化评分 / 无独立评分阶段
  - Scenario Ref：spec-verify-proposal / proposal-review 深度复查不重复量化评分 / 报告缺失时降级

## 6. apply 技能正文与条件派发

- [x] 6.1 [代码] `APPLY_PHASE` 能力声明：条件派发需 `delegate`，缺失仅允许 inline 且不 strict 阻断 [N17][N18][N19]
  - 文件：`src/core/host-orchestration/workflows.ts`
  - 验证：`evaluatePhaseTransition` 在无 delegate 时仍允许 inline
  - Spec Ref：apply-scheduling / 条件多 agent 派发与 fail-safe 降级
  - Scenario Ref：条件不满足回退内联
  - Scenario Ref：派发关闭时纯内联

- [x] 6.2 [代码] `spec-apply` 批调度段：改读 `.iagent` 的 `apply:` 段、消费 batchPlan、条件派发段 + `${SUBAGENT_DISPATCH}` 白名单 [N17][N18][N19]
  - 文件：`src/core/templates/workflows/spec-apply.ts`
  - 验证：正文含三条件判定与 fail-safe 回退；`allowedTools` 与正文一致
  - 依赖：6.1
  - Spec Ref：spec-workflow-skills / spec-apply 派发协议与共享资源协议
  - Scenario Ref：主 agent 分批实现
  - Scenario Ref：批内并行只读
  - Scenario Ref：同文件串行写入
  - Scenario Ref：消费确定性 batchPlan
  - Scenario Ref：条件派发子代理
  - Scenario Ref：派发失败立即回退内联

- [x] 6.3 [代码] 并行写入安全边界段：不同文件同回合写、同文件串行、批前重叠检查 [N17][N18][N19]
  - 文件：`src/core/templates/workflows/spec-apply.ts`
  - 验证：正文含重叠检查与串行约束
  - 依赖：6.2
  - Spec Ref：apply-scheduling / 批内并行写入的安全边界
  - Scenario Ref：不同文件同回合写
  - Scenario Ref：同文件强制串行

- [x] 6.4 [测试][功能][P0] 条件派发判定与回退：三条件同时满足才派发、任一不满足/失败回退内联、maxParallelSubagents=1 完全关闭 [N17][N18][N19]
  - 文件：`test/spec-apply-dispatch.test.ts`
  - 验证：`pnpm test -- test/spec-apply-dispatch.test.ts`
  - 依赖：6.2
  - Spec Ref：apply-scheduling / 条件多 agent 派发与 fail-safe 降级
  - Scenario Ref：三条件满足时按单元派发
  - Scenario Ref：条件不满足回退内联
  - Scenario Ref：派发失败回退内联
  - Scenario Ref：派发关闭时纯内联

- [x] 6.5 [测试][功能][P0] 批调度与共享资源协议断言：batchPlan 消费、同文件串行、包复用/独立产出、进度表、指纹重建、阶段结论只追加、空值处置、fail-safe、单任务批、auto-mode、只读并行 [N17][N18][N19]
  - 文件：`test/spec-workflow-contract.test.ts`
  - 验证：`pnpm test -- test/spec-workflow-contract.test.ts`
  - 依赖：6.2、6.3
  - Spec Ref：spec-workflow-skills / spec-apply 派发协议与共享资源协议
  - Scenario Ref：主 agent 分批实现
  - Scenario Ref：批内并行只读
  - Scenario Ref：同文件串行写入
  - Scenario Ref：跨阶段复用 propose 产出的包
  - Scenario Ref：独立调用时按同一协议产出包
  - Scenario Ref：进度表跨批共享
  - Scenario Ref：指纹不一致时重建
  - Scenario Ref：阶段结论只追加
  - Scenario Ref：空值处置不留空不编造
  - Scenario Ref：包机制失效 fail-safe 降级
  - Scenario Ref：单任务批次直接实现
  - Scenario Ref：auto-mode 不豁免共享资源协议
  - Scenario Ref：消费确定性 batchPlan
  - Scenario Ref：条件派发子代理
  - Scenario Ref：派发失败立即回退内联

- [x] 6.6 [测试][功能][P1] 并行写入安全边界断言：不同文件可同回合、同文件强制串行、重叠检查存在 [N17][N18][N19]
  - 文件：`test/spec-workflow-contract.test.ts`
  - 验证：`pnpm test -- test/spec-workflow-contract.test.ts`
  - 依赖：6.3
  - Spec Ref：apply-scheduling / 批内并行写入的安全边界
  - Scenario Ref：不同文件同回合写
  - Scenario Ref：同文件强制串行

## 7. 快照、白名单与文档

- [x] 7.1 [代码] `pnpm build && pnpm generate:skills` 重新生成技能快照 [N19]
  - 文件：`skills/**`
  - 验证：`pnpm test -- test/skills-parity.test.ts` 通过
  - 依赖：6.2、4.2、5.1、5.2、5.3
  - Spec Ref：spec-workflow-skills / spec-apply 派发协议与共享资源协议
  - Scenario Ref：主 agent 分批实现

- [x] 7.2 [测试][单元][P0] `allowedTools` 白名单与正文一致（新增 `${SUBAGENT_DISPATCH}` 仅在确有派发段时出现） [N19]
  - 文件：`test/allowed-tools.test.ts`
  - 验证：`pnpm test -- test/allowed-tools.test.ts`
  - 依赖：7.1
  - Spec Ref：apply-scheduling / 条件多 agent 派发与 fail-safe 降级
  - Scenario Ref：三条件满足时按单元派发

- [x] 7.3 [测试][单元][P0] 技能尺寸预算：改动后各技能 ≤ 500 行且 ≤ 24,000 字符 [N19]
  - 文件：`test/skill-size-budget.test.ts`
  - 验证：`pnpm test -- test/skill-size-budget.test.ts`
  - 依赖：7.1
  - Spec Ref：verify-checklist-single-source / 验证清单单一源
  - Scenario Ref：阈值与编号保持不变

- [x] 7.4 [使用说明] `AGENTS.md` 同步分级执行表述（默认内联 + 条件派发、`apply:` 配置载体） [N19]
  - 文件：`AGENTS.md`
  - 产出：`AGENTS.md`
  - 验证：`pnpm test -- test/doc-anchors.test.ts` 通过
  - Spec Ref：apply-scheduling / apply 批调度配置契约
  - Scenario Ref：配置段缺失取默认值

### 流程节点承接

| 节点 | 承接 |
| :--- | :--- |
| N1-N3 探索落盘 / 迁移 / 建骨架 | 不变（既有 `spec-explore` / `spec-propose` / `spec:new`） |
| N4 起草 proposal | 4.1、4.2（proposal 影响表唯一化） |
| N5 design 触发判定 | 4.1、4.2 |
| N6 产 design（去重） | 4.1、4.2 |
| N7 不产 design | 4.1、4.2 |
| N8 tasks + 不测清单 | 4.1、4.2、3.1 |
| N9 partial 校验 / N11 strict / N12 handoff 包 | 不变（既有 propose 终检链） |
| N10 就绪门 | 3.1、3.3（覆盖判定接受不测清单） |
| N13 内联语义验证 | 5.1、5.2、5.3、5.4 |
| N14 门账本 / N15 设计确认门 | 不变（既有 workflow / apply 门） |
| N16 结构化 taskList + batchPlan | 2.1、2.2、2.4 |
| N17 条件多 agent 判定 | 6.1、6.2、6.4 |
| N18 派发合并 | 6.2、6.4 |
| N19 单 agent 批调度 | 1.1、1.2、1.4、6.2、6.3、6.5 |
| N20-N22 批后编译 / 增量审查 / 收尾编译 | 不变（既有 apply Step 6.5/6.6/8） |
| N23 补测 + 测试门 | 不变（既有 Step 8.11/9） |
| N24 一致性门 | 3.1、3.2、3.3 |
| N25 实现验证 / N26 实现后 review | 不变（既有 spec-verify / review） |

### Caller Updates

| 影响模块 | 承接任务 |
| :--- | :--- |
| `src/core/project-config.ts` | 1.1、1.2、1.4 |
| `src/commands/spec.ts` | 2.1、2.2 |
| `src/core/spec/validation/conformance.ts` | 3.1、3.2 |
| `src/core/spec/templates/index.ts` | 4.1 |
| `src/core/templates/workflows/spec-propose.ts` | 4.2 |
| `src/core/templates/workflows/spec-verify-proposal.ts` | 5.1 |
| `src/core/templates/workflows/proposal-review.ts` | 5.2 |
| `src/core/templates/verify-checklist.ts` | 5.3 |
| `src/core/host-orchestration/workflows.ts` | 6.1 |
| `src/core/templates/workflows/spec-apply.ts` | 6.2、6.3 |
| `skills/**` | 7.1 |
| `AGENTS.md` | 7.4 |

## 不测清单

无 —— 本变更全部 Scenario 均可由源码断言、模板文本断言或 CLI 输出测试覆盖，未产生需豁免的不可测场景。
