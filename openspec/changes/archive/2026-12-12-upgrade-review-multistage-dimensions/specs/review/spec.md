# review Specification

## Purpose

本能力规格由 `upgrade-review-multistage-dimensions` 扩展：`iagent-review` 的审查维度由五维升级为 R1-R9 单一源目录，并新增三阶段（design / implement / code）语义与分阶段证据形态。既有「变更关联检测」「提案与实现一致性检查」「结构层证据分工」三项需求保持不变。

## ADDED Requirements

### Requirement: 审查维度覆盖 R1-R9

`iagent-review` SHALL 以 `review-dimensions` 单一源呈现 R1-R9 九维审查项（正确性 / 前端 / 后端服务 / 数据库 / 数据安全 / 通用安全 / 性能 / 可维护性与规范 / 兼容性），并 MUST NOT 在正文另写维度清单副本。

#### Scenario: 正文引用维度骨架

- **WHEN** 生成 `iagent-review` 的技能正文
- **THEN** 正文呈现 R1-R9 的维度骨架与按需读取 references 的指引
- **AND** 逐维检查项细则位于 `references/review-dimensions.md`

#### Scenario: 旧五维措辞不残留

- **WHEN** 检查 `iagent-review` 正文
- **THEN** 不出现「五维度」旧清单措辞作为维度定义的唯一来源
- **AND** 原有五维的检查内容全部可在 R1-R9 中找到落点

### Requirement: 审查阶段语义

`iagent-review` SHALL 支持 `design` / `implement` / `code` 三个 `stage` 值，并在报告中逐阶段追加行；结论 MUST 落盘 `.openspec-tmp/pipeline-<change-name>/review-report.md`。

#### Scenario: 阶段标注

- **WHEN** 审查在设计、实现或代码阶段执行
- **THEN** 报告行标注对应 `stage`
- **AND** 汇总行给出 `status` 首值与 p0/p1/p2 计数

### Requirement: 审查报告兼容既有消费侧

汇总行的 `status` MUST 保持首值（`pass|not-applicable|fail`），既有归档就绪检查 MUST NOT 需要解析新增字段。

#### Scenario: 首值解析

- **WHEN** 归档就绪检查读取 `**summary**:` 行
- **THEN** 按 `status=` 后的首值判定
- **AND** 新增 `stage` / `p0` / `p1` / `p2` 字段被忽略而不会导致解析失败
