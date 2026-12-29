# 探索：优化 explore 探索分析能力

## Background

用户请求（原始）：

> 优化 explore 探索分析能力

## 项目规则基线

| 源 | 相关性 | 存在 | 读取 | 关键约束摘要 |
| :--- | :--- | :--- | :--- | :--- |
| `.iagent/config.yaml` | always | 是 | 已读 | TypeScript 5.9 + Node ≥20.19（ESM）+ Commander.js 14 + Vitest 3；分层：模板层 → 生成层 → 命令层；单一真源约定；改技能模板后须 `pnpm build && pnpm generate:skills` |
| `AGENTS.md` | always | 是 | 已读 | 守则 1/2：改模板后 build + generate:skills，白名单走共享常量；守则 7-10：验证清单 / 锚点 / 规则三层 / spec 模板单一源；守则 10.6 影响面推理镜头；门白名单 5 类不可扩张；主文件 ≤500 行且 ≤24,000 字符（`spec_explore` ≤250 行） |
| `.iagent/rules/spec.md` | phase | 是 | 已读 | Markdown-first 变更制品；`iagent spec validate` 校验循环；handoff 包只读复用；就绪门 `--ready` 五判定；终检顺序固定 partial → ready → strict → handoff 包 |
| `.iagent/rules/coding-rules.md` | on-demand | 是 | 已读 | 零猜测标 `[待确认]`；设计先行；技能模板正文单一源、指令版 `deriveCommandContent` 派生；引用写 `/iagent:<id>`；白名单走共享常量；模板改动后须 build + generate:skills |
| `.iagent/rules/testing-rules.md` | on-demand | 是 | 已读 | Vitest 3.2.6；测试 `test/**/*.test.ts`；主目录沙箱；改模板后须 build + generate:skills；防漂移断言不得放宽 |
| `CLAUDE.md` | always | 否 | 未读 | 不存在（合法终态） |

## 项目技能基线

| 源 | 维度 | 存在 | 读取 | 完整性 | 关键约束摘要 |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `.iagent/skills/domain.md` | domain | 是 | 已读 | ok | 同一概念只允许一个真源；纯判定写成无 I/O 纯函数并注入依赖；状态集合以类型字面量联合定义 |
| `.iagent/skills/architecture.md` | architecture | 是 | 已读 | ok | 命令层薄、内核层厚；跨域共享协议正文放 `src/core/templates/`；模板层只依赖 config / skill-id；注册表与 parity 测试守护 |
| `.iagent/skills/data-contracts.md` | data-contracts | 是 | 已读 | ok | 文本制品契约；`--json` 字段增量；`.openspec-tmp/` 不进提交面；禁止手改主规格 |
| `.iagent/skills/integration.md` | integration | 是 | 已读 | ok | 外部进程统一 `child-process.ts`；CodeGraph 能力探测三通道；失败降级 WARN 不阻断主流程 |
| `.iagent/skills/testing.md` | testing | 是 | 已读 | ok | 改技能模板后须 `pnpm build && pnpm generate:skills`；防漂移测试不得放宽断言；纯函数内核优先单测 |
| `.iagent/skills/build-release.md` | build-release | 是 | 已读 | ok | 改模板后 build + generate:skills；`skills/` 快照勿手编；版本号与变更日志随功能提交；主 SKILL 尺寸预算 |

> `iagent skills --json --phase design` 返回 6 个技能，`validation.status` 全部 `ok`；`coverage` 字段未返回（输出无 coverage 键），记 WARN，不阻断。

## 提示词基线 (Prompt Baseline)

**原始提示词**: 优化 explore 探索分析能力

**确认后的提示词基线**: 优化 `iagent_spec_explore` 技能的探索分析能力（涉及 `src/core/templates/workflows/spec-explore.ts` 及其 `references/*.md`），重点改进以下方面（用户已确认按优化后提示词继续，未单独补充范围 / 验收）：
1. grill-with-docs 追问与业务 / 逻辑 / 实现细节探索的深度和质量
2. 项目规则基线、项目技能基线、CodeGraph 扫描与实现深潜分析的有效性与调用成本
3. 功能流程图、纸迹校验与流程最终确认门的准确性及用户负担
4. `exploration.md` 探索产物的结构完整性、可解析性与下游提案承接
5. 既有能力不退化（提示词门、门白名单 5 类、grill ≤2 批、主文件 ≤250 行 / ≤24,000 字符、既有回归锁）

> `[假设]` 范围以 `spec-explore` 模板与 references 为主，必要的最小同步改动可涉及依赖其探索产物的下游；不改门白名单、不新增阻塞门 / grill 确认轮次；以新增覆盖测试 + 全量 `pnpm test` + `pnpm build && pnpm generate:skills` 为验收基线。
> 下游（提案 / 设计 / 规格 / 任务）以提示词基线为唯一语义来源；基线若变更 MUST 回到 1.1.2 重新确认。

## Codebase Findings

### Capability Exploration Memory (injected)

- `openspec/specs/spec-workflow-skills/explorations.md`：spec-explore 为 spec 类探索技能；模板单一源（skill 版唯一源，command 版由 `deriveCommandContent()` 派生）；提示词校验门与功能流程图条件触发；历史记忆检索走 `openspec/specs/<capability>/explorations.md`。
- `openspec/specs/workflow-suite-skills/explorations.md`：grill-with-docs 唯一实现源 `GRILL_PLAYBOOK_FULL`（`spec-explore.ts:729`）；纸迹三项校验与 `paperTrailStatus` 并入流程最终确认门；grill 批量确认 ≤2 批 + 最低深度 L3；`improve-explore-impl-detail` 新增共享镜头 `grill-impl-detail.ts` 与 `## 功能实现细节` 段；模板改动后 build + generate:skills；回归锁 `test/grill-paper-trail.test.ts` / `template-consistency.test.ts` / `skill-size-budget.test.ts`。
- `openspec/specs/divergence-analysis/explorations.md`：影响面推理为五维镜头（结论落三个既有容器），非独立制品。
- `openspec/specs/spec-workflow-skills/explorations.md`（追加）：`improve-explore-impl-detail`（2026-12-29）三层镜头与功能实现细节段已落地，`spec-propose` 最小只读消费；`explore` 主文件 164 行 / 8482 字符，`spec_explore` 预算 ≤250 行。

### Discovered Files

- `src/core/templates/workflows/spec-explore.ts`: 探索主模板（`EXPLORATION_PROTOCOL_FULL` line 44、`GRILL_PLAYBOOK_FULL` line 729、`DEEP_ANALYSIS_FULL` line 822、`getSpecExploreSkillTemplate` line 1324）
- `src/core/templates/grill-impl-detail.ts`: 共享实现细节探索镜头（三层维度 / 渲染函数 / 完整协议）
- `src/core/templates/divergence.ts`: 影响面五维镜头
- `src/core/templates/prompt-gate.ts` / `flowchart-gate.ts` / `review-dimensions.ts`: 门控与审查维度共享源
- `src/core/templates/codegraph-protocol.ts`: CodeGraph 探测 / 锁阶梯 / busy 阶梯 / 状态归还协议
- `skills/iagent-spec-explore/references/`: `exploration-protocol.md`（703 行 / 26886 字符）、`exploration-guidance.md`（285 行 / 6898 字符）、`grill-playbook.md`（153 行 / 5292 字符）、`deep-analysis.md`（213 行 / 6567 字符）、`review-dimensions.md`（405 行 / 11452 字符）等 10 个 references
- `test/grill-paper-trail.test.ts` / `test/template-consistency.test.ts` / `test/skill-size-budget.test.ts` / `test/stage-continuation.test.ts`: 探索口径与预算回归锁

### Identified Symbols

- `getSpecExploreSkillTemplate` (`src/core/templates/workflows/spec-explore.ts:1324`): 探索技能模板装配入口
- `EXPLORATION_PROTOCOL_FULL` (`src/core/templates/workflows/spec-explore.ts:44`): 1.1-1.8 强制检查点体系全文（703 行 reference）
- `GRILL_PLAYBOOK_FULL` (`src/core/templates/workflows/spec-explore.ts:729`): grill 追问 / 领域建模 / 1.3.4 六维 / 1.3.4.5 实现细节镜头
- `DEEP_ANALYSIS_FULL` (`src/core/templates/workflows/spec-explore.ts:822`): 1.4 关键词检测 + 1.4.5 实现深潜（英文关键词表 `spec-explore.ts:856`）
- `renderImplDetailSectionTemplate` / `IMPL_DETAIL_LENS_FULL` (`src/core/templates/grill-impl-detail.ts`): 最新共享镜头
- `renderDivergenceSection` (`src/core/templates/divergence.ts:70`)
- `analyzeKeyword` 类规则（1.2.2 中文包含「优化 / 修改 / 重构」`exploration-protocol.md:459`，1.4 表仅英文 `spec-explore.ts:856`）

### Pattern Matches

- 协议单一源 + references 下沉（`exploration-protocol` 703 行；`grill-playbook` / `deep-analysis` 按需加载）
- 条件触发 vs 强制检查点：提示词门 / 功能流程图门只有输入/流程浮现才触发；delegated 模式强制检查点全执行
- 回归锁：`test/grill-paper-trail.test.ts`、`test/template-consistency.test.ts`、`test/skill-size-budget.test.ts`

## Analysis

### Deep Analysis Trigger

- Triggered: Yes
- Reason: 输入含「优化」修改意图（1.2.2 中文关键词命中），且基础扫描命中 `spec-explore` 模板与 references
- Scope: `src/core/templates/workflows/spec-explore.ts` 及其 references 装配、`src/core/templates/grill-impl-detail.ts`、`divergence.ts`、`codegraph-protocol.ts`、相关规格与测试

### Security Findings

- Semgrep MCP 未暴露 → 跳过（不阻塞；本次为模板正文与规格优化，无外部输入面）

### Architecture Flow

```text
入口编排（workflow / auto-workflow）→ Phase 1 委派 spec_explore (mode=delegated)
  ├─ 1.1 建探索文件 → 1.1.1 规则基线 → 1.1.1.5 技能基线 → 1.1.2 提示词门
  ├─ 1.1.5 CONTEXT.md → 1.2 结构化格式 + 1.2.0.5 能力记忆 + 1.2.1 CodeGraph 基础扫描
  ├─ 1.2.2 新增 vs 修改判定 → 1.2.3 深度分析
  ├─ 1.3 Grill-With-Docs（grill-playbook.md：决策树 / 领域建模 / L1-L5 两批 / 1.3.4.5 共享镜头）
  ├─ 1.4 关键词检测 + 1.4.5 实现深潜（deep-analysis.md）
  ├─ 1.5 更新探索文件 → 1.5.5 功能流程图 + 纸迹校验 + 流程最终确认门
  └─ 1.6 完成检测 → 1.6.5 CONTEXT.md → 1.6.6 聚合一致性门 → 1.8 回执
```

### Business Flow

```text
用户主题 → 建探索文件（openspec/explorations/<kw>-explore-<seq>.md）
→ 规则 / 技能基线（三层读取）
→ 提示词校验门（清晰直通 / 不明确优化并确认）
→ CONTEXT.md 既有术语注入
→ CodeGraph 基础扫描 + 修改判定 + 深度分析
→ grill 批量 1（L1-L3 + 三层实现细节镜头）→ 批量 2（L4 一致性 / L5 边界 + 影响面五维）
→ 写入 Decisions / 术语表 / ADR / 边界场景 / 硬约束 / `## 功能实现细节`
→ 功能流程图 + 纸迹三项校验 + 设计阶段审查镜头 → 流程最终确认门
→ 探索回执（flowBaselineConfirmed / paperTrailStatus）→ propose 迁移 exploration.md
```

## Implementation Deep-Dive

### Design Rationale

- explore 用「主文件门控 + references 按需读取」承载不同入口形态：interactive 保持立场式无固定步骤；delegated 走完整强制检查点体系（`spec-explore.ts:1414`、`exploration-protocol.md` 703 行）。
- 最近变更 `improve-explore-impl-detail` 把多层次探索镜头抽取为 `src/core/templates/grill-impl-detail.ts` 单一源，避免多模板副本；本次优化应继续遵循单一源与 references 下沉。

### Constraints

- 主 SKILL 预算：≤500 行且 ≤24,000 字符；`spec_explore` ≤250 行（当前 164 行 / 8482 字符）；`test/skill-size-budget.test.ts` 冻结字符基线。
- 门预算：探索阶段仅 1 个流程级阻塞门（flow-final-confirmation）；提示词门仅在输入不明确时触发；grill ≤2 批量确认轮次；聚合一致性门默认直通。
- 既有回归锁不得放宽：`test/grill-paper-trail.test.ts`、`test/template-consistency.test.ts`、`test/skill-size-budget.test.ts`；改模板后必须 `pnpm build && pnpm generate:skills`。
- CodeGraph 探测三通道 + 锁阶梯 + busy 阶梯 + 任务后状态归还协议（`codegraph-protocol.ts`）。

### Trade-offs

- 当前 delegated 探索协议极其完整（`exploration-protocol.md` 703 行 / 26886 字符），首次读取成本高；但拆分更细可能增加导航成本，需权衡。
- 1.3.3 术语精确化要求「确认后立即写入 CONTEXT.md」且「等待用户确认」，与 ≤2 轮批量确认存在潜在多次停点 / 规则冲突；若改为批量确认需保持「确认后即时写」语义。
- 1.4 关键词规则与 1.2.2 中文关键词表不一致（1.4 纯英文），可能导致中文需求不触发 1.4 类目分析；统一关键词表可提升覆盖，但需保持既有门槛。

### Pattern Usage

- 共享渲染器 + references 按需读取（`grill-impl-detail.ts` / `divergence.ts` / `prompt-gate.ts` / `flowchart-gate.ts`）
- 文档回归锁（`grill-paper-trail.test.ts` / `template-consistency.test.ts` / `skill-size-budget.test.ts`）
- 条件触发 + 降级 WARN（CodeGraph 不可用 / Semgrep 未暴露 / 信息不足入 Pending）

### Historical Context

- `improve-grill-with-docs-paper-trail`（2026-11-08）：纸迹三项校验与硬约束、批量 ≤2 轮口径消解、debug 对齐。
- `improve-explore-impl-detail`（2026-12-29，刚合并）：共享三层镜头 `grill-impl-detail.ts`、`## 功能实现细节` 段、propose 最小只读指针。
- `upgrade-review-multistage-dimensions` / `enhance-review-stack-adaptation`（2026-12-29）：设计阶段审查 R1-R9 与技术栈审查计划接入 1.5.5 同轮呈现。

### Implicit Assumptions

- `[假设]` 本次优化聚焦 `spec-explore` 自身探索分析环节（不扩展到 propose/apply/archive），必要下游最小同步可接受。
- `[假设]` 保持现有门白名单、门预算、主文件预算与回归锁；不新增阻塞门或 grill 第二轮之外的确认轮次。
- `[待确认]` 具体优先优化方向（见 grill 批量 1）。

## Questions

### 批量 1（L1-L3）— 已确认（2026-12-29）

- **L1 意图**：在 `spec-explore` 现有探索分析链路（1.1-1.8）上做定点优化，提升分析准确性 / 覆盖率、交互效率与调用成本；不新增阻塞门、不改门白名单与门预算；保留 L1-L5 ≤2 批与主文件预算。
- **L2 方案**（用户确认全部 5 项）：
  1. 关键词触发统一：抽取共享关键词源（中英文双写），供 1.2.2 与 1.4 共用；中文需求可触发 1.4 类目分析。
  2. 术语精确化并入当前 grill 批量轮次随批确认；确认后仍立即写入 `CONTEXT.md`（不延后落盘、不新增微停顿）。
  3. CodeGraph 查询复用：1.2.1 广查询结果供 1.2.3 / 1.4 复用，仅缺口做增量查询；同一符号不重复查询，跳过/降级留痕。
  4. 探索深度分级：轻量 / 标准 / 深度三档，按输入清晰度 + 是否修改既有代码 + 符号命中 + 影响面范围判定；轻量保留基线 / 纸迹 / 流程门，深度强化 1.2.3 / 1.3.4.5 / 1.4.5；分级结论写入 exploration.md。
  5. 探索产物自检增强：1.5.5 前置在纸迹校验与实现细节完整性核对基础上，补充结构 / 证据锚点自检（Decisions 带 `D<n>`、关键结论带 `文件:行`、术语已同步），并入既有门呈现、不新增门。
- **L3 异常**：纯文档 / 纯配置 / 新功能无既有代码 / 信息不足 / 用户提前结束 / 存量探索文件沿用既有降级口径；关键词与分级规则单一源；主文件零增长或最小指针、明细下沉 references，不突破预算；分级证据不足取保守侧；不得因分级跳过基线读取、纸迹校验或流程最终确认门。

## 术语表 (NEW)

| 术语 | 定义 | 避免使用 |
|------|------|---------|
| 探索深度分级（exploration depth tier） | 根据输入清晰度、是否修改既有代码、既有符号命中与影响面范围，将 delegated 探索分析判为轻量 / 标准 / 深度三档的确定性判定；分级结果写入 exploration.md，证据不足取标准或深度保守侧 | 探索模式（与 interactive/delegated 混淆）、排查深度分级（debug 专用）、快速模式 |
| 关键词触发统一（keyword trigger unification） | 将 1.2.2 新增/修改判定与 1.4 类目/子类目/修饰词检测的中英文关键词收敛到同一共享单一源，避免中文需求漏触发与两处规则漂移 | 关键词表（未说明共享单一源）、关键词匹配 |
| 术语批量确认（batched glossary confirmation） | 将含糊术语的规范建议并入当前 grill 批量轮次随批确认，用户确认后立即写入 CONTEXT.md 与 exploration.md 术语表，不逐术语产生额外停顿 | 术语延后写入、术语批量落盘（写入仍即时） |
| 分析结果复用（analysis result reuse） | 1.2.1 基础扫描的一次 CodeGraph 广查询结果供 1.2.3 深度分析与 1.4 定制分析复用，仅对未覆盖缺口做增量查询并在 exploration.md 留痕 | 缓存、跳过分析 |

### 批量 2（L4-L5）— 已确认（2026-12-29）

- **L4 一致性**：D1-D5 无硬冲突；代码库事实支撑（`spec-explore` 主文件 164 行 / 8482 字符；references 可承载共享规则；现有测试未锁定关键词字面量）；影响面五维已归集，自动直通。
- **L5 边界**：9 条边界场景全部确认（纯文档/配置、新建功能、用户提前结束、信息不足、预算、门预算与回归锁、CodeGraph 降级、存量探索文件、下游承接兼容）。

## 架构决策 (NEW)

无 ADR

> ADR 三条件复核：① 难以逆转 —— 否（模板正文与共享模块可随版本修订）；② 脱离上下文会令人意外 —— 否（沿用既有 references 下沉 + 单一源模式）；③ 真实权衡的结果 —— 是，但三条件未同时满足 → 不创建 ADR。

## 边界场景 (NEW)

- [x] **纯文档 / 纯配置 / 概念探讨**：深度分级取轻量，关键词未命中类目时显式记「无」；仍保留基线、纸迹校验与流程最终确认门，不虚构流程节点。
- [x] **新建功能无既有代码**：不强制深度路径；功能实现细节标 `[新建]` / `[推断]`，不编造 `文件:行`；仅在明确 `Depth.Deep` 或改动既有接口时升级。
- [x] **用户提前结束 / 拒绝确认**：记录 `user-shortened` / 未确认状态；深度分级与复用结论不阻断、不死锁。
- [x] **信息不足 / 分级证据不足**：标 `[待确认]` / `[推断]` 入 `## Pending`；分级证据不足取「标准」或「深度」保守侧，不静默降级为轻量。
- [x] **主文件与字符预算**：关键词 / 分级规则放共享模块并下沉 references；主文件最小指针；若必须增长在 `tasks.md` 登记并同步冻结基线。
- [x] **门预算与既有回归锁**：不新增阻塞门、不改 `GATE_WHITELIST`、不新增 grill 第三轮；保留既有断言原文与英文关键词既有命中行为不退化。
- [x] **CodeGraph 不可用 / busy / 锁冲突**：复用规则不阻塞降级；仍按既有三通道探测与锁阶梯 / busy 阶梯执行，跳过或降级记 `skipped-*` / WARN 留痕，MUST NOT 重复排队。
- [x] **存量探索文件兼容**：无探索深度分级声明时记 WARN 并按「标准」处理；不回溯迁移旧文件；既有 1.2.2 判定结果不被新规则反转。
- [x] **下游承接兼容**：新增内容仅放既有 `## Analysis` 容器 / 参考文献，不改 `exploration.md` 既有段落名与 `spec-propose` 消费契约；新内容缺失时下游 WARN 按「无」处理。
- [x] **非功能影响**：降低重复 CodeGraph 调用与 token 成本；细则按需读取；不新增门与确认轮次。

## Decisions

- **D1**: 关键词触发统一 = 抽取共享关键词单一源（中英文双写，覆盖类目 / 子类目 / 修饰词），1.2.2 与 1.4 共同引用；不新增门、不改变触发强度。
- **D2**: 术语批量确认 = 术语规范建议并入当前 grill 批量轮次随批确认，确认后立即写 `CONTEXT.md` 与 exploration.md 术语表；不增加额外用户停顿，保持 grill ≤2 批量轮次。
- **D3**: 分析结果复用 = 1.2.1 基础扫描广查询结果供 1.2.3 / 1.4 复用，仅缺口增量查询；同一符号不重复查询；跳过/降级与复用范围在 exploration.md 留痕，CodeGraph 不可用仍按既有出口降级。
- **D4**: 探索深度分级 = 轻量 / 标准 / 深度三档判定（清晰度 + 新增/修改 + 符号命中 + 影响面范围）；轻量路径保留基线 / 纸迹 / 流程最终确认门；深度路径强化 1.2.3 / 1.3.4.5 / 1.4.5；分级结论与依据写入 exploration.md；证据不足取标准或深度保守侧。
- **D5**: 探索产物自检增强 = 1.5.5 前置补充结构 / 证据锚点自检（Decisions 带 `D<n>`、关键结论带 `文件:行`、术语已同步），与纸迹校验、实现细节完整性一并并入既有流程最终确认门呈现，不新增阻塞门。

## 硬约束 (NEW)

- 不新增阻塞确认门，不改门白名单（探索阶段唯一流程级阻塞门仍为流程最终确认门） — source: D1
- 关键词规则单一源（中英文共用），不得在模板与 references 各维护一份 — source: D1
- 术语批量确认后立即写入 `CONTEXT.md`（不得延后落盘）；grill 仍至多 2 个批量确认轮次 — source: D2
- 同一符号不得在 1.2.1 / 1.2.3 / 1.4 重复发起 CodeGraph 查询；跳过/降级必须留痕 — source: D3
- 探索深度分级不得跳过基线读取、纸迹校验与流程最终确认门；证据不足取保守侧 — source: D4
- 主文件预算：≤500 行且 ≤24,000 字符，`spec_explore` ≤250 行；细则下沉 `references/` — source: D5
- 既有回归锁断言不删除、不改写语义 — source: D5
- 分级证据不足取标准或深度保守侧；存量探索文件无分级声明时 WARN 按「标准」处理 — source: D4
- CodeGraph 复用不阻塞既有降级出口；同一符号不重复查询，跳过/降级留痕 — source: D3
- 下游承接契约不变：新增内容仅放既有 `## Analysis` 容器，缺失按「无」处理 — source: D5

## Pending (enhanced)

### For Phase 2 Impact Analysis

- `getSpecExploreSkillTemplate` (`src/core/templates/workflows/spec-explore.ts:1324`) - Priority: HIGH
- `GRILL_PLAYBOOK_FULL` / `DEEP_ANALYSIS_FULL` / `EXPLORATION_PROTOCOL_FULL` (`src/core/templates/workflows/spec-explore.ts:729` / `:822` / `:44`) - Priority: HIGH
- `grill-impl-detail.ts` (`src/core/templates/grill-impl-detail.ts`) - Priority: MEDIUM
- `test/grill-paper-trail.test.ts` / `test/template-consistency.test.ts` / `test/skill-size-budget.test.ts` - Priority: MEDIUM

## 功能流程图

```mermaid
flowchart TD
    N1[进入探索：建探索文件 + 规则/技能基线 + 提示词门] --> N2[CONTEXT.md 术语注入与能力记忆注入]
    N2 --> N3[统一关键词检测：新增/修改判定 + 类目/修饰词]
    N3 --> N4{探索深度分级：轻量 / 标准 / 深度}
    N4 -- 轻量 --> N5[复用既有结论，跳过重复深潜]
    N4 -- 标准/深度 --> N6[CodeGraph 基础扫描（一次广查询）]
    N6 -- 不可用/busy/锁 --> N6a[Glob/Grep 降级 + WARN 留痕]
    N6a --> N8[N8]
    N6 --> N7[深度分析：复用 1.2.1 结果 + 缺口增量查询]
    N7 --> N8[grill 批量 1：L1-L3 + 三层镜头 + 术语随批确认]
    N5 --> N8
    N8 --> N9[grill 批量 2：L4 一致性 + L5 边界 + 影响面五维]
    N9 --> N10[1.4 分析复用已有查询结果 + 缺口增量]
    N10 --> N11[写入 Decisions / 术语 / ADR / 边界 / 硬约束 / 功能实现细节 / 深度分级]
    N11 --> N12[1.5.5 前置：产物自检（结构/证据锚点/术语）+ 纸迹校验 + 实现细节完整性]
    N12 --> N13[产出功能流程图 + 设计阶段审查镜头]
    N13 --> N14[流程最终确认门（唯一流程级阻塞门）]
    N14 --> N15[探索回执（flowBaselineConfirmed / paperTrailStatus / depthTier）]
    N8 -- 用户修改 --> N8
    N14 -- 修改 --> N8
    N12 -- 缺项 --> N13
```

| 节点 | 操作 | 触发条件 | 证据位置 | 异常路径 |
| :--- | :--- | :--- | :--- | :--- |
| N1 | 建探索文件 + 规则/技能基线 + 提示词门 | 用户进入探索（delegated 模式） | `src/core/templates/workflows/spec-explore.ts:48`（1.1）、`:101`（1.1.1）、`:153`（1.1.2） | 文件创建失败 → 停止并报告；规则 / 技能源缺失 → 记「不存在 / 无规则源」不阻断；输入不明确 → 提示词门等待确认 |
| N2 | CONTEXT.md 术语注入与能力记忆注入 | N1 完成 | `spec-explore.ts:189`（1.2 结构）、`:364`（1.2.0.5 能力记忆）、`:594`（1.6.5 CONTEXT.md） | CONTEXT.md 不存在 → 记「待探索中创建」；无能力记忆 → 记「全新探索」 |
| N3 | 统一关键词检测：新增/修改判定 + 类目/修饰词 | N2 完成 | `[新建]` `src/core/templates/explore-analysis.ts`（共享关键词单一源）；`spec-explore.ts:450`（1.2.2）、`:822`（1.4） | 未命中任何类目 → 记「无」不触发对应分析；中英文未命中不虚构类目 |
| N4 | 探索深度分级（轻量 / 标准 / 深度） | N3 完成 | `[新建]` `src/core/templates/explore-analysis.ts`（分级规则/渲染）；`spec-explore.ts:480`（1.2.3 既有触发） | 证据不足 → 取标准或深度保守侧；存量文件无分级声明 → WARN 按标准 |
| N5 | 轻量路径：复用既有结论，跳过重复深潜 | 分级为轻量 | `[新建]` 共享分级规则 + `spec-explore.ts:480`（1.2.3 跳过条件） | 仍须执行基线、纸迹校验与流程最终确认门，不跳过门 |
| N6 | CodeGraph 基础扫描（一次广查询） | 分级为标准 / 深度 | `spec-explore.ts:390`（1.2.1）；`src/core/templates/codegraph-protocol.ts:41` | 不可用 / busy / 锁冲突 → N6a 降级 + WARN |
| N6a | Glob/Grep 降级 + WARN 留痕 | N6 不可用 / busy / 锁冲突 | `spec-explore.ts:390`（降级路径）、`codegraph-protocol.ts` | 降级留痕，不阻塞主流程，不重复排队 |
| N7 | 深度分析：复用 1.2.1 结果 + 缺口增量查询 | 分级为标准 / 深度且处于 1.2.3 | `spec-explore.ts:480`（1.2.3）；`[新建]` 复用规则 | 同一符号不重复查询；`codegraph_impact` 缺失 → Grep 估算 + WARN |
| N8 | grill 批量 1：L1-L3 + 三层镜头 + 术语随批确认 | 进入 1.3 | `spec-explore.ts:729`（GRILL_PLAYBOOK_FULL）；`grill-impl-detail.ts`；`grill-playbook.md:29-32`（术语精确化待改） | 修改 → 重呈；用户提前结束 → 记 `user-shortened`；术语确认后立即写 CONTEXT.md |
| N9 | grill 批量 2：L4 一致性 + L5 边界 + 影响面五维 | N8 确认 | `spec-explore.ts:729`；`src/core/templates/divergence.ts:70` | 硬冲突 → 暂停裁决；无冲突自动直通 |
| N10 | 1.4 分析复用已有查询结果 + 缺口增量 | N9 完成 | `spec-explore.ts:822`（DEEP_ANALYSIS_FULL）；`[新建]` 复用规则 | 复用不足 → 仅对缺口增量查询；不可用 / busy → 按统一出口跳过并留痕 |
| N11 | 写入 Decisions / 术语 / ADR / 边界 / 硬约束 / 功能实现细节 / 深度分级 | N10 完成 | `spec-explore.ts:514`（1.5 更新）；`:729`（1.3.4.5 镜头）；`:668`（1.8 回执） | 术语冲突 → 显式裁决；信息不足 → `[待确认]` / `[推断]` 入 Pending |
| N12 | 1.5.5 前置：产物自检（结构/证据锚点/术语）+ 纸迹校验 + 实现细节完整性 | N11 完成 | `spec-explore.ts:538`（1.5.5 前置校验）；`grill-impl-detail.ts` | 缺项 → 并入 N13/N14 门呈现（补写 / 显式声明无），不新增阻塞门 |
| N13 | 产出功能流程图 + 设计阶段审查镜头 | N12 完成 | `spec-explore.ts:538`（1.5.5）；`src/core/templates/review-dimensions.ts:581` | 遗漏节点 → 回 N8 更新并重新确认 |
| N14 | 流程最终确认门（唯一流程级阻塞门） | N13 完成 | `spec-explore.ts:563` | 拒绝 / 未表态 → 记未确认 + 提案降级；授权 → 推断节点标 `[推断]`；不得死锁 |
| N15 | 探索回执（含 `depthTier` / 纸迹 / 流程基准字段） | N14 出口 | `spec-explore.ts:668`（1.8 回执）；`[新建]` depthTier 字段 | 回执缺字段 → 父级不推进 |

> **流程最终确认门：已确认（2026-12-29）** — `flowBaselineConfirmed=true`。
> 确认后的流程图 = **流程基准**（独立于提案自身的交叉验证锚点）；未经用户确认的流程图 MUST NOT 作为提案的生成锚点。
> 提案 / 验证阶段发现遗漏节点 MUST 回到 1.5.5 更新并重新确认，MUST NOT 在 tasks.md 中静默补节点。

## 收尾检查（1.6.5 / 1.6.6）

- **1.6.5 CONTEXT.md 检查点**：已校验 — 探索 `## 术语表` 4 个术语（探索深度分级 / 关键词触发统一 / 术语批量确认 / 分析结果复用）均已写入 `openspec/CONTEXT.md`（2026-12-29 增补段），无同名冲突。
- **1.6.6 聚合一致性门**：扫描 D1-D5 全部 5 个决策，逐对检查技术选型 / 依赖方向 / 约束互斥三类硬冲突 — **0 个硬冲突**，默认直通。
- **纸迹校验**：`paperTrailStatus=complete`（Decisions 非空 / 术语表非空 / 架构决策显式「无 ADR」/ 硬约束非空）。
