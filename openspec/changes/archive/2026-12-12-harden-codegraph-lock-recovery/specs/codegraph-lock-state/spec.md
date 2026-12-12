## ADDED Requirements

### Requirement: CodeGraph 锁产物采集与判定

系统 SHALL 提供纯函数判定内核 `src/core/codegraph-state.ts`，以确定性方式采集并判定 `.codegraph/` 下的锁产物，供技能协议与 `iagent doctor` 共同消费。

**快照采集（`readCodegraphSnapshot`）**：
- SHALL 读取四类锁产物：`codegraph.lock`（**裸 PID 文本**，非 JSON）、`writer.pid` / `rebuild.pid` / `daemon.pid`（**JSON**）
- SHALL 读取 `.codegraph/daemon.log` 的**尾部**（缺省最多 200 行，MUST NOT 全量读取），提取每行形如 `[ISO 时间戳] ... (pid <N>` 的 PID 与时间戳
- 文件缺失 SHALL 记为 `absent`，内容无法解析 SHALL 记为 `unparsable`；两者 MUST NOT 抛错
- 文件系统访问与进程存活探测 SHALL 可注入（`options.fs` / `options.isProcessAlive`），以便纯函数测试

**判定（`evaluateCodegraphLock`）**：
- `lockState` SHALL 为 `no-lock` / `healthy-writer` / `stale-suspect` / `stale-recoverable` / `rebuild-in-progress` 之一
- `action` SHALL 为 `read-only` / `unlock-once` / `sync-once` / `wait-retry` / `skip` 之一
- SHALL 输出 `evidence`：每类锁产物的原始值与解析结果、三元一致性各分项结论
- MUST 为纯函数（同样输入必得同样输出，MUST NOT 读写文件或探测进程），MUST NOT 含 AI 语义判定

**三元一致性**：判 `healthy-writer` SHALL 同时满足 ① 锁记录 PID 存活；② `daemon.log` 中存在该 PID 的 `Listening`/`Shutting down` 记录；③ 该记录时间戳与锁记录 `startedAt` 差 ≤ 60 秒。任一不满足 → `stale-suspect`。

#### Scenario: 三元一致判定为健康写者

- **WHEN** `writer.pid` 的 `pid` 存活，`daemon.log` 中该 PID 的记录存在，且 `|startedAt - 日志时间戳| ≤ 60 秒`
- **THEN** `lockState` SHALL 为 `healthy-writer`，`action` SHALL 为 `read-only`

#### Scenario: PID 复用判定为 stale-suspect

- **WHEN** `writer.pid` 的 `pid` 存活但 `daemon.log` 中无该 PID 的任何记录，或时间戳差 > 60 秒
- **THEN** `lockState` SHALL 为 `stale-suspect`，`action` SHALL 为 `read-only`
- **AND** `evidence` SHALL 指明哪一项一致性失败（PID 缺失 / 时间戳不符）

#### Scenario: 死写锁判定为可恢复

- **WHEN** `codegraph.lock` 存在且其裸 PID 已不存活，且无任何存活写者（`writer.pid` 缺失或其 PID 已死）
- **THEN** `lockState` SHALL 为 `stale-recoverable`，`action` SHALL 为 `unlock-once`

#### Scenario: 重建进行中不触发解锁

- **WHEN** `rebuild.pid` 存在且其 PID 存活
- **THEN** `lockState` SHALL 为 `rebuild-in-progress`，`action` SHALL 为 `wait-retry`
- **AND** MUST NOT 输出 `unlock-once`

#### Scenario: 四类锁全部缺失

- **WHEN** `codegraph.lock` / `writer.pid` / `rebuild.pid` / `daemon.pid` 均不存在
- **THEN** `lockState` SHALL 为 `no-lock`，`action` SHALL 为 `sync-once`

#### Scenario: 解析失败按 stale-suspect 处理

- **WHEN** `writer.pid` 存在但 JSON 解析失败，或 `pid` 非正整数
- **THEN** `lockState` SHALL 为 `stale-suspect`，`action` SHALL 为 `read-only`
- **AND** MUST NOT 建议删除或解锁该文件

#### Scenario: 日志读取有界且容忍缺失

- **WHEN** `.codegraph/daemon.log` 大于 200 行，或该文件不存在
- **THEN** 快照 SHALL 只读取尾部至多 200 行，文件缺失按「无日志证据」处理
- **AND** MUST NOT 抛错、MUST NOT 把整份日志读入内存

#### Scenario: daemon.pid 存活但 socket 不通时只读复用

- **WHEN** `daemon.pid` 的 PID 存活但对应 socket 不响应
- **THEN** `lockState` SHALL 为 `healthy-writer`（PID 存活即视为合法写者），`action` SHALL 为 `read-only`
- **AND** MUST NOT 删除 `daemon.pid`（socket 可达性归 CodeGraph 自身的 proxy 逻辑）

#### Scenario: 存活探测 EPERM 视为存活

- **WHEN** 存活探测对目标 PID 抛 `EPERM`（无权限但不是 `ESRCH`）
- **THEN** 判定 SHALL 视为该 PID 存活（与 CodeGraph 自身 `isProcessAlive` 实现一致）
- **AND** MUST NOT 因此判为 `stale-recoverable`

### Requirement: CodeGraph 锁判定与 doctor 集成

`iagent doctor` SHALL 在 `deps` 区以**只读**方式复用 `readCodegraphSnapshot` / `evaluateCodegraphLock`，报告 CodeGraph 锁健康。

- 发现 SHALL 遵循既有 `DoctorFinding` 契约（`area='deps'`、`severity`、snake_case `code`、`message`、`fix`）
- 检查项 SHALL 至少覆盖：锁产物残留（死 PID 写锁 / 陈旧 `daemon.pid`）、三元不一致（`stale-suspect`）、`rebuild.pid` 长期存在
- MUST NOT 执行修复、MUST NOT 调用 `codegraph unlock` / `codegraph sync`、MUST NOT 删除任何锁产物

#### Scenario: 残留写锁被报告

- **WHEN** `codegraph.lock` 存在且其 PID 已死
- **THEN** doctor SHALL 输出 `warning` 级 finding，`fix` 给出 `codegraph unlock` 建议
- **AND** MUST NOT 自行执行该命令

#### Scenario: 三元不一致被报告

- **WHEN** `writer.pid` 为 `stale-suspect`
- **THEN** doctor SHALL 输出 finding 指明「PID 与日志时间戳不一致（疑似 PID 复用或历史残留）」

#### Scenario: 锁健康不影响 doctor 放行判定

- **WHEN** 仅有 `warning` 级锁健康 finding
- **THEN** `DoctorReport.ok` SHALL 保持 `true`（warning 不阻断）
