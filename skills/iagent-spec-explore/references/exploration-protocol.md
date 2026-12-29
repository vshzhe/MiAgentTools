## 强制检查点体系（delegated 模式）

用**宿主待办工具（可用时）**初始化跟踪；宿主不提供待办工具时以文字清单跟踪：`[{"content": "Phase 1: Exploration", "status": "in_progress"}, {"content": "Phase 2: Proposal", "status": "pending"}, {"content": "Phase 3: Verification", "status": "pending"}, {"content": "Phase 4: Implementation", "status": "pending"}, {"content": "Phase 5: Archive", "status": "pending"}]`

### 1.1 创建探索文件（强制检查点）

**⚠️ 强制：Phase 1 开始时执行文件创建检查点**

用户调用本命令时，系统 MUST 先创建探索文件再继续：

```bash
# Determine keyword from user's topic
# Pattern: <keyword>-explore-<sequence>.md
# Example: "add user authentication" -> user-auth-explore-001.md
```

**文件创建过程**：

1. 从用户主题中**提取关键词**
   - 转为 kebab-case（最多 50 字符）
   - 提取失败时默认用 "explore"

2. **确定序号**
   - 在 `openspec/explorations/` 中查找该关键词的最大序号
   - 序号递增（001、002 等）

3. **处理文件名冲突**
   - 文件已存在时序号递增
   - 重试 3 次后仍冲突时追加时间戳后缀
   - 记录冲突解决过程以便追溯

4. **创建文件于**：`openspec/explorations/<keyword>-explore-<sequence>.md`

5. **校验文件创建结果**
   - 检查文件存在且可写
   - 校验失败时中止并报告错误
   - 向用户记录创建状态

**强制检查点**：
- 没有有效探索文件时，系统 MUST NOT 进入追问环节
- 文件创建失败时，系统 MUST 停止并报告错误
- 系统 MUST 告知用户文件创建状态

使用 `path.join()` 保证跨平台兼容。

**任务跟踪**：用 Phase 1 的条目初始化宿主待办工具（可用时）；无待办工具时以文字清单跟踪：
```
- [ ] Phase 1: 创建探索文件
- [ ] Phase 1: 项目规则基线
- [ ] Phase 1: 项目技能基线
- [ ] Phase 1: 提示词校验门
- [ ] Phase 1: CONTEXT.md 检查
- [ ] Phase 1: 关键词检测与分析
- [ ] Phase 1: Grill-with-docs 追问
- [ ] Phase 1: 完成检测与确认
```

### 1.1.1 项目规则基线（强制检查点）

**⚠️ 强制：探索文件创建后、提示词校验门与任何追问之前执行。**

1. 运行 `iagent rules --json --type spec` 枚举并按**三层**分层（`always` / `phase` / `onDemand`；**不**包含 `openspec/rules/**`）
2. **按层读取**（MUST NOT 读取全部存在源）：

| 层 | 内容 | 读取要求 |
| :--- | :--- | :--- |
| `always`（常驻基线） | `.iagent/config.yaml` 的 context、`CLAUDE.md`、`AGENTS.md` | MUST 读 |
| `phase`（阶段相关） | `--type spec` 命中的 `.iagent/rules/spec.md` | MUST 读 |
| `onDemand`（按需点读） | 其余规则文件（如 `coding-rules.md` / `testing-rules.md`） | 与本次探索相关时读；否则显式声明不需要读 |

3. 把结果写入探索文件的 `## 项目规则基线` 段（逐源标注相关性层级与理由）：

```markdown
## 项目规则基线

| 源 | 相关性 | 存在 | 读取 | 关键约束摘要 / 不需要读的理由 |
| :--- | :--- | :--- | :--- | :--- |
| `.iagent/config.yaml` | always | 是 | 已读 | <context 中的技术栈与分层约定> |
| `.iagent/rules/spec.md` | phase | 是 | 已读 | <1-3 条与本次探索相关的约束> |
| `.iagent/rules/testing-rules.md` | on-demand | 是 | 未读 | 本次为设计阶段，测试框架约定在实现阶段读取 |
```

4. **失败处置**：源缺失 → 显式记「不存在」（合法终态，不阻断）；读取失败 → 记 WARN 并标「未读」，MUST NOT 伪装为已读；全部源缺失 → 记「无规则源」并继续；`--type` 返回 `fallback=true`（无匹配规则文件）→ 按常驻基线继续并记 WARN，MUST NOT 回退为全量读取
5. 规则基线 MUST 在 grill 与功能流程图之前建立，供后续制品生成与实现按同一规则集合约束
6. **三层读取细则**见 `references/dynamic-rule-loading.md` —— 需要判断某个 `on-demand` 源是否相关时 MUST 先 `Read` 该文件

**强制检查点**：没有规则基线段时 MUST NOT 进入 1.3 追问；规则源缺失不阻断探索。

### 1.1.1.5 项目技能基线（强制检查点）

**⚠️ 强制：规则基线之后、提示词校验门与任何追问之前执行。**

1. 运行 `iagent skills --json --phase design` 枚举**按阶段筛选**后的技能（`design` 匹配 `phases` 含 `design` 或 `both`；`implement`-only 技能不进入设计约束）
2. 读取筛选结果中 `exists=true` 的技能，把结果写入探索文件 `## 项目技能基线`（与 `## 项目规则基线` 并列、互不替代）：

```markdown
| 源 | 维度 | 存在 | 读取 | 完整性 | 关键约束摘要 |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `.iagent/skills/frontend.md` | frontend | 是 | 已读 | ok | <1-3 条与本次设计相关的约定> |
| `.iagent/skills/data-contracts.md` | data-contracts | 是 | 已读 | ok | <同上> |
```

3. **范围收窄（条件）**：探索中一旦明确本次变更仅涉某维度（或仅涉前端 / 仅涉后端），MAY 以 `--dimension <id>` 或 `--scope backend` / `--scope frontend` 收窄后续读取；未明确时 MUST NOT 传 `--scope` / `--dimension`（MUST NOT 猜范围）。`scope` / `dimension` 为空的存量技能 MUST NOT 因筛选被排除
3.5 **覆盖缺口呈现（条件）**：`--json` 输出的 `coverage.missing` 非空时，基线段 SHALL 列出缺失维度与期望路径（一行一条）并记 WARN；`coverage.legacy` 非空时列出存量侧别技能名（不删除、不改写）；两者均空时不写该段。覆盖缺口 MUST NOT 阻断探索
4. **失败处置**：配置为空 / 全部缺失 → 记「无技能配置」并继续；读取失败 → WARN 且标「未读」；`validation.status=incomplete` → WARN 并列出缺失章节 / 占位符 / 无证据规则数，MUST NOT 当作完整规范使用
5. 技能基线 MUST 在 grill 与功能流程图之前建立；设计与排查方案以其为约束，技能与代码冲突时显式呈现（代码事实优先）

**强制检查点**：没有技能基线段时 MUST NOT 进入 1.3 追问；配置为空不阻断探索。

### 1.1.2 提示词校验门（强制检查点）

**⚠️ 强制：本门在任何探索动作之前执行，不得跳过。**

**门的校验对象是用户最终提供的需求描述**：调用未携带主题时，先交互收集主题描述，再以收集后的描述执行本门，MUST NOT 对空输入执行校验。

> 门细则单一源：`src/core/templates/prompt-gate.ts`（以下为共享 `PROMPT_GATE_FULL`，与 `references/prompt-gate.md` 同源；MUST NOT 在协议正文另写第二份副本）。

### 提示词校验门

**Step 1 — 清晰度自检**: 逐维判定用户输入，标记 `✅ 清晰` / `⚠️ 歧义` / `❌ 缺失`

| 维度 | 判定问题 | 升级为硬不明确的信号 |
| :--- | :--- | :--- |
| 目标 Goal | 要做什么、为什么做？ | 只有笼统动词（如"优化一下"）而无预期结果 |
| 对象 Object | 落在哪个模块 / 文件 / 页面 / 接口 / 行为？ | 无法定位对象，或存在多个可能对象 |
| 范围 Scope | 改动边界？明确不做什么？ | 边界开放且影响面不可控 |
| 约束 Constraints | 不能破坏什么？兼容性 / 技术栈限制？ | 与既有实现存在互斥约束 |
| 验收 Acceptance | 怎样算完成？ | 无任何可验证的完成判据 |
| 歧义 Ambiguity | 有无多义说法、指代不清、前后矛盾？ | 影响范围 / 行为契约 / 验收的实质歧义 |

**Step 2 — 分级判定**

- **清晰**（目标 Goal / 对象 Object / 范围 Scope / 歧义 Ambiguity 均无 `❌` 与实质 `⚠️`）→ 用一句话复述你的理解，然后**直接进入探索**；不输出校验表格、不要求用户确认
- **不明确**（任一维 `❌` 或存在实质 `⚠️`）→ 执行 Step 3，并在 Step 4 **强制停止等待确认**
- **软不明确**（仅细节级歧义，不涉及范围 / 行为契约 / 验收标准）→ 记为 `[假设]` 并继续，不进入 Step 3

**Step 3 — 提示词优化**（仅不明确分支）

- **不篡改用户原始意图**：只做结构化与约束补全，绝不擅自增加用户未提出的需求
- 推断补齐的内容标 `[推断]`，无法推断的内容标 `[待确认]`；禁止把猜测写成既定事实
- 输出两部分：`【优化后提示词】`（目标 / 对象 / 范围 / 约束 / 验收 / 已知歧义）+ `【优化说明】`（改了哪里、为什么）
- 列出仍需用户补充的信息项

**Step 4 — ⛔ GATE: 确认门（强制停止）**

> **这是一个确认门。本次响应 MUST 到此结束，不得继续任何后续步骤。**

- 呈现 `【优化后提示词】` 与 `【优化说明】` 后**立即结束本次响应**
- 用户确认前 MUST NOT 进入探索、创建探索文件、扫描代码库或发起追问
- 出口有四条，不得只认一条：① 用户确认 → 以优化版为基线；② 用户修改 → 以修改版为基线；③ 用户拒绝优化 → 记录原始提示词，按其原有理解继续；④ 用户显式授权按推断继续（如"你按你的判断来"）→ 将推断项标 `[推断]` 记入基线后继续。**MUST NOT 反复要求确认而陷入等待死循环。**

**Step 5 — 落盘提示词基线**

- 将「原始提示词」与「确认后的提示词基线」一并写入探索产物的 `## 提示词基线` 段（保留原始提示词供审计）
- 下游（提案 / 设计 / 规格 / 任务）以**提示词基线**为唯一语义来源；基线变更 MUST 回到本门重新确认

**入口形态适配**

- 校验对象 = 用户**最终提供**的需求描述：调用未携带描述时，先交互收集，再以收集后的描述执行本门；**MUST NOT 对空输入执行校验**
- 输入为**变更名**时，以该变更的既有制品为校验与探讨对象，MUST NOT 把变更名本身当作需求提示词评估清晰度
- 已存在经用户确认的提示词基线时（尤其上游已完成本门），**直接通过，不重复校验或再次要求确认**

**本技能内的执行要求**：

- 门的位置固定在此处：探索文件已创建（1.1），而 CONTEXT.md 检查（1.1.5）、代码库扫描（1.2.1）与 grill 追问（1.3）均在其后
- 不明确分支的确认门是**澄清门（确认 WHAT）**：用户确认或修改前 MUST NOT 推进到 1.1.5 及之后的任何步骤
- 校验结论（原始提示词 + 确认后的提示词基线）写入探索文件 1.2 结构中的 `## 提示词基线` 段

### 1.1.5 CONTEXT.md 启动检查（强制检查点）

**⚠️ 强制：Phase 1 开始时、追问开始之前执行 CONTEXT.md 检查**

1. 用 Glob 或 Read 工具**检查 `openspec/CONTEXT.md` 是否存在**
2. **若存在**：读取全部既有术语并注入 exploration.md 术语表 段
   - 所有提问沿用既有术语（不重新定义）
3. **若不存在**：在 exploration.md 术语表 段记录"无既有术语表 — 将在探索中创建"
   - 标记任务跟踪项：`- [ ] Phase 1: 创建 CONTEXT.md`

**强制检查点**：
- 进入 1.3 追问之前，系统 MUST 检查 CONTEXT.md 是否存在
- CONTEXT.md 存在时，MUST 在首次提问前把术语载入 exploration.md

### 1.2 初始化结构化格式

写入含增强段的初始文件结构：

```markdown
## Background

<User's initial description and context>

## 项目规则基线

<!-- 1.1.1 强制产出：规则源枚举 + 存在性 + 读取状态 + 关键约束摘要 -->
<!-- 源缺失写「不存在」；全部缺失写「无规则源」 -->

| 源 | 存在 | 读取 | 关键约束摘要 |
| :--- | :--- | :--- | :--- |
| <.iagent/config.yaml 等> | <是/否> | <已读/未读> | <摘要> |

## 项目技能基线

<!-- 1.1.1.5 强制产出：技能枚举 + 存在性 + 读取状态 + 完整性 + 关键约束摘要 -->
<!-- 配置为空写「无技能配置」 -->

| 源 | 存在 | 读取 | 完整性 | 关键约束摘要 |
| :--- | :--- | :--- | :--- | :--- |
| <.iagent/skills/...> | <是/否> | <已读/未读> | <ok/incomplete/null> | <摘要> |

## 提示词基线 (Prompt Baseline)
**原始提示词**: <用户最初提供的原文，未经改写>

**确认后的提示词基线**: <经 1.1.2 校验门确认的版本；清晰输入时即原始提示词本身>

> 下游（提案 / 设计 / 规格 / 任务）以提示词基线为唯一语义来源；基线若变更 MUST 回到 1.1.2 重新确认。

## 功能流程图

<!-- 1.5.5 强制产出：Mermaid flowchart TD 承担顺序与分支骨架，节点 id N<序号> 在图中与表中 MUST 稳定一致 -->
<!-- 初始为空；探索分析完成后由 1.5.5 填写并经流程最终确认门确认 -->

| 节点 | 操作 | 触发条件 | 证据位置 | 异常路径 |
| :--- | :--- | :--- | :--- | :--- |
| N1 | <操作> | <前置条件，无则 "—"> | <文件:行 或 类.方法；新建功能标 [新建] + 预期产物> | <失败去向 → N<id>，无则 "—"> |

> 确认后的流程图 = **流程基准**（独立于提案自身的交叉验证锚点）；未经用户确认的流程图 MUST NOT 作为提案的生成锚点。
> 提案 / 验证阶段发现遗漏节点 MUST 回到 1.5.5 更新并重新确认，MUST NOT 在 tasks.md 中静默补节点。

## 功能实现细节

<!-- 按功能点 / 操作节点逐项捕获实现要素；证据位置填 文件:行 或 [新建]/[推断]/[待确认] -->
| 功能点 / 操作节点 | 触发入口 | 输入输出 | 前置校验 | 核心处理步骤 | 数据读写 | 状态变更 | 失败处理 / 错误码 | 边界与并发 | 依赖与调用方 | 可观测性 | 测试要点 | 证据位置 |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| <功能点> | <入口> | <入参/出参> | <校验> | <步骤> | <读写> | <变更> | <错误码/回滚> | <边界/并发> | <依赖/调用方> | <日志/指标> | <测试点> | <文件:行 或 [新建]/[推断]/[待确认]> |

> 维度不适用（纯文档 / 纯配置 / 概念探讨）时：本段写固定字面量 `无`，MUST NOT 虚构内容。
> 不可改写片段（顺序保证 / 否定式需求 / 数值型默认值）逐条写入 `## 硬约束` 并带 `source: D<n>`。
> 信息不足项标 `[待确认]` / `[推断]` 并进入 `## Pending`；存量探索文件无本段时消费方记 WARN 并按「无」处理。

## Analysis (optional - if analysis run)

### Exploration Depth
- tier: <light | standard | deep>
- reason: <分级依据>
- evidence: <文件:行 / [推断]>

### Security Findings
<Security vulnerabilities from Semgrep>

### Architecture Flow
<Call chains and symbols from CodeGraph>

### Business Flow
<Process steps from CodeGraph>

### Identified Symbols
<Symbols for Phase 2 Impact Analysis>

## Codebase Findings

### Discovered Files
- <file-path>: <relevance-reason>

### Identified Symbols
- <symbol-name> (<file-path>:<line>): <reason>

### Pattern Matches
- <pattern-name>: <example-location>

## Questions

<Empty initially - accumulates Q&A>

## 术语表

| 术语 | 定义 | 避免使用 |
|------|------|---------|
<!-- Terms resolved during grilling and written to CONTEXT.md -->
<!-- 探索结束后若确无新术语，在此段写固定字面量：无新术语 -->

## 架构决策

<!-- ADRs created during exploration -->
<!-- 确无 ADR 时在此段写固定字面量：无 ADR -->
- ADR-0001: <title> — <summary>
  File: `openspec/docs/adr/0001-<slug>.md`

## 边界场景

<!-- Boundary scenarios constructed for each decision -->
- [ ] <scenario description>

## Decision Process

### Decision: <topic>
**Options Considered**:
- Option A: <description>
- Option B: <description>

**Pros/Cons**:
- Option A: <pros> vs <cons>
- Option B: <pros> vs <cons>

**Chosen**: Option A
**Rationale**: <reason>

## Decisions

<!-- Empty initially - accumulates confirmed choices -->
<!-- 每条决策 MUST 带稳定 id D<n>；id 一经分配 MUST NOT 复用、重排或删除后重编号 -->
<!-- 确无决策时在此段写固定字面量：无决策 -->

## 硬约束

<!-- 每行一条不可改写片段（顺序保证 / 否定式需求 / 数值型默认值），带 source: D<n>；确无时写固定字面量：无硬约束 -->
- <不可改写片段逐字> — source: D<n>

## Scope Changes

<!-- Tracks scope changes during exploration -->
| 变更时间 | 变更类型 | 变更描述 | 原因 |
|---------|---------|---------|------|
| <!-- expand/shrink/pivot --> | <!-- description --> | <!-- reason --> |

## Pending (enhanced)

### For Phase 2 Impact Analysis
- <Symbol name> (<File location>) - Priority: HIGH
- <Other project symbols from 1.2.1.5 Agent scan, prefixed with project path> - Priority: MEDIUM

### Security Concerns
- <Vulnerability type>: <Affected area> - Fix: <Approach>

### Business Validation
- <Validation question>: <Context>

### Unresolved Decisions
- <Decision pending confirmation>

## Implementation Deep-Dive (条件性显示 — 深度分析触发时出现)

### Design Rationale
<!-- Why this implementation was chosen — from code comments, ADRs, design docs -->
<!-- No findings -->

### Constraints
<!-- Hard constraints that shaped the design — from config files, linter rules -->
<!-- No findings -->

### Trade-offs
<!-- Multi-option trade-off analysis — from TODO/FIXME/HACK comments -->
<!-- No findings -->

### Pattern Usage
<!-- Design patterns in use — from class/interface structure -->
<!-- No findings -->

### Historical Context
<!-- Design evolution — from git log --follow, git blame, CHANGELOG -->
<!-- No historical data available -->

### Implicit Assumptions
<!-- Undocumented assumptions — from type guards, default values, missing null checks -->
<!-- No findings -->
```

**分节指南**：
- **Codebase Findings**：记录探索所得（文件、符号、模式）
- **Decision Process**：跟踪决策演进及其理由
- **Pending**：按类型归类，供 Phase 2 关注

### 1.2.0.5 能力级探索记忆注入（强制检查点）

**⚠️ 强制：追问开始之前注入能力级探索记忆**

结构化格式初始化之后：

1. 从用户主题**推断涉及的能力**
   - 用 Glob 工具扫描 `openspec/specs/` 目录获取模块名
   - 把主题关键词与模块名匹配（与变更命名时的模块识别同一逻辑）

2. **检测能力记忆文件**
   - 对每个涉及的能力 `<capability>`，检查 `openspec/specs/<capability>/explorations.md` 是否存在（用 `path.join()`）

3. **注入记忆（文件存在时）**
   - 读取该文件，把历史 Decisions、术语 与 边界场景 注入探索上下文
   - 把摘要写入 exploration.md 的 `## Codebase Findings` 段下 "### Capability Exploration Memory (injected)" 子段
   - 标有 `已过时（由 <change-name> 取代）` 的段落仅作历史参考 — 取代它的变更的决策才是当前有效决策

4. **无记忆文件时**
   - 记录："无能力级探索记忆 — 全新探索"
   - 按常规探索继续

**强制检查点**：
- 进入追问之前，系统 MUST 执行能力记忆检测
- 首次提问前，注入的记忆 MUST 反映到 exploration.md

### 1.2.1 强制 CodeGraph 基础扫描（强制检查点）

**⚠️ 强制：追问开始之前执行 CodeGraph 基础扫描**

结构化格式初始化之后，系统 MUST 执行强制的 CodeGraph 基础扫描：

0. **探测 CodeGraph 可用性（能力探测顺序，不是单一工具硬约束）**：

   **CodeGraph 能力探测（按顺序尝试，三条通道任一成功即视为可用）**：
1. 先调用 MCP 具名工具（`codegraph_explore` / `codegraph_status` 等）——能返回结果即视为可用；
2. 若 MCP 具名工具未暴露，改看 `codegraph_explore` 返回的**时效横幅**（含索引构建/滞后提示）——横幅存在即视为可用；
3. 若前两条通道均不可得，再经 Bash 运行 `codegraph status --json`——命令成功并返回 JSON 即视为可用。
- **工具名缺失 ≠ 索引不可用**：某一通道在当前宿主不存在，只说明该通道不可用，MUST NOT 据此断言索引未初始化。
- MUST NOT 用「`.codegraph/` 目录是否存在」判定索引可用性（点号目录的 Glob 存在假阴性）；目录存在性不构成可用性判据。

   可用时：继续使用下面的 CodeGraph 工具。
   三通道全部不可用 → 记录 "CodeGraph 不可用 — 降级到 Glob/Grep" 并跳到下面的降级路径。
   Grep/Glob 是最后手段，**只有**在能力探测三通道全部失败后才允许使用 —— 绝不作为跳过 CodeGraph 的捷径。

   **CodeGraph 锁阶梯（四类锁产物 + 日志时间戳；误删活跃锁会损坏索引）**：
1. **采集**：读取 `.codegraph/` 下四类锁产物 —— `codegraph.lock`（**裸 PID 文本**）、`writer.pid` / `rebuild.pid` / `daemon.pid`（**JSON**）；并读取 `.codegraph/daemon.log` 的**尾部**（至多 200 行，MUST NOT 全量读取）。
2. **判定**：按 `src/core/codegraph-state.ts` 的 `evaluateCodegraphLock(snapshot)` 结论分流（`readCodegraphSnapshot` 负责采集，`fs` / 存活探测可注入）。MUST NOT 由模型逐步推理替代该判定。
3. **三元一致性**：判 `healthy-writer` MUST 同时满足 ① 锁记录 PID 存活；② `daemon.log` 中存在该 PID 的最近记录；③ 该记录时间戳与锁记录 `startedAt` 差 **≤ 60 秒**。任一不满足 → `stale-suspect`（PID 复用 / 历史残留）。日志按 PID 过滤取最近一条，MUST NOT 取全文件最后一行。
4. **解析失败**：`writer.pid` 的 JSON 解析失败 / `pid` 非正整数 / `ready:false` → `stale-suspect`；MUST NOT 删除该文件。
5. **`unlock` 语义**：`codegraph unlock` 删除 `codegraph.lock` 并清理陈旧 daemon 产物，**不删除 `writer.pid`**（其死 PID 由 CodeGraph 下次 acquire 自愈）。MUST NOT 把「`writer.pid` 不存活」写成 unlock 的触发条件。
6. **判定失败非阻断**：锁快照采集失败或判定不可得时，按 `stale-suspect` 只读复用并记 WARN，MUST NOT 中止技能主流程。
7. 判占用是显式路径读取（失败即视为无锁），与「MUST NOT 用 `.codegraph/` 目录存在性判索引可用性」是两条独立判据，MUST NOT 混用。

- 判定入口：可经 `iagent codegraph status --json` 获取与 `evaluateCodegraphLock` 一致的确定性结论（需 `Bash(iagent:*)` 权限）。

**六态分流（完整形态）**：
| lockState | 语义 | 动作 |
| :--- | :--- | :--- |
| `healthy-writer` | 锁记录 PID 存活 + 日志同 PID 时间戳一致（三元一致性通过） | 只读复用既有索引；禁止 unlock / sync |
| `stale-suspect` | PID 复用、时间戳不符或解析失败（证据不足以证明活跃） | 只读复用；查询失败降级 Glob / Grep + WARN；**禁止 unlock、禁止删除任何锁产物** |
| `rebuild-in-progress` | `rebuild.pid` 的 PID 存活（`codegraph index` 重建中） | 等待后重试**一次**；仍失败记 `skipped-lock` + 降级；禁止 unlock |
| `stale-recoverable` | `codegraph.lock` 的 PID 已死且无任何存活写者 | 执行 `codegraph unlock` **恰一次** + 重试读取一次；仍失败记 `skipped-lock` + 降级 |
| `stale-cleanable` | 存在已死 PID 的锁产物且无任何存活写者 / 索引锁 / daemon / 重建意图 | 执行 `iagent codegraph cleanup --json` **恰一次** + 重试判定一次；仍失败记 `skipped-lock` + 降级 |
| `no-lock` | 四类锁产物全部缺失（纯 CLI 首次使用） | 可按需执行 `codegraph sync` **恰一次**；失败只记 WARN |

   **CodeGraph 调用纪律（主通道优先，串行执行）**：
1. **主通道**是 `codegraph_explore`（文件结构发现 / 符号定位 / 任务级上下文均可用一次自然语言查询完成）；`codegraph_impact` 为**可选增强**；
2. `codegraph_files` / `codegraph_search` / `codegraph_context` / `codegraph_node` / `codegraph_callers` / `codegraph_callees` 为「**宿主暴露时可选**」通道：缺失时改用主通道，MUST NOT 记为「索引不可用」，MUST NOT 反复调用缺失工具；
3. **一次广查询优先**：多符号或多主题合并为一次 `codegraph_explore`；单次查询 `maxFiles` 默认不超过 12；
4. **串行**：同一时刻只发一个 CodeGraph 调用；需要多次查询时串行执行，MUST NOT 并行发起多个调用（并发正是 busy 排队的来源）。

   **CodeGraph busy 阶梯（排队不是错误，也不是索引不可用；耗尽即跳过，不阻塞流程）**：
1. 识别 `busy serving other concurrent requests` 一类排队文案时，**等待 5–10 秒**；
2. 重试**同一调用**（同一查询参数），至多 **2 次**（合计至多 3 次调用，MUST NOT 超出）；
3. 仍 busy → 该 CodeGraph **步骤**记为 `skipped-busy`，改用内置工具（Glob / Grep）补足该步骤所需信息并记 WARN，**随后继续流程**；Glob / Grep 也无法覆盖时，该步骤结论记「未覆盖（CodeGraph busy 跳过）」，MUST NOT 据此停止或反复重试；
4. MUST NOT 因 busy 判「索引不可用」，MUST NOT 执行 `codegraph unlock` 或显式 `codegraph sync`；同一会话内已记 `skipped-busy` 的同类调用 MUST NOT 再次发起（避免重复排队）。
5. **锁冲突 MUST NOT 判为 busy**：失败文案含 `CodeGraph database is locked by another process` 或 `CodeGraph index rebuild is in progress` 时，按**锁阶梯**重新判定并分流（见 `CODEGRAPH_LOCK_CONFLICT_PATTERNS`），MUST NOT 走本阶梯的「重试 2 次后静默降级」路径。

   **CodeGraph CLI 边界（子命令白名单）**：
1. CLI 仅允许 `codegraph status --json` / `codegraph unlock` / `codegraph sync`（后两者受锁阶梯约束）；锁状态查询与陈旧锁产物清理 MAY 经 `iagent codegraph status --json` / `iagent codegraph cleanup --json` 执行（需 `Bash(iagent:*)` 权限，无权限技能 MUST NOT 调用）；
2. MUST NOT 把 MCP 工具名当 CLI 子命令：`codegraph search` / `codegraph files` / `codegraph context` / `codegraph impact` 均**不存在**；
3. 遇 `unknown command` → 立即改用 MCP 主通道完成该次检索，MUST NOT 重试同类 CLI 子命令。
4. **`unlock` 触发条件与效果**：仅当 `codegraph.lock` 的裸 PID 已死且无任何存活写者（`lockState=stale-recoverable`）时执行**恰一次**；它删除 `codegraph.lock` 并清理陈旧 daemon 产物，**不删除 `writer.pid`**（死 PID 由 CodeGraph 下次 acquire 自愈）。MUST NOT 把「`writer.pid` 不存活」当作 unlock 的触发条件。
5. **`sync` 触发条件**：仅当 `lockState=no-lock`（确认无 daemon 且无写锁）时按需执行**恰一次**；`healthy-writer` / `stale-suspect` / `rebuild-in-progress` 时 MUST NOT 显式 sync。
6. **`cleanup` 触发条件与效果**：`lockState=stale-cleanable` 或任务操作收尾时执行 `iagent codegraph cleanup --json` **恰一次**；仅删除可证明已死 PID 的锁产物，存活与不可解析产物一律保留；不发送终止信号、不停止存活 daemon。

   **CodeGraph 步骤可跳过（统一出口）**：
- 以下任一情形，该 CodeGraph 步骤 MUST 记为 `skipped-*` 并**继续主流程**，不得停止、不得反复重试：`skipped-busy`（busy 阶梯耗尽）/ `skipped-lock`（锁阶梯不可解）/ `skipped-unavailable`（能力探测三通道全失败）；
- 跳过 MUST 在产物中留痕（一行：步骤名 + 跳过原因 + 降级所用工具），使「没查到」与「项目中确实没有」可区分；
- 跳过 MUST NOT 被表述为「已完成 CodeGraph 检查」；
- 同一会话内对同一 CodeGraph 步骤至多发起一轮完整阶梯，后续同类步骤直接复用该次跳过结论，MUST NOT 重复排队。

1. 用 **主通道 `codegraph_explore`** 扫描项目文件结构并检索相关符号（**单次广查询**：多主题合并为一个查询，MUST NOT 并行或拆分）；busy 阶梯耗尽即记 `skipped-busy`，改用 Glob / Grep 完成该步骤，探索 MUST NOT 因此停止
   - 一次自然语言查询同时获取：相关文件树、符号及其 `file:line`、关键代码
   - 识别与探索主题相关的目录与文件 → 写入 `## Codebase Findings > Discovered Files`
   - 记录发现的符号及其 file:line 位置 → 写入 `## Codebase Findings > Identified Symbols`
   - 宿主同时暴露 `codegraph_files` / `codegraph_search` 时 MAY 追加使用；缺失时 MUST NOT 记为不可用

2. **任务级上下文**延后到 1.4（追问之后、任务描述更清晰时），届时再用一次 `codegraph_explore` 获取。

3. 在探索文件中**记录扫描结果**：
   ```markdown
   ## Codebase Findings

   ### Discovered Files
   - <file-path>: <relevance-reason>

   ### Identified Symbols
   - <symbol-name> (<file-path>:<line>): <reason>

   ### Pattern Matches
   - <pattern-name>: <example-location>
   ```

**降级（回退，最后手段）**：**只有**在能力探测三通道全部不可用（未初始化或报错）后才允许：
- 文件结构发现降级到 Glob 工具
- 符号检索降级到 Grep 工具
- 在探索文件中记录："CodeGraph 不可用 — 已用 Glob/Grep 降级"

**强制检查点**：
- 进入 1.3 追问之前，系统 MUST 执行基础扫描
- CodeGraph 与 Glob/Grep 都失败时，系统 MUST 告警但不阻塞
- 继续之前 MUST 把扫描结果写入探索文件

**分析结果复用与查询纪律（共享规则，参见 `src/core/templates/explore-analysis.ts`）**：

- 1.2.1 基础扫描的一次 `codegraph_explore` 广查询结果 SHALL 写入 `## Codebase Findings` 并供 1.2.3 深度分析与 1.4 分析复用；
- 1.2.3 / 1.4 默认复用已有结果，仅对未覆盖缺口发起增量查询；**同一符号 MUST NOT 在 1.2.1 / 1.2.3 / 1.4 重复发起 CodeGraph 查询**；
- 复用范围与跳过 / 降级（`skipped-busy` / `skipped-lock` / `skipped-unavailable` / WARN）SHALL 在 exploration.md 留痕；
- CodeGraph 不可用 / busy / 锁冲突时仍按既有探测、锁阶梯与 busy 阶梯出口降级，复用规则 MUST NOT 阻塞降级或重复排队。

### 1.2.1.5 多项目 CodeGraph 扫描（条件触发 — 检测到其他项目路径时执行）

> 完整细则见 `references/multi-project-scan.md`；检测到其他项目路径时 MUST 先 `Read` 该文件。

### 1.2.2 智能判定：新增功能 vs 修改既有代码

**目的**：判断是否触发深度分析（`codegraph_explore` + `codegraph_impact`）。

**判定逻辑**：
1. **分析用户输入关键词**中的修改意图（共享关键词源 `src/core/templates/explore-analysis.ts`，中英文双写）：
   - 修改意图（modify、update、change、edit、refactor、enhance、优化、修改、调整、增强、重构、改进）→ 触发深度分析
   - 新增意图（add、create、new、introduce、implement、新增、添加、增加、引入、实现）→ 可跳过深度分析

2. **与 CodeGraph 发现结果交叉核对**：
   - 基础扫描找到相关既有符号 → 很可能是修改既有代码
   - 基础扫描未找到相关符号 → 很可能是新增功能

3. **判定**：
   - **检测到修改既有代码**：系统 MUST 触发深度分析钩子
     - 执行 `codegraph_explore` 做深潜
     - 执行 `codegraph_impact` 分析影响半径
     - 把结果记入 `## Implementation Deep-Dive` 段
   - **纯新增功能**：跳过深度分析，仅保留基础扫描结果
   - **无法确定**：默认触发深度分析（更安全）

4. 在探索文件中**记录判定**：
   ```
   ## Analysis
   ### Deep Analysis Trigger
   - Triggered: Yes/No
   - Reason: <detection rationale>
   - Scope: <affected symbols/files>
   ```

### 1.2.2.5 探索深度分级（强制检查点）

**⚠️ 强制：delegated 模式在 1.2.2 判定后执行确定性探索深度分级，结论写入探索文件 `## Analysis > ### Exploration Depth`（`tier` / `reason` / `evidence`）并随探索回执携带 `depthTier`。**

| 强度 | 判定依据（按序命中） | 行为差异 |
| :--- | :--- | :--- |
| 深度（deep） | 命中 Depth.Deep 关键词；影响范围跨模块；或「修改既有代码 + 命中既有符号」 | 1.2.3 深度分析、1.3.4.5 实现细节镜头与 1.4.5 实现深潜全部强化执行 |
| 标准（standard） | 输入含糊；新增/修改意图未知；命中既有符号；其他证据不足 | 执行 1.2.1 基础扫描 + 常规 1.2.3 / 1.4 分析（复用 1.2.1 结果，仅缺口增量） |
| 轻量（light） | 纯新增功能且基础扫描未命中既有符号；或纯文档 / 纯配置 / 概念探讨且未命中关键词类目 | 复用既有结论，跳过重复深潜；1.2.3 / 1.4.5 可跳过并在 `## Exploration Depth` 记录「跳过原因」；未命中类目时显式记「无」 |

**硬约束**：轻量路径 MUST NOT 跳过规则 / 技能基线、纸迹校验与 1.5.5 流程最终确认门；分级证据不足 MUST 取标准或深度保守侧；存量探索文件无分级声明时记 WARN 并按「标准」处理（MUST NOT 回溯迁移旧文件或静默降级为轻量）。

### 1.2.3 CodeGraph 深度分析（条件触发 — 基于触发器）

**触发**：1.2.2 检测到修改意图，或检测到 Scope.Modify 关键词时。

触发后执行深度分析（**可选增强，按 CodeGraph 统一出口处理**）：
- **复用优先**：默认复用 1.2.1 的广查询结果，仅对未覆盖缺口做增量查询；同一符号 MUST NOT 重复查询（共享规则见 `src/core/templates/explore-analysis.ts`）。
1. `codegraph_explore` — 对具体符号做深度探索（**与第 2 步合并为一次广查询**：核心符号合并进同一查询，MUST NOT 拆成多次串行调用）
2. `codegraph_impact` — 分析受影响符号的影响半径（**仅宿主暴露时**；缺失或 busy 耗尽即记 `skipped-busy` / `skipped-unavailable`，影响半径改由 Grep 引用计数估算并标注「估算」，MUST NOT 据此阻塞探索）
3. 把结果写入 exploration.md 的 `## Implementation Deep-Dive` 段；被跳过的步骤 MUST 在该段留痕

**范围控制**（按触发级别）：
- 🔴 自动（Scope.Modify）：全部 6 个分析维度，最多 10 个核心符号
- 🟡 提示（Scope.Add）：理由 + 约束 + 假设，最多 10 个核心符号
- 🟢 手动（Depth.Deep）：由用户选定维度

### 1.2.4 扫描后更新探索文件

基础扫描（以及触发时的深度分析）之后：
1. 用发现的所有文件与符号更新 `## Codebase Findings` 段
2. 用架构与业务流发现更新 `## Analysis` 段（含 `### Exploration Depth` 分级结论）
3. 用识别出的符号更新 `## Pending > For Phase 2 Impact Analysis`
4. 若执行了 1.2.1.5 多项目扫描，把其结果并入 Codebase Findings 段的 `### Other Project Findings` 下
5. 记录："CodeGraph 扫描完成 — 发现 <N> 个文件、<M> 个符号"
6. **任务后状态归还**（基础扫描与 1.4 深度分析完成后各执行一次）：

   **CodeGraph 任务后状态归还（强制；任务操作完成后执行）**：
- 读取 / 更新 / 同步 / 状态更新等 CodeGraph 任务操作结束后，执行一次 `iagent codegraph cleanup --json` 并记录结果（`removed` / `preserved` / `skipped`）；
- 仅清理可证明已死 PID 的陈旧锁产物（`writer.pid` / `daemon.pid` / `rebuild.pid` / `codegraph.lock`）；存活写者与不可解析产物一律保留，不发送终止信号、不主动停止存活 daemon；
- 清理失败 / 竞态 / 不可判定只记 WARN，MUST NOT 阻断主流程，也 MUST NOT 表述为「状态已归还」；无陈旧产物时为 no-op（`removed: []`）。

### 1.3 Grill-With-Docs 追问

> 完整 grill 问题库与 L1-L5 细则（含批量确认规则）见 `references/grill-playbook.md`；执行 1.3 前 MUST 先 `Read` 该文件。

### 1.4 关键词检测与分析

> 完整关键词分析与实现深潜细则见 `references/deep-analysis.md`；执行 1.4 前 MUST 先 `Read` 该文件。

### 1.5 更新探索文件

**每轮交流之后，按顺序执行以下步骤**：

**Step 1 — 写入 CONTEXT.md（术语已定则强制）**：
- 本轮若敲定某术语，MUST 立即写入 `openspec/CONTEXT.md`
- 使用格式：`**<Term>**: <definition>\\n_Avoid_: <synonyms>`
- CONTEXT.md 不存在时，此时惰性创建

**Step 2 — 更新 exploration.md 各段**：

| 内容类型 | 段落 |
|--------------|---------|
| 用户原始输入 | Background |
| 分析结果（若已运行） | Analysis |
| 已定术语（来自 CONTEXT.md） | 术语表 |
| AI 提问 + 用户回答 | Questions |
| 新建的 ADR | 架构决策 |
| 构造的边界场景 | 边界场景 |
| 已确认的选择 | Decisions |
| 未决项 | Pending |

使用 Markdown 格式，语法规范。

### 1.5.5 功能流程图与流程最终确认门（强制检查点）

**⚠️ 强制：探索分析完成后必须强制产出功能流程图，并经流程最终确认门确认后才进入 1.6。**

触发点：1.3 grill L1-L5 与 1.4 关键词分析均已执行、1.5 探索文件已更新之后。本制品是**强制产出**——不因"本次判定无流程"而跳过，也 MUST NOT 留空。

**纸迹三项校验（1.5.5 前置，强制）**：在呈现流程图与执行流程最终确认门**之前**校验三项纸迹产物：

1. `## Decisions` 非空，或段内写有固定字面量 `无决策`
2. `## 术语表` 非空，或段内写有固定字面量 `无新术语`
3. `## 架构决策` 有 ADR 记录，或段内写有固定字面量 `无 ADR` 并已复核 ADR 三条件

**实现细节完整性核对（1.5.5 前置，强制）**：同步核对探索产物 `## 功能实现细节` 段：按功能点清单逐项确认实现要素与证据位置（`文件:行` 或 `[新建]`/`[推断]`/`[待确认]`）齐备；维度不适用时须有显式「无」。缺项 MUST 并入本节流程最终确认门呈现（给出「补写 / 显式声明无」两种处置），MUST NOT 新增阻塞确认门或单独用户停顿；存量探索文件无该段时记 WARN 并按「无」处理，MUST NOT 阻断或回溯迁移。

**探索产物自检（1.5.5 前置，强制；与纸迹三项校验、实现细节完整性核对同轮）**：

1. **结构**：`## Decisions` 每条非空决策带稳定编号 `D<n>`（存量无 id 时记 WARN 并提示补写 / 显式声明无）；
2. **证据锚点**：关键结论带 `文件:行`（或 类.方法）证据，或标 `[新建]` / `[推断]` / `[待确认]`；无法追溯证据且未标注者计缺项；
3. **术语同步**：`## 术语表` 中的术语已同步到 `openspec/CONTEXT.md`（同名定义不一致须已显式裁决）；
4. **硬约束来源**：`## 硬约束` 每行带 `source: D<n>` 且对应 `D<n>` 存在于 `## Decisions`；段内写有固定字面量 `无硬约束` 为合法终态（MUST NOT 判缺项）；
5. **Pending 呈现**：`## Pending` 中未决项（`### Unresolved Decisions` 非空、`### Business Validation` 存在未回答问题、或正文含未消解的 `[待确认]`）MUST 在流程最终确认门中逐条列出并等待用户处置，MUST NOT 静默忽略；`### For Phase 2 Impact Analysis` 符号清单是 Phase 2 交接输入，不要求回答、不列入未决项、不阻断完成判定；
6. **流程图-实现细节一致性**：`## 功能流程图` 每个节点的证据位置 MUST 非空，并与 `## 功能实现细节` 按功能点的证据一致（缺对应行须显式声明「无」）。

缺项 MUST **并入既有流程最终确认门呈现**（逐条列出并给出「补写 / 显式声明无」处置），MUST NOT 新增阻塞确认门或单独用户停顿；自检通过时 `paperTrailStatus` 记 `complete`，缺项记 `incomplete`（既有纸迹三项校验与实现细节完整性核对语义保持不变）。

- 三项「显式『无』」MUST 使用上述固定字面量写在对应段落内；散文式免责表述 MUST NOT 被视为显式声明
- 同时把已确认决策中的不可改写片段（顺序保证 / 否定式需求 / 数值型默认值）逐条写入 `## 硬约束` 段：每行一条，带 `source: D<n>`；确无此类片段时写入固定字面量 `无硬约束`；该段 MUST NOT 留空，MUST NOT 由 propose 从散文反向猜测
- 校验结论 MUST **并入既有的流程最终确认门呈现**（缺失项逐条列出并给出「补写 / 显式声明无」两种处置）；MUST NOT 新增阻塞确认门，MUST NOT 改变门白名单与门预算，MUST NOT 单独形成一次用户停顿
- 校验结果记入探索回执 `paperTrailStatus`：三项齐备或显式「无」→ `complete`；任一项缺失 → `incomplete`；无探索文件 → `skipped`（记 WARN，MUST NOT 凭猜测补写）
- 存量探索文件不含 `D<n>` / `## 硬约束` 字段契约时（边界 B3）：记 WARN 并视作「无硬约束」，只对本次及之后新产出的探索文件强制，MUST NOT 阻塞存量变更
- 用户提前结束（边界 B1）：未覆盖的 L4-L5 层级 MUST 在本门内显式列出，并记 `user-shortened` 合法终态，MUST NOT 判定为失败或纸迹缺失

> 功能流程图规则单一源：`src/core/templates/flowchart-gate.ts`（以下为共享 `FLOWCHART_FULL`，与 `references/flowchart-gate.md` 同源；MUST NOT 在协议正文另写第二份副本）。

### 功能流程图

**Step 1 — 生成流程图与节点清单**

把探索发现的业务功能流程固化为探索产物的 `## 功能流程图` 段，由两部分组成：

```mermaid
flowchart TD
  N1[录入申请单] --> N2{校验通过?}
  N2 -- 否 --> N3[提示错误]
  N2 -- 是 --> N4[扣减库存]
  N4 --> N5[写入订单]
  N5 --> N6[发送通知]
```

节点清单表（表头与列以本场景列集为准）：

本场景列集（共 5 列）：节点 / 操作 / 触发条件 / 证据位置 / 异常路径

| 节点 | 操作 | 触发条件 | 证据位置 | 异常路径 |
| :--- | :--- | :--- | :--- | :--- |
<节点 | 操作 | 触发条件 | 证据位置 | 异常路径>

列定义：

| 列名 | 填写要求 | 必填性 |
| :--- | :--- | :--- |
| 节点 | 节点标识，形如 N1 / N2，在流程图与清单表中 MUST 稳定一致 | 必填 |
| 操作 | 该节点完成的操作，业务语义表述（如"扣减库存"） | 必填 |
| 触发条件 | 执行本节点的前置条件；无前置条件时以 "—" 占位 | 可选 |
| 证据位置 | 既有代码标 `文件:行` 或 类.方法；新建功能标 `[新建]` 并写明预期产物 | 必填 |
| 异常路径 | 本节点失败时的去向，用 `→ N<id>` 指向目标节点；无异常分支时以 "—" 占位 | 可选 |

**节点定义与准入规则**：

- **节点粒度** MUST 为**可独立验证的业务操作单元**（一次用户操作 / 一次业务判定 / 一次数据写入 / 一次外部调用）；MUST NOT 细到代码行级，MUST NOT 粗到模块级
- **节点标识** MUST 在 Mermaid 图与清单表中一致；一个功能含多条独立流程时 SHALL 按流程分小节组织（`### 流程 1` / `### 流程 2`），节点标识 SHALL **全局唯一递增**
- **证据追溯是硬约束**：每个节点 MUST 填写证据位置（`文件:行` 或 类.方法）；**新建功能**节点 SHALL 标 `[新建]` 并写明预期产物（新增哪个类 / 页面 / 接口），MUST NOT 要求预测文件路径；**无法追溯证据的节点 MUST NOT 进入清单**——虚假节点会成为提案的生成锚点，把偏差结构化固化，比散文偏差更难发现
- 节点数超过 50 时 SHALL 按子流程分节：主流程图以子流程节点聚合，子流程各自展开清单表

**Step 2 — ⛔ GATE: 流程最终确认门（强制停止）**

> **这是一个确认门。本次响应 MUST 到此结束，不得越过此点继续。**

向用户呈现流程图与节点清单并**立即结束本次响应**；用户确认前 MUST NOT 进入探索完成检测，MUST NOT 将流程图传递给提案阶段。

出口有四条，不得只认一条：

① 用户确认 → 以确认版为**流程基准**
② 用户修改 → 以修改版为流程基准
③ 用户拒绝 → 记录原始流程图与**未确认状态**：提案降级为仅凭探索产物生成，验证的节点覆盖度维度 SKIP
④ 用户显式授权按推断继续 → 将推断节点标 `[推断]` 记入后继续

**MUST NOT 反复要求确认或陷入等待死锁。**

**Step 3 — 落盘与回改规则**

- 流程图与节点清单落盘为探索产物的 `## 功能流程图` 段，随探索文件迁移一并进入变更目录
- 确认后的流程图 = **流程基准**，是独立于提案自身的交叉验证锚点（区别于既有业务步骤维度的"自证"）
- 探索或提案阶段发现**遗漏节点**时 MUST 回到本步骤更新流程图并**重新经用户确认**；MUST NOT 在任务清单中静默补节点——静默补全正是偏差的主要来源
- 流程基准变更 MUST 回到本确认门重新确认

**影响面推理镜头（嵌入既有步骤，非独立制品、非独立停点；细则见 `references/divergence-analysis.md`）**：在 grill L4（跨决策一致性）与 L5（边界场景）中按五维追问 —— 直接影响 / 间接影响 / 契约影响 / 同类场景 / 非功能影响；结论**不新建独立段落**，分别写入 `## Decisions`（决策型）/ `## 边界场景`（非功能与边界）/ `### Impact Analysis`（proposal 符号级影响）与探索侧 `## Pending > For Phase 2 Impact Analysis`。每条 MUST 带 `文件:行` 或 `[推断]` / `[新建]`；确认无影响的维度**不必留痕占位**。与功能流程图**同一轮呈现**、不新增用户停顿，改图时 MUST 重新评估受影响维度并写回容器；存量旧发散段与旧承接小节静默忽略，MUST NOT 报错或要求迁移。

**设计阶段审查镜头（与流程最终确认门同轮呈现，不新增用户停点）**

**设计阶段审查（维度单一源 `src/core/templates/review-dimensions.ts`，细则见 `references/review-dimensions.md`）**

- **接入位置**：探索 1.5.5 流程最终确认门同轮呈现 + 提案 5.1.a 压缩自检：读取 `.iagent/scan-baseline.json` 的 `projectType` / `signals.languages` / `build[].facts`（缺失回退 `.iagent/config.yaml` 的 `context`），按 `resolveReviewPlan()` 解析适用性 + 技术栈审查档案，按栈附加检查项检查设计面（数据库表 / 事务 / 索引、API 契约、MVC 分层、鉴权与安全设计、依赖选型）；结论并入既有容器，MUST NOT 新增用户停点
- **阻断阈值**：P0（必须修复） 阻断；其余分级仅记录
- **证据要求**：每条发现 MUST 带 `文件:行`（或制品章节锚点）与触发场景；无证据的发现不计级
- **适用性**：`not-applicable` 维度不计入分母、不判缺陷；判定由 `resolveReviewApplicability()` 给出

审查维度（R1-R9，逐维检查项见 references）：

- **R1 正确性** — 逻辑错误、边界条件、空值与异常分支、状态机完整性
- **R2 前端实现** — 页面结构、组件用法、交互状态、表格分页弹窗、文案与 i18n
- **R3 后端服务** — 请求入口分层、参数校验、事务边界、鉴权落点、错误处理与外部依赖
- **R4 数据库** — SQL 参数化、事务、索引影响、批量操作、迁移与方言兼容
- **R5 数据安全** — 数据分类与敏感字段、脱敏与最小必要、日志与导出、存储加密与访问控制
- **R6 通用安全** — 注入、越权与认证、CSRF/XSS、依赖与反序列化、密钥与凭据处理
- **R7 性能** — 循环内 I/O、重复计算、集合容量、不必要的对象创建与缓存策略
- **R8 可维护性与规范** — 命名、职责单一、重复代码、魔法值、规范符合度与文档一致性
- **R9 兼容性** — 运行时与语言版本、浏览器与数据库方言、契约向后兼容、配置兼容

> 设计阶段审查前 MUST 读取 `.iagent/scan-baseline.json` 的 `projectType`、`signals.languages` 与 `build[].facts`（缺失时读 `.iagent/config.yaml` 的 `context` 文本），按 `resolveReviewPlan()` 同一规则解析「审查适用性计划」（维度适用性 + 技术栈审查档案），并按 `references/review-dimensions.md` 的逐栈附加检查项检查适用维度的设计面（数据库表 / 事务 / 索引设计、API 契约、MVC 分层、鉴权与安全设计、依赖选型）；技术栈无法判定时回退通用 R1-R9 并记 WARN，MUST NOT 误判维度 `not-applicable`。
>
> 设计阶段审查结论并入既有容器（`## Decisions` / `## 边界场景` / `## Pending`），与流程图、需求发散**同一轮呈现**，不新增停点 / 不新增确认门；MUST NOT 新增第二次用户停顿（门预算保持一个流程级阻塞门）。审查维度定义只在 `src/core/templates/review-dimensions.ts` 维护，技术栈附加检查项只在 `src/core/templates/review-stacks.ts` 与 `references/review-dimensions.md` 维护，MUST NOT 在本正文另写副本。

> **完整流程图细则**见 references/flowchart-gate.md。**仅在流程浮现时**读取全文细则。

**节点证据与回改（补充）**：每节点 MUST 填证据位置——既有代码标 `文件:行` 或 类.方法，**新建功能**节点标 `[新建]` 并写明预期产物；探索或提案阶段发现**遗漏节点**时 MUST 回到 1.5.5 更新并**重新经用户确认**，MUST NOT 在 tasks.md 中静默补节点。**确认前不得推进**：用户确认前 MUST NOT 进入 1.6，MUST NOT 向提案阶段传递流程基准。确认后的流程图 = **流程基准**，随探索文件迁移（Phase 2.3）进入变更目录，由 1.6.6 聚合一致性门与下游 propose / verify 共同消费。

### 1.6 探索完成检测

所有歧义都消解时：
- `## Pending` 中未决项（`### Unresolved Decisions` 非空、`### Business Validation` 存在未回答问题、或正文含未消解的 `[待确认]`）均已回答或为空；
- `### For Phase 2 Impact Analysis` 是 Phase 2 交接输入（受影响符号清单），不要求回答，也不阻断完成判定；
- 用户确认已清晰（或表示 "that's enough"）

**一致性直通（取代过渡确认提示）**：

1. 执行 1.6.5 的 CONTEXT.md 检查点与 1.6.6 的聚合一致性门
2. **两者均通过（决策之间无硬冲突）**：宣告 "校验通过 — 直接生成提案" 并立即进入 Phase 2 —— 不得问 "准备好进入提案了吗？"
3. **检测到硬冲突**：呈现冲突的决策（列出冲突决策对）并询问用户按哪个方向走；冲突解决后才继续
4. grill L1-L5 需求澄清门（1.3.4）仍需等待用户确认；1.7 放弃处理（用户主动停止）保留

### 1.6.5 CONTEXT.md 检查点 — Phase 1 收尾（强制检查点）

**⚠️ 强制：Phase 1 结束前校验 CONTEXT.md**

用户确认探索完成后，系统 MUST 校验 CONTEXT.md：

1. 用 Glob 或 Read 工具**检查 `openspec/CONTEXT.md` 是否存在**

2. **若存在**：校验 exploration.md 术语表 段的全部术语均已写入 CONTEXT.md
   - 写入前 MUST 先读 CONTEXT.md 内容（MUST NOT 在不读取现有文件的情况下直接追加）
   - 与 exploration.md 术语表 段比对
   - 同名术语定义不一致时 MUST 显式裁决（更新定义，或保留旧定义并标注「已过时（由 <change-name> 取代）」）；MUST NOT 静默追加第二条同义条目
   - 有术语缺失于 CONTEXT.md 时自动同步（补写缺失术语）
   - 记录："CONTEXT.md 已校验 — 同步 <N> 个术语"

3. **若不存在**：从 exploration.md 术语表 段自动生成 CONTEXT.md
   - 用全部已定术语创建 `openspec/CONTEXT.md`
   - 格式：`**<Term>**: <definition>\\n_Avoid_: <synonyms>`
   - 记录："CONTEXT.md 已创建 — 来自探索的 <N> 个术语"

4. **兼容性检查**（Task 12.1，已收窄）：无探索文件时（如在既有变更上运行 `iagent:spec-apply`）：
   - 在宣告"无探索文件"之前，至少重试一次路径解析（处理可能被误判为缺失的瞬时路径解析失败）
   - 确认确实无探索文件时：该跳过**仅适用于 CONTEXT.md 检查** —— 记录 WARN（不得静默按 info）："WARN: 跳过 CONTEXT.md 检查：无探索文件"
   - 该跳过**不**扩展到 1.6.6 聚合一致性门（不可豁免的处理见 1.6.6）
   - 不得因该检查点阻塞工作流

**强制检查点**：
- 允许 Phase 1→Phase 2 转换之前，系统 MUST 执行 CONTEXT.md 检查
- CONTEXT.md 缺失且无探索文件时，CONTEXT.md 检查可跳过并记 WARN 日志（非阻塞）；1.6.6 聚合一致性门不可豁免
- 记录全部动作（含跳过）以便追溯

### 1.6.6 聚合一致性门 — Phase 1 收尾（强制检查点）

**⚠️ 强制：Phase 1 结束前做跨决策聚合一致性扫描**

**默认直通语义（非阻断）**: 本门是兜底门——**无硬冲突时自动直通**（记录日志后继续，**不计入用户停顿**），仅在检测到硬冲突时暂停呈现。该门 MUST NOT 被删除（它是 1.3.4 增量 L4 检查的兜底）。

本门是逐决策 L4 检查（1.3.4）的兜底。L4 检查随每个新决策增量执行，并静默标记"无冲突"—— 后期出现的 Scope Changes 可能引入 L4 从未重扫的跨决策矛盾。本门把全部已记录 Decisions 一并读取，捕获这类残留矛盾。**本门不豁免**于 Task 12.1 的"无探索文件"跳过。

1.6.5 的 CONTEXT.md 检查点之后，系统 MUST 执行聚合扫描：

1. 从 exploration.md 的 `## Decisions` 段**读取全部 Decisions**

2. **exploration.md 缺失或 Decisions 段为空时**：
   - 记录 WARN："聚合一致性门：exploration.md/Decisions 为空 — 无可扫描，按空集通过"
   - 不得静默跳过（与 CONTEXT.md 的跳过不同）—— 显式记录"空集通过"
   - 进入 Phase 2

3. **Decisions 非空时**：逐对扫描全部决策，检查三类硬冲突：
   - **技术选型冲突**：如 Decision A 选 SQLite，Decision B 依赖 Postgres 专有特性
   - **依赖方向冲突**：如 Decision A 依赖 B 的产出，而 Decision B 又依赖 A 的产出（循环）
   - **约束互斥**：如 Decision A 要求兼容 IE（不用 ES6+），Decision B 要求 ES6+ 语法

4. **发现硬冲突时**：
   - 暂停并向用户呈现冲突："Decision A <X> 与 Decision B <Y> 冲突 — 按哪个方向走？"
   - MUST NOT 自动裁决或静默继续
   - 把裁决结果记入 exploration.md 的 `## Scope Changes` / `## Decisions`

5. **无硬冲突时**：记录"聚合一致性门通过 — 扫描 <N> 个决策，0 个硬冲突"，并进入 Phase 2

**强制检查点**：
- 系统 MUST 在 1.6.5 之后、1.7 / Phase 2 之前执行本门
- 本门 MUST NOT 借 Task 12.1 的"无探索文件"豁免跳过（该豁免仅限 CONTEXT.md）
- 软不一致（风格、命名）不阻塞；仅上述三类硬冲突阻塞

### 1.7 放弃探索处理

用户说 "abandon"、"stop"、"cancel" 时：
> "删除探索文件还是保留？"
> [删除] [保留]

- **删除**：从 `openspec/explorations/` 移除文件
- **保留**：文件保留以备后用

### 1.8 结构化回执与续跑（delegated 模式）

探索收束后 SHALL 输出结构化回执（`phase` / `status` / 产物位置 / `nextAllowed` / `failure` / `flowBaselineConfirmed` / `paperTrailStatus` / `depthTier`）。其中 `depthTier` 取值 `light` / `standard` / `deep`；`paperTrailStatus` 取值 `complete` / `incomplete` / `skipped`；无探索文件时为 `skipped` 并记 WARN，MUST NOT 凭猜测补写。回执是**中间状态**：当编排器与探索在同一 agent 上下文执行时，收束后 MUST 在同一用户回合内继续编排器的下一阶段，MUST NOT 以回执结束回合；若编排器为独立子代理上下文，则回执返回父级后由父级继续。MUST NOT 自行进入提案或实现。

---

