# 设计：upgrade-review-multistage-dimensions

## Context

审查能力当前由三处互不引用的模板实现承载：

- `src/core/templates/workflows/review.ts`：代码审查，五维（`:27-35`），allowedTools 为 `Bash(iagent:*), Bash(git diff:*), Bash(git log:*), Bash(git status:*), Read, Glob, Grep`（`:11`）
- `src/core/templates/workflows/proposal-review.ts`：提案完整性复查，八维（`:494-577`），另有「语言 / 框架专项检查」段（`:583-660`）按项目实际信息取值
- `src/core/skill-coverage.ts`：项目技能蒸馏的 8 维矩阵（`:19-27`），**语义不同**（它是"要生成哪些技能文档"的覆盖矩阵，不是审查清单）

三处并行带来的实证问题：`review.ts:32` 的「安全性」只有一句话（SQL 注入 / 未校验输入 / 敏感信息 / 越权），而 `proposal-review.ts:559-568` 已有 6 项安全性细表 —— 同一概念两套粒度，任一侧改动不传导。审查在三阶段中的接入也不对称：设计阶段零落点，实现阶段零落点，只有代码阶段一次终审（`workflow.ts:385`、`auto-workflow.ts:170`、`debug.ts:501`）。

既有可复用的成熟范式：

- **单一源 + 渲染变体**：`verify-checklist.ts` 以 `VERIFY_DIMENSIONS` + `renderVerifyChecklist({variant})` 服务五个消费方，并由 `test/verify-checklist-single-source.test.ts` 守护
- **确定性适用性矩阵**：`skill-coverage.ts:350` 的 `resolveCoverage(projectType, apps?)` 以纯函数给出逐维度适用性、monorepo 并集与 unknown 回退（`:354-379`）
- **项目类型确定性判定**：`project-type.ts:1004` 处由扫描基线写入 `projectType`（v3），读取侧兼容 v1/v2

### 架构影响

| 受影响模块 | 模块职责 | 本变更的影响 | 断裂风险 |
| :--- | :--- | :--- | :--- |
| `src/core/templates/review-dimensions.ts` | **[新建]** 审查维度单一源：R1-R9 定义、`resolveReviewApplicability`、分级规则、`renderReviewDimensions` / `renderReviewSection(stage)` | 全部审查内容的真源 | 若与 `review.ts` 正文不同步，测试 `review-dimensions-single-source` 立即失败（缓解：内容断言） |
| `src/core/templates/workflows/review.ts` | 代码审查技能（五维 → R1-R9） | 五维段改引用单一源；新增三阶段语义与 `stage` 列；细则下沉 `references/review-dimensions.md` | 主 SKILL 可能超 500 行预算（缓解：细则全部下沉，主文件只留骨架） |
| `src/core/templates/workflows/proposal-review.ts` | 提案完整性深度复查（八维） | 八维标题段改为「引用单一源 + 保留框架专项检查」 | 原文有 REPORT_TEMPLATE 十节引用维度名（`:239-413`）；盲目替换会让报告模板与正文不一致（缓解：保留模板，仅改检查段标题来源） |
| `src/core/templates/workflows/spec-explore.ts` | 探索技能（delegated 检查点体系） | 1.5.5 合并呈现设计阶段审查镜头 | 新增段可能被误实现为第二个门（缓解：硬约束 D7（探索）+ 测试断言无新门） |
| `src/core/templates/workflows/spec-propose.ts` | 提案生成（5.1 终检） | 5.1.a 自检并入设计阶段审查项 | 可能改动 `renderVerifyChecklist` 语义（缓解：不改该函数，只在自检段追加独立条目） |
| `src/core/templates/workflows/spec-apply.ts` | 实现（批调度 + 编译/测试/一致性门） | 批后收束增加本批增量审查 | 与批后编译门叠加导致双重阻断（缓解：DD8 顺序固定 —— 编译先修复，审查在其后；探索 BS-4） |
| `workflow.ts` / `auto-workflow.ts` / `debug.ts` | 编排（三阶段调用与证据就绪） | 调用措辞对齐 `stage=code`；MUST NOT 复制子技能正文 | 违反「编排层不重述子技能协议」（缓解：既有测试 `workflow-suite-skills` 的特征串断言继续生效） |
| `skills/` | 静态快照（`pnpm generate:skills` 产出） | 重新生成 | 手改会被 parity 测试拦截（缓解：只用脚本生成） |

## Goals / Non-Goals

**Goals**:

1. R1-R9 九维成为**唯一**审查维度真源，`review` / `proposal-review` 均以引用方式消费
2. 设计 / 实现 / 代码三阶段均有明确审查落点，且分级阻断阈值固定（design P0 / implement P0 / code P0+P1）
3. `review-report.md` 支持分阶段追加（`stage` 列），同时保持既有消费侧「按 status 首值解析」口径不变
4. 维度适用性由确定性规则判定（基线 → context → 全 `conditional`），无前端 / 无数据库项目不产生假缺陷
5. 主 SKILL 守住 ≤500 行 / ≤20000 字符预算；白名单零扩张

**Non-Goals**:

- 不新增技能（总数保持 23），不新增 `/iagent:code-review` 一类命令
- 不改 D1-D10 验证维度编号、90% 阈值、总分公式与 `verify-checklist.ts` 既有变体
- 不合并 `skill-coverage.ts` 的 8 维项目技能矩阵（语义不同）
- 不改 CLI（`src/commands/**`、`src/core/spec/**`）
- 不新增 `.iagent/config.yaml` 配置段（避免旧装机迁移）
- 不引入外部扫描器（Semgrep / 依赖漏洞数据库）—— 本次只做模板层与确定性判定层

## Decisions

### DD1: 升级既有 `iagent_review`，不新增技能

- **选择**: 技能名、workflow id、斜杠指令、宿主技能 ID 全部不变，只升级正文与新增单一源模块
- **理由**: 新增技能会让 `/iagent:review` 与 `/iagent:code-review` 语义重叠，description 排歧成本高且用户认知负担大；且技能总数 23 被 4 个测试文件硬编码（`test/templates.test.ts:28`、`test/template-consistency.test.ts:146`、`test/skills-parity.test.ts:123`、`test/command-reference-refs.test.ts:273`），新增必然带来多点改动
- **备选**: 新增 `code-review` 技能（否决：两套 review 语义并存，违反单一源精神）

### DD2: 九维目录，数据安全与通用安全分列

- **选择**: R1 正确性 / R2 前端 / R3 后端服务 / R4 数据库 / R5 数据安全 / R6 通用安全 / R7 性能 / R8 可维护性与规范 / R9 兼容性
- **理由**: 用户明确要求「数据安全」为独立能力；R5（数据分类、脱敏、最小必要、日志与导出、存储加密与访问控制）与 R6（注入、越权、CSRF/XSS、依赖与反序列化、密钥凭据）的**判定依据与修复责任人不同**，合并会掩盖数据侧问题
- **备选**: 沿用五维（否决：前端 / 数据库无落点）；复用 `proposal-review` 八维（否决：缺后端服务与独立数据安全，且其粒度是"场景表"而非"维度"）

### DD3: 单一源由新模块承载，全部消费方引用

- **选择**: 新建 `src/core/templates/review-dimensions.ts`；`review` 全量引用；`proposal-review` 检查段标题改引用（保留其框架专项检查与报告模板）；`spec-verify-proposal` 不引入审查维度（它评的是制品覆盖度，D1-D10 体系）
- **理由**: 与 `verify-checklist.ts` 的成熟范式一致（单一源 + 变体渲染 + 内容断言测试）；把后者的职责边界显式写清，避免"所有维度合成一个大杂烩"
- **备选**: 让 `proposal-review` 也全量改为九维（否决：其八维是"提案阶段检查场景表"，与代码审查维度不是同一抽象层）

### DD4: 分级阻断阈值固定为 design P0 / implement P0 / code P0+P1

- **选择**: 设计与实现阶段阻断 P0；代码阶段阻断 P0+P1；P2 全程仅记录
- **理由**: 用户要求"不存在漏洞和安全隐患"，安全类缺陷已定为 P0（spec 分级规则），因此三阶段都拦住安全面；代码阶段加拦 P1 是因为该阶段是最后闸口，且既有编排已按 P0/P1 阻断归档（`workflow.ts:139`、`auto-workflow.ts:168`），保持一致
- **备选**: 全阶段阻断 P0+P1（否决：实现期会频繁停顿，与 auto-workflow 的自动语义冲突）

### DD5: 单文件 + `stage` 列 + 扩展汇总行

- **选择**: `.openspec-tmp/pipeline-<change>/review-report.md` 单文件，新增 `stage` 列；汇总行 `**summary**: status=..., stage=..., p0=n, p1=n, p2=n`，status 保持首值
- **理由**: 归档就绪检查只需改读取口径为"取首值"（其实既有代码已按 `pass|not-applicable|fail` 匹配，扩展字段天然兼容）；单文件避免三份证据文件的收敛逻辑
- **备选**: 三份独立文件（否决：归档就绪检查与测试需大改）

### DD6: 适用性判定链 —— 基线 → context → 全 conditional

- **选择**: `resolveReviewApplicability(projectType, contextText?)` 纯函数；消费侧先读 `.iagent/scan-baseline.json` 的 `projectType`，缺失时把 `.iagent/config.yaml` 的 `context` 传给它做关键词判定，均无则返回全 `conditional` + WARN
- **理由**: 复用 `skill-coverage.ts:350` 已验证的确定性模式（含 monorepo 并集与 unknown 回退语义），避免每次审查重新扫代码；纯函数可单测
- **备选**: 运行时逐维度探测（否决：每次审查多一轮全量扫描，成本高且不确定）

### DD7: 设计阶段不新增用户停点

- **选择**: 设计审查镜头并入探索 1.5.5（与流程图、需求发散同轮）与 propose 5.1.a 压缩自检；结论写既有容器
- **理由**: 门预算硬约束（探索阶段仅 1 个流程级阻塞门）；且 `auto-workflow` 的"全自动"语义不允许新增停点
- **备选**: 新增审核确认门（否决：违反门白名单与预算）

### DD8: 实现阶段增量审查，编译门优先

- **选择**: 批后收束顺序为「编译检查 → 增量审查」；编译失败时审查延后，不叠加阻断
- **理由**: 编译失败时代码不可运行，审查结论无意义；顺序固定可避免双重阻断
- **备选**: 并行执行（否决：结论可能基于不可编译代码）

### DD9: 不动项清单

- **选择**: D1-D10 编号、90% 阈值、总分公式、`verify-checklist.ts` 变体、`skill-coverage.ts` 矩阵、CLI、配置段、allowedTools 全部不动
- **理由**: 这些是既有能力契约，改动会波及与本次目标无关的验证链与蒸馏链
- **备选**: 无

## Risks / Trade-offs

| 风险 | 缓解 |
| :--- | :--- |
| 主 SKILL 超行数预算（9 维 × 检查项 + 三阶段语义） | 逐维检查项全部下沉 `references/review-dimensions.md`，主文件只留 R1-R9 一行式骨架与按需读取指引；`test/skill-size-budget.test.ts` 守门 |
| `proposal-review` 报告模板（REPORT_TEMPLATE_FULL 十节）与正文维度名脱节 | 只改检查段标题来源，报告模板保留（其内容本就是"检查报告模板"，不承担维度定义职责）；测试断言模板仍含十节 |
| 维度单一源与实际检查项漂移 | 新增内容断言测试：`review.ts` 正文 MUST 含全部 9 个维度 id 与名称；MUST NOT 出现旧五维清单措辞 |
| 与批后编译门叠加造成实现期频繁停顿 | D8 顺序固定；P0 才阻断，P1/P2 仅记录；修复预算与编译/测试共用 ≤3 |
| 阶段适配误判（如把小项目误判为无数据库） | 判定链有 WARN 与 `conditional` 兜底；`not-applicable` 不计分母，即便误判也只影响覆盖面不影响阻断 |
| 归档就绪检查兼容性 | status 保持首值；旧报告缺 `stage` 列按 `code`；新增用例覆盖旧报告解析 |
| 审查报告写入安全边界（引用被审代码） | 报告与模板均禁止写入凭据值与可直接复现的攻击载荷；仅在报告中写 `文件:行` + 漏洞类别 + 修复方向 |
| 编排层被误加入子技能协议正文 | 既有 `workflow-suite-skills` 测试的特征串断言继续生效；本次只改调用措辞与 `stage` 字段 |
