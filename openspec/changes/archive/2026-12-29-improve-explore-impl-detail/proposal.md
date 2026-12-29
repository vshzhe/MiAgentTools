## Why

当前 iagent 对 `grill-with-docs` 的集成主要集中在决策级追问与纸迹（术语 / ADR / 边界场景 / 硬约束），但在探索分析阶段缺少**业务维度**与**逻辑维度**的结构化追问，也缺少按功能点逐项捕获**功能实现细节**的机制：

- `spec-explore` 的 1.3 grill 仅以 L1-L5 五级决策追问与 1.3.4 的六个覆盖维度检查，未要求对每个功能点给出触发入口、输入输出、前置校验、核心处理步骤、数据读写、状态变更、失败处理/错误码、边界与并发、依赖与调用方、可观测性、测试要点等实现级细节。
- `debug` 的 §2.3 排查期 grill 纪律只保留术语冲突 / ADR / 边界场景 / 实时更新，没有与实现细节探索对齐。
- `spec-update` 的三方偏差定位没有探索镜头，修订时容易遗漏实现级细节。
- `workflow` / `auto-workflow` 的 Phase 1 虽委派给 `spec-explore`，但纸迹衔接口径与交接内容未显式携带 `## 功能实现细节`。
- `spec-propose` 只消费 Decisions / 边界场景 / 硬约束 / 功能流程图，未把实现细节清单作为 specs / design / tasks 的证据来源。

结果是探索阶段「问到了方向，但没有问到实现」，后续实现常出现细节不足、返工和遗漏；上游 grill-with-docs 自身也指出精确回答容易被后续步骤软化为弱散文（`D:\ai_workspace\mattpocock-skills\docs\engineering\grill-with-docs.md:55`）。

## What Changes

- **新增共享探索镜头单一源**（`[新建]` `src/core/templates/grill-impl-detail.ts`）：提供业务维度、逻辑维度、功能实现细节三层镜头清单与渲染函数，供 `spec-explore` / `debug` / `spec-update` 等模板引用，避免多模板手写副本。
- **`spec-explore` 探索能力增强**：
  - 在 `references/grill-playbook.md`（1.3）集成三层镜头：业务维度（业务目标与规则约束 / 角色与权限 / 状态机与流转 / 主流程与分支流程 / 业务数据与计算规则）、逻辑维度（处理流程与调用链 / 数据结构与契约 / 分支条件 / 异常与错误路径 / 并发与幂等、事务与时序 / 性能与容量边界）、功能实现细节（按功能点捕获 11 类实现要素）。
  - 探索产物新增 `## 功能实现细节` 附加段（按功能点清单），不可改写片段可进入 `## 硬约束`；1.5.5 前置增加实现细节完整性核对（并入既有流程最终确认门呈现，不新增阻塞门）。
  - 保留既有 L1-L5 批量口径（≤2 批确认、不新增第三轮）、纸迹三项校验、门预算与主文件/字符预算；维度不适用 / 用户提前结束 / 信息不足 / 存量探索文件均按 D3/D4 降级。
- **`workflow` / `auto-workflow` 集成口径**：Phase 1 委派 `spec-explore`（`mode=delegated`）的纸迹衔接口径透传 `## 功能实现细节`（唯一过桥载体仍为 `exploration.md`），不新增停点与门。
- **`debug` §2.3 排查期 grill 纪律**：引用同一三层镜头，在缺陷根因与修复方案中补充实现细节探索与落盘；缺陷链路仍只覆盖异常 + 根因节点，不展开完整业务流程。
- **`spec-update` Step 3 偏差定位**：接入同一三层镜头作为补充检查，结果落回写清单与 `revision.md`；保持六步内联、零委派、不新建制品。
- **`spec-propose` 最小只读指针**：在正文增加最小指针，生成 specs / design / tasks 时读取 `exploration.md` 的 `## 功能实现细节` 作为证据来源；不改变 propose 主流程与门。
- **规格与测试同步**：更新 `spec-workflow-skills` / `workflow-suite-skills` / `spec-update` 主规格，并新增/更新回归测试与 `skills/` 快照。

## Capabilities

### New Capabilities

无新增独立能力（能力增强并入既有规格）。

### Modified Capabilities

- `spec-workflow-skills`: `spec-explore` 集成业务 / 逻辑维度与功能实现细节探索镜头，新增 `## 功能实现细节` 探索产物段与完整性核对；`spec-propose` 最小只读消费该段。
- `workflow-suite-skills`: `debug` 排查期 grill 纪律接入三层镜头；`workflow` / `auto-workflow` Phase 1 纸迹衔接透传 `## 功能实现细节`。
- `spec-update`: Step 3 偏差定位接入三层镜头作为补充检查，结果落回写清单 / `revision.md`。

## Impact

### Impact Analysis

| 符号 | 位置 | 直接上游影响 | 波及的测试面 | 改动要求 |
| :--- | :--- | :--- | :--- | :--- |
| `grill-impl-detail`（新建共享镜头模块） | `src/core/templates/grill-impl-detail.ts` `[新建]` | 被 `spec-explore` / `debug` / `spec-update` 模板与 references 引用 | 新增 `test/grill-impl-detail.test.ts`；`test/template-consistency.test.ts` | 导出三层维度常量、渲染函数与 references 全文；单一源，无副作用 |
| `GRILL_PLAYBOOK_FULL` | `src/core/templates/workflows/spec-explore.ts:718` | 生成 `references/grill-playbook.md`，被主文件 1.3 引用；`spec-explore` 主协议 1.5.5 消费 | `test/grill-paper-trail.test.ts`、`test/template-consistency.test.ts`、`test/skill-size-budget.test.ts` | 集成共享镜头（业务/逻辑/实现细节）；保留既有批量确认与最低深度 L3 断言原文 |
| `EXPLORATION_PROTOCOL_FULL` | `src/core/templates/workflows/spec-explore.ts:42` | 生成 `references/exploration-protocol.md`；1.2 结构化格式、1.5.5 纸迹校验、1.8 回执 | `test/grill-paper-trail.test.ts`、`test/template-consistency.test.ts`、`test/skill-size-budget.test.ts` | 新增 `## 功能实现细节` 段模板与完整性核对 / 存量兼容 WARN；不改门预算与回执必填字段 |
| `DEEP_ANALYSIS_FULL` | `src/core/templates/workflows/spec-explore.ts:809` | 生成 `references/deep-analysis.md`，1.4 关键词分析与 1.4.5 实现深潜 | `test/template-consistency.test.ts` | 增加指向共享镜头的指针（不重复维度清单） |
| `GRILL_DISCIPLINE_FULL` | `src/core/templates/workflows/debug.ts:159` | 生成 `references/grill-discipline.md`；debug 主文件 §2.3 指针 `debug.ts:390`、2.4 诊断包 `debug.ts:398` | `test/grill-paper-trail.test.ts`、`test/template-consistency.test.ts` | 引用共享镜头并补充实现细节落盘；缺陷链路覆盖口径不变 |
| `getSpecUpdateSkillTemplate` | `src/core/templates/workflows/spec-update.ts:63` | Step 3 偏差定位（`spec-update.ts:84`）、回写清单门（`:86`）、`revision.md`（`:90`） | `test/spec-update-skill.test.ts`、`test/template-consistency.test.ts` | Step 3 增加镜头补充检查；更新 `references/update-protocol.md` 回写清单 / revision 模板字段；保持六步内联零委派 |
| `getWorkflowSkillTemplate` / `PAPER_TRAIL_HANDOFF_FULL` | `src/core/templates/workflows/workflow.ts:124`、`:146` | Phase 1 委派 `spec-explore`（`workflow.ts:172`）与 `references/paper-trail-handoff.md` | `test/stage-continuation.test.ts`、`test/template-consistency.test.ts` | 纸迹衔接口径透传 `## 功能实现细节`；不新增门与停点 |
| `getAutoWorkflowSkillTemplate` | `src/core/templates/workflows/auto-workflow.ts:17` | Phase 1 委派 `spec-explore`（`auto-workflow.ts:42`）与纸迹衔接口径（`:52`） | `test/stage-continuation.test.ts`、`test/template-consistency.test.ts` | 同步 `## 功能实现细节` 透传口径；不改变自动阶段停点 |
| `getSpecProposeSkillTemplate` | `src/core/templates/workflows/spec-propose.ts:20` | Step 0 迁移（`:52`）、探索文件传递（`:83`）、硬约束来源（`:224`）、流程基准消费（`:309`） | `test/template-consistency.test.ts`、`test/proposal-readiness-chain.test.ts` | 增加最小只读指针：读取 `## 功能实现细节` 作为 specs/design/tasks 证据源；缺失 WARN 按「无」处理，不改主流程与门 |
| `spec-workflow-skills` / `workflow-suite-skills` / `spec-update` 主规格 | `openspec/specs/.../spec.md` | 下游验证与归档合并 | `test/grill-paper-trail.test.ts`、`test/grill-impl-detail.test.ts` | 追加/更新 Requirement 与 Scenario，保留既有断言语义 |
| 生成快照 | `skills/` | `test/skills-parity.test.ts` | 快照一致性 | 改动后执行 `pnpm build && pnpm generate:skills` |

### 直接影响的文件

- `src/core/templates/grill-impl-detail.ts`: 新增共享镜头单一源（三层维度、渲染函数、references 全文）。
- `src/core/templates/workflows/spec-explore.ts`: grill playbook / 探索协议 / 深潜分析接入镜头与 `## 功能实现细节` 段。
- `src/core/templates/workflows/spec-propose.ts`: 最小只读指针消费 `## 功能实现细节`。
- `src/core/templates/workflows/debug.ts`: §2.3 grill 纪律接入镜头。
- `src/core/templates/workflows/spec-update.ts`: Step 3 偏差定位接入镜头。
- `src/core/templates/workflows/workflow.ts`: 纸迹衔接口径透传实现细节段。
- `src/core/templates/workflows/auto-workflow.ts`: 纸迹衔接口径透传实现细节段。
- `openspec/specs/spec-workflow-skills/spec.md`: 探索镜头、产物段、propose 指针需求。
- `openspec/specs/workflow-suite-skills/spec.md`: debug / workflow / auto-workflow 接入需求。
- `openspec/specs/spec-update/spec.md`: update 偏差定位镜头需求。
- `test/grill-impl-detail.test.ts` `[新建]`: 共享镜头维度与渲染断言。
- `test/grill-paper-trail.test.ts`、`test/template-consistency.test.ts`、`test/skill-size-budget.test.ts`、`test/spec-update-skill.test.ts`: 口径与预算回归锁同步。
- `skills/`: 模板变更后的静态快照（`pnpm generate:skills` 生成）。
- `package.json`、`CHANGELOG.md`、`README.md`: 版本号（5.15.0）与变更日志 / 版本示例更新（随功能提交）。

### 向后兼容

- 存量 `exploration.md` 无 `## 功能实现细节` 段时，消费方记 WARN 并按「无」处理，不阻断、不回溯迁移旧文件。
- 不改门白名单（`GATE_WHITELIST` 5 类）、不新增阻塞门、不新增 grill 第三个确认轮次；既有阶段编号、回执必填字段与 CLI 契约不变。
- `spec-update` 保持六步内联、零委派、不新建制品；`debug` 缺陷链路仍只覆盖异常 + 根因节点。
- 5 个技能主文件优先保持零增长 / 最小指针，细则下沉 `references/`；如主文件字符数增长，仅在 `tasks.md` 登记后同步 `test/skill-size-budget.test.ts` 冻结基线。
