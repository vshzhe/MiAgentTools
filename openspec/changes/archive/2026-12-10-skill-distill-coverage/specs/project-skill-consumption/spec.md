## MODIFIED Requirements

### Requirement: 探索起点技能基线

探索阶段的 `## 项目技能基线` 段 SHALL 在既有列（源 / 存在 / 读取 / 完整性 / 关键约束摘要）之外，为每条技能标注其 `dimension`（无则为 `—`）。

基线 SHALL 由 `iagent skills --json --phase design` 获取；同时 SHALL 呈现 `coverage` 的 `missing` 与 `legacy` 计数（有值时才展示，无则不写该行）。

维度标注 MUST NOT 改变既有的「按 `phases` 筛选」语义与「配置为空 → 无技能配置」终态。

#### Scenario: 基线标注维度

- **WHEN** 探索建立技能基线且技能 frontmatter 含 `dimension: testing`
- **THEN** 基线表该行 SHALL 展示 `testing`
- **AND** 无 `dimension` 的存量技能 SHALL 展示 `—`

#### Scenario: 基线呈现覆盖缺口

- **WHEN** `iagent skills --json` 的 `coverage.missing` 非空
- **THEN** 基线段 SHALL 列出缺失维度与期望产物
- **AND** MUST NOT 阻断探索

#### Scenario: 建立技能基线

- **WHEN** 探索开始且配置声明前端与后端各一个技能
- **THEN** 探索文件 SHALL 含 `## 项目技能基线` 段，逐条列出路径、存在性与已读状态

#### Scenario: 无技能配置

- **WHEN** `.iagent/config.yaml` 无 `skills:` 段
- **THEN** 基线 SHALL 记「无技能配置」并继续探索，MUST NOT 阻断

#### Scenario: 读取失败计未读

- **WHEN** 配置声明的技能文件存在但读取抛出异常或 frontmatter 非法
- **THEN** 该条目 SHALL 记 WARN 且标为未读，MUST NOT 出现在已读集合中

#### Scenario: 范围可判定时收窄

- **WHEN** 探索已明确本次变更仅涉后端
- **THEN** 技能基线 MAY 以 `--scope backend` 收窄，结果不含 `scope: frontend` 条目
- **AND** `scope: null` 的存量条目 SHALL 保留

### Requirement: handoff 技能要点

`## 规范要点` 的「技能要点」子节 SHALL 按维度分组列出（维度名作为二级分组标题），每个维度下列出该维度技能的来源路径与要点。

同一维度存在 design/implement 拆分时，SHALL 在分组内标明适用阶段。MUST NOT 重新枚举配置（沿用探索基线；基线缺失时 WARN 并枚举一次并标来源）。

#### Scenario: 按维度分组列出要点

- **WHEN** 探索基线含 `data-contracts` 与 `testing` 两个维度
- **THEN** 技能要点 SHALL 分为两个维度分组
- **AND** 每条的来源路径 SHALL 与其维度归属一致

#### Scenario: 拆分维度标注阶段

- **WHEN** 某维度拆为 `-design` 与 `-implement` 两份
- **THEN** 该分组内 SHALL 标明各文件适用阶段

#### Scenario: 技能要点入包

- **WHEN** 探索建立了含技能的技能基线并生成 handoff 包
- **THEN** `## 规范要点` SHALL 含「技能要点」子节并逐条标注来源路径

#### Scenario: 无技能时显式记录

- **WHEN** 项目无 `skills:` 配置
- **THEN** handoff 包的技能要点子节 SHALL 写「无技能配置」，MUST NOT 留空或编造内容

### Requirement: 实现消费与回执

实现阶段的技能加载 SHALL 继续按 `phases` 含 `implement` 或 `both` 筛选；回执 `skillsRead` SHALL 为已读技能路径列表，并 SHALL 同时给出 `skillsReadDimensions`（去重后的维度 id 列表）。

维度技能同样计入 `skillsRead`，MUST NOT 因新增 `dimension` 字段而改变「哪些技能需要读」的判定。

#### Scenario: 回执记录已读维度

- **WHEN** 实现阶段读取了 `testing.md` 与 `data-contracts.md`
- **THEN** 回执 SHALL 含 `skillsReadDimensions: ["data-contracts", "testing"]`（顺序稳定）

#### Scenario: 维度字段不改变读取要求

- **WHEN** 配置含 `phases: design` 的维度技能
- **THEN** 实现阶段 MUST NOT 要求读取该技能
- **AND** 判定仍以 `phases` 为准

#### Scenario: 实现前读取技能

- **WHEN** 配置声明 `phases: implement` 的技能且 apply 开始
- **THEN** 回执 SHALL 含 `skillsRead` 列出该技能路径

#### Scenario: 声明跳过不判失败

- **WHEN** 某 implement 技能列入 `skillsSkipped` 并给出理由
- **THEN** 一致性门 MUST NOT 因该技能报 `skills-not-read`

### Requirement: skills-not-read 一致性诊断

`skills-not-read` 的判定口径 SHALL 保持不变：只统计 `phases` 含 `implement` 或 `both` 且 `exists=true` 的技能；`design`-only 不要求。维度技能 SHALL 自动纳入该口径，MUST NOT 新增「维度未读」类诊断。

`skills-incomplete` SHALL 继续为 WARN（不判 fail）。

#### Scenario: 维度技能纳入未读诊断

- **WHEN** 配置含 `phases: both`、`dimension: testing` 的技能但回执 `skillsRead` 未覆盖
- **THEN** SHALL 报 `skills-not-read`（fail）
- **AND** 诊断信息 SHALL 标明该技能的维度

#### Scenario: design-only 维度技能不要求读

- **WHEN** 配置含 `phases: design`、`dimension: architecture` 的技能
- **THEN** 实现阶段 MUST NOT 报 `skills-not-read`

#### Scenario: 不新增维度型诊断码

- **WHEN** 复核一致性
- **THEN** 诊断码集合 MUST NOT 新增「维度未读」类编码
- **AND** 复用既有 `skills-not-read` / `skills-incomplete`

#### Scenario: 声明且存在但未读

- **WHEN** 配置声明 `backend-implement`（`phases: implement`）且文件存在，但 `skillsRead` 不含该路径
- **THEN** 一致性结果 SHALL 为 `fail`，诊断码 `skills-not-read`，报告列出缺失路径

#### Scenario: design-only 技能不要求读取

- **WHEN** 配置声明 `frontend-design`（`phases: design`），apply 未读取该文件
- **THEN** `skills-not-read` MUST NOT 将其计入缺失，诊断保持 pass

#### Scenario: 声明但文件缺失

- **WHEN** 配置声明某技能但全部解析路径均不存在
- **THEN** 系统 SHALL 记 WARN 并判该条 `exists=false`，MUST NOT 判 `skills-not-read` fail

#### Scenario: 与 rules-not-read 独立

- **WHEN** 某次实现未读 `coding-rules.md`（`rules-not-read`）但已读全部声明技能
- **THEN** `skills-not-read` SHALL 为 pass，两条诊断 MUST NOT 互相覆盖或合并计数

### Requirement: 编排层跨阶段透传与核对

编排层（`iagent_workflow` / `iagent_auto_workflow`）Phase 1 透传的技能基线状态 SHALL 含 `coverage.missing` 与 `coverage.legacy` 计数；Phase 4 核对回执 `skillsRead` 时 SHALL 同时核对 `skillsReadDimensions` 已覆盖配置中 implement|both 技能的维度集合。

缺口 SHALL 记 WARN 并回实现阶段补齐，MUST NOT 伪造读取。

#### Scenario: 透传覆盖缺口计数

- **WHEN** Phase 1 技能基线显示 `missing` 非空
- **THEN** 编排层 SHALL 在阶段回执中传递该计数
- **AND** MUST NOT 静默丢弃

#### Scenario: Phase 4 核对维度覆盖

- **WHEN** 配置含 `dimension: testing` 的 implement 技能而回执未含该维度
- **THEN** SHALL 记 WARN 并回实现阶段补齐

#### Scenario: Phase 1 透传基线状态

- **WHEN** workflow / auto-workflow 委派探索且探索产出 `## 项目技能基线`
- **THEN** 编排 SHALL 在回执/阶段结论中保留技能基线状态，供后续阶段读取

#### Scenario: Phase 4 核对实现回执

- **WHEN** 实现阶段返回回执
- **THEN** 编排 SHALL 核对 `skillsRead` / `skillsIncomplete` 是否覆盖配置声明（按阶段过滤），缺字段记 WARN

#### Scenario: propose 复用而非重枚举

- **WHEN** exploration 含 `## 项目技能基线`
- **THEN** propose MUST 直接读取该段生成技能要点，MUST NOT 再次枚举配置

#### Scenario: 基线缺失降级

- **WHEN** exploration 不含 `## 项目技能基线`（历史变更或探索未执行该检查点）
- **THEN** propose SHALL 记 WARN 并执行一次 `iagent skills --json` 枚举，MUST NOT 编造技能要点
