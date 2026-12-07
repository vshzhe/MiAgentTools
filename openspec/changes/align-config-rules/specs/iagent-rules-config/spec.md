## MODIFIED Requirements

### Requirement: 规则文件命名映射单一源

系统 SHALL 以**类型→语义名映射**作为 `.iagent/rules/` 下规则文件命名的唯一真源：`impl` → `coding-rules.md`、`test` → `testing-rules.md`、`spec` → `spec.md`（命名提案 D-Q3 / D-Q9 方案 a 转正）。映射 SHALL 位于项目配置模块常量区（与 `IAGENT_DIR_NAME` / `RULES_DIR_NAME` 同区），并以派生函数供全部读/列/写/修复路径取名；映射外的类型 SHALL 回退 `<type>.md`。管理型三类型（impl/test/spec）的读写路径 MUST NOT 存在第二处 `` `${type}.md` `` 直拼（`spec.md` 恰与回退名一致，属显式契约而非巧合）。

`config.yaml` 的 `rules:` 列表项 SHALL 以**类型 id** 为 canonical 形态；解析 SHALL 同时接受**语义名形态**（`ruleFileTypeFor` 可反查的 `.md` 文件名或其去扩展名 stem，如 `coding-rules` / `coding-rules.md`）并归一化为对应类型（D1）。`iagent generate --type` 与 `iagent rules --type` 的参数取值 MUST NOT 扩展为语义名。

#### Scenario: 读取语义名文件

- **WHEN** `config.yaml` 的 rules 列表引用 `impl` 且 `.iagent/rules/coding-rules.md` 存在
- **THEN** 读取链 SHALL 从 `coding-rules.md` 展开规则行，`missingRuleFiles` MUST NOT 因旧名文件缺失或语义名生效而误报

#### Scenario: 语义名形态的列表项同样生效

- **WHEN** `config.yaml` 的 rules 列表写作 `coding-rules` / `testing-rules` / `spec`（语义名形态）
- **THEN** 解析 SHALL 把前两项归一化为 `impl` / `test`，三类规则文件全部展开生效，MUST NOT 静默丢弃任一条目

#### Scenario: 两种形态并存按首次出现去重

- **WHEN** rules 列表同时含 `impl` 与 `coding-rules`
- **THEN** 解析 SHALL 只注入一次 `coding-rules.md`（同类型仅保留首次出现），MUST NOT 重复注入

#### Scenario: listRuleFiles 双形态识别

- **WHEN** `.iagent/rules/` 同时存在 `coding-rules.md`（语义名）与用户自建的 `commit.md`（合法类型 id 回退名）
- **THEN** 列出函数 SHALL 同时识别两者并返回各自的项目相对路径，MUST NOT 因语义名不匹配 `<type>.md` 形态而漏列

#### Scenario: 映射外类型回退

- **WHEN** 规则文件属于映射外的合法类型（如 `commit`）
- **THEN** 命名 SHALL 回退 `commit.md`，行为与现状一致，MUST NOT 引入额外语义名

### Requirement: init 生成蒸馏规则

`iagent init` SHALL 以模板常量（`defaultRuleFileContent` 重写）为默认内容源生成管理型三类型的语义名规则文件。`coding-rules.md` 默认行 SHALL 蒸馏源仓 `openspec/rules/ai-coding.md` 的护栏要点（零猜测 / 设计先行+确认门 / 数据分层 / 架构分层 / 前端 UI 四状态 / 生成交付），`spec.md` 默认行 SHALL 蒸馏 `artifact-generation.md` 的协议要点（Markdown 真源 / 依赖序 / 写后校验循环 / JSON 弃用）；每份默认内容 SHALL 含人工域标记骨架。**旧名清理无条件执行**：无论 config.yaml 是否存在，init 均 SHALL 先检测并整体删除 `.iagent/rules/impl.md` / `test.md`（复用旧名检测删除单步，见「旧名规则文件检测删除与丢失风险告警」），再生成/修复语义名文件。**created 分支对已存在的语义名文件 SHALL NOT 覆盖、SHALL NOT 修复内容**（不进入常量对齐），并记 WARN「已存在，未做常量对齐；内容可能过期，可运行 `iagent update` 修复」并登记于修复明细的 warnings。验收基准：新装机 init 后 `.iagent/rules/coding-rules.md` 含 ai-coding 护栏要点，目标项目**无需** openspec 目录即得基线（D-Q1）。

新建 `config.yaml` 时，`rules:` 段 SHALL 写 **类型 id**（`impl` / `test` / `spec`）形态，并附注释说明语义名写法等价（D3）。验收基准：新装机 init 后 `iagent config show` 显示 `rules: impl, test, spec`。

#### Scenario: 新装机生成三份语义名文件

- **WHEN** 项目无 `.iagent/`（或无 config.yaml）并执行 `iagent init`
- **THEN** init SHALL 创建 `.iagent/rules/coding-rules.md`、`testing-rules.md`、`spec.md`，内容含各自蒸馏要点与人工域标记骨架，并把本次新建文件列入 init 报告

#### Scenario: 新装 config 的 rules 声明可解析

- **WHEN** 项目无 `.iagent/` 并执行 `iagent init`
- **THEN** 新建 config.yaml 的 `rules:` SHALL 为 `impl` / `test` / `spec`，`readProjectConfig` 展开三类规则文件且 `missingRuleFiles` 为空

#### Scenario: 无 config.yaml 时仍清理旧名规则文件

- **WHEN** 项目无 `.iagent/config.yaml` 但 `.iagent/rules/impl.md` 存在（用户手工建的最小目录）并执行 `iagent init`
- **THEN** init SHALL 先整体删除 `impl.md` 并记丢失风险 WARN，再生成 `coding-rules.md` 等语义名文件，MUST NOT 因 created 分支而跳过旧名清理

#### Scenario: created 分支不覆盖既有语义名文件

- **WHEN** 项目无 `.iagent/config.yaml` 且 `.iagent/rules/coding-rules.md` 已存在（内容为旧版或用户手写）
- **THEN** init SHALL 保留该文件字节不变、不做常量对齐，记 WARN「已存在，未做常量对齐；内容可能过期，可运行 `iagent update` 修复」并登记在修复明细 warnings 中

#### Scenario: 重复 init 转入重建与修复

- **WHEN** 项目 `.iagent/config.yaml` 已存在并再次执行 `iagent init`
- **THEN** init MUST NOT 整体跳过规则维护——SHALL 转入规则重建/修复语义（缺失重建、对齐、旧名清理），config.yaml 保持「除 rules 段外逐字保留」

## ADDED Requirements

### Requirement: config rules 对齐

`iagent init`（`ensureProjectConfig` 的 exists 分支）与 `iagent update` SHALL 对已存在 `config.yaml` 的 `rules:` 段执行**非破坏对齐**（D2）：

- 对齐判定：管理型三类型（`impl` / `test` / `spec`）是否均已被**任一形态**（类型 id 或语义名）覆盖
- 未覆盖的类型 SHALL 追加到列表末尾；已覆盖的类型 MUST NOT 重复追加
- 用户既有条目（含未知条目如 `custom-rule`）MUST 逐字保留，顺序 MUST NOT 改变
- 对齐输出 MUST 走逐行段替换（`replaceConfigSectionInRaw` + `findListSectionEnd`），MUST NOT 重新序列化整个 YAML；注释行与其它段 MUST 逐字保留
- 三类型全部覆盖时对齐为**空操作**（文件字节不变，幂等）；重复执行 SHALL 字节一致
- `rules:` 段缺失时 SHALL 追加该段（沿用段替换的 `appendWhenMissing` 默认语义），追加内容为规范类型 id 形态
- 写入失败（只读 / IO 异常）SHALL 记 WARN 并继续，MUST NOT 抛出或中断 init/update
- 声明了但文件缺失的条目 MUST NOT 被对齐逻辑删除（缺失告警维持由 `missingRuleFiles` / `doctor` 承担）

#### Scenario: 语义名形态已覆盖时为空操作

- **WHEN** config 的 rules 为 `coding-rules` / `testing-rules` / `spec` 并执行 `iagent init` 或 `iagent update`
- **THEN** 对齐 SHALL 判定三类型全部覆盖，`rules:` 段字节不变，MUST NOT 追加 `impl` / `test`

#### Scenario: 缺失类型被追加且保留既有条目

- **WHEN** config 的 rules 只有 `spec`（或无 `impl` / `test` 任一形态）并执行 `iagent init`
- **THEN** 对齐 SHALL 在列表末尾追加 `impl` 与 `test`，保留 `spec` 与其原有顺序、注释、未知条目及全部其它段

#### Scenario: 未知条目保留且不参与覆盖判定

- **WHEN** config 的 rules 含 `custom-rule`（非法条目）且缺 `test`
- **THEN** 对齐 SHALL 保留 `custom-rule` 原文、追加 `impl` / `test` / `spec` 中缺失者，`custom-rule` MUST NOT 被当作任何类型的覆盖

#### Scenario: rules 段缺失时追加规范段

- **WHEN** config.yaml 已存在但不含 `rules:` 段
- **THEN** 对齐 SHALL 在文件中追加 `rules:` 段并写入 `impl` / `test` / `spec`（类型 id 形态），其余段逐字保留

#### Scenario: 声明缺失文件不被对齐删除

- **WHEN** config 的 rules 声明 `impl` 但 `.iagent/rules/coding-rules.md` 不存在
- **THEN** 对齐 SHALL 保留该条目（仅由 `missingRuleFiles` / `doctor` 告警），MUST NOT 删除声明或改写为其他条目

#### Scenario: 对齐幂等

- **WHEN** 同一 config 连续执行两次 init（或 update）
- **THEN** 第二次执行后 `rules:` 段字节与第一次一致，MUST NOT 产生重复条目或累积空行

#### Scenario: 写入失败非阻断

- **WHEN** config.yaml 只读导致对齐写入失败
- **THEN** 系统 SHALL 记 WARN、报告如实列出失败项，init/update 继续完成其余步骤

### Requirement: 非法规则条目诊断出口

`rules:` 列表中的条目在归一化失败（既非合法类型 id，也非 `ruleFileTypeFor` 可反查的语义名，且排除旧类型 id `tr_*`）时，SHALL：

- 从生效类型集合中丢弃该条目，MUST NOT 参与规则注入
- 在 `ResolvedProjectConfig.ruleWarnings` 中产出一行告警（含条目原文与「可用类型 id」提示），供 `iagent config show` 呈现
- 保留 config 文件中的条目原文（MUST NOT 删除或改写）

旧类型 id（`tr_impl` / `tr_test` 等）SHALL 按非法条目处理（不识别、WARN），旧装机改名仍由 `legacy-migration` 负责。

#### Scenario: 未知条目 WARN 且保留原文

- **WHEN** config 的 rules 含 `custom-rule`
- **THEN** `readProjectConfig` SHALL 在 `ruleWarnings` 中记录该条目，`iagent config show` SHALL 输出该告警行，且 config 文件中该行逐字保留

#### Scenario: 旧类型 id 不被接受

- **WHEN** config 的 rules 含 `tr_impl`
- **THEN** 该条目 SHALL 被丢弃并记 WARN，MUST NOT 归一化为 `impl`
