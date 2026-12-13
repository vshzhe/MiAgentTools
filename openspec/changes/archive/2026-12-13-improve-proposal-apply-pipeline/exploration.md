# 探索：proposal / apply 业务与实现能力优化

## Background

用户主题（原文）：探索分析 proposal、apply 业务及设计逻辑，和功能实现能力优化空间：
1）proposal 生成提案文件类型是否可以融合、内审是否可以进行部分整合、及 tasks 列表映射是否可以存在优化、和更合理处理方案；
2）优化 apply 实现能力，在实现时顺序执行、并发执行或多 agent 能力执行优化。

本次为**流程与实现机制分析**，非新增业务功能；结论供后续提案阶段使用。

## 项目规则基线

| 源 | 相关性 | 存在 | 读取 | 关键约束摘要 / 不需要读的理由 |
| :--- | :--- | :--- | :--- | :--- |
| `.iagent/config.yaml` | always | 否 | 未读 | 本 worktree 无 `.iagent/`（本机状态不入库），`iagent rules --json` 已确认 exists=false |
| `CLAUDE.md` | always | 否 | 未读 | 仓库根无 CLAUDE.md |
| `AGENTS.md` | always | 是 | 已读 | 452 行 / 29,574 字符；核心约束：模板单一源（守则 9）、白名单三层（守则 2）、验证清单与锚点单一源（守则 7）、规则三层加载（守则 8）、分支隔离与合并门（守则 10.5）、归档自动提交窄通道（守则 10） |
| `.iagent/rules/spec.md` | phase | 否 | 未读 | `iagent rules --type spec` 返回 fallback=true（无对应规则文件），已按常驻基线继续 |
| `.iagent/rules/coding-rules.md` | on-demand | 否 | 未读 | 文件不存在；本次为设计阶段，不涉及实现规范 |
| `.iagent/rules/testing-rules.md` | on-demand | 否 | 未读 | 文件不存在；本次不产出测试代码 |

> fallback 说明：`iagent rules --json --type spec` → `fallback=true`（源仅 AGENTS.md）。按常驻基线继续，MUST NOT 回退为全量读取。

## 项目技能基线

| 源 | 维度 | 存在 | 读取 | 完整性 | 关键约束摘要 |
| :--- | :--- | :--- | :--- | :--- | :--- |
| （无） | — | 否 | 未读 | — | `iagent skills --json --phase design` 返回 `groups: []` —— **无技能配置** |

> 覆盖缺口：配置为空，`coverage` 未产出。本次探索不依赖项目技能约束。

## 提示词基线 (Prompt Baseline)

**原始提示词**: 探索分析 proposal、apply 业务及设计逻辑，和功能实现能力优化空间：1）proposal 生成提案文件类型是否可以融合、内审是否可以进行部分整合、及 tasks 列表映射是否可以存在优化、和更合理处理方案；2）优化 apply 实现能力，在实现时顺序执行、并发执行或多 agent 能力执行优化。

**确认后的提示词基线**: 同上（提示词校验门判定为清晰：目标 / 对象 / 范围 / 歧义均无阻断项；"多 agent" 的方向性歧义留待 grill L1/L2 收敛，不阻断）。

> 下游（提案 / 设计 / 规格 / 任务）以提示词基线为唯一语义来源。

## 功能流程图

<!-- 目标形态（经 D1-D5 确认）；已确认的流程基准供 propose / verify / apply 消费 -->

**目标 propose → verify → apply 管线**

```mermaid
flowchart TD
    N1[N1 探索产物落盘 exploration.md] --> N2[N2 迁移 exploration → 变更目录]
    N2 --> N3[N3 创建变更骨架 .openspec.yaml]
    N3 --> N4[N4 起草 proposal（含唯一符号级影响表）]
    N4 --> N5{N5 design 触发判定：跨契约/迁移/性能/依赖?}
    N5 -- 是 --> N6[N6 起草 specs + design（职责去重）]
    N5 -- 否 --> N7[N7 起草 specs（无 design）]
    N6 --> N8[N8 起草 tasks（结构化引用 + 不测清单）]
    N7 --> N8
    N8 --> N9[N9 validate --partial 逐制品]
    N9 --> N10[N10 就绪门 --ready 五判定]
    N10 --> N11[N11 strict 终检 + apply 状态复核]
    N11 --> N12[N12 产出 handoff 包]
    N12 --> N13[N13 内联语义验证（D1-D10 + B1-B7）]
    N13 --> N14[N14 写门账本 design-confirmation]
    N14 --> N15[N15 apply Step 5.5 设计确认门]
    N15 --> N16[N16 CLI 返回结构化 taskList + batchPlan]
    N16 --> N17{N17 条件多 agent：delegate + 单元≥3 + 文件不交叉?}
    N17 -- 是 --> N18[N18 按单元派发子代理 + 串行合并回执]
    N17 -- 否 --> N19[N19 单 agent 批调度 + 勾选 tasks]
    N18 --> N20[N20 批后编译检查]
    N19 --> N20
    N20 --> N21[N21 批后增量审查 R1-R9]
    N21 --> N22[N22 收尾全量编译检查]
    N22 --> N23[N23 自动补测 + 测试执行门]
    N23 --> N24[N24 实现一致性门 conformance]
    N24 --> N25[N25 实现验证 spec-verify]
    N25 --> N26[N26 实现后 review]
```

| 节点 | 操作 | 触发条件 | 证据位置 | 异常路径 |
| :--- | :--- | :--- | :--- | :--- |
| N1 | 探索产物落盘 | 进入 explore | `src/core/templates/workflows/spec-explore.ts`（1.1） | 创建失败 → 中止 |
| N2 | 迁移探索文件 | propose 收到 `exploration-file` | `spec-propose.ts:49` | 源缺失 → `missing-exploration` 停止 |
| N3 | 创建变更骨架 | 变更名合法 | `src/core/spec/new-change.ts:32` | 同名存在 → 拒绝覆盖 |
| N4 | 起草 proposal | 骨架创建后 | `spec-propose.ts:157`；影响表模板 `src/core/spec/templates/index.ts` PROPOSAL_TEMPLATE | 写入后 partial 校验失败 → 就地修复 |
| N5 | design 触发判定 | proposal Capabilities 稳定后 | [新建] `src/core/spec/schema.ts` 增加触发判据 / `spec-propose.ts` Step 4c 收紧 | 判据不可判定 → 按「需要 design」fail-safe |
| N6 | 起草 specs + design | 触发判定=是 | `spec-propose.ts:157`；design 模板去重 | 校验失败 → 修复 |
| N7 | 起草 specs（无 design） | 触发判定=否 | `spec-propose.ts:157`；就绪门对缺失 design 跳过「架构影响」(`readiness.ts:234`) | 无 |
| N8 | 起草 tasks | specs 完成后 | `spec-propose.ts:157`；[新建] 不测清单段模板 + `TASKS_TEMPLATE` | 校验失败 → 修复 |
| N9 | partial 逐制品校验 | 每次写入后 | `spec-propose.ts:157` | invalid → 修复而非覆盖 |
| N10 | 就绪门五判定 | 制品定稿后 | `spec-propose.ts:198`、`readiness.ts:83` | fail → 修复重跑 ≤3 |
| N11 | strict 终检 | 就绪门通过后 | `spec-propose.ts:206` | blocked → 补缺失制品 |
| N12 | handoff 包产出 | 终检通过后 | `spec-propose.ts:216` | 写失败 → WARN 继续 |
| N13 | 内联语义验证 | 制品定稿后 | `workflow.ts:320`、`auto-workflow.ts:90`；`verify-checklist.ts` 插值 | FAIL → 同上下文修复 ≤3 |
| N14 | 门账本写入 | 流基准确认 + 验证 PASS | `workflow.ts` Phase 4 首段、`gate-ledger.ts` | 写失败 → 停止不委派 |
| N15 | 设计确认门 | 无 `gate-skip` 且无账本 | `spec-apply.ts:382` | 三出口（确认/修改/取消） |
| N16 | 结构化 taskList + batchPlan | 门确认后 | [新建] `src/commands/spec.ts:1245` `getApplyInstructions` 增补字段与 `batchPlan` | batchPlan 不可得 → 回退 group 串行 |
| N17 | 条件多 agent 判定 | batchPlan 就绪 | [新建] `src/core/host-orchestration/` 判定函数 + `spec-apply.ts` 批调度段 | 任一条件不满足 → N19 |
| N18 | 派发子代理并合并 | 判定=是 | [新建] `spec-apply.ts` 派发段 + `${SUBAGENT_DISPATCH}` 白名单 | 任一失败/能力降级 → N19 |
| N19 | 单 agent 批调度 | 判定=否或降级 | `spec-apply.ts:66-79` | 失败重试 1 → 暂停 |
| N20 | 批后编译检查 | `compileCheck.incremental=true` | `spec-apply.ts:78` | fail → 暂停不进后续批 |
| N21 | 批后增量审查 | 编译通过后 | `spec-apply.ts:79`（6.6） | P0 → 阻断本批 |
| N22 | 收尾全量编译检查 | 全部任务完成 | `spec-apply.ts:463` | fail → 暂停 |
| N23 | 自动补测 + 测试门 | 编译放行后 | `spec-apply.ts:510` | 范围内 fail → 阻断归档 |
| N24 | 实现一致性门 | 测试门通过后 | `spec-apply.ts` Step 9.7 | fail → 暂停 |
| N25 | 实现验证 | 一致性门通过后 | `src/core/templates/workflows/spec-verify.ts` | 失败 → 回实现 |
| N26 | 实现后 review | 验证通过后 | `workflow.ts:140` | P0/P1 → 阻断归档 |

> 流程基准已由用户确认（D1-D5）；propose / verify / apply 以其为锚点，遗漏节点须回探索更新并重新确认，MUST NOT 在 tasks 静默补节点。

## Analysis

## Analysis

### CONTEXT.md 启动检查

- `openspec/CONTEXT.md` **不存在**（仓库根有 `CONTEXT.md`，但按协议读取的是 `openspec/CONTEXT.md`）→ 记录「无既有术语表 — 将在探索中创建」，术语表以本次探索为准，提案阶段迁移时再落盘。

### 能力级探索记忆检测

- `openspec/specs/` **不存在** → 记录「无能力级探索记忆 — 全新探索」。

### CodeGraph 扫描结果

- 探测：`codegraph status --json` 返回 `initialized: false`（本 worktree 无 `.codegraph/`）；`codegraph_explore` 明确提示未索引。
- 处置：`skipped-unavailable`，降级 Glob / Grep / Read 完成本次扫描（MUST NOT 重复调用 CodeGraph）。

### Deep Analysis Trigger

- Triggered: Yes（主题为修改既有流程实现）
- Reason: 关键词「优化 / 整合 / 更合理」+ 既有符号（spec 模板、parser、validation 内核）大量命中
- Scope: `src/core/spec/**`、`src/core/templates/workflows/spec-*`、`src/commands/spec.ts`、`src/core/profiles.ts`

### 关键发现（均带证据）

| # | 发现 | 证据 | 类型 |
| :--- | :--- | :--- | :--- |
| F1 | 制品图固定为 proposal → specs/design → tasks，design 声明为「仅跨切面需要」（可选） | `src/core/spec/schema.ts:47-87`（design requires=['proposal']，tasks.requires=['specs','design?']） | 结构 |
| F2 | 但实践中 design 几乎必出：归档 85 个变更中 82 个有 design.md | `openspec/changes/archive/*/design.md` 计数 82/85 | 事实漂移 |
| F3 | proposal 与 design 内容同构重复：proposal `## Why` 与 design `## Context` 叙述同一背景；proposal `### Impact Analysis` 与 design `### 架构影响` 列同一批模块 | 归档样例 `2026-12-13-doctor-docs-drift/proposal.md:1-40` vs `design.md:1-40` | 冗余 |
| F4 | apply 拿不到结构化任务数据：`instructions apply` 的 `taskList` 只回 `text/checked/indent` | `src/commands/spec.ts:96-103`、`1320-1345`；而 parser 已解析出 specRef/scenarioRef/dependencies/files/outputs | 能力缺口 |
| F5 | 批计划靠 AI 从 design 推断，且只按 `group` 聚合；CLI 不返回 batchPlan | `src/core/templates/workflows/spec-apply.ts:395` | 确定性缺口 |
| F6 | 任务 `依赖:` 字段几乎不用：84 个归档 tasks.md 中仅 5 个使用 | `grep -rl "依赖：" openspec/changes/archive/*/tasks.md` = 5 / 84 | 字段空转 |
| F7 | 批调度读取的配置载体不存在：模板读 `openspec/config.yaml` 的 `apply.concurrency` / `apply.mergeAdjacent`，但项目只生成 `.openspec.yaml`，权威配置在 `.iagent/config.yaml` 且无 `apply` 段 | `spec-apply.ts:50,55`；`new-change.ts:32-67`（只写 .openspec.yaml）；`project-config.ts` 无 apply 段；`migration.ts:84` 同 | 确定性 bug |
| F8 | 内审双技能与「一次内联验证」语义并存：workflow / auto-workflow 声明单轮合并 D1-D10+B1-B7 且 MUST NOT 派生两验证技能，但仍注入两技能；proposal-review 自称「深度层、不重复评分」，其 Phase 8 仍定义量化评分 | `workflow.ts:30,83,324`；`auto-workflow.ts:90`；`profiles.ts:65-66`；`proposal-review.ts:431,210-233` | 职责重叠 |
| F9 | 两个内审技能体量最大：verify-proposal 模板 714 行 / SKILL 497 行；proposal-review 模板 874 行 / SKILL 447 行；且 verify-proposal 保留 10 个 Dimension 细则正文（清单单一源已抽到 verify-checklist.ts，但细则未抽） | `spec-verify-proposal.ts:51-140`；`verify-checklist.ts` 已存在单一源 | 体量与重复 |
| F10 | 90% 阈值在多模板手写重复：唯一源 `VERIFY_THRESHOLD` 只在 verify-checklist.ts，其余模板出现 30 次字面量 `90%` | `spec-verify-proposal.ts` 10 次、`proposal-review.ts` 8 次、`workflow.ts` 7 次、`auto-workflow.ts` 4 次、`debug.ts` 1 次 | 单一源漂移 |
| F11 | 覆盖判定四实现重叠：readiness（就绪门第 2 判定）、conformance（三层矩阵）、traceability（validate --conformance）、artifact-validator 均各自产出 `requirement-without-task` / `scenario-without-test` | `readiness.ts:159-185`；`conformance.ts:117-175`；`traceability.ts:127-173`；`artifact-validator.ts:26-45` | 重复实现 |
| F12 | 「不可测场景」占位测试任务 26 处，tasks 清单被形式化条目膨胀（近期变更 13~60 任务） | `grep -rn "评估：|已评估" openspec/changes/archive/*/tasks.md` = 26；`spec-propose.ts:289` 强制产出 | 形式负担 |
| F13 | 多 agent / 并发能力处于兼容窗：协议允许 `['inline','subagent']`，但模板硬约束 MUST NOT 派发子代理；`apply.concurrency` 仅表示每批单元数 | `host-orchestration/workflows.ts` APPLY_PHASE；`spec-apply.ts:97`；CHANGELOG 4.5.0 | 决策冲突面 |
| F14 | 批内并行仅限只读；写同一文件串行、不同文件可同回合，但无文件级 DAG 与冲突检测的确定性实现 | `spec-apply.ts:73-79`（批前重叠检查由 AI 执行） | 能力缺口 |

## Questions

### 批量 1 — L1-L3（意图 / 方案 / 异常）

- L1 意图（做什么？）: 本次是**机制优化**的提案——改 propose / 内审 / tasks / apply 的**结构与调度**，不新增业务功能。范围限定 `src/core/spec/**`、`src/core/templates/workflows/spec-*`、`src/commands/spec.ts`、`src/core/profiles.ts`。
  - AI 建议：按「低风险确定性增强」优先，不做破坏 OpenSpec 互认的文件重排。
- L2 方案（怎么做？）: 见「Decision Process」的 A/B 选项逐条建议。
- L3 异常（失败怎么办？）: 存量变更（85 个已归档 + 进行中变更）必须只读兼容；已安装工作流的依赖注入不得产生死引用；CLI 新字段必须可选、缺省不改变既有行为。
  - AI 建议：所有新字段/新命令走「可选增强 + 缺省回退」，不改变既有 `instructions apply` 的必选字段语义。

## 术语表

| 术语 | 定义 | 避免使用 |
|------|------|---------|
| 双内审技能 | `iagent_spec_verify_proposal`（D1-D10 评分门）与 `iagent_proposal_review`（深度完整性复查）两个技能 | 验证子代理 |
| 制品融合 | 把 proposal / design / specs / tasks 中的若干文件合并或改变生成时机的方案 | 文件合并 |
| 结构化任务上下文 | `instructions apply` 回显 parser 已解析的 specRef/scenarioRef/dependencies/files/outputs/分组的机器可读字段 | taskList（仅文本列表） |
| 批计划（batchPlan） | 任务 → 执行单元 → 依赖批次 的确定性调度结果（`instructions apply --json` 的可选字段） | 并发计划 |
| 能力派发窗口 | 宿主能力协商允许 inline/subagent 的范围，与模板硬约束之间的张力 | 并发开关 |

## 架构决策

### ADR-0007: proposal/design 职责边界与 design 触发判据
- **背景**：design 声明为「仅跨切面需要」可选，但归档 85 个变更中 82 个都产出 design；proposal 与 design 内容重复（Why ↔ Context、Impact Analysis ↔ 架构影响）。
- **决策**：保留四文件与 OpenSpec 互认；proposal 的 `### Impact Analysis` 为唯一符号级影响表；design 的 `### 架构影响` 只写模块职责 / 本变更影响 / 断裂风险并引用 proposal；design 触发收紧为「跨契约 / 数据迁移 / 性能并发 / 依赖变化」四类，不可判定时 fail-safe 产 design。
- **后果**：存量变更不受影响（只读）；纯文档 / 配置变更不再强制产 design，proposal 成为唯一影响面真源。
- File: `openspec/docs/adr/0007-proposal-design-boundary.md`

## 边界场景

<!-- 设计阶段审查镜头（R1-R9）与 L5 边界，同一轮呈现，不新增用户停点 -->

| 场景 | 触发条件 | 期望行为 |
| :--- | :--- | :--- |
| B1 存量变更只读兼容 | 已归档 85 个变更含旧 proposal/design 结构 | 新校验只对新变更（`created >= 2026-11-22`）严格；存量记 WARN |
| B2 `apply` 配置缺失 | `.iagent/config.yaml` 无 `apply:` 段 | 回退默认 `concurrency=3` / `mergeAdjacent=true` / `maxParallelSubagents=1`，不阻断 |
| B3 宿主无 delegate 能力 | Pi strict 缺子代理 | 强制内联 A 路径；`evaluatePhaseTransition` 阻断派发而非伪装完成 |
| B4 批内文件冲突 | 两单元写同一文件 | 冲突单元串行；不同文件同回合写 |
| B5 融合制品后 apply 门槛 | design 缺失（可选） | `tasks.requires=['specs','design?']` 语义保留，就绪门对缺失 design 跳过 `架构影响` |
| B6 已安装工作流升级 | 用户曾装双内审技能 | 合并/降级需保留 alias 或兼容窗，`DEPS` 变更附迁移提示 |
| B7 占位测试任务取消 | 不可测场景改变更级清单 | `scenario-without-test` 口径需同步改；存量任务照旧解析 |
| B8 阈值单一源收缩 | 模板字面量替换为插值 | `test/verify-checklist-single-source.test.ts` 守护须扩展到字面量检索 |

**设计阶段审查结论（R1-R9）**

| 维度 | 结论 | 证据 |
| :--- | :--- | :--- |
| R1 正确性 | **P0**：批调度的 `apply.concurrency` / `mergeAdjacent` 读一个本工具不生成的文件，配置实际永远取默认值（无用户可配置面） | `spec-apply.ts:50,55`、`new-change.ts:32-67` |
| R1 正确性 | **P0**：`taskList` 丢弃 parser 已解析的结构化字段，apply 只能靠 AI 从 design 文本推断依赖——非确定性调度 | `commands/spec.ts:1320-1345`、`task-parser.ts:24` |
| R8 可维护性 | **P1**：90% 阈值以字面量散落 30 处，唯一源 `VERIFY_THRESHOLD` 形同虚设 | 见 F10 |
| R8 可维护性 | **P1**：覆盖判定四实现各自产出同名 finding，口径漂移风险 | 见 F11 |
| R8 可维护性 | **P2**：proposal-review Phase 8 与职责声明「不重复评分」矛盾 | `proposal-review.ts:431,210-233` |
| R9 兼容性 | **P1**：合并内审技能/改依赖注入会动已安装工作流 | `profiles.ts:59-70` |

> P0 两条为**确定性缺陷**，不论方案如何选择都应修复；其余 P1/P2 记录不阻断。

## Decision Process

### Decision: 提案制品是否融合
**Options Considered**:
- Option A（保留四件、去重分工）: proposal 唯一承载符号级影响表；design 只写模块职责/断裂风险并引用 proposal；design Context 不再复述 Why。design 保持可选（当前就绪门已对缺失跳过）。
- Option B（合并为三件）: proposal + design 合为单文件。破坏 OpenSpec 互认与 `design?` 依赖语义，需迁移 `### 架构影响` 锚点，存量变更不兼容。
- Option C（按复杂度分档）: 简单变更不产 design，复杂变更才产。当前默认即如此，但实际 82/85 都产了 design（F2），说明触发条件未生效。

**Pros/Cons**:
- A: 低风险、兼容互认、直接消除 F3 冗余；需改模板与锚点校验的引用口径。
- B: 文件最少；但属破坏性变更，验证门/状态机/存量全部受影响。
- C: 与 A 叠加才有意义（收紧触发条件）；单独不消除内容重复。

**Chosen**: 待用户确认（建议 A + C）

### Decision: 双内审技能是否整合
**Options Considered**:
- Option A（合并为单技能）: `iagent-proposal-review` 吸收评分 + 深度复查，`spec-verify-proposal` 降为兼容别名/弃用。
- Option B（保留双技能、收敛职责）: 确定性可判项全部下沉 CLI（`--ready` / `--conformance`）；verify-proposal 只做语义评分；proposal-review 删除 Phase 8 重复量化评分，只消费前者的 reportPath。
- Option C（现状 + 去重）: 仅删除 90% 字面量重复、统一阈值源。

**Pros/Cons**:
- A: 入口唯一、无重复注入；但改动依赖注入/已安装工作流，需兼容窗。
- B: 保留两入口的触发语义（手动/自动），消除重复评分与状态；改动中等。
- C: 最小改动；但 F8/F9/F10 的职责重叠仍在。

**Chosen**: 待用户确认（建议 B 起步，A 作为后续 breaking）

### Decision: tasks 映射优化
**Options Considered**:
- Option A（CLI 结构化 + 确定性 batchPlan）: `instructions apply` 增补结构化 taskList 与 batchPlan（按 group + 依赖 + 文件冲突），模板消费而非推断。
- Option B（A + 简化占位测试任务）: 不可测场景改为变更级「不测清单」一段（或单个汇总任务），不再逐 Scenario 造 `[测试]` 占位。
- Option C（改引用语法）: 压缩 Spec/Scenario Ref 行。

**Pros/Cons**:
- A: 解决 F4/F5/F6/F14，纯 CLI 增强、模板侧零风险。
- B: 解决 F12；需同步改 verify-checklist 的 `scenario-without-test` 口径与就绪门覆盖判定。
- C: 收益低、撕裂存量解析，否决。

**Chosen**: 待用户确认（建议 A + B）

### Decision: apply 执行形态
**Options Considered**:
- Option A（内联 + 确定性 DAG）: 单 agent，批计划由 CLI 确定性产出；批内不同文件同回合写、同文件串行。
- Option B（混合条件多 agent）: 默认 A；当宿主声明 `delegate`、单元数 ≥3 且目标文件互不相交时，按单元派发子代理（Stage Envelope + 四列回执），主 agent 串行合并。
- Option C（恢复全量多 agent）: 每个单元一个子代理。

**Pros/Cons**:
- A: 可预测、成本低；无上下文隔离。
- B: 兼顾并行收益与安全边界；需改模板硬约束与 allowedTools（`${SUBAGENT_DISPATCH}`），并定义回滚条件。
- C: 并行最大；但共享资源冲突、回执校验、成本与调试成本最高，与 4.5.0 内联化的理由冲突。

**Chosen**: 待用户确认（建议 B，阈值降级 A）

### Decision: 批调度配置载体修正（不随选项）
- 证据 F7：模板读 `openspec/config.yaml` 的 `apply.concurrency` / `apply.mergeAdjacent`，但该文件不由本工具生成；权威配置是 `.iagent/config.yaml` 且当前无 `apply` 段。
- 建议：在 `.iagent/config.yaml` 新增 `apply:` 段（`concurrency` / `mergeAdjacent` / `maxParallelSubagents`），模板改读该处，旧位置只读一次 WARN；`project-config.ts` 补解析与默认值。此项属确定性缺陷，无论选项如何都应修复。

## Decisions

### D1: 制品融合走「去重分工 + 收紧触发」，不合并文件
- **选择**：保留 proposal / design / specs / tasks 四文件与 OpenSpec 互认。proposal `## Impact` 下的 `### Impact Analysis` 为**唯一**符号级影响表；design `### 架构影响` 只写模块职责 / 本变更影响 / 断裂风险并引用 proposal，不再复述 Why；design `## Context` 不再重复 proposal 背景。同时收紧 design 触发：仅当变更触及跨模块契约、数据迁移、性能或依赖变化时才产出，纯配置 / 文档 / 单模块变更不产。
- **理由**：82/85 都产 design 说明触发条件未生效（F2），但文件层冗余来自内容重复（F3）而非文件数。合并为单文件会破坏 OpenSpec 互认、`design?` 可选依赖语义与 `### 架构影响` 锚点，且 85 个存量变更无法兼容（B1）。
- **备选**：合并为三件（破坏性，否决）；仅收紧触发不动内容（收益有限，否决）。

### D2: 保留双内审入口、收敛职责；确定性项下沉 CLI
- **选择**：`--ready` 与 `--conformance` 承担全部确定性可判项（结构 / 覆盖 / 锚点 / 能力对齐 / 影响承接 / 三层一致性）；`iagent_spec_verify_proposal` 只保留语义评分（D1-D5 + 条件维度），删除与 CLI 重复的结构判定细则；`iagent_proposal_review` 删除 Phase 8 量化评分，改为只读消费 verify-proposal 的 `reportPath` 做增量深度复查。90% 阈值与清单正文经 `verify-checklist.ts` 插值，MUST NOT 保留字面量。
- **理由**：两技能职责重叠且 Phase 8 与「不重复评分」自相矛盾（F8/F9）；但直接合并会改动 `DEPS` 与已安装工作流（F13/B6），保留双入口可零死引用增量落地。
- **备选**：合并为单技能（需兼容窗，列为后续 breaking）；仅去重字面量（职责重叠仍在）。

### D3: tasks 结构化回传 + 确定性 batchPlan + 变更级不测清单
- **选择**：`instructions apply` 的 `taskList` 增补 parser 已解析的结构化字段（`id` / `kind` / `testLevel` / `priority` / `specRefs` / `scenarioRefs` / `dependencies` / `files` / `outputs` / `group` / `nodeRefs`），并新增可选 `batchPlan`（按 group 聚合、按 `依赖:` 与文件集合冲突推导批次与串行约束）。不可测场景不再逐 Scenario 产出 `[测试]` 占位任务，改为变更级「不测清单」段（结论 + 依据 + 覆盖的 Scenario 列表），`scenario-without-test` 口径同步接受该清单作为合法覆盖证据。
- **理由**：CLI 已解析却丢弃结构化数据（F4），批计划靠 AI 推断（F5），`依赖:` 字段空转（F6），占位任务膨胀 26 处（F12）。
- **备选**：仅结构化不回 batchPlan（非确定性消除一半）；改引用语法（否决）。

### D4: apply 目标形态 = 内联默认 + 条件多 agent（阈值降级）
- **选择**：默认内联 + 确定性 DAG。仅当同时满足 ① 宿主协商声明 `delegate`；② 本批单元数 ≥ 3；③ 各单元目标文件集合两两不相交 —— 才按单元派发子代理（Stage Envelope + 四列回执），主 agent 串行合并回执与勾选。任一条件不满足、任一子代理失败、或宿主能力降级 → 立即回退内联，不重试派发。
- **理由**：兼顾并行收益与共享资源安全边界；与 4.5.0 内联化的成本 / 可预测性权衡不冲突（内联仍是默认）。需同步改模板硬约束（`spec-apply.ts:97`）与 `allowedTools`（`${SUBAGENT_DISPATCH}`），并将 `apply.concurrency` 的语义明确为「每批单元数」，新增 `apply.maxParallelSubagents`（默认 1 = 关闭派发）。
- **备选**：纯内联（无并行收益）；全量多 agent（冲突与成本最高，退回 4.5.0 已否决形态）。

### D5: 批调度配置载体修正为 `.iagent/config.yaml`
- **选择**：在 `.iagent/config.yaml` 新增 `apply:` 段（`concurrency` / `mergeAdjacent` / `maxParallelSubagents`），模板改读该处；`openspec/config.yaml` 的旧字段只读一次并 WARN；`project-config.ts` 补解析、默认值与非法值回退。
- **理由**：模板读的文件本工具从不生成（F7），配置永远取默认值，用户无可配置面 —— 这是确定性缺陷，与 D1-D4 选项无关。
- **备选**：改为生成 `openspec/config.yaml`（新增第二份可执行配置源，违反配置载体单一性，否决）。

## 硬约束

- 存量变更（已归档 + 进行中）只读兼容：MUST NOT 为改结构回写 `openspec/changes/archive/` — source: D1
- `.iagent/config.yaml` 是唯一权威配置载体；MUST NOT 新增第二份可执行配置源（`openspec/config.yaml` 只作一次性 WARN 读取） — source: D5
- 条件多 agent 必须 fail-safe 降级内联：MUST NOT 在能力缺失或派发失败时伪装为委派完成 — source: D4
- 90% 阈值与验证清单正文 MUST 经 `verify-checklist.ts` 插值，MUST NOT 在技能正文另写字面量 — source: D2

## Scope Changes

| 变更时间 | 变更类型 | 变更描述 | 原因 |
|---------|---------|---------|------|

## Pending (enhanced)

### For Phase 2 Impact Analysis
- `SPEC_DRIVEN_SCHEMA` (`src/core/spec/schema.ts:47`) - Priority: HIGH
- `getApplyInstructions` / `parseTaskList` (`src/commands/spec.ts:1245,1320`) - Priority: HIGH
- `parseTasks`（已解析结构化字段）(`src/core/spec/parser/task-parser.ts:24`) - Priority: HIGH
- `buildReadiness` (`src/core/spec/validation/readiness.ts:83`) - Priority: MEDIUM
- `buildConformance` (`src/core/spec/validation/conformance.ts:91`) - Priority: MEDIUM
- `buildTraceability` (`src/core/spec/validation/traceability.ts:45`) - Priority: MEDIUM
- `getSpecApplyChangeSkillTemplate` 批调度段 (`src/core/templates/workflows/spec-apply.ts:27-152`) - Priority: HIGH
- `APPLY_PHASE` / `PROPOSE_PHASE` (`src/core/host-orchestration/workflows.ts`) - Priority: MEDIUM
- `DEPS` 注入表 (`src/core/profiles.ts:59-70`) - Priority: MEDIUM
- `verify-checklist.ts`（清单单一源） - Priority: MEDIUM

### Business Validation
- 融合制品是否破坏 OpenSpec 互认与存量变更的只读兼容？→ **已答**：采用 D1（保留四文件、仅去重分工），不破坏互认；存量只读（硬约束 1）。
- 改变默认内审技能集是否影响已安装工作流（依赖注入）与 upgrade 路径？→ **已答**：采用 D2（保留双入口、`DEPS` 不变），无死引用。

### Unresolved Decisions
- ~~方向 2 的目标形态~~ → **已决 D4**：内联默认 + 条件多 agent（阈值降级）。
- ~~proposal / design 融合的粒度~~ → **已决 D1**：保持文件、改内容分工与触发判据。
