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

#### 类目分析可执行清单（共享单一源 `src/core/templates/explore-analysis.ts`）

检测到类目关键词后，按对应类目的检查项逐条分析；每条发现 MUST 带证据位置（`文件:行` 或 `[推断]` / `[新建]`）并写入既有容器，MUST NOT 新增独立确认门或确认轮次：

**Security（安全）**
- 认证与授权：入口鉴权、权限校验落点、水平/垂直越权风险
- 输入校验与信任边界：外部输入校验、转义/参数化、不可信输入传播路径
- 敏感数据：凭据/密钥是否硬编码、日志与错误信息脱敏、存储与传输保护
- 攻击面：SQL/命令/模板注入、XSS/CSRF/SSRF、不安全反序列化
- 落点：`## Analysis > ### Security Findings` 与 `## Pending > ### Security Concerns`（每条含 `文件:行`、触发条件与修复方向）

**Architecture（架构）**
- 调用链与模块边界：入口 → 业务逻辑 → 数据/外部依赖的调用路径与分层归属
- 依赖方向与耦合：是否跨层调用、循环依赖、共享工具/配置/数据模型影响
- 扩展点与模式：既有模式/接口/注册点能否复用，是否偏离项目惯例
- 复用盘点：对 SQL 查询 / 事务 / 分页 / 鉴权 / 错误码 / 日志 / 请求封装等关注点，逐功能点找出现有封装与调用点（`文件:行`），明确允许的调用方式与禁止的绕过方式
- 影响范围：受影响模块、共享契约与向后兼容性
- 落点：`## Analysis > ### Architecture Flow`、`## Codebase Findings` 与 `## Pending`（每条附 `文件:行` 或 `[推断]` / `[新建]`）

**Business（业务）**
- 业务规则与不变量：规则/约束/计算口径、精度与默认值
- 状态与流转：状态集合、迁移条件、异常与回退路径
- 主流程与分支：触发条件、重复提交、并发与时序依赖
- 角色与权限：不同角色的可见范围与可操作差异
- 落点：`## Decisions`、`## 边界场景` 与 `## 功能实现细节`

**Impact（影响）**
- 受影响符号与调用方：直接/间接调用方、共享工具、同类调用点
- 契约影响：CLI/API/事件/文件格式/配置/数据库 schema 与向后兼容
- 非功能影响：性能、并发、权限、可观测性、多平台/多语言
- 迁移与回归面：既有行为变更、测试影响面与待验证假设
- 落点：`## Pending > ### For Phase 2 Impact Analysis`（后续由 proposal `### Impact Analysis` 承接）


#### 分析执行

**安全分析（Semgrep）**：
Semgrep MCP 为可选增强：仅当宿主**暴露 Semgrep MCP 工具**时使用（工具名 `semgrep_scan`，参数 `code-files`；或 `semgrep_findings`，参数 `repos` / `issue-type=ISSUE_TYPE_SAST`）。这些是 MCP 工具调用，**不是 Bash 命令**，MUST NOT 经 Bash 执行。宿主未暴露时该分析跳过并记录，不阻塞工作流。

**架构分析（CodeGraph）**：
- 复用 1.2.1 已有的 `codegraph_explore` 广查询结果；仅对未覆盖符号做增量查询（同一符号不重复查询）。
- 宿主暴露 `codegraph_callers` / `codegraph_callees` / `codegraph_context` 时 MAY 追加查询（缺失时 MUST NOT 记为索引不可用）；不可用 / busy / 锁冲突按既有出口降级并留痕。

**业务分析（CodeGraph）**：
- 围绕业务流程用一次 `codegraph_explore` 广查询串联相关符号与调用链（主题合并，MUST NOT 拆成多次串行调用）。
- 需要任务级上下文时复用同一结果，仅对缺口做增量查询；MUST NOT 使用不存在的 CLI 子命令。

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

#### 分析驱动的跟进问题

**分析完成后**，按以下可执行清单生成跟进问题；跟进问题 SHALL 并入当前已开启的 grill 批量轮次随批确认，MUST NOT 新增独立确认停顿（总确认轮次仍 ≤2 批）：

1. **安全发现**（Security Findings）：
   - HIGH / CRITICAL → 自动生成跟进问题："修复 <file>:<line> 的 <漏洞类型>？"，附修复建议；
   - MEDIUM → 仅在用户要求时展开："处理 <file> 中的 <问题>？"。
2. **架构符号**（Architecture Symbols）：
   - HIGH 调用方 → 自动生成跟进问题："更新 <symbol> 的 N 个调用方？"，附调用链与影响范围；
   - MEDIUM 调用方 → 仅在用户要求时展开："检查 <symbol> 的调用方？"。
3. **业务步骤**（Business Steps）：
   - 决策触发点 → 自动生成跟进问题："<trigger> 是否正确？"，附状态变化与校验规则；
   - 状态转移 → 仅在用户要求时展开："校验状态转移规则？"，附边界场景。

**优先级与深度优先追问**：
- **HIGH 优先级**：随当前批次自动提问（安全 CRITICAL、架构破坏性变更、业务决策）；
- **MEDIUM / LOW 优先级**：仅在用户要求时提问：「展示全部跟进问题」；
- 深度优先方向：漏洞 → 相关安全领域；破坏性变更 → 迁移策略与弃用时间线；决策点 → 边界场景与错误处理。

**示例**：
```
安全分析在 user-utils.ts:45 的 sanitizeInput() 发现 XSS 漏洞：
「建议在认证流程中使用 DOMPurify 做 HTML 转义；是否同时检查认证模块的其它输入校验点？」
（随当前 grill 批次统一确认，不单独停一次）
```

### 1.4.5 实现深潜分析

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

