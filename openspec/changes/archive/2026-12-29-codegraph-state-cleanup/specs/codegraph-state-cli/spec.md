## ADDED Requirements

### Requirement: iagent codegraph status 子命令

系统 SHALL 提供 `iagent codegraph status [--json]` 子命令，以确定性方式输出当前项目的 CodeGraph 锁状态。该子命令 MUST 复用 `src/core/codegraph-state.ts` 的 `readCodegraphSnapshot` 与 `evaluateCodegraphLock` 作为唯一判定实现，MUST NOT 在命令层另立第二份判定逻辑；`--json` 输出 SHALL 包含 `lockState`、`action`、`evidence` 与锁产物摘要，人类可读输出 SHALL 同时展示 `lockState` 与建议动作。

#### Scenario: status --json 输出判定结论与证据

- **WHEN** 用户在已初始化 CodeGraph 的项目运行 `iagent codegraph status --json`
- **THEN** 输出 SHALL 为合法 JSON，包含 `lockState`（六态之一）、`action` 与 `evidence`（含三元一致性与四类锁产物状态）
- **AND** `lockState` 与 `action` SHALL 与 `evaluateCodegraphLock` 对同一快照的返回逐字一致

#### Scenario: 未初始化项目返回 no-lock 而不报错

- **WHEN** 项目不存在 `.codegraph/` 目录时运行 `iagent codegraph status --json`
- **THEN** 命令 SHALL 以退出码 0 返回，`lockState` 为 `no-lock`，且不抛出异常

#### Scenario: 人类可读输出展示状态与动作

- **WHEN** 用户运行 `iagent codegraph status`（不带 `--json`）
- **THEN** 输出 SHALL 包含 `lockState` 名称与对应建议动作的可读文本

### Requirement: iagent codegraph cleanup 子命令

系统 SHALL 提供 `iagent codegraph cleanup [--json] [--dry-run]` 子命令，作为任务后状态归还与陈旧锁产物清理的唯一执行入口。该子命令 MUST 调用 `cleanupCodegraphStaleArtifacts` 内核，只清理可证明已死 PID 的锁产物；`--dry-run` SHALL 只计算将清理的条目而不删除任何文件；`--json` 输出 SHALL 包含 `removed` / `preserved` / `skipped` / `warnings`；命令 SHALL 幂等且清理失败时 MUST NOT 以非零退出码阻断调用方。

#### Scenario: 清理已死 PID 的陈旧锁产物

- **WHEN** `writer.pid` 与 `daemon.pid` 的 PID 均已退出（且无任何存活锁产物）时运行 `iagent codegraph cleanup --json`
- **THEN** 命令 SHALL 删除这两个陈旧文件，`removed` 列出被删除的文件名
- **AND** 清理后再次执行 `iagent codegraph status --json` SHALL 返回 `no-lock`

#### Scenario: dry-run 只报告不删除

- **WHEN** 存在可清理的陈旧锁产物时运行 `iagent codegraph cleanup --dry-run --json`
- **THEN** `removed` 为空且 `skipped` / `wouldRemove` 列出待清理条目
- **AND** 磁盘上的锁产物 SHALL 保持原样

#### Scenario: 存活写者产物被保留

- **WHEN** `writer.pid` 的 PID 存活（即使三元不一致或 `ready:false`）时运行 `iagent codegraph cleanup --json`
- **THEN** 该文件 SHALL 不被删除并列入 `preserved`
- **AND** 命令 SHALL 记录保留原因

#### Scenario: 不可解析锁产物被保留

- **WHEN** `writer.pid` / `daemon.pid` / `rebuild.pid` 内容损坏或 PID 非法时运行 `iagent codegraph cleanup --json`
- **THEN** 该文件 SHALL 不被删除并列入 `preserved`
- **AND** 不抛出异常

#### Scenario: 无陈旧产物时幂等 no-op

- **WHEN** 四类锁产物全部缺失，或仅存在不可清理的存活产物时重复运行 `iagent codegraph cleanup --json`
- **THEN** 多次执行结果一致（`removed` 为空或首次删除后为空），不产生额外副作用

#### Scenario: 清理失败不阻断调用方

- **WHEN** 清理过程中发生文件系统错误或竞态导致跳过
- **THEN** 命令 SHALL 以退出码 0 结束并把原因记录在 `warnings` / `skipped` 中
- **AND** 调用方 SHALL 可继续主流程

### Requirement: iagent codegraph 命令注册与补全表同步

系统 SHALL 在 `src/cli/index.ts` 注册顶层 `codegraph` 命令（含 `status` / `cleanup` 子命令），并 SHALL 在 `src/commands/completion.ts` 的 `IAGENT_COMMANDS` 表中加入 `codegraph` 条目，使补全脚本覆盖新增命令。

#### Scenario: 补全表包含 codegraph

- **WHEN** 生成 bash / pwsh 补全脚本
- **THEN** 补全输出 SHALL 包含 `codegraph` 命令条目

#### Scenario: 命令帮助列出子命令

- **WHEN** 运行 `iagent codegraph --help`
- **THEN** 输出 SHALL 同时列出 `status` 与 `cleanup` 子命令
