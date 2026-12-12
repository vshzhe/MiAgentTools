## Why

技能正文里的 CodeGraph「占用」判定长期只读 `.codegraph/writer.pid` 一个文件，并且把「PID 存活」等同于「daemon 健康」。实测 CodeGraph v1.6.2 的真实实现并非如此：

- 锁产物有四类且职责不同 —— `codegraph.lock`（**裸 PID 文本**写锁，CLI 索引器 / sync 持有）、`writer.pid`（**JSON** 写者归属）、`rebuild.pid`（**JSON** 重建意图）、`daemon.pid`（**JSON** daemon 归属，`unlock` 会经 socket 身份探测后清理）；
- `codegraph unlock` **只删除 `codegraph.lock` 并清理陈旧 daemon 产物，不删除 `writer.pid`**（证据：`bin/codegraph.js:2093-2108` 的 unlock action 与 `mcp/daemon-registry.js:clearStaleDaemonArtifacts`）；`writer.pid` 的死 PID 由 CodeGraph 下一次 acquire 自愈（`mcp/writer-lock.js:tryAcquireWriterLock`）；
- 真实锁冲突文案是 `CodeGraph database is locked by another process (PID N)`（`utils.js:287,312`）与 `CodeGraph index rebuild is in progress`（`mcp/writer-lock.js:RebuildInProgressError`），与 busy 文案 `busy serving other concurrent requests`（`mcp/query-pool.js:128`）是**完全不同**的失败类别。

由此产生四类可复现故障：

1. **PID 复用被误判为健康**：裸 `process.kill(pid,0)` 只能证明「有人在用这个 PID」，历史残留的 `writer.pid` 一旦指向被系统复用的无关进程，判定永远为「存活」，技能永久只读降级、永不自愈。
2. **`unlock` 语义错配**：协议写「`writer.pid` 不存活 → 执行一次 `codegraph unlock`」，而该动作实际不处理 `writer.pid`；技能会报告「已恢复」但占用仍然存在。
3. **锁冲突被 busy 阶梯吞掉**：锁冲突文案不匹配 busy 关键词，直接走「重试 2 次 → 降级」，永不进入锁阶梯，也不给可执行建议。
4. **日志时间戳未参与判定**：本机 `.codegraph/daemon.log` 已累积 201KB、含 2026-10 的旧 `Listening (pid 20336)` 行；不读日志就无法区分「刚启动的 daemon」与「几个月前的残留行」，而用户明确要求用日志时间戳做交叉验证。

且锁阶梯目前只被 2/8 个消费技能使用（`spec-archive` / `spec-bulk-archive`），恰好最常读索引的 `spec-explore` / `debug` 没有锁阶梯。

## What Changes

- 新增纯函数判定内核 `src/core/codegraph-state.ts`：
  - `readCodegraphSnapshot(projectRoot, options?)` —— 采集四类锁产物 + `daemon.log` 尾部有界快照（fs 与存活探测可注入，测试可替换）
  - `evaluateCodegraphLock(snapshot)` —— 纯函数，输出 `lockState`（`no-lock` / `healthy-writer` / `stale-suspect` / `stale-recoverable` / `rebuild-in-progress`）、`evidence`（每类锁产物的解析结果与三元一致性判定）与 `action`（`read-only` / `unlock-once` / `sync-once` / `wait-retry` / `skip`）
- 改写 `src/core/templates/codegraph-protocol.ts`：
  - `CODEGRAPH_LOCK_LADDER` 改为 `renderCodegraphLockLadder({ withCli })` 渲染函数（无 CLI 形态不出 unlock 指令），并保留同名常量导出给既有 2 处调用点
  - 新增 `CODEGRAPH_LOCK_CONFLICT_PATTERNS`（锁冲突 / 重建文案识别单一源）
  - `CODEGRAPH_BUSY_LADDER` 增加「锁冲突 MUST NOT 判为 busy」的分流句
- 消费点补锁阶梯：`spec-explore` / `debug` / `project-init` / `migration` 新增锁阶梯插值（`migration` 使用无 CLI 形态）；`spec-archive` / `spec-bulk-archive` 的 daemon 感知段改为引用新渲染函数
- `iagent doctor` deps 区新增 CodeGraph 锁健康只读 finding（残留锁产物 / 三元不一致 / rebuild 疑似卡住），复用同一快照与判定
- 测试：`test/codegraph-protocol.test.ts` 扩展协议断言；新增 `test/codegraph-state.test.ts` 覆盖五态判定与三元一致性

破坏性变更：**无**。`CODEGRAPH_LOCK_LADDER` 等既有导出名保留，模板消费语义向后兼容（新增 fail-safe 分支）。

## Capabilities

### New Capabilities

- `codegraph-lock-state`: CodeGraph 锁产物的确定性采集与判定 —— 四类锁文件解析、三元一致性（PID 存活 + `startedAt` + 日志时间戳）、五态锁状态与动作建议；供技能协议与 `iagent doctor` 共同消费。

### Modified Capabilities

- `codegraph-call-protocol`: 锁阶梯从「只读 `writer.pid`」扩展为四类锁产物 + 日志时间戳三元一致性；`unlock` 触发条件与语义更正；锁冲突与 busy 分流。
- `spec-workflow-skills`: `spec-archive` / `spec-bulk-archive` 的 daemon 感知段改引用新的锁阶梯渲染函数；`spec-explore` 新增锁阶梯检查点。
- `tool-call-whitelist`: 锁冲突文案识别与 `codegraph` CLI 子命令边界补充（`unlock` 的触发条件，不新增子命令）。

## Impact

### Impact Analysis

| 符号 | 位置 | 直接上游影响 | 波及的测试面 | 改动要求 |
| :--- | :--- | :--- | :--- | :--- |
| `CODEGRAPH_LOCK_LADDER` | `src/core/templates/codegraph-protocol.ts:119` | `spec-archive.ts:244`、`spec-bulk-archive.ts:354` | `test/codegraph-protocol.test.ts`、`test/templates.test.ts` | 保留常量名，正文改由 `renderCodegraphLockLadder({withCli:true})` 渲染 |
| `renderCodegraphLockLadder`（新增） | `src/core/templates/codegraph-protocol.ts` | 上述 2 处 + `spec-explore` / `debug` / `project-init` / `migration` | 新增 `test/codegraph-state.test.ts` | 新增导出；`withCli:false` 形态不出 unlock 指令 |
| `CODEGRAPH_BUSY_LADDER` | `src/core/templates/codegraph-protocol.ts:79` | 7 个模板消费 | `test/codegraph-protocol.test.ts` | 增加「锁冲突 MUST NOT 判为 busy」分流句 |
| `CODEGRAPH_LOCK_CONFLICT_PATTERNS`（新增） | `src/core/templates/codegraph-protocol.ts` | 锁阶梯渲染 + 判定内核 | `test/codegraph-state.test.ts` | 汇总 `database is locked by another process` / `index rebuild is in progress` |
| `readCodegraphSnapshot`（新增） | `src/core/codegraph-state.ts` | 判定内核、doctor | `test/codegraph-state.test.ts` | fs / 存活探测注入；日志只读尾部有界 |
| `evaluateCodegraphLock`（新增） | `src/core/codegraph-state.ts` | 判定内核、doctor | `test/codegraph-state.test.ts` | 纯函数五态 + evidence + action |
| `runDoctor` | `src/core/doctor.ts:22` | `commands/doctor.ts` | `test/doctor.test.ts` | deps 区新增锁健康 finding（只报不修） |
| `getSpecExploreSkillTemplate` | `src/core/templates/workflows/spec-explore.ts:1291` | `skills/` 快照 | `test/skills-parity.test.ts` | 1.2.1 增加锁阶梯插值 |
| `getDebugSkillTemplate` | `src/core/templates/workflows/debug.ts:234` | `skills/` 快照 | `test/skills-parity.test.ts` | 2.2 增加锁阶梯插值 |
| `getProjectInitSkillTemplate` | `src/core/templates/workflows/project-init.ts:165` | `skills/` 快照 | `test/skills-parity.test.ts` | 扫描段增加锁阶梯插值 |
| `getMigrationSkillTemplate` | `src/core/templates/workflows/migration.ts:138` | `skills/` 快照 | `test/skills-parity.test.ts` | 使用无 CLI 形态锁阶梯 |

### 直接影响的文件

- `src/core/codegraph-state.ts`: 新增纯函数判定内核（快照采集 + 五态判定 + 动作建议）
- `src/core/templates/codegraph-protocol.ts`: 锁阶梯改渲染函数、新增锁冲突模式常量、busy 阶梯加分流句
- `src/core/templates/workflows/spec-explore.ts`: 1.2.1 强制扫描段插入锁阶梯
- `src/core/templates/workflows/debug.ts`: 2.2 分层排查段插入锁阶梯
- `src/core/templates/workflows/project-init.ts`: 预扫描 CodeGraph 段插入锁阶梯
- `src/core/templates/workflows/migration.ts`: 插入无 CLI 形态锁阶梯
- `src/core/templates/workflows/spec-archive.ts`: daemon 感知段改引用 `renderCodegraphLockLadder`
- `src/core/templates/workflows/spec-bulk-archive.ts`: 同上（含 references 正文）
- `src/core/doctor.ts`: deps 区新增 CodeGraph 锁健康检查
- `test/codegraph-protocol.test.ts`: 扩展协议文本断言
- `test/codegraph-state.test.ts`: 新增五态判定与三元一致性用例
- `test/doctor.test.ts`: 新增锁健康 finding 用例
- `skills/**`: `pnpm build && pnpm generate:skills` 重新生成静态快照

### 向后兼容

无破坏性变更。`CODEGRAPH_LOCK_LADDER` / `CODEGRAPH_BUSY_LADDER` / `CODEGRAPH_CALL_DISCIPLINE` / `CODEGRAPH_CLI_BOUNDARY` / `CODEGRAPH_SKIP_POLICY` / `renderCodegraphProbeOrder` 全部保留导出与语义；新增能力均为增量。无 CLI 权限的技能在改动后仍不要求 `Bash(codegraph:*)` 白名单（`renderCodegraphLockLadder({withCli:false})` 不出 unlock 指令）。存量已生成的技能产物经 `iagent update` 刷新（内容指纹保护不变）。

### 影响承接

| 影响类别 | 影响条目 | 承接需求 / 任务 |
| :--- | :--- | :--- |
| 直接影响 | `codegraph-protocol.ts` 锁阶梯 / busy 阶梯重写；6 个模板新增或改引用 | `codegraph-call-protocol` 的锁阶梯 Requirement；`codegraph-lock-state` 判定 Requirement；任务 1.x、2.x |
| 间接影响 | `doctor.ts` 新增锁健康项；`skills/` 快照重生成；版本 minor 递增 | `codegraph-lock-state` 的 doctor 集成 Requirement；任务 3.x、5.x |
| 契约影响 | 无 CLI 形态必须维持无 `Bash(codegraph:*)`；`CODEGRAPH_LOCK_LADDER` 名称保留 | 任务 2.1（渲染函数双形态）；向后兼容段 |
| 同类场景 | `spec-update` / `spec-verify` / `review` / `proposal-review` 无 CodeGraph 消费，本次不扩面 | Non-Goals |
| 非功能影响 | 判定须纯函数可单测；doctor 只报不修；日志读取有界（只读尾部 ≤200 行） | `codegraph-lock-state` 的快照有界 Requirement；任务 1.3、3.1 |
