# Tasks: improve-explore-impl-detail

## 1. 共享探索镜头单一源

- [x] 1.1 [代码] 新增 `src/core/templates/grill-impl-detail.ts`，定义业务维度 / 逻辑维度 / 功能实现细节三层常量、主文件指针渲染函数与 references 全文（单一源，不重复 `divergence.ts` 五维） [N3]
  - 文件：`src/core/templates/grill-impl-detail.ts`
  - 验证：`pnpm build` 通过；导出常量与渲染函数被模板层引用
  - Spec Ref：spec-workflow-skills / 探索阶段三层实现细节探索镜头

- [x] 1.2 [测试][单元][P0] 三层维度清单与渲染输出来自共享单一源（无第二份副本） [N3]
  - 文件：`test/grill-impl-detail.test.ts`
  - 验证：`pnpm test -- test/grill-impl-detail.test.ts`
  - Spec Ref：spec-workflow-skills / 探索阶段三层实现细节探索镜头
  - Scenario Ref：维度清单单一源

## 2. spec-explore 探索集成

- [x] 2.1 [代码] 在 `GRILL_PLAYBOOK_FULL`（1.3）引用共享镜头：批量 1 叠加业务/逻辑维度，批量 2 保留 L4/L5；不新增第三个确认轮次，保留既有限定口径原文 [N4] [N8]
  - 文件：`src/core/templates/workflows/spec-explore.ts`
  - 验证：`pnpm build` 通过；`references/grill-playbook.md` 生成内容含镜头引用
  - Spec Ref：spec-workflow-skills / 探索阶段三层实现细节探索镜头

- [x] 2.2 [代码] 在 `EXPLORATION_PROTOCOL_FULL` 新增 `## 功能实现细节` 段模板、功能点清单字段与 1.5.5 前置完整性核对（缺项并入既有门、存量兼容 WARN、信息不足 / 提前结束降级） [N5] [N7] [N9]
  - 文件：`src/core/templates/workflows/spec-explore.ts`
  - 验证：`pnpm build` 通过；1.2 结构 / 1.5.5 门 / 1.6.5 兼容口径完整
  - Spec Ref：spec-workflow-skills / 探索产物功能实现细节段与完整性核对

- [x] 2.3 [代码] 在 `DEEP_ANALYSIS_FULL`（1.4/1.4.5）增加共享镜头指针，避免重复维度清单 [N4]
  - 文件：`src/core/templates/workflows/spec-explore.ts`
  - 验证：`pnpm build` 通过；`references/deep-analysis.md` 含镜头指针
  - Spec Ref：spec-workflow-skills / 探索阶段三层实现细节探索镜头

- [x] 2.4 [测试][单元][P0] 批量 1 追问包含业务 / 逻辑 / 实现细节镜头且不新增确认轮次 [N4] [N6]
  - 文件：`test/grill-paper-trail.test.ts`
  - 验证：`pnpm test -- test/grill-paper-trail.test.ts`
  - Spec Ref：spec-workflow-skills / 探索阶段三层实现细节探索镜头
  - Scenario Ref：批量 1 追问包含三层镜头

- [x] 2.5 [测试][单元][P0] 维度不适用（纯文档 / 纯配置 / 概念探讨）显式记「无」不虚构 [N4]
  - 文件：`test/template-consistency.test.ts`
  - 验证：`pnpm test -- test/template-consistency.test.ts`
  - Spec Ref：spec-workflow-skills / 探索阶段三层实现细节探索镜头
  - Scenario Ref：维度不适用时显式记「无」

- [x] 2.6 [测试][单元][P0] `## 功能实现细节` 段按功能点落盘并带证据 / 标记 [N5]
  - 文件：`test/grill-paper-trail.test.ts`
  - 验证：`pnpm test -- test/grill-paper-trail.test.ts`
  - Spec Ref：spec-workflow-skills / 探索产物功能实现细节段与完整性核对
  - Scenario Ref：功能实现细节段落盘并带证据

- [x] 2.7 [测试][单元][P0] 完整性核对缺项并入既有流程最终确认门呈现（不新增阻塞门） [N9] [N10] [N11]
  - 文件：`test/grill-paper-trail.test.ts`
  - 验证：`pnpm test -- test/grill-paper-trail.test.ts`
  - Spec Ref：spec-workflow-skills / 探索产物功能实现细节段与完整性核对
  - Scenario Ref：完整性缺项并入既有确认门

- [x] 2.8 [测试][单元][P0] 存量 exploration.md 无 `## 功能实现细节` 段时 WARN 按「无」处理 [N9]
  - 文件：`test/template-consistency.test.ts`
  - 验证：`pnpm test -- test/template-consistency.test.ts`
  - Spec Ref：spec-workflow-skills / 探索产物功能实现细节段与完整性核对
  - Scenario Ref：存量探索文件兼容

- [x] 2.9 [测试][单元][P0] 信息不足入 Pending / 用户提前结束记 user-shortened 不阻断 [N9]
  - 文件：`test/grill-paper-trail.test.ts`
  - 验证：`pnpm test -- test/grill-paper-trail.test.ts`
  - Spec Ref：spec-workflow-skills / 探索产物功能实现细节段与完整性核对
  - Scenario Ref：信息不足与用户提前结束降级

- [x] 2.10 [代码] 保持 1.1 / 1.1.5 / 1.2 前序检查点与既有阶段编号不变（本变更只在既有点位叠加镜头与段） [N2]
  - 文件：`src/core/templates/workflows/spec-explore.ts`
  - 验证：`pnpm build` 通过；既有检查点顺序与门数量未变化
  - Spec Ref：spec-workflow-skills / 探索产物功能实现细节段与完整性核对

- [x] 2.11 [测试][单元][P1] 新建功能无既有代码时以 `[新建]` / `[推断]` 标注预期产物且不编造 `文件:行` [N5]
  - 文件：`test/grill-paper-trail.test.ts`
  - 验证：`pnpm test -- test/grill-paper-trail.test.ts`
  - Spec Ref：spec-workflow-skills / 探索产物功能实现细节段与完整性核对
  - Scenario Ref：新建功能无既有代码标注预期产物

- [x] 2.12 [测试][单元][P1] 主文件与字符预算保持且细则下沉 references 按需读取 [N1]
  - 文件：`test/skill-size-budget.test.ts`
  - 验证：`pnpm test -- test/skill-size-budget.test.ts`
  - Spec Ref：spec-workflow-skills / 探索产物功能实现细节段与完整性核对
  - Scenario Ref：主文件与字符预算保持

- [x] 2.13 [测试][单元][P1] 用户拒绝流程最终确认门时记录未确认状态且不新增阻塞门 [N11]
  - 文件：`test/grill-paper-trail.test.ts`
  - 验证：`pnpm test -- test/grill-paper-trail.test.ts`
  - Spec Ref：spec-workflow-skills / 探索产物功能实现细节段与完整性核对
  - Scenario Ref：用户拒绝流程基准确认

## 3. debug 排查期接入

- [x] 3.1 [代码] 更新 `GRILL_DISCIPLINE_FULL`（§2.3）引用共享三层镜头并补充实现细节落盘；缺陷链路边界不变、不新增确认门 [N14]
  - 文件：`src/core/templates/workflows/debug.ts`
  - 验证：`pnpm build` 通过；`references/grill-discipline.md` 含镜头引用
  - Spec Ref：workflow-suite-skills / debug 排查期 grill 实现细节镜头

- [x] 3.2 [测试][单元][P0] debug §2.3 使用共享镜头且写入诊断记录 [N14]
  - 文件：`test/grill-paper-trail.test.ts`
  - 验证：`pnpm test -- test/grill-paper-trail.test.ts`
  - Spec Ref：workflow-suite-skills / debug 排查期 grill 实现细节镜头
  - Scenario Ref：排查期接入共享镜头

- [x] 3.3 [测试][单元][P0] 缺陷链路仍只覆盖异常 + 根因节点且不新增确认门 [N14]
  - 文件：`test/grill-paper-trail.test.ts`
  - 验证：`pnpm test -- test/grill-paper-trail.test.ts`
  - Spec Ref：workflow-suite-skills / debug 排查期 grill 实现细节镜头
  - Scenario Ref：缺陷链路边界不变

## 4. spec-update 偏差定位接入

- [x] 4.1 [代码] 更新 `spec-update.ts` Step 3 增加共享镜头指针，并在 `UPDATE_PROTOCOL_FULL` 回写清单 / `revision.md` 模板补充实现细节来源字段；保持六步内联零委派、不新建制品 [N15]
  - 文件：`src/core/templates/workflows/spec-update.ts`
  - 验证：`pnpm build` 通过；`references/update-protocol.md` 含镜头与字段
  - Spec Ref：spec-update / 偏差定位接入实现细节探索镜头

- [x] 4.2 [测试][单元][P0] Step 3 偏差定位使用共享镜头并将命中项落入回写清单 / `revision.md` [N15]
  - 文件：`test/spec-update-skill.test.ts`
  - 验证：`pnpm test -- test/spec-update-skill.test.ts`
  - Spec Ref：spec-update / 偏差定位接入实现细节探索镜头
  - Scenario Ref：偏差定位补充检查实现细节

- [x] 4.3 [测试][单元][P0] 镜头不适用记「无」；无结论走三出口且不委派 / 不新增确认门 [N15]
  - 文件：`test/spec-update-skill.test.ts`
  - 验证：`pnpm test -- test/spec-update-skill.test.ts`
  - Spec Ref：spec-update / 偏差定位接入实现细节探索镜头
  - Scenario Ref：镜头不适用与零委派边界

## 5. workflow / auto-workflow 透传与 spec-propose 消费

- [x] 5.1 [代码] 更新 `workflow.ts` 的 `PAPER_TRAIL_HANDOFF_FULL`（references/paper-trail-handoff.md），明确 `## 功能实现细节` 随 exploration.md 透传 [N12]
  - 文件：`src/core/templates/workflows/workflow.ts`
  - 验证：`pnpm build` 通过；`references/paper-trail-handoff.md` 含透传口径
  - Spec Ref：workflow-suite-skills / workflow 与 auto-workflow 透传功能实现细节

- [x] 5.2 [代码] 更新 `auto-workflow.ts` Phase 1 纸迹衔接口径，明确 `## 功能实现细节` 随 exploration.md 透传（不新增停点 / 门） [N12]
  - 文件：`src/core/templates/workflows/auto-workflow.ts`
  - 验证：`pnpm build` 通过；Phase 1 口径含实现细节透传
  - Spec Ref：workflow-suite-skills / workflow 与 auto-workflow 透传功能实现细节

- [x] 5.3 [代码] 在 `spec-propose.ts` 增加最小只读指针：读取 exploration.md 的 `## 功能实现细节` 作为 specs / design / tasks 证据源；缺失 WARN 按「无」处理，不新增门 [N13]
  - 文件：`src/core/templates/workflows/spec-propose.ts`
  - 验证：`pnpm build` 通过；主流程与门结构不变
  - Spec Ref：spec-workflow-skills / spec-propose 消费功能实现细节段

- [x] 5.4 [测试][单元][P0] workflow / auto-workflow Phase 1 透传 `## 功能实现细节` 且不改写或替代 [N12]
  - 文件：`test/template-consistency.test.ts`
  - 验证：`pnpm test -- test/template-consistency.test.ts`
  - Spec Ref：workflow-suite-skills / workflow 与 auto-workflow 透传功能实现细节
  - Scenario Ref：实现细节随探索文件透传

- [x] 5.5 [测试][单元][P0] 编排门白名单 / 门预算 / 停点不因透传新增 [N12]
  - 文件：`test/template-consistency.test.ts`
  - 验证：`pnpm test -- test/template-consistency.test.ts`
  - Spec Ref：workflow-suite-skills / workflow 与 auto-workflow 透传功能实现细节
  - Scenario Ref：门与停点预算不变

- [x] 5.6 [测试][单元][P0] spec-propose 只读消费 `## 功能实现细节` 作为证据来源且不改写 [N13]
  - 文件：`test/template-consistency.test.ts`
  - 验证：`pnpm test -- test/template-consistency.test.ts`
  - Spec Ref：spec-workflow-skills / spec-propose 消费功能实现细节段
  - Scenario Ref：提案生成消费功能实现细节

- [x] 5.7 [测试][单元][P0] spec-propose 缺 `## 功能实现细节` 段时 WARN 按「无」处理不阻断 [N13]
  - 文件：`test/template-consistency.test.ts`
  - 验证：`pnpm test -- test/template-consistency.test.ts`
  - Spec Ref：spec-workflow-skills / spec-propose 消费功能实现细节段
  - Scenario Ref：缺失功能实现细节段降级

## 6. 回归锁、快照与交付

- [x] 6.1 [代码] 同步既有回归锁与尺寸冻结基线（保留既有断言语义，仅按规格依据更新冻结字符基线并登记：auto_workflow +68 / spec_propose +111 / spec_update +151） [N1]
  - 文件：`test/grill-paper-trail.test.ts`、`test/template-consistency.test.ts`、`test/skill-size-budget.test.ts`、`test/spec-update-skill.test.ts`
  - 验证：`pnpm test -- test/grill-paper-trail.test.ts test/template-consistency.test.ts test/skill-size-budget.test.ts test/spec-update-skill.test.ts`
  - Spec Ref：spec-workflow-skills / 探索产物功能实现细节段与完整性核对

- [x] 6.2 [代码] 执行 `pnpm build && pnpm generate:skills` 刷新 `skills/` 静态快照并使全量测试通过 [N1]
  - 文件：`skills/**`
  - 验证：`pnpm test` 全绿；`test/skills-parity.test.ts` 通过
  - Spec Ref：spec-workflow-skills / 探索阶段三层实现细节探索镜头

- [x] 6.3 [代码] 按实际实现影响面递增版本号并更新 CHANGELOG / README 版本示例（随功能提交） [N1]
  - 文件：`package.json`、`CHANGELOG.md`、`README.md`
  - 验证：`node bin/iagent.js version --json` 与写回结果一致
  - Spec Ref：spec-workflow-skills / 探索阶段三层实现细节探索镜头

### Caller Updates

| 影响模块 | 承接任务 |
| :--- | :--- |
| `src/core/templates/grill-impl-detail.ts` | 1.1 |
| `src/core/templates/workflows/spec-explore.ts` | 2.1 / 2.2 / 2.3 / 2.10 |
| `src/core/templates/workflows/debug.ts` | 3.1 |
| `src/core/templates/workflows/spec-update.ts` | 4.1 |
| `src/core/templates/workflows/workflow.ts`、`auto-workflow.ts` | 5.1 / 5.2 |
| `src/core/templates/workflows/spec-propose.ts` | 5.3 |
| `test/*` | 1.2 / 2.4-2.9 / 2.11-2.13 / 3.2-3.3 / 4.2-4.3 / 5.4-5.7 / 6.1 |
| `skills/**` | 6.2 |
| `package.json`、`CHANGELOG.md`、`README.md` | 6.3 |

## 不测清单

无（全部 Scenario 均可测）
