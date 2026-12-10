## MODIFIED Requirements

### Requirement: 产物形态与复杂度拆分

蒸馏产物 SHALL 改为**按维度分域**：每个适用维度生成 `.iagent/skills/<dimension>.md`（默认 `phases: both`）。

拆分规则 SHALL 为：某阶段内容超过约 150 行、或该维度的设计与实现约定确有差异 → 拆为 `<dimension>-design.md`（`phases: design`）+ `<dimension>-implement.md`（`phases: implement`）；单文件 MUST NOT 超过 300 行（超出则按关注点下沉或再拆分）。

维度技能 frontmatter MUST 含 `dimension` 字段，且与文件名主干一致（`<dimension>` 或 `<dimension>-design` / `<dimension>-implement` 的主干前缀）。

既有「每侧一份 `<side>-design.md` / `<side>-implement.md`」形态 MUST 不再作为默认产出形态；存量文件 SHALL 保留并由覆盖复核归入 `legacy`。

#### Scenario: 默认每维度一份

- **WHEN** 蒸馏 `testing` 维度且其内容 ≤150 行
- **THEN** SHALL 生成单文件 `.iagent/skills/testing.md`，`phases: both`、`dimension: testing`

#### Scenario: 内容超限按阶段拆分

- **WHEN** `data-contracts` 维度的设计内容超过约 150 行
- **THEN** SHALL 拆为 `data-contracts-design.md` 与 `data-contracts-implement.md`
- **AND** 两份的 `dimension` SHALL 均为 `data-contracts`

#### Scenario: 单文件超 300 行被判不通过

- **WHEN** 某维度技能单文件超过 300 行
- **THEN** C1-C6 自检 SHALL 判为不通过并要求下沉或拆分
- **AND** MUST NOT 直接写入超长无结构文件

#### Scenario: 默认单文档

- **WHEN** 前端仅使用一个框架且证据内容不复杂
- **THEN** 蒸馏 SHALL 生成单个 `frontend-design.md`，内含设计与实现两段，`phases: both`

#### Scenario: 复杂时拆分

- **WHEN** 后端存在 ≥3 个分层族，或实现规范段超过约 150 行
- **THEN** 蒸馏 SHALL 拆分为 `backend-design.md` 与 `backend-implement.md`，阶段分别为 `design` / `implement`，并在报告中记录拆分判据

#### Scenario: 多框架同文档分节

- **WHEN** 同侧存在两个前端框架且不满足拆分判据
- **THEN** 单份技能文档 SHALL 按框架分节，frontmatter `frameworks` 列出全部框架名

### Requirement: 技能内容完整性自检门

C1-C6 自检 SHALL 在既有六项之外增加两项约束（编号沿用 C1-C6 语义，作为 C1 / C2 的扩充，不新增编号）：

- C1 frontmatter 必填项 SHALL 增加 `dimension`（维度技能必需）；`frameworks` 规则不变
- C2 必需章节 SHALL 增加 `## 维度关注点`：逐条回答该维度 `focusPoints`，无证据的条目须在 `## 不适用项` 给出探测依据

其余约束不变：每条规则行 MUST 带证据锚点；禁止占位符；与 `.iagent/rules/*.md` 冲突以代码事实为准并在 `## 证据索引` 标注；超约 300 行须拆分；自检不通过且无法补齐时 MUST NOT 写入该维度。

#### Scenario: 缺维度关注点章节不通过

- **WHEN** 维度技能正文缺少 `## 维度关注点` 章节
- **THEN** C2 自检 SHALL 判为不通过
- **AND** SHALL 给出缺失章节名称与补齐要求

#### Scenario: 关注点逐条有证据或依据

- **WHEN** 该维度关注点共 N 条
- **THEN** 正文 SHALL 对每条给出规则行（带证据锚点）或在 `## 不适用项` 给出探测依据
- **AND** 缺任一条 SHALL 判为不通过

#### Scenario: frontmatter 缺 dimension 不通过

- **WHEN** 维度技能 frontmatter 不含 `dimension`
- **THEN** C1 自检 SHALL 判为不通过
- **AND** MUST NOT 写入该维度

#### Scenario: 完整通过写入

- **WHEN** 六项自检全部通过
- **THEN** 技能文档 SHALL 写入 `.iagent/skills/`，并在报告中记录 C1-C6 全部通过

#### Scenario: 缺章节可补齐

- **WHEN** 自检发现缺少 `## 设计规范` 且项目存在可补的设计证据
- **THEN** 技能 SHALL 补齐该章节与其证据锚点后重新自检，通过后写入

#### Scenario: 无法补齐不写入

- **WHEN** 某必需章节在项目中无对应内容且无法给出「不适用 + 探测依据」
- **THEN** 技能 MUST NOT 写入该侧文档，记 WARN 并在报告中列出缺失项与原因

#### Scenario: 占位符阻断

- **WHEN** 自检发现 `[待补充]` / `TODO` / `<...>` 一类占位符
- **THEN** 该文档 MUST NOT 写入，记 WARN 并要求先补齐真实内容

#### Scenario: 规则无证据不写入

- **WHEN** 某条拟写入规则无法给出 `文件:行` / 类.方法 / docs 章节锚点
- **THEN** 该规则行 MUST NOT 进入技能文档，仅在报告中列为「证据不足、未写入」

#### Scenario: 与既有规则冲突

- **WHEN** 蒸馏规则与 `.iagent/rules/coding-rules.md` 的同义规则相反
- **THEN** 技能 SHALL 以代码事实为准并记 WARN，冲突项在 `## 证据索引` 标注来源与取舍

#### Scenario: 超长拆分

- **WHEN** 单份技能文档草稿超过约 300 行
- **THEN** 技能 SHALL 按 D7 判据拆分为设计 / 实现两份或下沉明细，MUST NOT 写入超长无结构文件

#### Scenario: 拆分产物各自通过自检

- **WHEN** 蒸馏拆分为 `frontend-design.md`（`phases: design`）与 `frontend-implement.md`（`phases: implement`）
- **THEN** 两份文件 SHALL 各自通过 C1-C6（阶段专属章节可标「不适用 + 依据」），且 frontmatter `name` 分别等于各自文件名主干

### Requirement: 技能蒸馏步骤与触发顺序

`iagent_project_init` 第 11 步 SHALL 由「两侧蒸馏」改为**项目类型驱动的维度覆盖**流程，固定顺序 SHALL 为：

1. 读取扫描基线（v3；含 `projectType` 与 `signals.languages`）
2. 取用项目类型判定结论（基线已有则复用；缺失则调用 `project-type.ts` 的判定并记 WARN）
3. 由 `resolveCoverage(projectType)` 取得维度覆盖矩阵
4. 按 `owner` 分派：`frontend` → `iagent_frontend_skill_gen`、`service` → `iagent_backend_skill_gen`、其余 6 维度 → 本步内联
5. 逐维度执行「证据采集 → 生成候选 → C1-C6 自检 → 已存在处理 → 写入」
6. 单点串行注册到 `skills:` 角色组（`frontend` / `backend` / `project`）
7. 落盘 `.iagent/skill-coverage.json`
8. 汇总报告

第 11 步 MUST 保持其在「五类文档 → AGENTS.md → context → 规则蒸馏 → config rules 对齐 → 技能蒸馏」中的末位顺序。

#### Scenario: 按执行者分派维度

- **WHEN** 覆盖矩阵判定 `frontend` 与 `service` 均适用且 `testing` 适用
- **THEN** `frontend` SHALL 委派 `iagent_frontend_skill_gen`
- **AND** `service` SHALL 委派 `iagent_backend_skill_gen`
- **AND** `testing` SHALL 由第 11 步内联生成

#### Scenario: 每维度恰好一个执行者

- **WHEN** 某维度被分派
- **THEN** MUST NOT 出现两个执行者写同一维度文件
- **AND** 写入前 SHALL 校验目标路径未被本次其他执行者占用

#### Scenario: 维持末位顺序

- **WHEN** 执行 project-init
- **THEN** 技能蒸馏 SHALL 在 config rules 对齐之后执行
- **AND** MUST NOT 提前到五类文档或 context 回写之前

#### Scenario: 在规则蒸馏之后触发

- **WHEN** 技能已完成五类文档落盘、`AGENTS.md` 处理、`context` 回写与规则蒸馏
- **THEN** 技能 SHALL 执行技能蒸馏步骤并产出对应技能文档（存在证据时）

#### Scenario: 写入失败不阻断

- **WHEN** `.iagent/skills/` 目录不可写导致技能文件写入失败
- **THEN** 技能 SHALL 记 WARN 并完成其余初始化步骤，MUST NOT 使初始化失败

### Requirement: 框架证据判定与单侧缺失

证据判定纪律 SHALL 沿用并扩展到维度粒度：依赖 / jar 的存在只作候选，MUST NOT 据此断言使用；某维度证据不足时 SHALL 标 `not-applicable` 并写出探测依据，MUST NOT 造占位空壳。

单维度证据不足 MUST NOT 影响其他维度生成；「单侧缺失」语义 SHALL 泛化为「单维度缺失」。

#### Scenario: 单维度证据不足不影响其他维度

- **WHEN** `integration` 维度无任何三方库/外部调用证据而 `testing` 维度证据充分
- **THEN** `integration` SHALL 标 `not-applicable` 并给依据
- **AND** `testing` SHALL 正常生成

#### Scenario: 候选依赖不得断言使用

- **WHEN** 基线 `candidates` 含某 jar 但源码无 import 证据
- **THEN** 该维度技能 MUST NOT 写「项目使用该库」
- **AND** 可写入 `## 不适用项` 或标 `[待确认]`

#### Scenario: 候选依赖不产生技能

- **WHEN** 依赖清单含某前端框架，但源码中该框架实际使用证据为零或极少
- **THEN** 技能蒸馏 MUST NOT 生成该框架对应的项目技能，仅可在报告中记为候选线索

#### Scenario: 纯后端项目

- **WHEN** 项目无任何前端页面、前端框架或前端构建配置
- **THEN** 蒸馏 SHALL 只生成后端侧技能，MUST NOT 生成 `frontend-design.md`
