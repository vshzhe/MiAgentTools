## 探索产物结构化模板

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

## 项目现实基线

<!-- 1.1.1.6 强制产出：README / CLAUDE / AGENTS / docs/project/** / 项目技能（含 implement 约定） -->
<!-- 每条约束须有文档来源与代码证据；无知识文档时写「无文档知识源」并保留代码推断结论 -->

| id | 约束 | 类别 | 文档来源 | 代码证据 | 状态 | 落点 |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| C1 | <项目既有约定 / 复用要求> | <数据访问 / 复用 / 契约 / 安全> | <path#标题> | <path:line> | <已落实 / 代码优先 / 待建立 / 不适用> | <D<n> / 功能点> |

### 已核对未采用
- <path> — <理由>

### 文档漂移
- <无，或逐条列文档路径 / 代码锚点 / 差异>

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

### 复用与约定

<!-- 每个功能点 / 操作节点一行：既有封装与调用方式必须有代码证据；禁止的绕过方式显式列出 -->
| 功能点 / 操作节点 | 关注点 | 既有封装 / 入口与调用方式 | 禁止的绕过方式 | 新抽象理由（确需新建时） | 证据 |
| :--- | :--- | :--- | :--- | :--- | :--- |
| <功能点> | <数据访问 / 事务 / 分页 / 鉴权 / 错误码 / 日志 / 请求封装> | <符号 + 调用示例> | <禁止做法；无则 —> | <无 / 为何既有封装不适用> | <文件:行 或 [新建]/[推断]/[待确认]> |

> 复用结论来源见 `## 项目现实基线`（C 编号）；每个功能点 MUST 有复用结论（无既有封装时写「无，新建并说明理由」）。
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