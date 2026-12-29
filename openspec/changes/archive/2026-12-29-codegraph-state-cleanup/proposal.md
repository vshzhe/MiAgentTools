## Why

项目中所有使用 CodeGraph 的位置（技能模板、锁判定内核、`iagent doctor`）在读取 / 更新 / 同步 / 状态查询流程后都可能留下历史进程信息（`writer.pid`、`daemon.pid`、`rebuild.pid`、`codegraph.lock`）。进程异常退出或空闲回收后，当前判定内核只知道如何恢复「`codegraph.lock` 的裸 PID 已死」这一种情形：

- 已死的 `writer.pid`（`recoverOrSuspect`）与已死的 `daemon.pid` 没有清理出口，落入 `stale-suspect` 或阻止 `no-lock` 成立，后续操作无法进入 `sync` / 正常写入路径，表现为阻塞或状态异常；
- 技能正文要求模型逐文件读取 `.codegraph/` 并自行推理五态判定，无确定性入口，各技能重复实现且容易漂移；
- 没有任务收尾的「状态归还」动作，陈旧产物只能等待 CodeGraph 下次 acquire 自愈，且 `codegraph unlock` 不删除 `writer.pid`。

需要把锁状态判定与陈旧锁产物清理收敛到单一确定性内核和 CLI 入口，并让所有消费 CodeGraph 的技能在任务操作后及时归还状态、清理历史使用信息。

## What Changes

- 扩展 `src/core/codegraph-state.ts`：
  - 新增锁状态 `stale-cleanable`（动作 `cleanup-once`）：全部锁产物中无任何存活写者 / 索引锁 / daemon / 重建意图，且至少存在一个可解析 PID 已死的锁产物；
  - 新增确定性清理内核（仅删除可证明已死 PID 的锁产物；删除前复核文件内容未变以防竞态；存活 PID 产物与不可解析/损坏产物一律保留；`writer.pid` 的 `ready:false` 判 `stale-suspect`）；
  - 导出清理结果契约（removed / preserved / skipped）。
- 新增 CLI 子命令 `iagent codegraph status [--json]` 与 `iagent codegraph cleanup [--json] [--dry-run]`，作为锁状态判定与任务后状态归还的唯一执行入口；同步 `src/cli/index.ts` 注册与 `src/commands/completion.ts` 的 `IAGENT_COMMANDS` 表。
- 改写 `src/core/templates/codegraph-protocol.ts`：锁阶梯增加 `stale-cleanable` 分流与清理动作；新增「任务后状态归还」协议渲染段（未消费 CLI 的技能保持只读降级）；CLI 边界补充 `iagent codegraph status` / `cleanup`。
- 所有消费 CodeGraph 的技能模板（spec-explore / debug / spec-archive / spec-bulk-archive / project-init / migration / workflow / auto-workflow）插入任务后状态归还动作；无 `Bash(iagent:*)` 的只读技能（feature-doc / frontend-skill-gen / backend-skill-gen）不扩白名单，仅声明只读降级。
- `iagent doctor` 保持只读，复用同一判定报告 `stale-cleanable`，修复建议指向 `iagent codegraph cleanup`。
- 更新规格（`codegraph-lock-state` / `codegraph-call-protocol` / `spec-workflow-skills` + 新增 `codegraph-state-cli`）、测试、`skills/` 静态快照、`AGENTS.md` 守则 15、版本与 `CHANGELOG.md`。

## Capabilities

### New Capabilities

- `codegraph-state-cli`: `iagent codegraph status` / `iagent codegraph cleanup` 子命令契约 —— 确定性锁状态 JSON 输出、陈旧锁产物清理、dry-run 预览、跨平台与幂等语义。

### Modified Capabilities

- `codegraph-lock-state`: 判定新增第六态 `stale-cleanable` / 动作 `cleanup-once`；新增确定性清理内核与结果契约；`writer.pid` `ready:false` 判 `stale-suspect`；doctor 复用同一判定与清理建议。
- `codegraph-call-protocol`: 锁阶梯增加 `stale-cleanable` 分流；新增任务后状态归还（post-task state release）协议与 CLI 边界补充。
- `spec-workflow-skills`: CodeGraph 消费技能在任务收尾执行状态归还；只读无 CLI 技能声明只读降级。

## Impact

### Impact Analysis

| 符号 | 位置 | 直接上游影响 | 波及的测试面 | 改动要求 |
| :--- | :--- | :--- | :--- | :--- |
| `LockState` / `LockAction` | `src/core/codegraph-state.ts:123-131` | `evaluateCodegraphLock`、`renderCodegraphLockLadder`、doctor | `test/codegraph-state.test.ts`、`test/codegraph-protocol.test.ts` | 追加 `stale-cleanable` / `cleanup-once`，既有值不变 |
| `evaluateCodegraphLock` | `src/core/codegraph-state.ts:486` | doctor、技能锁阶梯消费 | `test/codegraph-state.test.ts`、`test/doctor.test.ts` | 死 PID 产物且无存活产物 → `stale-cleanable`；`ready:false` → `stale-suspect` |
| `cleanupCodegraphStaleArtifacts`（新增） | `src/core/codegraph-state.ts` | `src/commands/codegraph.ts`、doctor 建议、测试 | 新增 `test/codegraph-state.test.ts` 用例 | 注入 fs / 存活探测；删除前复核原内容；仅删已死 PID 产物 |
| `renderCodegraphLockLadder` / `CODEGRAPH_CLI_BOUNDARY` | `src/core/templates/codegraph-protocol.ts:110,175` | 8 个消费技能模板与 references | `test/codegraph-protocol.test.ts`、`test/skills-parity.test.ts` | 增加第六态与状态归还协议；不得破坏 `CODEGRAPH_LOCK_LADDER` 既有导出 |
| `addCodegraphLockFindings` | `src/core/doctor.ts:94` | `iagent doctor` | `test/doctor.test.ts` | 增加 `stale-cleanable` finding 与 `iagent codegraph cleanup` 建议；保持只读 |
| `IAGENT_COMMANDS` | `src/commands/completion.ts` | 补全脚本生成与测试 | `test/completion.test.ts`（或既有补全测试） | 新增 `codegraph` 顶层命令 |
| `getSpecExploreSkillTemplate` 等 8 个技能模板 | `src/core/templates/workflows/*.ts` | `skills/` 静态快照、指令派生 | `test/skills-parity.test.ts`、`test/allowed-tools.test.ts` | 插入状态归还协议；不扩大白名单 |

### 直接影响的文件

- `src/core/codegraph-state.ts`: 新增 `stale-cleanable` / `cleanup-once`、确定性清理内核与结果契约
- `src/commands/codegraph.ts`: [新建] `status` / `cleanup` 子命令实现（JSON 输出与 dry-run）
- `src/cli/index.ts`: 注册 `iagent codegraph` 命令
- `src/commands/completion.ts`: `IAGENT_COMMANDS` 补全表新增 `codegraph`
- `src/core/templates/codegraph-protocol.ts`: 锁阶梯第六态、状态归还协议、CLI 边界
- `src/core/templates/workflows/spec-explore.ts`、`debug.ts`、`spec-archive.ts`、`spec-bulk-archive.ts`、`project-init.ts`、`migration.ts`、`workflow.ts`、`auto-workflow.ts`: 插入任务后状态归还
- `src/core/doctor.ts`: `stale-cleanable` finding 与清理建议
- `test/codegraph-state.test.ts`、`test/codegraph-protocol.test.ts`、`test/doctor.test.ts`、补全测试: 新增 / 扩展断言
- `openspec/specs/codegraph-lock-state/spec.md`、`openspec/specs/codegraph-call-protocol/spec.md`、`openspec/specs/spec-workflow-skills/spec.md`、`openspec/specs/codegraph-state-cli/spec.md`: 规格同步
- `AGENTS.md`: 守则 15 锁状态枚举与 `codegraph-state-cli` 模块条目
- `skills/**`: `pnpm build && pnpm generate:skills` 重新生成静态快照
- `package.json`、`CHANGELOG.md`、`README.md`: 版本递增与变更记录

### 向后兼容

无破坏性变更：既有五态（`no-lock` / `healthy-writer` / `stale-suspect` / `stale-recoverable` / `rebuild-in-progress`）与动作（`read-only` / `unlock-once` / `sync-once` / `wait-retry` / `skip`）语义保持不变，仅追加第六态 `stale-cleanable` 与动作 `cleanup-once`；`CODEGRAPH_LOCK_LADDER` 等既有导出名保留；不扩大任何技能白名单；`iagent codegraph` 为新增子命令，不影响既有命令。
