## Why

既有审查能力已建立 R1-R9 九维与 design / implement / code 三阶段接入（`upgrade-review-multistage-dimensions`），但审计发现四类缺口：

1. **检查项不随技术栈适配**：`review-dimensions.ts:60-183` 的 R1-R9 检查项全部语言无关（R4 仅「SQL 是否参数化」、R6 仅「反序列化与不安全依赖版本」一条）；`resolveReviewApplicability`（`review-dimensions.ts:421`）只按 `projectType` 形态判定，Java Spring MVC 后端与 Node Express 后端得到同一套检查；`review.ts:67-71` 只读 `projectType`。
2. **探索 / 提案阶段接入浅且不适配**：`spec-explore.ts:560-564` 设计阶段审查镜头仅静态渲染 R1-R9 骨架，全文未读 `scan-baseline` / `projectType` / 技术栈；`spec-propose.ts:198` 自检只核对 R5 敏感字段与 R9 破坏性变更；`proposal-review.ts:481-566` 的 8 组清单含传统 Web / JSP 预设且未按项目类型条件化，`:629` 仍写 `openspec/config.yaml`（应为 `.iagent/config.yaml`）。
3. **验证门技术栈检测弱**：`spec-verify-proposal.ts:252,277` 读取已废弃的 `openspec/config.yaml`；技术栈关键词表仅 5 种语言（`:279-285`），专项检查仅 3~7 条浅检查（`:294-307`）。
4. **规则层缺 review 类型默认规则**：`project-config.ts:603,630` 的受管规则文件仅 `impl` / `test` / `spec`；`review.ts:37` 声明 `phase` 层 `review.md` 存在时必读，但 `iagent init` / `project-init` 不生成、不蒸馏 `review.md`，不同项目类型没有默认审查规则基线。

可复用的确定性信号已经存在：`project-scan.ts:421-486` 已抽取 `signals.languages` 与 `build[].facts`（`dep:<name>`，覆盖 Maven / Gradle / npm / Python），`test.ts:33-52` 已有 Java 栈框架子分类先例，只是审查侧尚未消费。

## What Changes

- **新增技术栈审查档案单一源**（`src/core/templates/review-stacks.ts`）：纯函数 `resolveReviewStacks` 由扫描基线 `signals.languages` + `build[].facts` 派生语言 / 框架画像（`.iagent/config.yaml` context 关键词回退），覆盖 Java（Spring Boot/MVC、MyBatis/MyBatis-Plus、JPA/Hibernate、JSP/Struts、JDK 与依赖漏洞、反序列化）、Node/TS（Express/Nest、Vue/React）、Python（Django/Flask）等，并按 R1-R9 维度附加检查项；**不改变 R1-R9 维度编号、P0/P1/P2、三阶段阈值**。
- **适用性扩展为「审查适用性计划」**：`resolveReviewPlan`（或 `resolveReviewApplicability` 扩展选项）合并 `projectType` 矩阵与技术栈档案，monorepo 多栈取并集并记冲突 WARN；未知栈回退通用 R1-R9，不误判 `not-applicable`。
- **技术栈检查项渲染下沉**：`REVIEW_DIMENSIONS_REFERENCE_FULL` 追加「技术栈审查档案与映射表」小节（含确定性信号 → 栈映射与逐维栈检查项），消费方只按需 `Read references/review-dimensions.md`。
- **探索 / 提案阶段接入深化（不新增用户停点）**：`spec-explore` 1.5.5 设计阶段审查镜头与 `spec-propose` 5.1.a.1 自检读取扫描基线，解析适用性与技术栈后按适用维度检查设计面（数据库表 / 事务 / 索引、API 契约、MVC 分层、鉴权与安全设计、依赖选型）。
- **`proposal-review` 条件化与路径修正**：8 组清单按项目类型条件化（legacy-web 组仅传统 Web 触发），修正 `openspec/config.yaml` → `.iagent/config.yaml`，接入技术栈档案引用。
- **`spec-verify-proposal` 技术栈检测统一**：改读 `.iagent/config.yaml` + `.iagent/scan-baseline.json`，与 `review-stacks` 共用同一技术栈画像；新增内容下沉 references 以守住主文件 ≤500 行预算。
- **review 受管规则层**：`.iagent/rules/review.md` 纳入受管规则文件（默认通用 review 规则 + 人工域骨架，`init` 创建 / `update` 对齐），`project-init` 第 10 步按探测到的技术栈蒸馏 review 规则行（人工域保护、不重新序列化 YAML）。
- **约束措辞同步**：`AGENTS.md:349-351` 与 `proposal-review.ts:621` 的「不内置任何框架预设」修订为「不内置产品 / 内部框架预设；通用技术栈检查项由确定性信号 + 项目实际信息驱动」。
- **ADR**：`openspec/docs/adr/0008-review-stack-profile.md`（已落盘）。

## Capabilities

### New Capabilities

- `review-stacks`: 技术栈审查档案的确定性派生、审查适用性计划合并与渲染（纯函数单一源，不新增维度编号）。

### Modified Capabilities

- `iagent-rules-config`: 新增 `review` 受管规则文件（`review.md` 默认规则 + 人工域对齐）与 `project-init` 按技术栈蒸馏 review 规则。
- `review`: 审查技能消费技术栈档案与 `review.md` 规则基线；`proposal-review` 清单按项目类型条件化并修正过期配置路径。
- `spec-workflow-skills`: `spec-explore` 1.5.5 / `spec-propose` 5.1.a.1 设计阶段审查按适用性 + 技术栈深化（不新增停点）；`spec-verify-proposal` 技术栈检测改读 `.iagent/config.yaml` + 扫描基线。

## Impact

### Impact Analysis

| 符号 | 位置 | 直接上游影响 | 波及的测试面 | 改动要求 |
| :--- | :--- | :--- | :--- | :--- |
| `REVIEW_DIMENSIONS` / `renderReviewSection` | `src/core/templates/review-dimensions.ts:60,581` | `review.ts`、`spec-explore.ts`、`spec-propose.ts`、`spec-apply.ts` 的渲染正文 | `test/review-dimensions.test.ts`、`test/review-multistage.test.ts`、`test/review-dimensions-contract.test.ts` | 保持 9 维 / 阈值 / 编号不变；`REVIEW_DIMENSIONS_REFERENCE_FULL` 追加技术栈检查项 |
| `resolveReviewApplicability` | `src/core/templates/review-dimensions.ts:421` | `review.ts` 步骤 2、`spec-explore` / `spec-propose` 新增消费 | `test/review-dimensions.test.ts` | 扩展可选 `stack` 选项或新增 `resolveReviewPlan`；向后兼容原签名 |
| `resolveReviewStacks`（新建） | `src/core/templates/review-stacks.ts`（新建） | `review-dimensions.ts` 渲染、`review.ts` / `spec-explore.ts` / `spec-propose.ts` / `spec-verify-proposal.ts` 正文指令 | 新增 `test/review-stacks.test.ts` | 纯函数、确定性、无 I/O；不消费 `candidates` |
| `defaultRuleFileContent` / `RULE_FILE_NAMES` / `MANAGED_RULE_TYPES` | `src/core/project-config.ts:774,603,630` | `init` / `update` 规则修复、`project-init` 规则蒸馏、`iagent rules` 分类 | `test/completion-config.test.ts`、`test/project-config-rules.test.ts`、`test/commands.test.ts`、`test/legacy-migration.test.ts` | 将 `review` 纳入受管类型并更新受影响断言（3 → 4 个受管文件） |
| `getReviewSkillTemplate` | `src/core/templates/workflows/review.ts:27` | 生成的 `iagent-review` 技能 / 指令 | `test/review-multistage.test.ts`、`test/review-dimensions-contract.test.ts`、`test/skills-parity.test.ts`、`test/skill-size-budget.test.ts` | 步骤 2 解析适用性 + 技术栈；引用 `review.md` 规则基线语义不变 |
| `getProposalReviewSkillTemplate` | `src/core/templates/workflows/proposal-review.ts:400` | 生成的 `iagent-proposal-review` 技能 / 指令 | `test/proposal-review-convergence.test.ts`、`test/skills-parity.test.ts` | 8 组清单条件化；修正 `openspec/config.yaml` → `.iagent/config.yaml`；接入技术栈档案 |
| `getSpecExploreSkillTemplate` | `src/core/templates/workflows/spec-explore.ts:1309` | 探索技能正文与 `references/review-dimensions.md` | `test/review-multistage.test.ts`、`test/skills-parity.test.ts` | 1.5.5 设计阶段镜头读基线解析适用性 + 技术栈；不新增 GATE 标记 |
| `getSpecProposeSkillTemplate` | `src/core/templates/workflows/spec-propose.ts:20` | 提案技能正文与自检段 | `test/review-multistage.test.ts`、`test/skill-size-budget.test.ts` | 5.1.a.1 扩展为全适用维度 + 技术栈检查；保持 ≤500 行 / ≤24,000 字符 |
| `getSpecVerifyProposalSkillTemplate` | `src/core/templates/workflows/spec-verify-proposal.ts:217` | 提案验证门正文与 references | `test/skills-parity.test.ts`、`test/skill-size-budget.test.ts`、`test/verify-review-checkpoints.test.ts` | 旧路径修正为 `.iagent/config.yaml` + `.iagent/scan-baseline.json`；内容下沉 references（主文件 496/500 行） |
| `getProjectInitSkillTemplate` | `src/core/templates/workflows/project-init.ts:182` | 项目初始化技能正文 | `test/skills-parity.test.ts`、`test/skill-size-budget.test.ts` | 第 10 步增加按技术栈蒸馏 `review.md` 规则行（人工域保护、非阻断） |
| `getSpecApplyChangeSkillTemplate` | `src/core/templates/workflows/spec-apply.ts:280` | 实现阶段批后增量审查引用 | `test/review-multistage.test.ts` | 6.6 引用同一 `references/review-dimensions.md`（已含技术栈检查项），正文不改维度语义 |

### 直接影响的文件

- `src/core/templates/review-stacks.ts`: 新建技术栈审查档案单一源（派生 / 计划 / 渲染）
- `src/core/templates/review-dimensions.ts`: 引用技术栈档案渲染、扩展适用性计划
- `src/core/project-config.ts`: `MANAGED_RULE_TYPES` / `RULE_FILE_NAMES` 纳入 `review`
- `src/core/templates/workflows/review.ts`: 步骤 2 解析适用性 + 技术栈
- `src/core/templates/workflows/proposal-review.ts`: 清单条件化、路径修正、约束措辞修订
- `src/core/templates/workflows/spec-explore.ts`: 1.5.5 设计阶段镜头深化
- `src/core/templates/workflows/spec-propose.ts`: 5.1.a.1 自检扩展
- `src/core/templates/workflows/spec-verify-proposal.ts`: 技术栈检测路径与来源统一
- `src/core/templates/workflows/project-init.ts`: 第 10 步 review 规则蒸馏
- `AGENTS.md`: 「不内置任何框架预设」措辞修订
- `skills/**`: `pnpm generate:skills` 重新生成快照
- `test/**`: 新增 `review-stacks.test.ts` 与受影响断言更新

### 向后兼容

无破坏性 API 变更：`resolveReviewApplicability` 原签名与返回值保持；R1-R9 维度编号、P0/P1/P2、三阶段阈值、D1-D10、90% 阈值与总分公式、技能总数 23、review `allowedTools` 均不变。`.iagent/rules/review.md` 为新增受管文件，存量项目在 `iagent update` 时创建/对齐，人工域逐字保留。
