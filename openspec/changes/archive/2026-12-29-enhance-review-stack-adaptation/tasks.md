# Tasks: enhance-review-stack-adaptation

## 1. 技术栈审查档案内核（新模块）

- [x] 1.1 [代码] 新建技术栈审查档案纯函数模块：定义栈档案（java / spring-boot / spring-mvc / mybatis / jpa / jsp-legacy / node-typescript / vue / react / express / nestjs / python / django / flask 等）与逐维检查项，实现 `resolveReviewStacks`（languages + build facts 派生、context 回退、不消费 candidates）与 `resolveReviewPlan`（合并适用性矩阵 + 栈画像，monorepo 并集与冲突 WARN，未知栈不误判 not-applicable）[N1][N2][N3][N4]
  - 文件：`src/core/templates/review-stacks.ts`
  - 验证：`pnpm build` 通过；纯函数无 I/O；同输入恒同输出
  - Spec Ref：review-stacks / 技术栈审查档案确定性派生
  - Spec Ref：review-stacks / 审查适用性计划合并
  - Scenario Ref：review-stacks / 技术栈审查档案确定性派生 / Java 项目派生 Java 技术栈档案
  - Scenario Ref：review-stacks / 技术栈审查档案确定性派生 / 基线缺失回退 context 关键词
  - Scenario Ref：review-stacks / 技术栈审查档案确定性派生 / 未知技术栈仅保留通用检查
  - Scenario Ref：review-stacks / 技术栈审查档案确定性派生 / 依赖候选不参与技术栈派生
  - Scenario Ref：review-stacks / 审查适用性计划合并 / cli-tool 项目适用性计划
  - Scenario Ref：review-stacks / 审查适用性计划合并 / monorepo 多栈并集与冲突告警
  - Scenario Ref：review-stacks / 审查适用性计划合并 / 未知栈不误判维度不适用

- [x] 1.2 [代码] 实现技术栈检查项与信号 → 栈映射表的渲染函数（`renderReviewStackChecks` / `renderReviewStackMapping`），接入 `review-dimensions.ts` 的 `REVIEW_DIMENSIONS_REFERENCE_FULL`（保持 R1-R9 维度编号与阈值不变；安全边界声明不得写入凭据值或可复现攻击载荷）[N3][N4]
  - 文件：`src/core/templates/review-dimensions.ts`、`src/core/templates/review-stacks.ts`
  - 验证：渲染结果包含映射表、Java/Node/Python 检查项与 R1-R9 对应关系
  - Spec Ref：review-stacks / 技术栈检查项渲染与安全边界
  - Scenario Ref：review-stacks / 技术栈检查项渲染与安全边界 / references 含技术栈映射表与检查项
  - Scenario Ref：review-stacks / 技术栈检查项渲染与安全边界 / 技术栈渲染遵守安全边界

- [x] 1.3 [测试][单元][P0] 技术栈档案派生与适用性计划单测：覆盖 Java 派生纯函数、context 回退、未知栈、candidates 忽略、cli-tool 计划、monorepo 并集冲突、未知栈不误判 [N3][N4]
  - 文件：`test/review-stacks.test.ts`
  - 验证：`pnpm test test/review-stacks.test.ts` 通过
  - Spec Ref：review-stacks / 技术栈审查档案确定性派生
  - Spec Ref：review-stacks / 审查适用性计划合并
  - Scenario Ref：review-stacks / 技术栈审查档案确定性派生 / Java 项目派生 Java 技术栈档案
  - Scenario Ref：review-stacks / 技术栈审查档案确定性派生 / 基线缺失回退 context 关键词
  - Scenario Ref：review-stacks / 技术栈审查档案确定性派生 / 未知技术栈仅保留通用检查
  - Scenario Ref：review-stacks / 技术栈审查档案确定性派生 / 依赖候选不参与技术栈派生
  - Scenario Ref：review-stacks / 审查适用性计划合并 / cli-tool 项目适用性计划
  - Scenario Ref：review-stacks / 审查适用性计划合并 / monorepo 多栈并集与冲突告警
  - Scenario Ref：review-stacks / 审查适用性计划合并 / 未知栈不误判维度不适用

- [x] 1.4 [测试][单元][P0] 渲染与安全边界单测：references 含映射表与栈检查项、无凭据值 / 攻击载荷样例 [N3]
  - 文件：`test/review-stacks.test.ts`
  - 验证：`pnpm test test/review-stacks.test.ts` 通过
  - Spec Ref：review-stacks / 技术栈检查项渲染与安全边界
  - Scenario Ref：review-stacks / 技术栈检查项渲染与安全边界 / references 含技术栈映射表与检查项
  - Scenario Ref：review-stacks / 技术栈检查项渲染与安全边界 / 技术栈渲染遵守安全边界

## 2. review 受管规则文件与规则蒸馏

- [x] 2.1 [代码] 将 `review` 纳入受管规则类型：`MANAGED_RULE_TYPES` 扩为四类、`defaultRuleFileContent('review')` 补全通用审查常量行（只读审查 / P0 阈值 / 证据要求 / 安全边界 / 栈检查项引用），`init` 创建与 `update` 对齐走现有常量/人工域机制 [N11]
  - 文件：`src/core/project-config.ts`
  - 验证：`pnpm build` 通过；人工域逐字保留
  - Spec Ref：iagent-rules-config / review 受管规则文件
  - Scenario Ref：iagent-rules-config / review 受管规则文件 / init 创建 review 规则文件
  - Scenario Ref：iagent-rules-config / review 受管规则文件 / update 对齐 review 常量并保留人工域
  - Scenario Ref：iagent-rules-config / review 受管规则文件 / 规则命名与配置对齐覆盖 review

- [x] 2.2 [代码] `project-init` 第 10 步追加按技术栈蒸馏 review 规则的子步骤（读扫描基线 / context，按 review-stacks 同一映射，写入人工域区间，非阻断，不新增工具授权）[N11]
  - 文件：`src/core/templates/workflows/project-init.ts`
  - 验证：模板正文含 review 规则蒸馏、人工域保护与非阻断说明
  - Spec Ref：iagent-rules-config / project-init 按技术栈蒸馏 review 规则
  - Scenario Ref：iagent-rules-config / project-init 按技术栈蒸馏 review 规则 / project-init 模板包含 review 规则蒸馏步骤

- [x] 2.3 [测试][单元][P0] 更新受管规则测试断言并新增 review 规则单测：init 创建 review.md、update 对齐常量并保留人工域、`ruleFileNameFor('review')` 与 config 对齐、project-init 模板蒸馏步骤 [N11]
  - 文件：`test/completion-config.test.ts`、`test/project-config-rules.test.ts`、`test/commands.test.ts`、`test/legacy-migration.test.ts`
  - 验证：`pnpm test test/completion-config.test.ts test/project-config-rules.test.ts test/commands.test.ts test/legacy-migration.test.ts` 通过
  - Spec Ref：iagent-rules-config / review 受管规则文件
  - Spec Ref：iagent-rules-config / project-init 按技术栈蒸馏 review 规则
  - Scenario Ref：iagent-rules-config / review 受管规则文件 / init 创建 review 规则文件
  - Scenario Ref：iagent-rules-config / review 受管规则文件 / update 对齐 review 常量并保留人工域
  - Scenario Ref：iagent-rules-config / review 受管规则文件 / 规则命名与配置对齐覆盖 review
  - Scenario Ref：iagent-rules-config / project-init 按技术栈蒸馏 review 规则 / project-init 模板包含 review 规则蒸馏步骤

## 3. 审查与阶段模板接入

- [x] 3.1 [代码] 更新 `review` 技能模板步骤 2：同时读取 `signals.languages` / `build[].facts` 与 context 回退，按审查适用性计划解析适用性 + 技术栈，按 references 栈检查项审查，未知栈回退通用 R1-R9 并记 WARN；`allowedTools` 不变 [N10]
  - 文件：`src/core/templates/workflows/review.ts`
  - 验证：`pnpm build` 通过；`review.allowedTools` 与维度编号未变
  - Spec Ref：review / 审查技能消费技术栈审查档案
  - Scenario Ref：review / 审查技能消费技术栈审查档案 / review 正文含技术栈解析与通用回退
  - Scenario Ref：review / 审查技能消费技术栈审查档案 / review 引用栈检查项而不复制维度清单

- [x] 3.2 [代码] 更新 `proposal-review` 模板：8 组清单按 `projectType` 条件化（legacy-web 专属项仅 legacy-web 触发）、修正 `openspec/config.yaml` → `.iagent/config.yaml`、接入技术栈档案、修订「不内置产品 / 内部框架预设」措辞 [N7]
  - 文件：`src/core/templates/workflows/proposal-review.ts`
  - 验证：模板无作为当前配置路径的 `openspec/config.yaml`；条件化措辞存在
  - Spec Ref：review / proposal-review 清单按项目类型条件化与路径修正
  - Scenario Ref：review / proposal-review 清单按项目类型条件化与路径修正 / 传统 Web 清单按项目类型条件化
  - Scenario Ref：review / proposal-review 清单按项目类型条件化与路径修正 / 过期配置路径修正
  - Scenario Ref：review / proposal-review 清单按项目类型条件化与路径修正 / 约束措辞与 AGENTS 同步

- [x] 3.3 [代码] 同步修订 `AGENTS.md` 第 349-351 行约束措辞为「不内置产品 / 内部框架预设；通用技术栈检查项由确定性信号 + 项目实际信息驱动」[N7]
  - 文件：`AGENTS.md`
  - 验证：`pnpm test test/doc-anchors.test.ts` 通过；措辞与 proposal-review 一致
  - Spec Ref：review / proposal-review 清单按项目类型条件化与路径修正
  - Scenario Ref：review / proposal-review 清单按项目类型条件化与路径修正 / 约束措辞与 AGENTS 同步

- [x] 3.4 [代码] 更新 `spec-explore` 1.5.5 设计阶段审查镜头：读扫描基线解析适用性 + 技术栈，按适用维度检查设计面（表/事务/索引、API 契约、MVC 分层、鉴权与安全设计、依赖选型），结论并入既有容器，不新增停点 [N5]
  - 文件：`src/core/templates/workflows/spec-explore.ts`
  - 验证：模板含扫描基线与技术栈适配指令、GATE 数量不增、保留「不新增停点」
  - Spec Ref：spec-workflow-skills / spec-explore 设计阶段审查技术栈深化
  - Scenario Ref：spec-workflow-skills / spec-explore 设计阶段审查技术栈深化 / 探索正文含设计阶段技术栈适配指令
  - Scenario Ref：spec-workflow-skills / spec-explore 设计阶段审查技术栈深化 / 探索阶段不新增停点或门

- [x] 3.5 [代码] 更新 `spec-propose` 5.1.a.1 设计阶段审查自检：扩展为按适用性 + 技术栈检查全部适用维度（R1-R9），not-applicable 跳过，不新增用户确认门；守住尺寸预算 [N6]
  - 文件：`src/core/templates/workflows/spec-propose.ts`
  - 验证：模板含全适用维度 + 技术栈自检指令；主文件 ≤500 行且 ≤24,000 字符
  - Spec Ref：spec-workflow-skills / spec-propose 设计阶段自检覆盖全适用维度
  - Scenario Ref：spec-workflow-skills / spec-propose 设计阶段自检覆盖全适用维度 / 提案自检覆盖全适用维度与技术栈
  - Scenario Ref：spec-workflow-skills / spec-propose 设计阶段自检覆盖全适用维度 / 提案主文件符合尺寸预算

- [x] 3.6 [代码] 更新 `spec-verify-proposal` 技术栈检测：改读 `.iagent/config.yaml` + `.iagent/scan-baseline.json`（与 review-stacks 同一映射，缺失回退 context 并记 WARN），细则下沉 references 保持主文件 ≤500 行 [N8]
  - 文件：`src/core/templates/workflows/spec-verify-proposal.ts`（及新增 references 文件）
  - 验证：模板引用 `.iagent/config.yaml` / `.iagent/scan-baseline.json`，无当前 `openspec/config.yaml` 路径；尺寸预算通过
  - Spec Ref：spec-workflow-skills / spec-verify-proposal 技术栈检测统一基线
  - Scenario Ref：spec-workflow-skills / spec-verify-proposal 技术栈检测统一基线 / 验证门技术栈检测改读统一基线
  - Scenario Ref：spec-workflow-skills / spec-verify-proposal 技术栈检测统一基线 / 验证门主文件符合尺寸预算

- [x] 3.7 [测试][单元][P0] 模板与契约回归单测：review / proposal-review / spec-explore / spec-propose / spec-verify-proposal 正文断言（技术栈解析、条件化、路径修正、AGENTS 措辞、GATE 数量不增、尺寸预算、allowedTools 不变） [N5][N6][N7][N8][N10]
  - 文件：`test/review-multistage.test.ts`、`test/review-dimensions-contract.test.ts`、`test/skill-size-budget.test.ts`（必要时新增断言）
  - 验证：相关测试通过
  - Spec Ref：review / 审查技能消费技术栈审查档案
  - Spec Ref：review / proposal-review 清单按项目类型条件化与路径修正
  - Spec Ref：spec-workflow-skills / spec-explore 设计阶段审查技术栈深化
  - Spec Ref：spec-workflow-skills / spec-propose 设计阶段自检覆盖全适用维度
  - Spec Ref：spec-workflow-skills / spec-verify-proposal 技术栈检测统一基线
  - Scenario Ref：review / 审查技能消费技术栈审查档案 / review 正文含技术栈解析与通用回退
  - Scenario Ref：review / 审查技能消费技术栈审查档案 / review 引用栈检查项而不复制维度清单
  - Scenario Ref：review / proposal-review 清单按项目类型条件化与路径修正 / 传统 Web 清单按项目类型条件化
  - Scenario Ref：review / proposal-review 清单按项目类型条件化与路径修正 / 过期配置路径修正
  - Scenario Ref：review / proposal-review 清单按项目类型条件化与路径修正 / 约束措辞与 AGENTS 同步
  - Scenario Ref：spec-workflow-skills / spec-explore 设计阶段审查技术栈深化 / 探索正文含设计阶段技术栈适配指令
  - Scenario Ref：spec-workflow-skills / spec-explore 设计阶段审查技术栈深化 / 探索阶段不新增停点或门
  - Scenario Ref：spec-workflow-skills / spec-propose 设计阶段自检覆盖全适用维度 / 提案自检覆盖全适用维度与技术栈
  - Scenario Ref：spec-workflow-skills / spec-propose 设计阶段自检覆盖全适用维度 / 提案主文件符合尺寸预算
  - Scenario Ref：spec-workflow-skills / spec-verify-proposal 技术栈检测统一基线 / 验证门技术栈检测改读统一基线
  - Scenario Ref：spec-workflow-skills / spec-verify-proposal 技术栈检测统一基线 / 验证门主文件符合尺寸预算

## 4. 快照、文档与版本

- [x] 4.1 [代码] 重新构建并生成技能快照：`pnpm build && pnpm generate:skills`，刷新 `skills/**` 与 references（含 `spec-apply` 6.6 批后增量审查引用的 references）[N9][N12]
  - 文件：`skills/**`
  - 验证：`pnpm test test/skills-parity.test.ts test/template-language.test.ts` 通过
  - Spec Ref：spec-workflow-skills / spec-explore 设计阶段审查技术栈深化
  - Scenario Ref：spec-workflow-skills / spec-explore 设计阶段审查技术栈深化 / 探索正文含设计阶段技术栈适配指令

- [x] 4.2 [使用说明] 更新变更日志与版本号（`iagent version bump`）并核对 AGENTS / docs 描述一致 [N13]
  - 文件：`CHANGELOG.md`、`package.json`、`README.md`、`docs/skills-manual.md`（如涉及）
  - 产出：`attachments/version-notes.md`
  - 验证：`node bin/iagent.js version` 判定与写回一致
  - Spec Ref：spec-workflow-skills / spec-verify-proposal 技术栈检测统一基线
  - Scenario Ref：spec-workflow-skills / spec-verify-proposal 技术栈检测统一基线 / 验证门技术栈检测改读统一基线

### Caller Updates

| 影响模块 | 承接任务 |
| :--- | :--- |
| `src/core/templates/review-stacks.ts` | 1.1、1.2、1.3、1.4 |
| `src/core/templates/review-dimensions.ts` | 1.2、1.4、3.7 |
| `src/core/project-config.ts` | 2.1、2.3 |
| `src/core/templates/workflows/review.ts` | 3.1、3.7 |
| `src/core/templates/workflows/proposal-review.ts` | 3.2、3.7 |
| `src/core/templates/workflows/spec-explore.ts` | 3.4、3.7 |
| `src/core/templates/workflows/spec-propose.ts` | 3.5、3.7 |
| `src/core/templates/workflows/spec-verify-proposal.ts` | 3.6、3.7 |
| `src/core/templates/workflows/project-init.ts` | 2.2、2.3 |
| `src/core/templates/workflows/spec-apply.ts` | 4.1 |
| `AGENTS.md` / `skills/**` / `CHANGELOG.md` | 3.3、4.1、4.2 |

## 不测清单

无（全部 Scenario 均可测）
