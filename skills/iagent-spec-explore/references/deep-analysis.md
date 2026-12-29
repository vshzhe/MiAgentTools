### 1.4 关键词检测与分析

在 grill-with-docs 追问之前或期间**扫描用户输入中的关键词**。

> **实现细节探索镜头**：1.4 / 1.4.5 的架构与业务分析以 `references/grill-playbook.md` 的 1.3.4.5 共享镜头（业务维度 / 逻辑维度 / 功能实现细节）为补充视角；维度定义只在 `src/core/templates/grill-impl-detail.ts` 维护，MUST NOT 在本文件另写副本。

#### 关键词检测规则

> 关键词表单一源：`src/core/templates/explore-analysis.ts`（与 1.2.2 共用，中英文双写；MUST NOT 在本文件另写副本）。

**Layer 1: 类目关键词**（触发分析类目）

| 标识 | 关键词 |
|----------|----------|
| Security | security, authentication, auth, login, password, token, session, vulnerability, xss, sql injection, csrf, sanitization, validation, sanitize, escape, 安全, 认证, 鉴权, 登录, 密码, 令牌, 会话, 漏洞, 注入, 校验, 转义, 脱敏 |
| Architecture | architecture, refactor, restructure, migrate, move, rename, extract, merge, split, component, module, service, api, endpoint, route, call chain, dependency, integration, 架构, 重构, 迁移, 拆分, 合并, 组件, 模块, 服务, 接口, 路由, 调用链, 依赖, 集成 |
| Business | business, workflow, process, flow, state, transition, rule, logic, validation, trigger, event, handler, step, procedure, 业务, 流程, 状态, 流转, 规则, 逻辑, 校验, 触发, 事件, 处理, 步骤 |
| Impact | impact, change, modify, update, delete, remove, add, replace, rename, signature, parameter, return type, breaking, 影响, 变更, 修改, 更新, 删除, 移除, 新增, 替换, 重命名, 签名, 参数, 返回, 破坏 |

**Layer 2: 子类目关键词**（细化分析类型）

| 标识 | 关键词 |
|----------|----------|
| Security.InputValidation | input, validate, sanitize, escape, user input, form, request, parameter, 输入, 校验, 转义, 参数 |
| Security.Authentication | login, signin, authenticate, password, token, jwt, oauth, session, 登录, 认证, 密码, 令牌, 会话 |
| Security.DataFlow | data flow, track, trace, source, sink, propagate, tainted, 数据流, 追踪, 溯源 |
| Architecture.CallChain | call chain, caller, callee, invocation, dependency, reference, import, 调用链, 调用方, 被调, 依赖, 引用 |
| Architecture.DataFlow | data flow, model, entity, dto, vo, database, query, dao, mapper, 数据流, 模型, 实体, 数据库, 查询 |
| Architecture.API | api, endpoint, route, handler, controller, request, response, 接口, 端点, 路由, 处理器, 控制器, 请求, 响应 |
| Business.StateTransition | state, transition, status, change, trigger, event, condition, 状态, 流转, 触发, 事件, 条件 |
| Business.Validation | validate, rule, check, constraint, requirement, condition, 校验, 规则, 约束, 需求, 条件 |

**Layer 3: 上下文修饰关键词**（调整分析范围）

| 标识 | 关键词 |
|----------|----------|
| Scope.Modify | modify, update, change, edit, refactor, enhance, 优化, 修改, 调整, 增强, 重构, 改进 |
| Scope.Add | add, create, new, introduce, implement, 新增, 添加, 增加, 引入, 实现 |
| Scope.Remove | remove, delete, drop, deprecate, 删除, 移除, 废弃 |
| Depth.Deep | deep, comprehensive, thorough, full, complete, 深入, 全面, 彻底, 完整, 深度 |
| Depth.Targeted | targeted, specific, particular, focused, 定向, 特定, 聚焦 |

#### 检测逻辑

```text
1. Exact match priority: Check exact keyword match first
2. Substring match: If no exact match, check substring presence
3. Case-insensitive: Match regardless of case
4. Multi-category: Allow multiple categories detected simultaneously
5. 中英文关键词等价命中（如「优化」≡ modify、「登录」≡ login）
```

**分析结果复用与查询纪律（共享规则，参见 `src/core/templates/explore-analysis.ts`）**：

- 1.2.1 基础扫描的一次 `codegraph_explore` 广查询结果 SHALL 写入 `## Codebase Findings` 并供 1.2.3 深度分析与 1.4 分析复用；
- 1.2.3 / 1.4 默认复用已有结果，仅对未覆盖缺口发起增量查询；**同一符号 MUST NOT 在 1.2.1 / 1.2.3 / 1.4 重复发起 CodeGraph 查询**；
- 复用范围与跳过 / 降级（`skipped-busy` / `skipped-lock` / `skipped-unavailable` / WARN）SHALL 在 exploration.md 留痕；
- CodeGraph 不可用 / busy / 锁冲突时仍按既有探测、锁阶梯与 busy 阶梯出口降级，复用规则 MUST NOT 阻塞降级或重复排队。

#### 分析自动执行

**检测到单个或多个类目**：
> "检测到 [Security/Architecture/Business] 关键词，自动运行相应分析。"

**检测到修饰词**：
> "检测到 [Modify] 范围与 [Deep] 深度，自动运行深度分析。"

关键词一经检测即直接执行分析 —— 不得向用户提供运行/跳过选项。推荐选项（"全部运行"）即默认行为。

#### 分析执行

**安全分析（Semgrep）**：
Semgrep MCP 为可选增强：仅当宿主**暴露 Semgrep MCP 工具**时使用（工具名 `semgrep_scan`，参数 `code-files`；或 `semgrep_findings`，参数 `repos` / `issue-type=ISSUE_TYPE_SAST`）。这些是 MCP 工具调用，**不是 Bash 命令**，MUST NOT 经 Bash 执行。宿主未暴露时该分析跳过并记录，不阻塞工作流。

**架构分析（CodeGraph）**:
```bash
# Use symbols from 1.2.1 base scan results (already searched)
# Find callers/callees for deeper understanding（宿主暴露时可选）
codegraph_callers --symbol <symbol>
codegraph_callees --symbol <symbol>

# Build context after questioning (task description now clearer)
codegraph_context --task <description>
```

**业务分析（CodeGraph）**:
```bash
# Use symbols from 1.2.1 base scan results (already searched)
# Build context from task description (after questioning, now clearer)
codegraph_context --task <business-flow>

# Deep exploration of business logic
codegraph_explore --query <topic>
```

#### 分析结果写入探索文件

在 Background 之后加入 Analysis 段：

```markdown
## Analysis

### Security Findings
- <Vulnerability type>: <Affected area>
  Recommended fix: <Approach>

### Architecture Flow
<ASCII call chain diagram>

### Business Flow
<ASCII business process diagram>

### Identified Symbols
- <Symbol name> (<File location>)
  Reason: <Why identified>
  Priority: <Level>

## Questions
...
```

#### Pending 段增强

加入按类型归类的子段，供 Phase 2 关注：

```markdown
## Pending

### For Phase 2 Impact Analysis
- <Symbol name> (<File location>) - Priority: HIGH

### Security Concerns
- <Vulnerability type>: <Affected area> - Fix: <Approach>

### Business Validation
- <Validation question>: <Context>
```

#### 分析驱动的跟进问题（NEW）

**分析完成后**，自动生成跟进问题：

```
Algorithm: generateFollowUpQuestions(analysisResults)

1. Security Findings → Generate questions:
   - HIGH/CRITICAL: "Fix XSS in <file>:<line>?" (auto-ask)
   - MEDIUM: "Address SQL injection in <file>?" (on request)
   - Include: vulnerability type, file path, fix recommendation

2. Architecture Symbols → Generate questions:
   - HIGH callers: "Update N callers of <symbol>?" (auto-ask)
   - MEDIUM callers: "Check callers of <symbol>?" (on request)
   - Include: call chain, impact scope, migration plan

3. Business Steps → Generate questions:
   - Decision triggers: "Is <trigger> correct?" (auto-ask)
   - State transitions: "Validate transition rules?" (on request)
   - Include: state change, validation rule, edge cases
```

**问题优先级逻辑**：
- **HIGH 优先级**：自动提问（安全 CRITICAL、架构破坏性变更、业务决策）
- **MEDIUM/LOW 优先级**：仅在用户要求时提问："展示全部跟进问题"

**深度优先追问**：
- 从发现的漏洞 → 追问相关安全领域
- 从破坏性变更 → 追问迁移策略与弃用时间线
- 从决策点 → 追问边界场景与错误处理

**示例**：
```
After Security analysis finds XSS vulnerability:

AI: "Security analysis found XSS vulnerability in sanitizeInput() at user-utils.ts:45.
    How should we fix it?
    My recommendation: Use DOMPurify for HTML sanitization in this area.

    [Depth-first]
    Should we also check other sanitization points in the authentication flow?
    My recommendation: Yes - review all input validation in auth module."
```

### 1.4.5 实现深潜分析（NEW）

**触发**：由 1.2.2.5 探索深度分级（深度路径强制执行；标准路径按 Scope.Modify / Scope.Add + 触及既有代码判定；轻量路径跳过并记录原因）或 Depth.Deep 关键词触发。

**目的**：超越表层分析（"谁调用谁"），在动手改动前理解代码**为什么**这样设计。

**分析维度**：

| 维度 | 主要来源 | 备用来源 |
|-----------|---------------|---------------|
| 设计理由 | 代码注释、JavaDoc/docstring | ADR 文档、README、设计文档 |
| 约束 | package.json engines、tsconfig、linter 配置 | .browserslistrc、CI 配置 |
| 权衡取舍 | TODO/FIXME/HACK 注释 | 代码评审记录、基准测试 |
| 模式使用 | 类/接口结构、命名约定 | 设计模式库匹配 |
| 历史背景 | `git log --follow`、`git blame` | CHANGELOG.md、版本标签 |
| 隐含假设 | 类型守卫、默认值、缺失的空值检查 | 环境变量依赖、魔法数字 |

**范围控制**（按触发级别）：

| 触发级别 | 维度 | 符号上限 |
|--------------|------------|-------------|
| 🔴 自动（Scope.Modify） | 全部 6 个维度 | 10 个核心符号 |
| 🟡 提示（Scope.Add） | 理由 + 约束 + 假设 | 10 个核心符号 |
| 🟢 手动（Depth.Deep） | 用户选定 | 10 个核心符号 |

**置信度标记**：
- `HIGH`：见于代码注释、ADR 或设计文档 —— 有明确记载
- `MEDIUM`：由 git 历史、命名模式或结构分析推断
- `LOW`：AI 从代码模式推断 —— MUST 生成跟进问题请用户确认

**与 Grill-With-Docs 的集成**：
- LOW 置信度的发现 → 自动生成跟进问题
- 隐含假设 → 一律生成确认问题
- 权衡取舍 → 询问在当前需求下是否仍成立

**产出**：把发现写入 exploration.md 的 `## Implementation Deep-Dive` 段。
无发现的子段标记 `<!-- No findings -->`。
整段为条件显示 —— 仅在触发深度分析时显示。

