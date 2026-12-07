## ADDED Requirements

### Requirement: config rules 对齐步骤

`iagent_project_init` 技能 SHALL 在「实现与测试规则蒸馏」（Step 10）**完成之后**、技能蒸馏（Step 11）**之前**执行「config rules 对齐」步骤（Step 10.5，D6），确保 `.iagent/config.yaml` 的 `rules:` 声明与 `.iagent/rules/` 下实际文件一致：

- **核对口径**：消费 `iagent rules --json` 的 `sources` 中 config 源 `rules` 字段（原文列表），逐条目按「类型 id → 语义名 stem → 语义名 `.md`」归一化后，判定管理型三类型（`impl` / `test` / `spec`）是否均被覆盖
- **对齐动作**：未覆盖的管理型类型 SHALL 追加到 `rules:` 段末尾；MUST NOT 删除用户条目、MUST NOT 改变既有顺序、MUST NOT 重新序列化 YAML（逐行段替换，保留注释、未知条目与其它段）
- **单一实现**：对齐语义与 `iagent init` / `iagent update` 的 `writeRulesToConfig` 同源 —— 技能侧只做核对与调用/等价改写，MUST NOT 另立一套追加规则
- **空操作**：三类型已全部覆盖时不改写文件（幂等）
- **缺失文件**：声明了但 `.iagent/rules/` 下文件缺失的类型 SHALL 保留声明，并在报告中注明（与 `missingRuleFiles` / `doctor` 口径一致）；MUST NOT 因文件缺失而删除声明
- **非阻断**：读取失败 / 写入失败 SHALL 记 WARN 并继续 Step 11，MUST NOT 中断初始化
- **工具授权不变**：本步骤只用 Read / Grep / Write（及既有 Bash 白名单），MUST NOT 新增委派或工具授权

#### Scenario: 语义名已覆盖时为空操作

- **WHEN** config 的 rules 为 `coding-rules` / `testing-rules` / `spec`（语义名形态）
- **THEN** Step 10.5 SHALL 判定三类型全部覆盖，config.yaml 字节不变，并报告「rules 已对齐」

#### Scenario: 缺类型时追加且保留既有条目

- **WHEN** config 的 rules 只有 `spec`
- **THEN** Step 10.5 SHALL 追加 `impl` 与 `test`，保留 `spec`、注释与其它段，并在报告中列出新增条目

#### Scenario: 写入失败非阻断

- **WHEN** config.yaml 只读导致对齐写入失败
- **THEN** 技能 SHALL 记 WARN 并继续 Step 11，MUST NOT 中断初始化流程

## MODIFIED Requirements

### Requirement: 规则蒸馏步骤（文档完成时点触发）

`iagent_project_init` 技能 SHALL 在项目信息产出流程（五类 docs/project 文档落盘、`AGENTS.md` 生成/对齐、`context` 回写）**完成之后**执行「实现/测试规则蒸馏」步骤（触发顺序：文档 → AGENTS.md → context → rules → **config rules 对齐** → 技能蒸馏）。蒸馏输入 SHALL 为：扫描基线 `signals`（含新增测试探针维度）/ `candidates`、五类 docs/project 文档、`AGENTS.md` 与既有 `.iagent/config.yaml`；证据不足的维度 SHALL 按零猜测规则补扫（Glob / Grep / Read）。蒸馏产出 SHALL 写入 `.iagent/rules/coding-rules.md` 与 `.iagent/rules/testing-rules.md` 的**人工域标记区间内**（实现类项目特异性约定与测试类约定各归其位）；目标文件缺失时 SHALL 先按 init 同源模板常量创建（含标记骨架）再写入，并记 WARN 说明为运行中补建；目标文件存在但**不含人工域标记对**时 SHALL 在常量块之后追加一对空人工域骨架区间并记 WARN，再把蒸馏行写入该区间，MUST NOT 改写常量块（亦 MUST NOT 依赖用户先跑 `iagent update`）。技能扫描步骤失败或文件写入失败一律记 WARN 继续，MUST NOT 中断流程（沿用扫描全程非阻断约束）。蒸馏步骤 MUST NOT 需要技能委派或新增工具授权（写入动作用既有 Write）。

#### Scenario: 文档完成时点触发蒸馏

- **WHEN** 技能已完成五类文档落盘、`AGENTS.md` 处理与 `context` 回写
- **THEN** 技能 SHALL 执行规则蒸馏步骤并更新两个语义名规则文件的人工域区间

#### Scenario: 目标文件缺失时补建

- **WHEN** `testing-rules.md` 不存在（项目未跑过 init 的规则生成或文件被删）
- **THEN** 技能 SHALL 按模板常量创建该文件（含标记骨架）、写入蒸馏行并记 WARN，MUST NOT 终止流程

#### Scenario: 目标文件存在但无人工域区间

- **WHEN** 实现/测试规则文件已存在且不含人工域标记对
- **THEN** 技能 SHALL 在常量块之后追加一对空人工域骨架区间并记 WARN，再把蒸馏行写入该区间；MUST NOT 改写常量块

#### Scenario: 蒸馏写入人工域保护生效

- **WHEN** 语义名文件的人工域标记区间已含用户先前手写规则
- **THEN** 技能写入蒸馏行时 MUST 逐字保留区间内既有内容，仅在区间内追加或整合，MUST NOT 覆盖区间外常量域
