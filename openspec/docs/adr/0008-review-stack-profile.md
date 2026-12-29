# ADR-0008：审查技术栈适配采用确定性信号驱动的「技术栈审查档案」

## 状态

已接受（2026-12-29，变更 `enhance-review-stack-adaptation`）

## 背景

既有审查能力（`src/core/templates/review-dimensions.ts`）以 R1-R9 九维 + 三阶段（design / implement / code）分级阻断为骨架，适用性只按 `projectType`（7 种项目形态 + unknown）裁剪。实际效果：

- R1-R9 的检查项全部语言无关（R4 仅「SQL 是否参数化」、R6 仅「反序列化与不安全依赖版本」一条），Java（Spring MVC/Boot、MyBatis、JPA、JSP/Struts、JDK/依赖漏洞/反序列化）与 Node 项目得到完全相同的检查集。
- 探索 1.5.5 设计阶段审查镜头仅静态渲染维度骨架；提案 5.1.a.1 自检只覆盖 R5 + R9；`proposal-review` 8 组清单偏传统 Web 且未按项目类型条件化；`spec-verify-proposal` 技术栈检测读已废弃的 `openspec/config.yaml` 并只有 5 种语言的关键词表。
- 扫描基线 v3 已确定性抽取 `signals.languages` 与 `build[].facts`（`dep:<name>`，Maven/Gradle/npm/python），但审查侧未消费。
- 既有约定「`proposal-review` 的语言/框架专项检查改为运行时按项目实际信息探测，不内置任何框架预设」（`AGENTS.md`）与「按 Java 等不同类型项目提供专项检查」的诉求形成张力。

## 决策

1. **新增确定性「技术栈审查档案」单一源**（`src/core/templates/review-stacks.ts` 纯函数）：输入扫描基线的 `signals.languages` + `build[].facts`（context 关键词回退），派生语言 / 框架画像（Java Spring Boot/MVC、MyBatis/MyBatis-Plus、JPA/Hibernate、JSP/Struts 传统 Web；Node/TS Express/Nest、Vue/React；Python Django/Flask 等）与**按维度附加的检查项组**。
2. **R1-R9 维度编号、P0/P1/P2 分级、三阶段阻断阈值、D1-D10、90% 阈值与总分公式不变**：档案检查项以「栈附加检查项」形式落入 `references/review-dimensions.md`（或独立 references），不新增维度、不改变已有渲染契约。
3. **适用性扩展为「审查适用性计划」**：`projectType` 矩阵 + 技术栈档案合并，输出每维 `applicable` / `conditional` / `not-applicable` 与命中的检查项组；基线缺失 / 未知栈回退通用 R1-R9 并记 WARN，不误判 `not-applicable`。
4. **阶段接入深化**：explore 1.5.5 与 propose 5.1.a.1 按适用性 + 技术栈执行设计阶段检查，不新增用户停点 / 确认门；`proposal-review` 8 组清单按项目类型条件化并修正 `openspec/config.yaml` → `.iagent/config.yaml`；`spec-verify-proposal` 技术栈检测改读 `.iagent/config.yaml` + 扫描基线，与档案共用同一画像。
5. **review 纳入受管规则层**：`.iagent/rules/review.md` 默认通用规则 + project-init 按探测到的技术栈蒸馏 review 规则行（人工域保护、逐行段替换、MUST NOT 重新序列化 YAML）。
6. **不新增 CLI 命令**：映射表随模板 / references 渲染，技能对基线做确定性查表。
7. **修订既有约定措辞**：把「不内置任何框架预设」修订为「不内置产品 / 内部框架预设；通用技术栈检查项由确定性信号 + 项目实际信息驱动」（同步 `AGENTS.md` 与 `proposal-review.ts:621`）。

## 后果

- Java / Node / Python 等项目获得与语言 / 框架相关的附加审查项（MVC 分层、MyBatis `${}` 注入、事务传播、依赖组件漏洞、反序列化、JSP/Vue/React 前端安全等），且这些检查项来自确定性信号而非硬编码产品预设。
- 新增纯函数内核与渲染函数，需要配套单测与模板契约测试；模板改动后须 `pnpm build && pnpm generate:skills`。
- `spec-verify-proposal` 主文件行数预算（496/500）不变，新增内容须下沉 references 或等量替换。
- 未知项目类型 / 存量项目仍走通用 R1-R9 路径，向后兼容。

## 备选与否决理由

| 备选 | 否决理由 |
| :--- | :--- |
| 仅强化语言无关检查项、不新增档案 | 无法覆盖 Java/MVC/MyBatis/反序列化/依赖漏洞等专项需求，用户诉求无落点 |
| 在模板中直接硬编码框架预设清单 | 违反确定性信号优先与「不内置产品预设」精神，且无法适配多语言 / monorepo |
| 新增 `iagent review-plan` CLI 命令 | 扩大命令面与版本 / 文档 / 补全同步成本，当前纯函数 + 确定性表格足以承载 |
