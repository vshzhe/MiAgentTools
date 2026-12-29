## ADDED Requirements

### Requirement: debug 排查期 grill 实现细节镜头

`iagent_debug` 的 §2.3 排查期 grill 纪律 SHALL 引用共享探索镜头 `src/core/templates/grill-impl-detail.ts` 的业务维度、逻辑维度与功能实现细节三层清单，并将发现写入诊断记录与 2.4「诊断 + 方案」确认包（D1 / D4）。

缺陷链路 SHALL 维持既有边界：只覆盖前置条件 → 触发 → 异常 → 根因，不展开被测功能完整业务流程；MUST NOT 新增确认门；缺陷场景不适用时 SHALL 显式记「无」，MUST NOT 虚构（D4）。

#### Scenario: 排查期接入共享镜头

- **WHEN** `iagent_debug` 执行 §2.3 排查期 grill 纪律
- **THEN** 技能 SHALL 使用共享三层镜头检查根因与修复方案涉及的业务 / 逻辑 / 实现细节
- **AND** 结论写入诊断记录（供 2.4 诊断包消费）

#### Scenario: 缺陷链路边界不变

- **WHEN** 技能产出 `## 功能流程图`（缺陷链路变体）
- **THEN** 节点 SHALL 只覆盖异常节点与根因节点
- **AND** MUST NOT 展开被测功能完整业务流程或新增确认门

### Requirement: workflow 与 auto-workflow 透传功能实现细节

`iagent_workflow` 与 `iagent_auto_workflow` 在 Phase 1 委派 `spec-explore`（`mode=delegated`）时，纸迹衔接口径 SHALL 明确 `exploration.md` 的 `## 功能实现细节` 段为探索→提案过桥内容之一并原样透传；MUST NOT 以对话摘要或回执正文替代 `exploration.md`，MUST NOT 新增确认门或停点，MUST NOT 重产整包（D1 / D5）。

#### Scenario: 实现细节随探索文件透传

- **WHEN** `workflow` 或 `auto-workflow` 完成 Phase 1 探索并进入 Phase 2
- **THEN** `exploration.md` 中的 `## 功能实现细节` 段 SHALL 原样随探索文件透传
- **AND** MUST NOT 改写该段或以对话摘要替代

#### Scenario: 门与停点预算不变

- **WHEN** `workflow` 或 `auto-workflow` 运行完整管线
- **THEN** 阶段确认门与停点 SHALL 保持既有白名单与预算
- **AND** MUST NOT 因实现细节透传新增阻塞门或用户停点
