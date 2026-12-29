## MODIFIED Requirements

### Requirement: CLI subcommand boundary

CodeGraph CLI 仅 SHALL 允许 `status`、`unlock`、`sync` 三个子命令 (D6)；MUST NOT 把 MCP 工具名当作 CLI 子命令（如 `codegraph search` / `codegraph files` / `codegraph context` 不存在）。遇到 `unknown command` 时，系统 SHALL 立即改用 MCP 主通道，MUST NOT 重试同类 CLI 命令。系统 MAY 使用 `iagent codegraph status --json` 与 `iagent codegraph cleanup --json` 作为锁状态判定与陈旧锁产物清理的唯一 CLI 入口（依赖 `Bash(iagent:*)` 权限；无该权限的技能 MUST NOT 调用）。

`codegraph unlock` 的触发条件与效果 SHALL 被精确描述：

- 触发条件：**仅**「`codegraph.lock` 存在 + 其裸 PID 已死 + 无任何存活写者」，且每轮阶梯至多执行一次；
- 效果：删除 `codegraph.lock` 并清理陈旧 daemon 产物（`daemon.pid` 经 socket 身份探测后清理）；**不删除 `writer.pid`**；
- MUST NOT 把「`writer.pid` 不存活」写成 unlock 的触发条件 —— 该文件的死 PID 由 CodeGraph 下次 acquire 自愈。

`iagent codegraph cleanup` 的触发条件与效果 SHALL 被精确描述（六态锁阶梯的 `stale-cleanable` 分支与任务后状态归还共用）：

- 触发条件：锁判定为 `stale-cleanable`，或消费 CodeGraph 的任务操作收尾时；
- 效果：仅删除可证明已死 PID 的锁产物（`codegraph.lock` / `writer.pid` / `rebuild.pid` / `daemon.pid`），存活 PID 产物与不可解析产物一律保留；不发送进程终止信号；
- MUST NOT 在存在任一存活锁产物时删除任何文件。

#### Scenario: 未知子命令改用 MCP

- **WHEN** CLI 返回 `unknown command 'search'`
- **THEN** 系统 SHALL 改用 MCP 主通道完成该次检索
- **AND** MUST NOT 重试 `codegraph search` 或同类未定义子命令

#### Scenario: CLI 不越权执行写操作

- **WHEN** `lockState=healthy-writer`（`writer.pid` 三元一致性通过）
- **THEN** MUST NOT 执行 `codegraph unlock` 或显式 `codegraph sync`
- **AND** SHALL 只读复用既有索引

#### Scenario: 死写锁可执行一次解锁

- **WHEN** `codegraph.lock` 的裸 PID 已死且无存活写者（`lockState=stale-recoverable`）
- **THEN** SHALL 执行 `codegraph unlock` 恰一次
- **AND** 解锁后 SHALL 重试读取一次；仍失败降级 Glob/Grep 并记 WARN

#### Scenario: unlock 不处理 writer.pid

- **WHEN** 仅 `writer.pid` 的 PID 已死而 `codegraph.lock` 不存在
- **THEN** MUST NOT 执行 `codegraph unlock`
- **AND** SHALL 依赖 CodeGraph 下次 acquire 自愈，本步骤只读复用或按需 `sync`

#### Scenario: stale-cleanable 执行清理恰一次

- **WHEN** `lockState=stale-cleanable` 且技能持有 `Bash(iagent:*)` 权限
- **THEN** 系统 SHALL 执行 `iagent codegraph cleanup --json` 恰一次并重试判定一次
- **AND** MUST NOT 执行 `codegraph unlock` 或删除未列入清理结果的任何文件

#### Scenario: 无 iagent CLI 权限时不调用清理命令

- **WHEN** 技能不持有 `Bash(iagent:*)` 权限且 `lockState=stale-cleanable`
- **THEN** MUST NOT 调用 `iagent codegraph cleanup`
- **AND** SHALL 按只读复用 + 查询失败降级 Glob/Grep 处理并记 WARN

## ADDED Requirements

### Requirement: 任务后状态归还（post-task state release）

所有消费 CodeGraph 的技能 SHALL 在 CodeGraph 任务操作（读取 / 更新 / 同步 / 状态更新）完成后执行一次状态归还：调用 `iagent codegraph cleanup --json` 恰一次，清理可证明已死 PID 的陈旧锁产物。清理结果 SHALL 记入任务摘要（`removed` / `preserved` / `skipped`），清理失败、竞态或不可判定 MUST 记 WARN 且 MUST NOT 阻断主流程。活跃 daemon MUST NOT 被主动终止（由 CodeGraph 空闲超时自愈）。该协议正文 SHALL 由 `src/core/templates/codegraph-protocol.ts` 单一源渲染，各技能 MUST 插值引用，MUST NOT 手写副本。

#### Scenario: CLI 型技能任务收尾执行一次清理

- **WHEN** spec-explore / debug / spec-archive / spec-bulk-archive / project-init / migration / workflow / auto-workflow 完成其 CodeGraph 任务操作
- **THEN** 技能 SHALL 执行 `iagent codegraph cleanup --json` 一次并记录清理摘要
- **AND** MUST NOT 追加用户确认停点

#### Scenario: 只读 MCP 技能声明只读降级

- **WHEN** feature-doc / frontend-skill-gen / backend-skill-gen（不持有 `Bash(iagent:*)`）使用 CodeGraph MCP
- **THEN** 技能 SHALL 声明无清理通道时按只读降级处理
- **AND** MUST NOT 为这些技能扩大白名单

#### Scenario: 清理失败不阻断主流程

- **WHEN** `iagent codegraph cleanup --json` 执行失败或返回 warnings
- **THEN** 技能 SHALL 记录 WARN 并继续主流程
- **AND** MUST NOT 将清理失败表述为「状态已归还」

#### Scenario: 不主动停止存活 daemon

- **WHEN** 存在存活 daemon（`healthy-writer`）
- **THEN** 状态归还 MUST NOT 发送终止信号或删除 `writer.pid` / `daemon.pid`
- **AND** SHALL 记录「存在活跃写者，保留状态」
