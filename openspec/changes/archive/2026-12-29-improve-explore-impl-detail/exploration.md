# 探索：grill-with-docs 探索分析能力增强（业务 / 逻辑维度 + 功能实现细节捕获）

## Background

用户请求（原始）：

> 优化explore、workflow、auto-workflow、debug、update等集成grill-with-docs探索分析能力，对能力进行业务和逻辑维度增强；需要在探索分析时增加对功能实现细节的探索，更多的多功能实现细节进行捕获，增加功能实现的完整性，和实现细节不足问题

## 项目规则基线

| 源 | 相关性 | 存在 | 读取 | 关键约束摘要 |
| :--- | :--- | :--- | :--- | :--- |
| `.iagent/config.yaml` | always | 是 | 已读 | TypeScript 5.9 + Node ≥20.19（ESM）+ Commander.js 14 + Vitest 3；分层：模板层（`src/core/templates`）→ 生成层（`src/core/command-generation`）→ 命令层；单一真源约定；改技能模板后须 `pnpm build && pnpm generate:skills` |
| `AGENTS.md` | always | 是 | 已读 | 守则 1/2：改模板后 `pnpm build && pnpm generate:skills`，白名单走 `tool-whitelist.ts` 共享常量；守则 7-10：验证清单 / 锚点 / 规则三层 / spec 模板单一源；守则 10.6 影响面推理镜头；门白名单 5 类不可扩张；`skills/` 为静态快照 |
| `.iagent/rules/spec.md` | phase | 是 | 已读 | 变更真源为 `openspec/changes/` Markdown；proposal 后 specs/design/tasks 可并行起草；提案实现前须过 90% 评分门；就绪门 `iagent spec validate --ready` 五判定；终检顺序固定 partial → ready → strict → handoff 包 |
| `.iagent/rules/coding-rules.md` | on-demand | 是 | 已读 | 与本次强相关：零猜测（未明确项标 `[待确认]`）；设计先行；技能模板正文是唯一源，指令版由 `deriveCommandContent` 派生；引用写 `/iagent:<id>` 规范形；白名单走共享常量；模板改动后须 build + generate:skills |
| `.iagent/rules/testing-rules.md` | on-demand | 是 | 已读 | 与本次相关：Vitest 3.2.6；改技能模板后须先 build + generate:skills（否则 `test/skills-parity.test.ts` 失败）；文档锚点 `test/doc-anchors.test.ts` 机械校验；锚点失效改文档而非放宽测试 |
| `CLAUDE.md` | always | 否 | 未读 | 不存在（合法终态） |

## 项目技能基线

| 源 | 维度 | 存在 | 读取 | 完整性 | 关键约束摘要 |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `.iagent/skills/domain.md` | domain | 是 | 已读 | ok | 同一概念只允许一个真源；业务规则落点优先 `src/core/` 内核；纯判定写成无 I/O 纯函数并注入依赖；状态集合以类型字面量联合定义 |
| `.iagent/skills/architecture.md` | architecture | 是 | 已读 | ok | 命令层薄、内核层厚；跨域共享协议正文放 `src/core/templates/`；模板层只依赖 config / skill-id；新增技能模板须成对注册并由 `test/skills-parity.test.ts` 守护 |
| `.iagent/skills/data-contracts.md` | data-contracts | 是 | 已读 | ok | 文本制品契约（config.yaml / scan-baseline / skill-coverage / 项目技能 frontmatter / 变更制品）；`--json` 字段为增量；`.openspec-tmp/` 不进提交面；禁止手改主规格 |
| `.iagent/skills/integration.md` | integration | 是 | 已读 | ok | 外部进程统一走 `child-process.ts`；CodeGraph 能力探测三通道；失败降级记 WARN 不阻断主流程；技能正文不得用 `.codegraph/` 目录存在性判可用性 |
| `.iagent/skills/testing.md` | testing | 是 | 已读 | ok | 改技能模板后须 `pnpm build && pnpm generate:skills`；防漂移测试不得放宽断言；临时目录自建自删；纯函数内核优先单测 |
| `.iagent/skills/build-release.md` | build-release | 是 | 已读 | ok | 改模板后 build + generate:skills；`skills/` 快照勿手编；新增公共能力面时同步版本信号采集；版本号与变更日志随功能提交 |

> 覆盖说明：`iagent skills --json --phase design` 返回 6 个设计阶段技能，`validation.status` 全部 `ok`；`coverage.missing=[]`、`coverage.legacy=[]`，仅 `notApplicable=['frontend']` 且有 `notices`「维度 service 为条件适用但未生成」（非阻断 WARN）。技能与代码冲突时以代码事实优先。

## 提示词基线 (Prompt Baseline)

**原始提示词**: 优化explore、workflow、auto-workflow、debug、update等集成grill-with-docs探索分析能力，对能力进行业务和逻辑维度增强；需要在探索分析时增加对功能实现细节的探索，更多的多功能实现细节进行捕获，增加功能实现的完整性，和实现细节不足问题

**确认后的提示词基线**: 优化 `iagent_spec_explore`、`iagent_workflow`、`iagent_auto_workflow`、`iagent_debug`、`iagent_spec_update` 五个技能对 grill-with-docs 探索分析能力的集成：在现有 L1-L5 追问与领域建模基础上，从**业务维度**（业务规则 / 角色权限 / 状态流转 / 交互流程 / 业务约束）与**逻辑维度**（处理逻辑 / 数据流 / 异常路径 / 边界条件 / 契约与依赖）增强探索分析；在探索分析阶段显式增加**功能实现细节**的探索与捕获（如函数级行为、入参出参、数据结构、调用链、分支条件、错误码、幂等/并发/事务等实现级细节），使功能实现更完整，减少「实现细节不足」导致的返工与遗漏。

> 校验判定：输入清晰（目标 Goal / 对象 Object / 范围 Scope / 歧义 Ambiguity 无 `❌` 或实质 `⚠️`），一句话复述理解后直通；`[假设]`：对象以点名的 5 个技能为范围主线（「等」不擅自扩面，若涉及其它技能由后续 grill 确认）。
> 下游（提案 / 设计 / 规格 / 任务）以提示词基线为唯一语义来源；基线若变更 MUST 回到 1.1.2 重新确认。

## Codebase Findings

### Capability Exploration Memory (injected)

- `openspec/specs/workflow-suite-skills/explorations.md`：
  - `improve-grill-with-docs-paper-trail`（2026-11-08）：grill 纸迹三项校验（Decisions / 术语表 / ADR）并入流程最终确认门，不新增阻塞门；`paperTrailStatus` 回执字段；`## 硬约束` 为 handoff 包并列节；1.3.2「收敛深度不限 + 批量轮数 ≤2 批」口径消解；`debug` §2.3 与 explore 领域建模三项对齐；六处 CONTEXT.md 写入者漂移防护。
  - `improve-orchestration-execution-mode`（2026-11-08）：全部编排阶段默认内联，验证一次内联完成。
  - `skill-divergence-integrate`（2026-12-10）：五维影响面推理降级为 grill L4/L5 的镜头，不新建独立制品；结论落 `## Decisions` / `## 边界场景` / `## Pending`。
- `openspec/specs/spec-workflow-skills/explorations.md`：spec 模板单一源（skill 版唯一源，command 版由 `deriveCommandContent` 派生）；提示词校验门条件触发；功能流程图条件触发；`explore` 只读不写代码。
- `openspec/specs/divergence-analysis/explorations.md`：影响面五维、三容器落点、门预算不新增。
- `openspec/specs/spec-update/explorations.md`：`simplify-spec-update` 后六步内联、零委派、三方偏差定位、回写清单门、分支隔离复用共享渲染器。
- `openspec/specs/workflow-implementation-chain/explorations.md`：三父流程实现后测试调用为显式强制子阶段；实现后 review 环节；归档确认门。

### Discovered Files

- `src/core/templates/workflows/spec-explore.ts`: 探索技能模板（`GRILL_PLAYBOOK_FULL`、`DEEP_ANALYSIS_FULL`、`EXPLORATION_PROTOCOL_FULL`、`getSpecExploreSkillTemplate`、`references` 装配）
- `src/core/templates/workflows/debug.ts`: 调试技能模板（`GRILL_DISCIPLINE_FULL`、`GATES_AND_RULES_FULL`、§2.3 排查期 grill 纪律、`2.2.4` 6 维根因深度分析）
- `src/core/templates/workflows/workflow.ts`: 引导式工作流（Phase 1 委派 `iagent_spec_explore`）
- `src/core/templates/workflows/auto-workflow.ts`: 全自动工作流（Phase 1 委派 `iagent_spec_explore`）
- `src/core/templates/workflows/spec-update.ts`: 修订技能（六步内联，三方偏差定位，无 grill 纪律接入）
- `src/core/templates/divergence.ts`: 影响面推理镜头单一源（五维 / 落点 / 渲染器）
- `src/core/templates/prompt-gate.ts`: 提示词校验门共享源
- `src/core/templates/flowchart-gate.ts`: 功能流程图共享源
- `src/core/templates/verify-checklist.ts`: 验证清单单一源
- `test/grill-paper-trail.test.ts`: grill 纸迹回归锁
- `test/template-consistency.test.ts`: 模板口径与门预算回归锁
- `test/skill-size-budget.test.ts`: SKILL 主文件尺寸预算（≤500 行、≤24,000 字符；spec_explore ≤250 行；字符冻结基线）
- `test/stage-continuation.test.ts`: 续跑 / 回执契约回归锁
- `openspec/specs/workflow-suite-skills/spec.md` / `openspec/specs/spec-workflow-skills/spec.md`: 相关主规格

### Identified Symbols

- `GRILL_PLAYBOOK_FULL` (`src/core/templates/workflows/spec-explore.ts:718`): 1.3 grill 协议正文（决策树、grilling 原语、领域建模、1.3.4 实现细节覆盖检查 6 维度、L1-L5 五级与两批确认）
- `DEEP_ANALYSIS_FULL` (`src/core/templates/workflows/spec-explore.ts:809`): 1.4 关键词检测与 1.4.5 实现深潜分析（6 维度 + 置信度）
- `GRILL_DISCIPLINE_FULL` (`src/core/templates/workflows/debug.ts:159`): debug §2.3 排查期 grill 纪律（一次一问 / 术语冲突 / ADR / 边界场景 / 实时更新）
- `getSpecExploreSkillTemplate` (`src/core/templates/workflows/spec-explore.ts:1309`): 探索技能模板装配入口
- `getSpecUpdateSkillTemplate` (`src/core/templates/workflows/spec-update.ts:63`): 修订技能模板入口
- `renderDivergenceSection` (`src/core/templates/divergence.ts:70`): 影响面镜头主文件指针段渲染
- `renderReviewSection` (`src/core/templates/review-dimensions.ts` 引用): 设计阶段审查镜头
- 门预算与纸迹：`1.5.5` 流程最终确认门（唯一流程级阻塞门）、`1.6.6` 聚合一致性门（默认直通）、`paperTrailStatus`

### Pattern Matches

- 协议单一源渲染器 + `references/*.md` 下沉（`divergence.ts` / `branch-isolation.ts` / `prompt-gate.ts` / `flowchart-gate.ts`）
- 模板 skill 版唯一源 → command 版 `deriveCommandContent()` 派生
- 门预算：每阶段至多 1 个流程级阻塞确认门；澄清门（提示词 / grill）不计入流程级门预算
- 证据锚点：`文件:行` 或制品章节锚点；无法追溯证据的条目不得进入结论
- 模板体积预算：主文件 ≤500 行且 ≤24,000 字符，`spec_explore` ≤250 行；`test/skill-size-budget.test.ts` 冻结字符基线

## Analysis

### Deep Analysis Trigger

- Triggered: Yes
- Reason: 输入含「优化 / 增强」修改意图（Scope.Modify），且基础扫描命中既有 grill 协议与 5 个相关技能模板
- Scope: `spec-explore` / `debug` / `workflow` / `auto-workflow` / `spec-update` 模板、共享协议模块（`divergence.ts` / `prompt-gate.ts` / `flowchart-gate.ts` / `review-dimensions.ts`）、规格（`workflow-suite-skills` / `spec-workflow-skills` / `spec-update`）与回归测试

### Security Findings

- Semgrep MCP 未暴露 → 跳过（不阻塞；本变更无外部输入面变更）

### Keyword Detection (1.4)

- Layer 1 类目关键词命中：Architecture（优化、增强、集成）+ Business（业务、逻辑、实现细节）+ Impact（优化、增强、修改既有模板）
- Layer 3 修饰符：Scope.Modify（优化 / 增强）→ 触发深度分析（见 Deep Analysis Trigger）
- 分析自动执行：安全分析因 Semgrep MCP 未暴露跳过；架构 / 业务分析由 1.2.1 与 1.2.3 的 CodeGraph 广查询承担

### Architecture Flow

```text
入口编排（workflow / auto-workflow）
   └─ Phase 1 委派 spec_explore (mode=delegated)
         ├─ 1.1 建探索文件 → 1.1.1 规则基线 → 1.1.1.5 技能基线 → 1.1.2 提示词门
         ├─ 1.1.5 CONTEXT.md → 1.2 结构化格式 + 能力记忆 + 1.2.1 CodeGraph 扫描
         ├─ 1.3 Grill-With-Docs（grill-playbook.md：决策树 / 领域建模 / L1-L5 两批）
         ├─ 1.4 关键词分析 + 实现深潜（deep-analysis.md）
         ├─ 1.5.5 功能流程图 + 纸迹校验 + 流程最终确认门
         └─ 1.6.5/1.6.6 收尾检查 + 1.8 回执
debug 独立流程：Startup 提示词门 → 2.2 CodeGraph 排查 → 2.3 grill 纸迹纪律 → 2.4 诊断包 → 修复/验证
spec-update 独立流程：读取制品与实现 → 三方偏差定位 → 回写清单门 → 内联修复验证 → revision 记录
```

### Business Flow

```text
探索分析链：
用户主题 → 探索文件 → 规则/技能基线 → 提示词基线 → CodeGraph 扫描
→ 决策树构建 → 批量 1（L1 意图 / L2 方案 / L3 异常）
→ 批量 2（L4 一致性 / L5 边界 + 影响面镜头）
→ 术语写 CONTEXT.md / ADR / 边界场景 / Decisions / 硬约束
→ 功能流程图 + 纸迹三项校验 + 设计审查镜头 → 流程最终确认门 → 回执
→ propose 生成制品的唯一语义载体（exploration.md）
```

## Implementation Deep-Dive

### Design Rationale

- grill-with-docs 在 iagent 中**不是 import 上游技能**，而是自持实现在模板正文中：`spec-explore.ts` 的 `GRILL_PLAYBOOK_FULL` 是唯一实现源，`debug.ts` §2.3 复用同一纪律，`workflow.ts` / `auto-workflow.ts` 仅负责 Phase 1 委派 `spec_explore`（`src/core/templates/workflows/spec-explore.ts:718`、`debug.ts:159`、`workflow.ts:172`、`auto-workflow.ts:42`）。
- 上游 `grill-with-docs` 的定位是「访谈 + 纸迹（GLOSSARY / ADR）」，并明确**不承载实现细节 / spec**（`D:\ai_workspace\mattpocock-skills\docs\engineering\grill-with-docs.md:39`、`:55` 指出精确回答容易被后续步骤软化为弱散文）。iagent 已通过 `## 硬约束` 缓释一部分，但实现细节的探索深度仍依赖 1.3.4 的 6 个覆盖维度与 L1-L5 决策级追问。
- 门预算与纸迹校验是既有强约束：探索阶段唯一流程级阻塞门为流程最终确认门；纸迹三项校验并入该门呈现（`spec-explore.ts:537-548`）。

### Constraints

- 技能主文件预算：全量 ≤500 行且 ≤24,000 字符；`spec_explore` ≤250 行；字符冻结基线（`test/skill-size-budget.test.ts`）→ 新增规则正文应优先下沉 `references/` 或集中到共享模块，仅主文件保留指针。
- 门白名单 5 类不可扩张；探索阶段至多 1 个流程级阻塞门；grill ≤2 批量确认轮次（`test/template-consistency.test.ts:168-190`）。
- 单一源：影响面镜头走 `src/core/templates/divergence.ts`；提示词门走 `prompt-gate.ts`；流程图走 `flowchart-gate.ts`；验证清单走 `verify-checklist.ts`；审查维度走 `review-dimensions.ts`。
- `spec-update` 为六步内联、零委派；`debug` 为独立排查流程；如新增 grill 能力需遵循既有单源与体量约束。
- 改模板后必须 `pnpm build && pnpm generate:skills`，否则 `test/skills-parity.test.ts` 失败。

### Trade-offs

- 选项 A（仅增强 `spec-explore` 的 grill 协议）：影响面小、单一源清晰；但 `debug` / `spec-update` 仍停留在「纸迹纪律 / 三方偏差」，无法统一捕获实现细节。
- 选项 B（抽取共享「实现细节探索维度」模块 + 5 技能各自按需接入）：统一语义、可核验；但需要定义清晰的维度模型与落点（探索文件 / 诊断记录 / 偏差结论 / 提案承接），并处理各技能体量预算与门预算。
- 选项 C（重新引入独立制品 / 独立确认门）：会与门预算、渐进披露与既有单源规范冲突（硬约束），倾向否决。

### Pattern Usage

- 共享渲染器 + `references/*.md` 按需读取（`divergence.ts` / `branch-isolation.ts`）
- 确定性可核验落盘：探索文件 `## Decisions` / `## 硬约束` / `## 功能流程图`；回执字段 `paperTrailStatus` / `flowBaselineConfirmed`
- 以「镜头」方式嵌入既有步骤（非独立制品、非独立停点）是既有的影响面推理范式

### Historical Context

- `improve-grill-with-docs-paper-trail`（2026-11-08）已解决「访谈照跑、纸迹静默缺失」并加入硬约束；本次用户诉求指向「纸迹之上的探索深度不足：业务 / 逻辑维度 + 功能实现细节」。
- `skill-divergence-integrate`（2026-12-10）撤销独立需求发散制品，验证了「镜头而非独立制品」的演进方向。
- `simplify-spec-update`（2026-12-09）把 update 收敛为六步内联，本次若接入 grill 能力应保持其内联与零委派边界。

### Implicit Assumptions

- `[假设]` 用户所说「多功能实现细节」主要指「多项 / 多维度功能实现细节」，而非区别于单功能的多功能产品形态（待 grill 确认）。
- `[假设]` 「业务和逻辑维度增强」指在现有 L1-L5 决策级追问之外，补充业务面与逻辑面的结构化探索镜头（与现有 1.3.4 六维覆盖互补而非重复）。
- `[假设]` 不新增独立确认门、不新增制品文件形态，沿用既有容器落盘（`## Decisions` / `## 边界场景` / `## Pending` / `## 硬约束` 等）；若需要新容器由 grill 确认。

## Questions

### 批量 1（L1-L3）— 已确认（2026-12-29）

- **L1 意图**：以 `spec-explore` 的 grill-with-docs 协议为单一真源，强化「业务 + 逻辑」探索维度与「功能实现细节」捕获；`workflow` / `auto-workflow` 通过 Phase 1 委派继承，`debug` 在 §2.3 排查纪律接入，`spec-update` 在偏差定位步骤接入；落盘沿用现有探索容器，不新增阻塞门、不新增制品文件形态。「多功能实现细节」按「按功能点 / 操作节点逐项捕获」理解（用户确认）。
- **L2 方案**：新增可复用三层镜头（业务维度 / 逻辑维度 / 功能实现细节），共享模块 + `references/` 下沉，主文件只留指针；嵌入 grill 批量 1/2 原有追问角度，不新增第三个确认轮次；功能流程图节点清单承接证据（用户确认）。
- **L3 异常**：维度不适用显式记「无」不虚构；用户提前结束记 `user-shortened` 并列未覆盖维度；信息不足标 `[待确认]` / `[推断]` 入 `## Pending`，不阻断流程最终确认门；不突破主文件尺寸预算（细则下沉 references）；不改门白名单与门预算；探索产物新增最小落盘段 `## 功能实现细节` 并允许不可改写片段进 `## 硬约束`（用户确认）。

### 批量 2（L4-L5）— 已确认（2026-12-29）

- **L4 一致性**：D1 / D2 / D3 无硬冲突，代码库事实支撑（5 技能均具备 references 承载；共享模块可落 `src/core/templates/`；门白名单与阶段编号不变），自动直通。
- **L5 边界**：8 条边界场景全部确认（纯文档/配置、新建功能、用户提前结束、信息不足、体量预算、门预算与回归锁、debug/update 接入边界、下游承接）；用户明确确认**在 `spec-propose` 正文中增加最小指针**，使捕获的 `## 功能实现细节` 被下游 specs/design/tasks 生成时只读消费。
- **补充确认**：`spec-propose` 指针仅作只读消费与证据来源，不改变其主流程与门；不动 `iagent_spec_apply` / `spec-archive` 等其它技能。

## 术语表 (NEW)

| 术语 | 定义 | 避免使用 |
|------|------|---------|
| 业务维度（business dimension） | 探索分析中围绕业务目标与规则约束、角色与权限、状态机与流转、主流程与分支流程、业务数据与计算规则的追问与检查维度 | 业务面（口语）、业务流程（仅指流程图） |
| 逻辑维度（logic dimension） | 围绕处理流程与调用链、数据结构与契约（入参出参）、分支条件、异常与错误路径、并发/幂等/事务/时序、性能与容量边界的追问与检查维度 | 实现逻辑（狭义）、代码逻辑（口语） |
| 功能实现细节（functional implementation detail） | 按功能点 / 操作节点逐项捕获的触发入口、输入输出、前置校验、核心处理步骤、数据读写、状态变更、失败处理/错误码、边界与并发、依赖与调用方、可观测性、测试要点等实现级要素清单 | 技术细节（过泛）、多功能实现细节（歧义表述） |
| 实现细节探索镜头（implementation-detail exploration lens） | 以镜头形态嵌入 grill 批量 1/2 与功能流程图节点的三段式探索清单（业务维度 / 逻辑维度 / 功能实现细节），非独立制品、非独立停点 | 实现细节制品、实现细节门 |

## 架构决策 (NEW)

无 ADR

> ADR 三条件复核：① 难以逆转 —— 否（模板正文与规格可随版本修订）；② 脱离上下文会令人意外 —— 否（沿用既有镜头 + 单源 + references 范式）；③ 真实权衡的结果 —— 是（但三条件未同时满足）→ 不创建 ADR。

## 边界场景 (NEW)

- [x] **纯文档 / 纯配置 / 概念探讨**：业务维度 / 逻辑维度 / 功能实现细节均不适用 → 显式记「无」，不虚构；功能流程图记「本次无功能流程」直通。
- [x] **新建功能无既有代码**：功能实现细节按 `[新建]` / `[推断]` 标注预期产物，不编造 `文件:行`；暂不可定项入 `## Pending`。
- [x] **用户提前结束或拒绝确认**：记 `user-shortened` / 未确认状态，显式列出未覆盖维度，不判失败、不死锁；不新增第三个确认轮次。
- [x] **实现细节信息不足**：标 `[待确认]` / `[推断]` 入 `## Pending`，不阻断流程最终确认门，回执与交接包中保持可见。
- [x] **体量预算临界**：5 个技能主文件尽量零增长或仅最小指针，细则下沉 `references/`；若必须增长，在 `tasks.md` 登记并在 `test/skill-size-budget.test.ts` 冻结基线注明规格依据。
- [x] **门预算与既有回归锁**：不新增阻塞门、不改 `GATE_WHITELIST`、不新增第三个 grill 确认轮次；保留既有断言原文（`收敛深度不限`、`批量轮数受 ≤2 批规则约束（澄清门不计入流程级门预算）`、`MUST NOT 为此新增第三个用户确认轮次` 等）。
- [x] **debug / spec-update 接入边界**：debug 缺陷链路仍只覆盖异常 + 根因节点、不展开完整业务流程；`spec-update` 保持六步内联零委派，镜头作为第 3 步偏差定位的补充检查，结果落回写清单 / `revision.md`，不新建制品。
- [x] **下游承接**：`## 功能实现细节` 为 exploration.md 附加段，`spec-propose` 迁移时原样保留，并在正文增加最小只读指针（生成 specs/design/tasks 时以该段为证据源），不改变 propose 主流程与门。
- [x] **存量探索文件兼容**：无 `## 功能实现细节` 段时记 WARN 并按「无」处理，不阻塞、不迁移旧文件。
- [x] **非功能影响**：新增清单按需读取（references 下沉），不新增 CodeGraph 查询；token 成本受 references 按需加载约束；功能流程图节点 > 50 时按子流程分节。

## Decision Process (NEW)

### Decision: grill-with-docs 探索分析能力增强定位（L1-L3）

**Options Considered**:
- Option A: 仅增强 `spec-explore` 的 grill 协议（影响面最小，但 debug / update 不一致）
- Option B: 抽取共享「业务 / 逻辑 / 功能实现细节」探索镜头，五技能按需接入（统一语义、可核验）
- Option C: 新增独立制品 / 独立确认门（与门预算与单源规范冲突）

**Chosen**: Option B
**Rationale**: 统一语义与可核验落盘，且保持既有门预算、单一源与渐进披露约束。

## Decisions

- **D1**: 总体定位 = `spec-explore` 的 grill-with-docs 协议为单一真源 + 共享探索镜头；`workflow` / `auto-workflow` 经 Phase 1 委派继承，`debug` 在 §2.3 排查纪律接入，`spec-update` 在偏差定位步骤接入；「多功能实现细节」按「按功能点 / 操作节点逐项捕获」理解；不新增阻塞门、不新增制品文件形态。
- **D2**: 三层镜头 = 业务维度（业务目标与规则约束 / 角色与权限 / 状态机与流转 / 主流程与分支流程 / 业务数据与计算规则）+ 逻辑维度（处理流程与调用链 / 数据结构与契约 / 分支条件 / 异常与错误路径 / 并发与幂等、事务与时序 / 性能与容量边界）+ 功能实现细节（触发入口、输入输出、前置校验、核心处理步骤、数据读写、状态变更、失败处理/错误码、边界与并发、依赖与调用方、可观测性、测试要点）；以共享模块 + `references/` 下沉承载，主文件只留指针；嵌入 grill 批量 1/2 原有追问角度，不新增第三个确认轮次；功能流程图节点清单承接证据。
- **D3**: 异常与预算口径 = 维度不适用显式记「无」不虚构；用户提前结束记 `user-shortened` 并列未覆盖维度；信息不足标 `[待确认]` / `[推断]` 入 `## Pending` 且不阻断流程最终确认门；不突破主文件 ≤500 行 / ≤24,000 字符预算（`spec_explore` ≤250 行），细则下沉 `references/`；不改门白名单与门预算；探索产物新增最小落盘段 `## 功能实现细节`，不可改写片段可进 `## 硬约束`。
- **D4**: 边界与降级（批量 2 确认）= 纯文档/配置记「无」不虚构；新建功能标 `[新建]`/`[推断]` 不编造 `文件:行`；用户提前结束记 `user-shortened` 并列出未覆盖维度；信息不足入 `## Pending`；主文件零增长或仅最小指针，必要时在 tasks 登记并同步冻结基线；不新增阻塞门 / 不改 `GATE_WHITELIST` / 不新增第三轮确认；debug 缺陷链路仍只覆盖异常+根因节点，spec-update 保持六步内联零委派；存量探索文件无该段时 WARN 并按「无」处理。
- **D5**: 下游承接 = `exploration.md` 新增 `## 功能实现细节` 附加段由 `spec-propose` 原样迁移，并在 `spec-propose` 正文增加最小只读指针（生成 specs/design/tasks 时以该段为证据源）；不改变 propose 主流程与门，不动 `spec-apply` / `spec-archive` 等其它技能。

## 硬约束 (NEW)

<!-- 每行一条不可改写片段（顺序保证 / 否定式需求 / 数值型默认值），带 source: D<n>；确无时写固定字面量：无硬约束 -->
- 不新增阻塞确认门，不改门白名单（探索阶段唯一流程级阻塞门仍为流程最终确认门） — source: D1
- grill 仍至多 2 个批量确认轮次，不新增第三个用户确认轮次 — source: D2
- 主文件预算：≤500 行且 ≤24,000 字符，`spec_explore` ≤250 行；细则下沉 `references/` — source: D3
- 信息不足标 `[待确认]` / `[推断]` 入 `## Pending`，不阻断流程最终确认门 — source: D3
- 既有回归锁断言不删除、不改写语义（`收敛深度不限` / `批量轮数受 ≤2 批规则约束（澄清门不计入流程级门预算）` / `MUST NOT 为此新增第三个用户确认轮次`） — source: D4
- `debug` 缺陷链路只覆盖异常 + 根因节点，不展开完整业务流程 — source: D4
- `spec-update` 保持六步内联、零委派；不新建制品文件 — source: D4
- `spec-propose` 仅作最小只读指针消费，不改变主流程与门 — source: D5

## Scope Changes (NEW)

| 变更时间 | 变更类型 | 变更描述 | 原因 |
|---------|---------|---------|------|

## Pending (enhanced)

### For Phase 2 Impact Analysis

- `GRILL_PLAYBOOK_FULL` (`src/core/templates/workflows/spec-explore.ts:718`) - Priority: HIGH
- `GRILL_DISCIPLINE_FULL` (`src/core/templates/workflows/debug.ts:159`) - Priority: HIGH
- `getSpecUpdateSkillTemplate` (`src/core/templates/workflows/spec-update.ts:63`) - Priority: HIGH
- `getWorkflowSkillTemplate` / `getAutoWorkflowSkillTemplate` (`src/core/templates/workflows/workflow.ts:146` / `auto-workflow.ts:17`) - Priority: MEDIUM
- `DIVERGENCE_ANALYSIS_FULL` (`src/core/templates/divergence.ts:75`) - Priority: MEDIUM
- `test/grill-paper-trail.test.ts` / `test/template-consistency.test.ts` / `test/skill-size-budget.test.ts` - Priority: MEDIUM

### Security Concerns

- 无（本次仅模板正文 / 规格 / 测试变更，无外部输入面与运行时行为变更）

### Business Validation

- 已全部在 grill 批量 1-2 消解（业务/逻辑维度定义、功能实现细节维度清单、debug/spec-update 接入方式、下游 propose 指针）。

### Unresolved Decisions

- 无未决事项（D1-D5 均已确认，见 `## Decisions`）。

### 设计阶段审查结论（R1-R9，无阻断项）

- 项目类型 `cli-tool`：适用维度 R1 / R5 / R6 / R7 / R8 / R9；`not-applicable` R2（无页面）/ R3（无服务端入口）/ R4（无数据库），不计入分母、不判缺陷。
- **R1 正确性**：D1-D5 与节点路径一致；异常出口（修改/拒绝/授权/硬冲突）均有定义；无 P0。证据：本文件 `## Decisions` D1-D5。
- **R5 数据安全**：不新增存储敏感字段或日志输出；探索产物仍只写术语/决策/细节清单；无 P0。证据：`src/core/templates/workflows/spec-explore.ts:499-568`（仅文本制品）。
- **R6 通用安全**：模板正文新增规则保持宿主中立、不含可执行命令注入面；保留「探索不写代码」护栏；无 P0。
- **R7 性能**：细则下沉 references 按需读取，不新增 CodeGraph 查询；功能实现细节清单受功能点数约束（>50 节点按子流程分节）；无 P0。证据：`AGENTS.md` 主文件预算约定、D3/D4。
- **R8 可维护性与规范**：共享镜头单一源 + references 指针，避免多模板手写副本；测试同步口径见 `test/grill-paper-trail.test.ts` / `test/template-consistency.test.ts` / `test/skill-size-budget.test.ts`；无 P0。
- **R9 兼容性**：存量 exploration.md 无新段时 WARN 按「无」处理；既有门白名单、阶段编号、回归锁断言不变；无 CLI 契约变更；无 P0。
- 设计阶段阻断阈值 P0：**0 项 P0**，无阻断项。

## 功能流程图

```mermaid
flowchart TD
    N1[入口识别：explore / workflow / auto-workflow / debug / spec-update] --> N2[前序检查点：基线 / 提示词门 / CONTEXT.md / CodeGraph 扫描]
    N2 --> N3[构建决策树与功能点清单]
    N3 --> N4[批量 1：L1-L3 + 业务/逻辑维度镜头]
    N4 --> N5[功能实现细节逐功能点捕获]
    N5 --> N6{批量 1 用户确认}
    N6 -- 修改 --> N4
    N6 -- 确认 --> N7[写入术语 / Decisions / 硬约束 / 边界场景]
    N7 --> N8[批量 2：L4 一致性 + L5 边界 + 影响面五维镜头]
    N8 -- 硬冲突 --> N8a[暂停呈现冲突并裁决]
    N8a --> N8
    N8 -- 无冲突/通过 --> N9[实现细节完整性核对 + 纸迹三项校验]
    N9 --> N10[产出功能流程图 + 设计阶段审查镜头]
    N10 -- 修改 --> N4
    N10 -- 确认/拒绝/授权 --> N11[流程最终确认门]
    N11 --> N12[探索回执]
    N12 --> N13[下游承接：spec-propose 最小指针读取功能实现细节段]
    N1 -. debug 分支 .-> N14[debug 2.3 grill 纪律复用镜头 → 2.4 诊断包 → Phase 4 修复]
    N1 -. spec-update 分支 .-> N15[spec-update Step 3 偏差定位复用镜头 → Step 4 回写清单门 → 内联修复 + revision.md]
```

| 节点 | 操作 | 触发条件 | 证据位置 | 异常路径 |
| :--- | :--- | :--- | :--- | :--- |
| N1 | 入口识别（五技能之一） | 用户调用 explore / workflow / auto-workflow / debug / spec-update | `src/core/templates/workflows/spec-explore.ts:1309`、`workflow.ts:172`、`auto-workflow.ts:42`、`debug.ts:390`、`spec-update.ts:84`；共享镜头 `[新建]` `src/core/templates/grill-impl-detail.ts` | 参数缺失 → 交互收集后进入 N2；explore 无输入 → 跳过提示词门继续 N2 |
| N2 | 前序检查点：探索文件/诊断记录、规则基线、技能基线、提示词门、CONTEXT.md、CodeGraph 扫描 | N1 完成 | `src/core/templates/workflows/spec-explore.ts:42`（强制检查点体系）；debug 对应 `debug.ts:190-212` | 规则/技能源缺失 → 记「不存在 / 无规则源」不阻断；CodeGraph 不可用 → Glob/Grep + WARN |
| N3 | 构建决策树与功能点清单 | N2 完成 | `src/core/templates/workflows/spec-explore.ts:718`（1.3.1 决策树） | 无法划分功能点 → 按决策主题建树并标 `[待确认]` |
| N4 | 批量 1：L1-L3（意图 / 方案 / 异常）+ 业务维度 / 逻辑维度镜头追问 | N3 完成 | `src/core/templates/workflows/spec-explore.ts:718`（1.3.2/1.3.4）；`[新建]` `src/core/templates/grill-impl-detail.ts` | 维度不适用 → 显式记「无」；用户提前结束 → 记 `user-shortened` → N9 |
| N5 | 功能实现细节逐功能点捕获（11 要素）并写入 `## 功能实现细节` 段 | N4 形成候选功能点 | `[新建]` `src/core/templates/grill-impl-detail.ts`；探索产物 `[新建]` 段 `## 功能实现细节` | 无既有代码 → 标 `[新建]`/`[推断]` 不编造 `文件:行`；信息不足 → `[待确认]` 入 `## Pending` |
| N6 | 批量 1 用户确认门 | N5 完成 | `src/core/templates/workflows/spec-explore.ts:778-785`；`test/grill-paper-trail.test.ts:50` | 修改 → 回 N4；确认 → N7；不新增第三个确认轮次 |
| N7 | 写入术语（立即）、Decisions、硬约束、边界场景 | N6 确认 | `src/core/templates/workflows/spec-explore.ts:746-764`（术语精确化）；`## 硬约束` 规则 `spec-explore.ts:544` | CONTEXT.md 同名术语冲突 → 先指出并显式裁决，不静默追加 |
| N8 | 批量 2：L4 一致性 + L5 边界 + 影响面五维镜头 | N7 完成 | `src/core/templates/workflows/spec-explore.ts:718`（L4-L5）；`src/core/templates/divergence.ts:70` | 硬冲突 → 暂停用户裁决（N8a）；无冲突自动直通；用户「够了」→ 记 `user-shortened` |
| N9 | 实现细节完整性核对 + 纸迹三项校验 | N8 通过 / 提前结束 | `src/core/templates/workflows/spec-explore.ts:537-548`（纸迹校验）；`[新建]` 实现细节核对在共享镜头 | 缺项 → 并入 N10 门呈现（补写 / 显式声明无），不新增阻塞门 |
| N10 | 产出功能流程图 + 设计阶段审查镜头 | N9 完成 | `src/core/templates/workflows/spec-explore.ts:531`（1.5.5）；`src/core/templates/review-dimensions.ts:581` | 发现遗漏节点 → 回 N4 更新并重新确认，不在 tasks 静默补节点 |
| N11 | 流程最终确认门（唯一流程级阻塞门） | N10 完成 | `src/core/templates/workflows/spec-explore.ts:554` | 拒绝 → 记未确认状态 + 提案降级；显式授权 → 推断节点标 `[推断]`；不得死锁 |
| N12 | 探索回执（含 `flowBaselineConfirmed` / `paperTrailStatus`） | N11 出口 | `src/core/templates/workflows/spec-explore.ts:657-659`（1.8 回执） | 回执缺字段 → 父级不推进 |
| N13 | 下游承接：`spec-propose` 最小只读指针读取 `## 功能实现细节` 生成 specs/design/tasks | N12 `status=ok` | `src/core/templates/workflows/spec-propose.ts:52`（迁移）；`spec-propose.ts:224`（来源锚点）；`[新建]` 最小指针 | 无该段 / 存量文件 → 记 WARN 并按「无」处理，降级仅凭 exploration.md，不阻断 |
| N14 | debug 分支：2.3 grill 纪律复用镜头 → 2.4 诊断包 → Phase 4 修复 | 入口为 debug | `src/core/templates/workflows/debug.ts:390`（§2.3）、`debug.ts:398`（2.4 诊断包）、`debug.ts:159`（GRILL_DISCIPLINE_FULL） | 无根因证据 → 只报告候选、不修复；缺陷链路仅覆盖异常 + 根因节点 |
| N15 | spec-update 分支：Step 3 偏差定位复用镜头 → Step 4 回写清单门 → 内联修复 + `revision.md` | 入口为 spec-update | `src/core/templates/workflows/spec-update.ts:84`（Step 3）、`:86`（回写清单门）、`:90`（revision.md） | 偏差无结论 → 三出口暂停（补证据 / 改用 debug / 返回）；保持六步内联零委派 |

> **流程最终确认门：已确认（2026-12-29）** — `flowBaselineConfirmed=true`。
> 确认后的流程图 = **流程基准**（独立于提案自身的交叉验证锚点）；未经用户确认的流程图 MUST NOT 作为提案的生成锚点。
> 提案 / 验证阶段发现遗漏节点 MUST 回到 1.5.5 更新并重新确认，MUST NOT 在 tasks.md 中静默补节点。

## 收尾检查（1.6.5 / 1.6.6）

- **1.6.5 CONTEXT.md 检查点**：已校验 — 探索 `## 术语表` 4 个术语（业务维度 / 逻辑维度 / 功能实现细节 / 实现细节探索镜头）均已写入 `openspec/CONTEXT.md`（2026-12-29 增补段），无同名冲突。
- **1.6.6 聚合一致性门**：扫描 D1-D5 全部 5 个决策，逐对检查技术选型 / 依赖方向 / 约束互斥三类硬冲突 — **0 个硬冲突**，默认直通。
- **纸迹校验**：`paperTrailStatus=complete`（Decisions 非空 / 术语表非空 / 架构决策显式「无 ADR」/ 硬约束非空）。
