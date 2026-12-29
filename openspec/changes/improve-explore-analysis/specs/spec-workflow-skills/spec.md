## ADDED Requirements

### Requirement: 探索分析关键词单一源与中英文覆盖

`iagent_spec_explore` 的 1.2.2 新增/修改判定与 1.4 类目 / 子类目 / 修饰词检测 SHALL 共同引用共享关键词单一源 `src/core/templates/explore-analysis.ts`（D1），MUST NOT 在 `exploration-protocol.md` 与 `deep-analysis.md` 各自维护一份关键词表。

共享关键词源 SHALL 同时覆盖中文与英文关键词（Layer 1 类目 / Layer 2 子类目 / Layer 3 修饰词）；既有英文关键词命中行为与触发强度 MUST NOT 退化。

#### Scenario: 中文需求触发 1.4 类目分析

- **WHEN** 用户输入包含中文关键词（如「优化」「登录」「业务」「重构」）
- **THEN** 1.2.2 的新增/修改判定与 1.4 的类目 / 修饰词检测 SHALL 命中对应 Security / Architecture / Business / Impact 类目或 Scope.Modify 等修饰词
- **AND** 与既有英文关键词命中结果保持一致

#### Scenario: 关键词规则单一源

- **WHEN** 生成 `references/exploration-protocol.md` 与 `references/deep-analysis.md`
- **THEN** 两处关键词表 SHALL 来自 `src/core/templates/explore-analysis.ts` 的同一共享源
- **AND** 模板与 references MUST NOT 另写第二份关键词清单副本

#### Scenario: 既有英文命中行为保留

- **WHEN** 用户输入为既有英文关键词（如 `modify` / `security` / `add`）
- **THEN** 1.2.2 与 1.4 的既有类目 / 修饰词命中行为 SHALL 保持不变
- **AND** MUST NOT 因中英文合表改变触发强度

### Requirement: 探索深度分级与 CodeGraph 查询复用

`iagent_spec_explore` SHALL 在委托模式探索中执行确定性的**探索深度分级**（轻量 / 标准 / 深度），依据输入清晰度、新增或修改意图、既有符号命中与影响面范围判定（D4），并将分级结论与依据写入探索文件 `## Analysis > ### Exploration Depth`。探索回执 SHALL 携带 `depthTier` 字段（`light` / `standard` / `deep`）。

- **轻量路径**：跳过重复深度分析，但 SHALL 保留规则 / 技能基线、纸迹校验与流程最终确认门。
- **深度路径**：SHALL 强化 1.2.3 CodeGraph 深度分析、1.3.4.5 实现细节镜头与 1.4.5 实现深潜。
- **保守侧**：分级证据不足时 SHALL 取「标准」或「深度」；存量探索文件无分级声明时 SHALL 记 WARN 并按「标准」处理。

1.2.3 深度分析与 1.4 分析 SHALL 复用 1.2.1 基础扫描的一次 CodeGraph 广查询结果，仅对未覆盖缺口做增量查询（D3）；同一符号 MUST NOT 在 1.2.1 / 1.2.3 / 1.4 重复发起 CodeGraph 查询；跳过 / 降级 SHALL 在 exploration.md 留痕，CodeGraph 不可用 / busy / 锁冲突仍按既有出口降级。

#### Scenario: 深度分级判定与记录

- **WHEN** 委托模式探索完成关键词检测与基础扫描评估
- **THEN** 技能 SHALL 按确定性规则判定轻量 / 标准 / 深度并在 `## Analysis > ### Exploration Depth` 记录分级与依据
- **AND** 轻量路径 MUST NOT 跳过基线读取、纸迹校验与流程最终确认门

#### Scenario: 分级证据不足与存量兼容

- **WHEN** 分级所需证据不足，或读取的存量探索文件无深度分级声明
- **THEN** 证据不足 SHALL 取标准或深度保守侧；存量文件 SHALL 记 WARN 并按「标准」处理
- **AND** MUST NOT 静默降级为轻量或阻断流程

#### Scenario: 查询复用不重复调用

- **WHEN** 1.2.3 深度分析或 1.4 分析需要的符号已被 1.2.1 广查询覆盖
- **THEN** 技能 SHALL 复用既有结果，仅对未覆盖缺口发起增量查询
- **AND** 同一符号 MUST NOT 在 1.2.1 / 1.2.3 / 1.4 重复发起 CodeGraph 查询

#### Scenario: 查询复用下的 CodeGraph 降级

- **WHEN** CodeGraph 不可用、busy 或锁冲突
- **THEN** 技能 SHALL 沿用既有探测 / 锁阶梯 / busy 阶梯出口降级并记 WARN 或 `skipped-*` 留痕
- **AND** 复用规则 MUST NOT 阻塞降级或重复排队

#### Scenario: 探索回执携带深度分级

- **WHEN** 探索收束输出结构化回执
- **THEN** 回执 SHALL 携带 `depthTier`（`light` / `standard` / `deep`）字段
- **AND** 既有回执字段 `flowBaselineConfirmed` / `paperTrailStatus` 保持不变

#### Scenario: 纯文档与概念探讨降级为轻量

- **WHEN** 探索主题为纯文档、纯配置或概念探讨且未命中任何关键词类目
- **THEN** 深度分级 SHALL 取轻量并显式记录「无」
- **AND** 仍 SHALL 执行基线读取、纸迹校验与流程最终确认门，不虚构节点

#### Scenario: 新建功能无既有代码不强制深度

- **WHEN** 探索主题为新建功能且基础扫描未命中既有符号
- **THEN** 深度分级 SHALL NOT 强制进入深度路径
- **AND** 功能实现细节按 `[新建]` / `[推断]` 标注预期产物，不编造 `文件:行`

#### Scenario: 用户提前结束或拒绝不阻断

- **WHEN** 用户在 grill 或流程最终确认门上提前结束或拒绝
- **THEN** 技能 SHALL 记录 `user-shortened` 或未确认状态，深度分级与复用结论保持记录
- **AND** MUST NOT 阻断后继续流程或陷入死锁

### Requirement: 术语批量确认与即时写入

`iagent_spec_explore` 的 1.3.3 术语精确化 SHALL 将含糊术语的规范建议并入当前 grill 批量确认轮次随批呈现（D2）；用户确认后 SHALL 立即写入 `openspec/CONTEXT.md` 与 exploration.md 术语表，MUST NOT 延后落盘。术语确认 MUST NOT 产生超出 grill ≤2 批量轮次的额外用户停顿；同名术语冲突仍 SHALL 显式裁决。

#### Scenario: 术语随批确认并即时写入

- **WHEN** 当前 grill 批量轮次中识别出多个含糊术语
- **THEN** 技能 SHALL 按「每行一条」随该批次列出术语建议与定义
- **AND** 用户确认后 SHALL 立即写入 `CONTEXT.md` 与 exploration.md 术语表，不延后批量落盘

#### Scenario: 不新增术语停点

- **WHEN** 探索执行 grill 追问与术语精确化
- **THEN** 用户确认轮次总数 SHALL 不超过 2 批（L1-L3、L4-L5）
- **AND** MUST NOT 为单个术语新增独立确认停顿

### Requirement: 探索产物自检增强

`iagent_spec_explore` 的 1.5.5 前置校验 SHALL 在既有纸迹三项校验与实现细节完整性核对基础上，补充探索产物结构 / 证据锚点自检（D5）：`## Decisions` 每条带 `D<n>`、关键结论带 `文件:行` 证据或 `[新建]` / `[推断]` / `[待确认]` 标记、术语表已同步到 `CONTEXT.md`。缺项 SHALL 并入既有流程最终确认门呈现（给出「补写 / 显式声明无」两种处置），MUST NOT 新增阻塞确认门或单独用户停顿；自检通过时 `paperTrailStatus` 记为 `complete`，既有三段校验口径保持不变。

#### Scenario: 产物自检缺项并入既有门

- **WHEN** 1.5.5 前置自检发现 Decisions 缺少 `D<n>`、关键结论缺少 `文件:行` 证据锚点或术语表未同步到 `CONTEXT.md`
- **THEN** 缺项 SHALL 并入既有流程最终确认门呈现并给出「补写 / 显式声明无」处置
- **AND** MUST NOT 新增阻塞确认门或独立用户停点

#### Scenario: 产物自检通过

- **WHEN** Decisions / 证据锚点 / 术语同步三项自检均通过且纸迹与实现细节校验齐备
- **THEN** `paperTrailStatus` SHALL 记为 `complete` 并进入流程最终确认门
- **AND** 既有纸迹三项校验与实现细节完整性核对语义保持不变

#### Scenario: 主文件尺寸预算不变

- **WHEN** 生成 `iagent_spec_explore` 主 SKILL.md 与 references
- **THEN** 主文件 SHALL 保持既有尺寸（不突破 ≤250 行 / ≤24,000 字符）
- **AND** 新增规则细则 SHALL 下沉 references 按需读取

#### Scenario: 门预算与既有回归锁不变

- **WHEN** 本变更运行探索与测试
- **THEN** `GATE_WHITELIST` 仍为 5 类、grill 仍 ≤2 批量轮次、不新增阻塞确认门
- **AND** 既有回归锁断言语义 MUST NOT 被删除或放宽

#### Scenario: 下游承接兼容

- **WHEN** `spec-propose` 等下游读取含新内容的 `exploration.md`
- **THEN** 新增内容 SHALL 仅位于既有 `## Analysis` 容器中，既有段落名与消费契约不变
- **AND** 下游遇到缺失的新子节时 SHALL 记 WARN 按「无」处理，不阻断
