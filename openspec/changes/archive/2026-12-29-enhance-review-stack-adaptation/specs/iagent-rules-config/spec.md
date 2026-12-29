## ADDED Requirements

### Requirement: review 受管规则文件

系统 SHALL 将 `review` 纳入受管规则类型（D6）：`RULE_FILE_NAMES` 映射 `review → review.md`，`defaultRuleFileContent('review')` 返回 `# review.md 项目规则` 常量块（通用审查规则行：只读审查、P0 阻断阈值、安全边界、证据要求、栈检查项引用）加一对人工域标记；`iagent init` 在新项目创建 `.iagent/rules/review.md`，`iagent update` 对既有文件做常量对齐并逐字保留人工域；三类既有受管文件行为不变。规则文件 MUST NOT 重新序列化 YAML。

#### Scenario: init 创建 review 规则文件
- **WHEN** 在空项目执行 `iagent init`
- **THEN** `.iagent/rules/review.md` 被创建，内容为默认常量块 + 成对人工域标记，`ruleRepair.created` 记录该文件

#### Scenario: update 对齐 review 常量并保留人工域
- **WHEN** 既有 `.iagent/rules/review.md` 的人工域含自定义规则行、常量域被修改后执行 `iagent update`
- **THEN** 常量块恢复为最新默认内容，人工域区间原文逐字保留

#### Scenario: 规则命名与配置对齐覆盖 review
- **WHEN** 检查 `ruleFileNameFor('review')` 与 config rules 对齐逻辑
- **THEN** 映射结果为 `review.md`，管理型类型集合包含 `review`，缺覆盖时按既有追加语义补齐

### Requirement: project-init 按技术栈蒸馏 review 规则

`iagent_project_init` 第 10 步 SHALL 在实现与测试规则蒸馏之后、第 10.5 步之前追加 review 规则蒸馏：读取扫描基线（或 context 回退）并按 `resolveReviewStacks` 同一映射确定技术栈，把与技术栈相关的通用审查规则行写入 `.iagent/rules/review.md` 的人工域区间内（人工域逐字保留、常量域不可触碰、缺失时按 init 模板补建、失败记 WARN 非阻断，不新增工具授权）。

#### Scenario: project-init 模板包含 review 规则蒸馏步骤
- **WHEN** 生成 `iagent-project-init` 技能正文
- **THEN** 第 10 步包含按技术栈蒸馏 `review.md` 规则行的指令，且写明人工域保护、非阻断与不重新序列化 YAML
