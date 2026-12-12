## MODIFIED Requirements

### Requirement: 需求发散五维

探索与提案阶段 SHALL 以「影响面发散」作为**推理镜头**使用，覆盖五个维度：

| 维度 | 语义 |
| :--- | :--- |
| 直接影响 | 需求字面涉及的功能与文件 |
| 间接影响 | 共享工具 / 数据模型 / 配置 / 公共组件 / 既有调用方 |
| 契约影响 | API / CLI / 事件 / DB schema / 文件格式，含向后兼容判定 |
| 同类场景 | 同一模式的其他调用点；同类功能是否需要同步改动 |
| 非功能影响 | 性能 / 并发 / 权限 / 可观测性 / 多语言与多平台 |

- 五维是**推理方法**，MUST NOT 作为独立制品落盘（不再产出 `## 需求发散` 段）
- 发散结论 MUST 归入既有容器：决策型结论进 `## Decisions`；非功能与边界结论进 `## 边界场景`；符号级影响进 proposal `### Impact Analysis`
- 结论条目 MUST 带证据位置（`文件:行` 或 类.方法）；新建项标 `[新建]` 并写明预期产物；推断项标 `[推断]`
- 无法追溯证据且非新建/推断的条目 MUST NOT 进入任何容器

#### Scenario: 五维作为推理镜头

- **WHEN** 探索进入 grill L4-L5 或提案执行影响分析
- **THEN** SHALL 按五维推理影响面，并把结论写入 `## Decisions` / `## 边界场景` / `### Impact Analysis` 之一，MUST NOT 新建独立发散段

#### Scenario: 结论无内容时不必留痕

- **WHEN** 某维度推理后确认无影响
- **THEN** SHALL NOT 为该维度产出占位条目；就绪门不因缺少该维度条目而判 fail

#### Scenario: 存量独立段静默忽略

- **WHEN** 存量变更的 `exploration.md` 仍含 `## 需求发散` 段
- **THEN** SHALL 视为普通未知段落忽略，不产生诊断、不阻断就绪门、不要求迁移

#### Scenario: 五维齐备

- **WHEN** 探索按五维完成影响面推理
- **THEN** 五个维度 SHALL 各自得出带证据的结论或确认无影响，结论 SHALL 写入既有容器

#### Scenario: 维度留空即视为缺失

- **WHEN** 某维度推理后既无结论也未确认无影响
- **THEN** 该维度 SHALL 视为推理未完成，SHALL 在继续前补齐，MUST NOT 以占位条目通过

#### Scenario: 无发散内容时显式声明

- **WHEN** 该变更确无间接 / 契约 / 同类 / 非功能影响
- **THEN** 各维度结论 SHALL 记录「无影响」于 `## Decisions` 或 `## 边界场景`，就绪门不因缺少这些条目而判 fail

### Requirement: 发散产出的时机与呈现

`iagent_spec_explore`（delegated 模式）SHALL 在探索既有流程节点内完成影响面推理，MUST NOT 新增独立检查点编号：

- 五维推理 SHALL 嵌入 grill L4（跨决策一致性）与 L5（边界场景）两个既有追问批次
- 影响面结论 SHALL 与 1.5.5 功能流程图**同一轮呈现**（不新增用户停顿）
- 用户修改流程图时 SHALL 重新评估受影响维度并把结论写回对应容器
- 推理方法细则 SHALL 下沉 `references/divergence-analysis.md`，主 SKILL.md 只保留指针与硬约束

#### Scenario: 合并呈现不新增停点

- **WHEN** 探索走到流程最终确认门
- **THEN** 流程图、节点清单与影响面结论 SHALL 在一次呈现中给出，用户一次确认

#### Scenario: 修改流程图后重新评估

- **WHEN** 用户在流程门修改了流程图
- **THEN** 技能 SHALL 重新评估受影响维度并把更新后的结论写回既有容器，MUST NOT 保持陈旧结论

### Requirement: 就绪门第 5 判定 divergence

`buildReadiness`（`src/core/spec/validation/readiness.ts`）SHALL 保留第 5 判定 `divergence`，语义改为**影响承接**：

- **判定内容**：`proposal.md` 的 `## Impact` 下存在承接内容 —— `### Impact Analysis` 小节含非占位的符号级条目，或 `### 直接影响的文件` 含条目
- **输出**：`ReadinessCheck` 的 `id='divergence'`（保留，避免下游断链）、`label='影响承接'`、`status='pass'|'fail'|'skipped'`
- **MUST NOT** 读取或校验 `exploration.md` 的 `## 需求发散` 段
- **严格度**：新变更缺承接记 `error` 并使 `valid=false`；存量变更记 WARN 并 `status='skipped'`
- **skip_specs / legacyJson**：维持既有豁免口径（proposal 或 specs 缺失时 `skipped`）
- **MUST NOT** 改变 D1-D10 维度编号、90% 阈值或总分公式

#### Scenario: 新变更缺影响承接判 fail

- **WHEN** `created >= 2026-11-22` 的变更 proposal `## Impact` 下无任何承接内容
- **THEN** `divergence` 判定 SHALL 为 `fail`，`valid=false`，诊断指明缺失的承接位置

#### Scenario: 存量变更缺承接不阻断

- **WHEN** 存量变更 `## Impact` 下无承接内容
- **THEN** `divergence` 判定 SHALL 为 `skipped` 并记 WARN，`valid` 不受影响

#### Scenario: 判定 id 保持稳定

- **WHEN** 审阅 `validate --ready` 的 JSON 输出
- **THEN** `checks` SHALL 仍含 `structure` / `coverage` / `anchors` / `capabilities` / `divergence` 五项，`id` 字面量 MUST NOT 更名

#### Scenario: 新变更缺发散段判 fail

- **WHEN** 新变更的 proposal `## Impact` 下无任何承接内容
- **THEN** 第 5 判定 SHALL 为 `fail`，并以 `impact-handoff-missing` 诊断指明缺失位置

#### Scenario: 存量变更缺发散段不阻断

- **WHEN** 存量变更的 proposal `## Impact` 下无任何承接内容
- **THEN** 第 5 判定 SHALL 为 `skipped` 并记 `impact-handoff-missing-legacy` WARN，`valid` 不受影响

#### Scenario: 五维齐备判 pass

- **WHEN** proposal `## Impact` 下存在 `### Impact Analysis` 非占位条目或 `### 直接影响的文件` 条目
- **THEN** 第 5 判定 SHALL 为 `pass`

### Requirement: 发散结论的消费承接

三类消费方 SHALL 承接影响面推理结论：

1. `iagent_spec_propose` —— 在 proposal `## Impact` 下产出 `### Impact Analysis` 符号级表与 `### 直接影响的文件`，作为承接与验证证据源；MUST NOT 另产 `### 需求发散承接` 表
2. `iagent_workflow` / `iagent_auto_workflow` 的 Phase 2.0 —— 影响分析 SHALL 按五维归集，采用**一次广查询 + 分维归集**，MUST NOT 逐维重复调用 CodeGraph；CodeGraph 不可用或 busy 耗尽 SHALL 降级 Grep 估算并记 WARN，MUST NOT 阻塞提案
3. `iagent_debug` 的 2.2.3.5 排查深度分级 —— 信号 SHALL 保留「需求面扩展」（受影响模块是否超出原需求声明面），证据源改为 proposal `### Impact Analysis` 与 `### 直接影响的文件`

`iagent_spec_verify_proposal` 的 D2/D3 影响范围一致性检查 SHALL 以 `### Impact Analysis` 为证据源。

#### Scenario: propose 产出影响承接

- **WHEN** 探索产出了影响面结论
- **THEN** propose SHALL 在 `## Impact` 下产出符号级影响表与直接影响的文件，覆盖有影响的维度

#### Scenario: propose 产出承接表

- **WHEN** 探索产出了影响面结论
- **THEN** propose SHALL 在 `## Impact` 下产出承接内容，覆盖五维中出现影响的维度
- **AND** 承接位置 SHALL 为 `### Impact Analysis` 或 `### 直接影响的文件`，MUST NOT 为 `### 需求发散承接`

#### Scenario: Phase 2.0 一次广查询

- **WHEN** 父编排执行 Phase 2.0 影响分析
- **THEN** SHALL 以一次广查询获取符号与文件面，再按五维归集，MUST NOT 为每个维度单独发起查询

#### Scenario: debug 需求面扩展信号

- **WHEN** 排查发现受影响模块超出原需求声明的范围
- **THEN** 2.2.3.5 分级 SHALL 倾向深度路径并记录该信号

### Requirement: 发散段的验证维度边界

影响承接判定 SHALL **只做确定性存在性校验**（承接位置存在、含非占位条目），MUST NOT 含 AI 语义判定；影响面结论的**质量**由验证阶段的 D2/D3 以 `### Impact Analysis` 为证据来源评估。

#### Scenario: 就绪门不含语义判定

- **WHEN** 审阅 `readiness.ts` 的 `checkDivergence` 实现
- **THEN** SHALL 仅基于解析结果做存在性与非占位判定，MUST NOT 调用任何模型或启发式语义评分
