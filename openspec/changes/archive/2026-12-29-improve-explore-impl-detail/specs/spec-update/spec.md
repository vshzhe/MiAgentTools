## ADDED Requirements

### Requirement: 偏差定位接入实现细节探索镜头

`iagent_spec_update` 第 3 步三方偏差定位（「既有提案 ↔ 实际实现 ↔ 用户现象」）SHALL 引用共享探索镜头 `src/core/templates/grill-impl-detail.ts` 的业务维度、逻辑维度与功能实现细节三层清单作为补充检查，并将命中项落入回写清单（命中章节 / 改写内容 / 改写原因）与 `revision.md`（根因 / 修订点 / 影响制品 / 来源）；MUST NOT 新建制品文件、MUST NOT 改变六步内联与零委派约束、MUST NOT 新增确认门（D1 / D4）。

偏差定位仍 SHALL 维持既有三出口（补充证据后继续 / 改用 `/iagent:debug` / 返回）；镜头维度不适用时 SHALL 显式记「无」，MUST NOT 虚构（D3 / D4）。

#### Scenario: 偏差定位补充检查实现细节

- **WHEN** `iagent_spec_update` 执行第 3 步偏差定位
- **THEN** 技能 SHALL 使用共享三层镜头补充检查偏差涉及的业务 / 逻辑 / 实现细节
- **AND** 命中项 SHALL 落入回写清单与 `revision.md`

#### Scenario: 镜头不适用与零委派边界

- **WHEN** 偏差涉及内容不适用三层镜头，或未得出高置信偏差结论
- **THEN** 不适用维度 SHALL 显式记「无」，无结论时 SHALL 走既有三出口暂停
- **AND** 技能 MUST NOT 委派其它技能、MUST NOT 新建制品、MUST NOT 新增确认门
