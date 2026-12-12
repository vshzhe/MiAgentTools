## ADDED Requirements

### Requirement: 编排阶段影响面推理与承接

`iagent_workflow` 与 `iagent_auto_workflow` 的 Phase 2.0 影响分析 SHALL 以影响面五维作为归集镜头，MUST NOT 引用独立「需求发散」段或产出 `### 需求发散承接` 表：

- 影响分析 SHALL 采用**一次广查询 + 分维归集**：以一次 `codegraph_explore` 广查询（`maxFiles` ≤ 12）获取符号、文件与调用链，再按五维归集，MUST NOT 为每个维度单独发起查询
- CodeGraph 不可用或 busy 耗尽时 SHALL 降级 Grep 估算并记 WARN，MUST NOT 阻塞提案
- 分析结果 SHALL 写入 proposal `## Impact` 的 `### Impact Analysis` 与 `### 直接影响的文件`，以及 design `## Context` 的架构影响小节
- 探索产物含旧 `## 需求发散` 段时 SHALL 视为普通段落忽略，MUST NOT 报错或要求迁移

`iagent_debug` 的排查深度分级信号 (d)「需求面扩展」SHALL 保留，但其证据源改为 proposal `### Impact Analysis` 与 `### 直接影响的文件`（不再引用 `### 需求发散承接` 或 `## 需求发散` 段）。

#### Scenario: Phase 2.0 一次广查询分维归集

- **WHEN** 父编排执行 Phase 2.0 影响分析
- **THEN** SHALL 以一次广查询获取符号与文件面，再按五维归集，MUST NOT 为每个维度单独发起查询

#### Scenario: debug 需求面扩展信号证据源

- **WHEN** 排查发现受影响模块超出原需求声明的范围
- **THEN** 分级 SHALL 倾向深度路径，并把 proposal `### Impact Analysis` 作为对照证据源

#### Scenario: 旧发散段不阻断编排

- **WHEN** 探索文件仍含旧 `## 需求发散` 段
- **THEN** 编排器 SHALL 忽略该段并正常推进，MUST NOT 产生 WARN 或阻塞
