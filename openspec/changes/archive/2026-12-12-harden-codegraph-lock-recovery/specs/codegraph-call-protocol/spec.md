## MODIFIED Requirements

### Requirement: Serial call discipline and busy ladder

CodeGraph 调用 SHALL 串行：同一时刻 MUST NOT 发起多个 CodeGraph 调用；多符号或多主题查询 SHALL 合并为一次自然语言查询，或串行分次执行。单次查询 SHALL 有界（`maxFiles` 默认不超过 12）。

系统 SHALL 在重试前先对失败文案做**确定性分类**，三类失败各有独立处置通道：

| 失败类别 | 识别文案 | 处置通道 |
| :--- | :--- | :--- |
| busy（排队） | `busy serving other concurrent requests` | busy 阶梯：等待 5–10 秒 → 重试同调用 ≤2 次 → 降级内置工具 + WARN |
| 锁冲突 | `CodeGraph database is locked by another process (PID N)` | 锁阶梯：重新采集快照并判定（`stale-suspect` 只读降级 / `stale-recoverable` unlock 一次） |
| 重建进行中 | `CodeGraph index rebuild is in progress` | 等待后重试**一次**；仍失败记 `skipped-lock` + 降级 |

- 锁冲突与重建 MUST NOT 被判为 busy，MUST NOT 触发 busy 阶梯的「重试 2 次后静默降级」路径。
- busy MUST NOT 被判为索引不可用，MUST NOT 触发 `codegraph unlock` 或显式 `codegraph sync`。
- 识别文案 SHALL 收敛到 `CODEGRAPH_LOCK_CONFLICT_PATTERNS` 单一源，MUST NOT 在各技能正文另写文案匹配逻辑。

#### Scenario: 首次 busy 后重试成功

- **WHEN** 首次调用返回 `busy serving other concurrent requests`，等待后重试返回正常结果
- **THEN** 系统 SHALL 采用该结果继续
- **AND** MUST NOT 记为索引不可用或触发 unlock / sync

#### Scenario: 重试耗尽后本步骤降级

- **WHEN** 同一调用连续三次返回 busy（首次 + 2 次重试）
- **THEN** 该步骤 SHALL 降级为内置工具并记 WARN
- **AND** 流程 SHALL 继续，MUST NOT 阻断阶段

#### Scenario: 禁止并行发起 CodeGraph 调用

- **WHEN** 需要分析两个及以上符号
- **THEN** 调用 SHALL 合并为一次查询或串行执行
- **AND** MUST NOT 并行发起多个 CodeGraph 调用

#### Scenario: 锁冲突进入锁阶梯而非 busy 阶梯

- **WHEN** 调用返回 `CodeGraph database is locked by another process (PID 31234)`
- **THEN** 系统 SHALL 重新采集锁快照并按锁阶梯判定
- **AND** MUST NOT 按 busy 阶梯重试或记为 `skipped-busy`

#### Scenario: 重建进行中等待重试一次

- **WHEN** 调用返回 `CodeGraph index rebuild is in progress`
- **THEN** 系统 SHALL 等待后重试**一次**
- **AND** 仍失败时 SHALL 记 `skipped-lock` 并降级内置工具，MUST NOT 执行 `codegraph unlock`

### Requirement: CLI subcommand boundary

CodeGraph CLI 仅 SHALL 允许 `status`、`unlock`、`sync` 三个子命令 (D6)；MUST NOT 把 MCP 工具名当作 CLI 子命令（如 `codegraph search` / `codegraph files` / `codegraph context` 不存在）。遇到 `unknown command` 时，系统 SHALL 立即改用 MCP 主通道，MUST NOT 重试同类 CLI 命令。

`codegraph unlock` 的触发条件与效果 SHALL 被精确描述：

- 触发条件：**仅**「`codegraph.lock` 存在 + 其裸 PID 已死 + 无任何存活写者」，且每轮阶梯至多执行一次；
- 效果：删除 `codegraph.lock` 并清理陈旧 daemon 产物（`daemon.pid` 经 socket 身份探测后清理）；**不删除 `writer.pid`**；
- MUST NOT 把「`writer.pid` 不存活」写成 unlock 的触发条件 —— 该文件的死 PID 由 CodeGraph 下次 acquire 自愈。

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
