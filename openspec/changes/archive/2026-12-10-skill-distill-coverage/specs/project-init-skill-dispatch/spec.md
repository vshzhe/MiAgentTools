## MODIFIED Requirements

### Requirement: 并发派发两侧生成侧技能

第 11 步 SHALL 按维度 `owner` 分派，而非固定「两侧」：

- `frontend` 维度 → `iagent_frontend_skill_gen`
- `service` 维度 → `iagent_backend_skill_gen`
- 其余 6 个跨切维度 → 第 11 步内联

宿主具备子代理派发能力时，两个生成侧维度 SHALL 同回合并发派发（MUST NOT 串行等待）；跨切维度由主 agent 内联、可在其内部按批处理；派发失败 SHALL 自动重试一次，仍失败 → 该维度降级内联。

覆盖矩阵判定为 `not-applicable` 的维度 MUST NOT 被派发，仅记报告。

#### Scenario: 仅派发适用维度

- **WHEN** 项目类型为 `cli-tool`，矩阵判定 `frontend` 不适用、`service` 适用
- **THEN** MUST NOT 派发 `iagent_frontend_skill_gen`
- **AND** SHALL 派发 `iagent_backend_skill_gen`

#### Scenario: 两生成侧并发

- **WHEN** `frontend` 与 `service` 均适用且宿主支持子代理
- **THEN** 两者 SHALL 同回合并发派发

#### Scenario: 派发失败降级内联

- **WHEN** 某生成侧派发重试一次后仍失败
- **THEN** 该维度 SHALL 由主 agent 内联执行并标注「降级路径（非并发）」
- **AND** MUST NOT 表述为已并发委派完成

#### Scenario: 具备子代理能力时并发派发

- **WHEN** project-init 执行到第 11 步且宿主具备子代理派发能力
- **THEN** 同一回合并发启动前端、后端两个子代理，各生成对应侧项目技能文件，委派输入仅含路径与结构化字段

### Requirement: 汇总报告

汇总报告 SHALL 由「逐侧」改为「逐维度 + 覆盖复核摘要」，至少含：

- 项目类型、置信度与关键证据
- 每维度：状态（`generated` / `not-applicable` / `skipped` / `failed` / `legacy`）、产出文件、C1-C6 结论
- 不适用维度的探测依据
- 覆盖复核结果：`expected` / `missing` / `notApplicable` / `legacy` 计数
- 降级与失败原因、冲突项

#### Scenario: 报告含覆盖复核摘要

- **WHEN** 蒸馏完成
- **THEN** 报告 SHALL 列出 `missing` 数量与具体维度
- **AND** `legacy` SHALL 列出存量侧别技能名称

#### Scenario: 未生成维度写明原因

- **WHEN** 某维度状态为 `not-applicable` 或 `skipped`
- **THEN** 报告 SHALL 给出探测依据或跳过原因
- **AND** MUST NOT 静默省略

#### Scenario: 报告呈现两侧结论与模板清单

- **WHEN** 第 11 步执行完成（含部分失败情形）
- **THEN** 报告逐侧列出产物与结论，未生成侧写明原因，前端侧含设计模板清单或未生成依据

### Requirement: 固定顺序保持

项目类型判定 SHALL 位于第 11 步内部第 1-3 位（读基线 → 类型 → 矩阵），MUST 在维度证据采集之前完成；覆盖清单落盘 SHALL 位于全部维度处理之后、汇总报告之前。

第 11 步整体位置不变（五类文档 → AGENTS.md → context → 规则蒸馏 → config rules 对齐 → 技能蒸馏）。

#### Scenario: 类型判定先于证据采集

- **WHEN** 执行第 11 步
- **THEN** 项目类型与覆盖矩阵 SHALL 在首个维度的证据采集之前确定

#### Scenario: 覆盖清单晚于全部维度

- **WHEN** 全部维度处理完毕
- **THEN** 覆盖清单 SHALL 在汇总报告之前写出

#### Scenario: 技能蒸馏在规则蒸馏之后

- **WHEN** project-init 执行第 11 步
- **THEN** 派发输入引用的第 9/10 步产物（config context、rules 文件）已存在，顺序断言可在模板正文中核验
