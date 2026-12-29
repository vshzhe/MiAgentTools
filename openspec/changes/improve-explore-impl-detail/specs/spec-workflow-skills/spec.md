## ADDED Requirements

### Requirement: 探索阶段三层实现细节探索镜头

`iagent_spec_explore` 在 1.3 grill-with-docs 追问中 SHALL 引用共享探索镜头单一源 `src/core/templates/grill-impl-detail.ts`，定义业务维度、逻辑维度与功能实现细节三层镜头，MUST NOT 在模板正文或 references 中手写第二份维度清单副本（D1 / D2）。

- **业务维度** SHALL 覆盖：业务目标与规则约束、角色与权限、状态机与流转、主流程与分支流程、业务数据与计算规则。
- **逻辑维度** SHALL 覆盖：处理流程与调用链、数据结构与契约（入参出参）、分支条件、异常与错误路径、并发与幂等 / 事务与时序、性能与容量边界。
- **功能实现细节** SHALL 按功能点 / 操作节点逐项捕获：触发入口、输入输出、前置校验、核心处理步骤、数据读写、状态变更、失败处理 / 错误码、边界与并发、依赖与调用方、可观测性、测试要点。

三层镜头 SHALL 嵌入既有 grill 批量 1（L1-L3）与批量 2（L4-L5）追问角度，MUST NOT 新增第三个用户确认轮次、MUST NOT 新增阻塞确认门；业务 / 逻辑 / 实现细节不适用（纯文档、纯配置或概念探讨）时 SHALL 显式记「无」，MUST NOT 虚构内容（D1-D3）。

#### Scenario: 批量 1 追问包含三层镜头

- **WHEN** `iagent_spec_explore` 执行 1.3 grill 批量 1（L1-L3）追问
- **THEN** 追问 SHALL 使用共享镜头的业务维度、逻辑维度与功能实现细节清单
- **AND** MUST NOT 新增第三个用户确认轮次

#### Scenario: 维度不适用时显式记「无」

- **WHEN** 探索对象为纯文档、纯配置或概念探讨，三层镜头不适用
- **THEN** 探索产物 SHALL 显式记录「无」
- **AND** MUST NOT 虚构实现细节或流程节点

#### Scenario: 维度清单单一源

- **WHEN** 生成 `spec-explore` 模板与 `references/grill-playbook.md`
- **THEN** 三层维度定义 SHALL 来自 `src/core/templates/grill-impl-detail.ts`
- **AND** 模板正文与 references MUST NOT 另写一份维度清单副本

### Requirement: 探索产物功能实现细节段与完整性核对

`iagent_spec_explore` 生成的探索产物 SHALL 包含 `## 功能实现细节` 附加段（按功能点清单，每条带 `文件:行` 证据或 `[新建]` / `[推断]` / `[待确认]` 标记）；已确认决策中的不可改写片段（顺序保证 / 否定式需求 / 数值型默认值）SHALL 逐条写入 `## 硬约束` 并带 `source: D<n>`（D3）。

1.5.5 流程最终确认门覆盖前 SHALL 执行实现细节完整性核对；缺项 SHALL 并入既有流程最终确认门呈现（补写 / 显式声明无），MUST NOT 新增阻塞确认门或单独用户停顿。维度不适用、无既有代码、用户提前结束、信息不足与存量探索文件场景 SHALL 按降级口径处理；存量探索文件无 `## 功能实现细节` 段时 SHALL 记 WARN 并按「无」处理，MUST NOT 阻断或回溯迁移旧文件。主文件行数 / 字符预算 MUST 保持，细则下沉 `references/`（D3 / D4）。

#### Scenario: 功能实现细节段落盘并带证据

- **WHEN** 探索形成功能点 / 操作节点清单
- **THEN** 探索产物 SHALL 写入 `## 功能实现细节` 段并逐功能点列出实现要素
- **AND** 每条 SHALL 带 `文件:行` 证据或 `[新建]` / `[推断]` / `[待确认]` 标记

#### Scenario: 完整性缺项并入既有确认门

- **WHEN** 1.5.5 前的实现细节完整性核对发现缺项
- **THEN** 缺项 SHALL 在既有流程最终确认门呈现并给出「补写 / 显式声明无」处置
- **AND** MUST NOT 新增阻塞确认门

#### Scenario: 存量探索文件兼容

- **WHEN** 消费方读取的存量 `exploration.md` 不含 `## 功能实现细节` 段
- **THEN** SHALL 记 WARN 并按「无」处理
- **AND** MUST NOT 阻断流程或回溯迁移旧文件

#### Scenario: 信息不足与用户提前结束降级

- **WHEN** 实现细节信息不足，或用户提前结束 grill
- **THEN** 信息不足项 SHALL 标 `[待确认]` / `[推断]` 进入 `## Pending` 且不阻断流程最终确认门
- **AND** 未覆盖维度 SHALL 在流程最终确认门显式列出并记 `user-shortened` 合法终态

#### Scenario: 新建功能无既有代码标注预期产物

- **WHEN** 探索对象为新建功能且没有既有代码可引用
- **THEN** 功能实现细节 SHALL 以 `[新建]` / `[推断]` 标注预期产物
- **AND** MUST NOT 编造 `文件:行`，暂不可定项 SHALL 进入 `## Pending`

#### Scenario: 主文件与字符预算保持

- **WHEN** 模板改动生成 `SKILL.md` 与 `references/*.md`
- **THEN** 主文件 SHALL 保持 ≤500 行且 ≤24,000 字符（`spec-explore` ≤250 行）
- **AND** 细则 SHALL 下沉 `references/` 按需读取，MUST NOT 增加默认上下文体积

#### Scenario: 用户拒绝流程基准确认

- **WHEN** 用户在流程最终确认门上拒绝或明确不表态
- **THEN** SHALL 记录未确认状态并允许提案降级为仅凭 exploration.md 生成
- **AND** MUST NOT 新增阻塞确认门或陷入死锁

### Requirement: spec-propose 消费功能实现细节段

`iagent_spec_propose` SHALL 在正文包含最小只读指针：生成 `specs` / `design` / `tasks` 时读取 `exploration.md` 的 `## 功能实现细节` 段作为证据来源；该段缺失时 SHALL 按「无」处理并记 WARN，MUST NOT 阻断生成；MUST NOT 改写该段、MUST NOT 改变 propose 主流程与门（D5）。

#### Scenario: 提案生成消费功能实现细节

- **WHEN** `iagent_spec_propose` 生成 specs / design / tasks 且 `exploration.md` 含 `## 功能实现细节`
- **THEN** 技能 SHALL 只读引用该段作为需求、设计与任务的证据来源
- **AND** MUST NOT 改写该段或新增确认门

#### Scenario: 缺失功能实现细节段降级

- **WHEN** `exploration.md` 不含 `## 功能实现细节` 段
- **THEN** 技能 SHALL 记 WARN 并按「无」处理
- **AND** 继续既有提案主流程，MUST NOT 阻断
