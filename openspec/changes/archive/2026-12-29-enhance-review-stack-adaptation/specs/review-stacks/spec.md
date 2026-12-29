## ADDED Requirements

### Requirement: 技术栈审查档案确定性派生

系统 SHALL 在 `src/core/templates/review-stacks.ts` 提供纯函数 `resolveReviewStacks`（D2）：输入扫描基线的 `signals.languages` 与 `signals.build[].facts`（`dep:<name>`），以 `.iagent/config.yaml` 的 `context` 文本为回退，确定性派生语言 / 框架画像（栈 id：`java`、`spring-boot`、`spring-mvc`、`mybatis`、`jpa`、`jsp-legacy`、`node-typescript`、`vue`、`react`、`express`、`nestjs`、`python`、`django`、`flask` 等）及其按 R1-R9 维度附加的检查项组。判定 MUST 为纯函数（无 I/O、同一输入恒得同一输出），MUST NOT 消费 `candidates`，MUST NOT 改变 R1-R9 维度编号。

#### Scenario: Java 项目派生 Java 技术栈档案
- **WHEN** 基线 `signals.languages` 含 `.java` 且 `build[].facts` 含 `dep:spring-boot`、`dep:mybatis`
- **THEN** `resolveReviewStacks` 结果包含 `java`、`spring-boot`、`mybatis` 栈且附带的检查项覆盖 MVC 分层 / 事务 / MyBatis 参数化 / 依赖漏洞等
- **AND** 结果为确定性输出（同输入两次调用完全一致）

#### Scenario: 基线缺失回退 context 关键词
- **WHEN** 基线缺失或 `signals.languages` / `build[].facts` 为空，但 `.iagent/config.yaml` 的 `context` 文本含 Java / Spring / MySQL 关键词
- **THEN** 结果按 context 回退派生 `java` 等栈，并在 `warnings` 中记录回退告警

#### Scenario: 未知技术栈仅保留通用检查
- **WHEN** 基线无任何可识别语言扩展名或依赖事实，且 context 为空
- **THEN** `stacks` 为空、`warnings` 非空，不误判任何维度为 `not-applicable`

#### Scenario: 依赖候选不参与技术栈派生
- **WHEN** 基线 `candidates` 含 jar 候选但 `signals.languages` / `build[].facts` 无对应信号
- **THEN** 技术栈派生 MUST NOT 引用 `candidates`

### Requirement: 审查适用性计划合并

系统 SHALL 提供 `resolveReviewPlan(projectType, options)`（D2）：合并 `resolveReviewApplicability` 的 `projectType` 维度适用性矩阵与 `resolveReviewStacks` 的技术栈画像与检查项，`not-applicable` 维度的技术栈检查项不计入计划；`monorepo-multi-app` 传入各 app 判定时取并集并在冲突时记 WARN；未知项目类型 / 未知栈回退通用 R1-R9 并记 WARN。

#### Scenario: cli-tool 项目适用性计划
- **WHEN** `projectType=cli-tool` 且栈命中 `node-typescript`
- **THEN** R2 / R3 / R4 为 `not-applicable` 且其栈检查项不进入计划
- **AND** 其余适用维度保留 R1-R9 通用检查与命中的栈检查项

#### Scenario: monorepo 多栈并集与冲突告警
- **WHEN** `projectType=monorepo-multi-app` 传入 apps 且语言信号同时含 `.java` 与 `.vue`
- **THEN** 技术栈画像与检查项取并集，适用性冲突记 WARN

#### Scenario: 未知栈不误判维度不适用
- **WHEN** 项目类型已知（如 `backend-service`）但技术栈无法判定
- **THEN** 各维度适用性沿用 `resolveReviewApplicability` 结论，MUST NOT 因未知栈把维度改为 `not-applicable`，并记 WARN

### Requirement: 技术栈检查项渲染与安全边界

系统 SHALL 在 `REVIEW_DIMENSIONS_REFERENCE_FULL`（`references/review-dimensions.md`）追加「技术栈审查档案」小节，渲染确定性「信号 → 栈」映射表与各栈按维度的检查项；单一源只在 `review-stacks.ts` 与 `review-dimensions.ts`，技能正文 MUST NOT 手写副本。安全边界：渲染正文只写漏洞类别、触发条件类别与修复方向，MUST NOT 写入凭据值或可直接复现的攻击载荷。

#### Scenario: references 含技术栈映射表与检查项
- **WHEN** 渲染 `REVIEW_DIMENSIONS_REFERENCE_FULL`
- **THEN** 内容包含信号 → 栈映射表、Java / Node / Python 栈的检查项与 R1-R9 维度对应关系

#### Scenario: 技术栈渲染遵守安全边界
- **WHEN** 检查渲染结果
- **THEN** 不含明文凭据值或可直接复现的攻击载荷样例，且包含安全边界声明
