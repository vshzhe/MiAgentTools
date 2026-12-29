## ADDED Requirements

### Requirement: 审查技能消费技术栈审查档案

`iagent-review` SHALL 在步骤 2「解析适用性」中同时读取 `.iagent/scan-baseline.json` 的 `signals.languages` 与 `build[].facts`（缺失时读 `.iagent/config.yaml` 的 `context` 文本），按 `resolveReviewPlan` 同一规则产出适用性 + 技术栈画像，并按 `references/review-dimensions.md` 的栈附加检查项执行适用维度的审查；`review.md` 规则基线按其三层加载语义读取；未知栈回退通用 R1-R9 并记 WARN；`allowedTools` 与维度编号 MUST NOT 变更。

#### Scenario: review 正文含技术栈解析与通用回退
- **WHEN** 生成 `iagent-review` 技能正文
- **THEN** 步骤 2 包含读取 `signals.languages` / `build[].facts`、技术栈审查档案解析、`not-applicable` 跳过与未知栈回退并记 WARN 的指令

#### Scenario: review 引用栈检查项而不复制维度清单
- **WHEN** 检查 `iagent-review` 正文与 references
- **THEN** 栈检查项通过 `references/review-dimensions.md` 引用，正文 MUST NOT 另写 R1-R9 维度清单或栈检查项副本

### Requirement: proposal-review 清单按项目类型条件化与路径修正

`iagent-proposal-review` SHALL 按扫描基线的 `projectType` 条件化 3.1-3.8 检查清单：`legacy-web` 专属组（分页标签 / hidden 字段 / EL 表达式 / refreshList 等传统 Web 项）仅当 `projectType=legacy-web` 时执行，其余项目类型执行通用组 + 技术栈档案检查项；MUST 读取 `.iagent/config.yaml`（MUST NOT 再引用 `openspec/config.yaml`）；约束措辞修订为「不内置产品 / 内部框架预设；通用技术栈检查项由确定性信号 + 项目实际信息驱动」。

#### Scenario: 传统 Web 清单按项目类型条件化
- **WHEN** 生成 `iagent-proposal-review` 技能正文
- **THEN** 正文写明 8 组清单按 `projectType` 条件化，`legacy-web` 专属项仅在 `projectType=legacy-web` 时触发，非 legacy-web 项目不执行这些项

#### Scenario: 过期配置路径修正
- **WHEN** 检查 `iagent-proposal-review` 正文
- **THEN** 技术栈合规检查引用 `.iagent/config.yaml`，不再出现作为当前配置路径的 `openspec/config.yaml`

#### Scenario: 约束措辞与 AGENTS 同步
- **WHEN** 检查 `proposal-review` 正文与 `AGENTS.md`
- **THEN** 两处均包含修订后的「不内置产品 / 内部框架预设」表述，不再保留原「不内置任何框架预设」的绝对措辞
