## ADDED Requirements

### Requirement: Grill 追问口径与批量确认一致

`iagent_spec_explore` 的 `GRILL_PLAYBOOK_FULL` 1.3.2 追问原语 SHALL 与 1.3.4 两批批量确认口径一致（D1）：同一批内逐条列出待确认项并支持逐项裁决，整批一次确认；MUST NOT 再声明「一次只问一个问题，等回答」；grill 总确认轮次仍 SHALL 至多 2 批（L1-L3、L4-L5），最低深度 L3 保持不变。

#### Scenario: 批量确认口径一致

- **WHEN** 探索进入 1.3 grill 批量 1（L1-L3）或批量 2（L4-L5）
- **THEN** 追问原语 SHALL 表述为同批逐条列出、可逐项裁决、整批一次确认
- **AND** MUST NOT 保留「一次只问一个问题，等回答」表述

#### Scenario: 不新增逐问停顿

- **WHEN** 执行 grill 追问与术语精确化
- **THEN** 用户确认轮次总数 SHALL 不超过 2 批
- **AND** MUST NOT 为单个问题或单个术语新增独立确认停顿

### Requirement: 探索产物自检增强（硬约束 / Pending / 流程图-实现细节）

`iagent_spec_explore` 的 1.5.5 前置自检 SHALL 在既有结构 / 证据锚点 / 术语同步基础上（D2）补充：

- `## 硬约束` 每行 SHALL 带 `source: D<n>` 且对应 `D<n>` 存在于 `## Decisions`；显式固定字面量 `无硬约束` 为合法终态；
- `## Pending` / `### Unresolved Decisions` 中的未决项 SHALL 在既有流程最终确认门逐条列出；
- 功能流程图每个节点的证据位置 SHALL 非空，并与 `## 功能实现细节` 按功能点的证据一致（缺对应行须显式声明「无」）。

缺项 SHALL 并入既有流程最终确认门呈现（补写 / 显式声明无），MUST NOT 新增阻塞确认门或单独用户停顿。

#### Scenario: 硬约束来源校验

- **WHEN** `## 硬约束` 条目缺少 `source: D<n>` 或引用的 `D<n>` 不在 `## Decisions` 中
- **THEN** 自检 SHALL 将其列为缺项并入既有流程最终确认门呈现
- **AND** 段内为固定字面量 `无硬约束` 时 MUST NOT 判为缺项

#### Scenario: Pending 未决项在门中呈现

- **WHEN** `## Pending` 或 `### Unresolved Decisions` 存在未决条目
- **THEN** 流程最终确认门 SHALL 逐条列出这些未决项并等待用户处置
- **AND** MUST NOT 静默忽略未决项或新增阻塞门

#### Scenario: 流程图节点与功能实现细节一致性

- **WHEN** 1.5.5 前置自检执行功能流程图与 `## 功能实现细节` 核对
- **THEN** 每个流程图节点 SHALL 具备非空证据位置并与功能实现细节证据一致（或显式声明「无」）
- **AND** 不一致项 SHALL 并入既有流程最终确认门呈现

### Requirement: 1.4 分析驱动跟进规则可执行化

`iagent_spec_explore` 的 `DEEP_ANALYSIS_FULL` 1.4 SHALL 移除遗留的 `（NEW）` 标记与 `Algorithm: generateFollowUpQuestions(analysisResults)` 伪代码，改为可保持的「分析驱动跟进问题」可执行清单（D3）：HIGH 优先级安全 / 架构 / 业务发现自动生成跟进问题并并入当前 grill 批量轮次；MEDIUM / LOW 仅在用户要求时展开；MUST NOT 新增确认停顿。

#### Scenario: 1.4 遗留标记与伪代码清理

- **WHEN** 生成 `references/deep-analysis.md`
- **THEN** 内容 MUST NOT 包含 `（NEW）` 标记或 `Algorithm: generateFollowUpQuestions(analysisResults)` 伪代码
- **AND** SHALL 包含可执行的「分析驱动跟进问题」清单

#### Scenario: 跟进问题并入当前批量

- **WHEN** 1.4 分析生成跟进问题
- **THEN** HIGH 优先级问题 SHALL 并入当前已开启的 grill 批量轮次
- **AND** MUST NOT 新增独立确认停顿

### Requirement: spec-propose 消费探索深度分级结论

`iagent_spec_propose` SHALL 在 Step 0.7 只读读取 `exploration.md` 的 `## Analysis > ### Exploration Depth` 的 `tier`（`light` / `standard` / `deep`）作为提案规模与验证强度参考（D4）；该段或 `tier` 缺失时 SHALL 记 WARN 并按 `standard` 处理，MUST NOT 阻断；MUST NOT 改写该段或新增确认门。

#### Scenario: 提案消费 Exploration Depth

- **WHEN** `iagent_spec_propose` 读取 `exploration.md` 且存在 `### Exploration Depth` 的 `tier`
- **THEN** 技能 SHALL 将 `tier` 作为提案规模与验证强度参考
- **AND** MUST NOT 改写该段或新增确认门

#### Scenario: 缺失 Exploration Depth 时降级

- **WHEN** `exploration.md` 不含 `### Exploration Depth` 或 `tier`
- **THEN** 技能 SHALL 记 WARN 并按 `standard` 处理
- **AND** 继续既有提案流程，MUST NOT 阻断
