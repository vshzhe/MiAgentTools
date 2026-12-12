## ADDED Requirements

### Requirement: 审查维度单一源

系统 SHALL 在 `src/core/templates/review-dimensions.ts` 定义唯一的审查维度目录 R1-R9（D3），包含：正确性（R1）、前端实现（R2）、后端服务（R3）、数据库（R4）、数据安全（R5）、通用安全（R6）、性能（R7）、可维护性与规范（R8）、兼容性（R9）。每个维度 MUST 定义 id、名称、检查项清单与每项的分级提示（P0/P1/P2）。

任一技能正文（`review` / `proposal-review` / `spec-explore` / `spec-propose` / `spec-apply` 及编排技能）MUST 以引用方式消费该目录（D3），MUST NOT 另写一份维度清单副本。

#### Scenario: 维度目录被引用而非复制

- **WHEN** 生成 `iagent-review` 的技能正文
- **THEN** 正文包含对 `review-dimensions` 单一源的引用段（R1-R9 逐条呈现）
- **AND** 正文不包含与单一源不一致的维度清单副本（如仍写「五维：正确性 / 安全性 / 性能 / 可维护性 / 规范符合度」）

#### Scenario: 维度定义变更只改一处

- **WHEN** 需要新增或调整某个维度的检查项
- **THEN** 只修改 `src/core/templates/review-dimensions.ts` 与该摘要对应的渲染函数
- **AND** 全部消费方技能正文在重新生成后同步反映该变更，无需逐个技能手改

#### Scenario: 数据安全与通用安全分列

- **WHEN** 渲染审查维度目录
- **THEN** R5（数据安全）与 R6（通用安全）作为两个独立维度分别呈现
- **AND** R5 覆盖数据分类与敏感字段、脱敏与最小必要、日志与导出、存储加密与访问控制；R6 覆盖注入类、越权与认证、CSRF/XSS、依赖与反序列化、密钥与凭据处理

### Requirement: 维度适用性判定

`resolveReviewApplicability()` SHALL 按确定性规则（D6）为每个维度判定适用性：优先读取 `.iagent/scan-baseline.json` 的 `projectType`（v3）；缺失时读取 `.iagent/config.yaml` 的 `context` 关键词；两者均不可得时全部维度判为 `conditional` 并记 WARN。

判定为 `not-applicable` 的维度 MUST NOT 计入评分分母，MUST NOT 判为缺陷（D2）。判定 MUST 为纯函数、同一输入恒得同一输出，MUST NOT 依赖 AI 语义推断，MUST NOT 每次审查重新全量扫描代码。

#### Scenario: 无前端项目裁剪前端维度

- **WHEN** `projectType=cli-tool` 的项目执行审查
- **THEN** R2（前端实现）判为 `not-applicable` 并从评分分母中排除
- **AND** 其余维度照常判定与检查

#### Scenario: 基线缺失回退配置

- **WHEN** `.iagent/scan-baseline.json` 不存在或不可解析
- **THEN** 从 `.iagent/config.yaml` 的 `context` 关键词判定项目形态
- **AND** 记 WARN 说明基线缺失与回退来源

#### Scenario: 两者皆不可得

- **WHEN** 基线与配置 context 均不可得
- **THEN** 全部维度判为 `conditional` 并记 WARN
- **AND** 审查照常执行，MUST NOT 阻断

#### Scenario: monorepo 并集

- **WHEN** `projectType=monorepo-multi-app`
- **THEN** 维度适用性取各 app 判定的并集（任一 app 适用即适用）
- **AND** 冲突判定取较强结论并记 WARN

### Requirement: 审查分级规则

系统 SHALL 在单一源中定义 P0/P1/P2 三级与各维度的分级提示（D3/D4）：P0 = 正确性缺陷、可被利用的安全漏洞、数据安全违规；P1 = 性能退化、规范违反、契约与兼容性风险；P2 = 可读性与简化机会。

每条发现 MUST 给出 `文件:行`（或制品章节锚点）与触发场景；无证据的发现 MUST NOT 计入评级。

#### Scenario: 安全类缺陷默认 P0

- **WHEN** 审查发现可被利用的注入、越权或敏感数据泄露路径
- **THEN** 该发现判为 P0
- **AND** 报告给出 `文件:行`、漏洞类别、触发条件类别与修复方向，且不含可直接复现的攻击载荷

#### Scenario: 无证据的发现不计级

- **WHEN** 某发现无法给出 `文件:行` 或章节锚点
- **THEN** 该发现 MUST NOT 计入 P0/P1/P2 任一评级
- **AND** 仅可作为「待验证」备注出现

### Requirement: 维度单一源的技能尺寸与安全边界

`iagent-review` 主 SKILL.md SHALL 保持在 ≤500 行且 ≤20000 字符；R1-R9 的逐维检查项细则 MUST 下沉到该技能的 `references/review-dimensions.md`，主文件只保留维度骨架与按需读取指引。

审查模板与报告 MUST NOT 写入凭据值（口令、密钥、令牌、连接串口令段），MUST NOT 写入可直接复现的攻击载荷；`allowedTools` MUST NOT 扩大为 `Bash(*)` 或其他宽授权。

#### Scenario: 主技能守预算

- **WHEN** 生成 `iagent-review` 的技能快照
- **THEN** 主 SKILL.md 行数 ≤500 且字符数 ≤20000
- **AND** 逐维检查项细则位于 `references/review-dimensions.md`

#### Scenario: 白名单不扩大

- **WHEN** 审查正文新增任何命令调用
- **THEN** 白名单条目经 `src/core/templates/tool-whitelist.ts` 的共享常量构造
- **AND** MUST NOT 出现 `Bash(*)` 或裸 `*`
