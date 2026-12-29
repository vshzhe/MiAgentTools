## Context

- CodeGraph 锁判定集中在 `src/core/codegraph-state.ts`（纯函数 `evaluateCodegraphLock` + I/O 采集 `readCodegraphSnapshot`），协议文本集中在 `src/core/templates/codegraph-protocol.ts`，`iagent doctor` 只读复用同一判定。
- 现有五态只对 `codegraph.lock` 的已死 PID 提供 `stale-recoverable` / `unlock-once` 出口；`writer.pid` / `daemon.pid` / `rebuild.pid` 的已死 PID 无清理出口。
- 命令层（`src/commands/` + `src/cli/index.ts`）尚未暴露 CodeGraph 状态查询 / 清理命令，技能只能读取原始锁文件并依赖模型推理。
- 符号级影响表见 `proposal.md` 的 `### Impact Analysis`。

### 架构影响

| 受影响模块 | 模块职责 | 本变更的影响 | 断裂风险 |
| :--- | :--- | :--- | :--- |
| `src/core/codegraph-state.ts` | 锁产物采集与五态判定内核 | 追加第六态 `stale-cleanable` / `cleanup-once`、`ready:false` 判定、确定性清理内核与结果契约 | 中：既有五态语义不得变化；清理须可注入 fs / 存活探测以便单测 |
| `src/commands/codegraph.ts` + `src/cli/index.ts` + `src/commands/completion.ts` | CLI 命令层与补全表 | 新增 `iagent codegraph status/cleanup` 子命令并同步补全表 | 中：守则 3 要求新增 CLI 命令同步注册 + `IAGENT_COMMANDS` |
| `src/core/templates/codegraph-protocol.ts` | CodeGraph 协议文本单一源 | 锁阶梯增加第六态分流、新增状态归还协议渲染段、CLI 边界补充 `iagent codegraph` | 高：8 个技能模板与 references 消费；须保持 `CODEGRAPH_LOCK_LADDER` 导出与只读形态 |
| `src/core/templates/workflows/*.ts` | 技能正文（含 CodeGraph 消费技能） | CLI 型技能插入任务后状态归还；只读技能声明只读降级 | 中：技能体积预算 ≤500 行/24,000 字符；须重新生成 `skills/` 快照 |
| `src/core/doctor.ts` | 只读体检内核 | 增加 `stale-cleanable` finding 与清理建议；保持只读不修 | 低：复用同一判定，只新增 finding 分支 |

### 流程基准引用

本变更以 `exploration.md` 的 `## 功能流程图`（N1–N9，经流程最终确认门确认）为生成锚点，不在设计中重新发明流程：

```mermaid
flowchart TD
  N1["N1 能力探测（三通道）"] -->|可用| N2["N2 锁状态判定 iagent codegraph status --json"]
  N1 -->|三通道全失败| N9["N9 记录 skipped / 摘要并继续主流程"]
  N2 --> N3["N3 按 lockState 分流"]
  N3 -->|healthy-writer / stale-suspect / rebuild-in-progress| N6["N6 CodeGraph 任务操作（读取/更新/同步/状态更新）"]
  N3 -->|no-lock| N5["N5 codegraph sync 恰一次"]
  N3 -->|stale-recoverable| N4["N4 codegraph unlock 恰一次"]
  N3 -->|stale-cleanable| N4b["N4b iagent codegraph cleanup 恰一次"]
  N4 --> N2
  N4b --> N2
  N5 --> N6
  N6 -->|busy| N7["N7 busy 阶梯：等待重试 ≤2 → 降级 Glob/Grep"]
  N6 -->|锁冲突| N2
  N6 -->|任务完成| N8["N8 任务收尾：iagent codegraph cleanup --json"]
  N7 --> N8
  N8 --> N9
```

| 节点 | 操作 | 证据位置 |
| :--- | :--- | :--- |
| N1 | 能力探测三通道 | `src/core/templates/codegraph-protocol.ts:41` |
| N2 | 锁状态判定（`iagent codegraph status --json`） | [新建] `src/commands/codegraph.ts` + `src/core/codegraph-state.ts:486` |
| N3 | 按 lockState 分流 | `src/core/templates/codegraph-protocol.ts:175` |
| N4 | `stale-recoverable` → `codegraph unlock` 恰一次 | `src/core/templates/workflows/spec-archive.ts:305` |
| N4b | `stale-cleanable` → `iagent codegraph cleanup` 恰一次 | [新建] `src/core/codegraph-state.ts` 清理内核 + `src/commands/codegraph.ts` |
| N5 | `no-lock` → `codegraph sync` 恰一次 | `src/core/templates/workflows/spec-archive.ts:307` |
| N6 | CodeGraph 任务操作（读取 / 更新 / 同步 / 状态更新） | `src/core/templates/workflows/spec-explore.ts:410` |
| N7 | busy 阶梯（等待重试 ≤2 → 降级） | `src/core/templates/codegraph-protocol.ts:80` |
| N8 | 任务收尾状态归还 `iagent codegraph cleanup --json` | [新建] `src/commands/codegraph.ts` |
| N9 | 记录清理 / 跳过摘要 | [新建] `src/core/codegraph-state.ts` 清理结果契约 |

## Goals / Non-Goals

**Goals**:
- 为已死 PID 的陈旧锁产物提供确定性清理出口，任务操作后及时归还状态
- 判定与清理保持单一源（`codegraph-state.ts`），技能通过 CLI 消费同一结论
- 清理失败 / 竞态 / 不可判定不阻断主流程，存活写者与损坏文件绝不误删
- 无 CLI 权限的只读技能不扩白名单，跨平台行为一致

**Non-Goals**:
- 不主动停止存活的 CodeGraph daemon（探索 D1 / DD1）
- 不修改 CodeGraph 自身的锁写入语义与数据库结构
- 不引入新的 npm 依赖、不修改 `.codegraph/config.json`
- 不为 feature-doc / frontend-skill-gen / backend-skill-gen 增加 `Bash(iagent:*)` 白名单
- 不改变 `iagent doctor` 的只读定位

## Decisions

### DD1: 追加第六态 `stale-cleanable` / `cleanup-once`（承接探索 D1、D5）
- **选择**: `evaluateCodegraphLock` 在无任何存活产物（writer / indexLock / daemon / rebuild 均不存活）且存在至少一个可解析 PID 已死的锁产物时返回 `stale-cleanable` / `cleanup-once`；既有 `stale-recoverable` / `unlock-once`（`codegraph.lock` 已死）保持不变。
- **理由**: 保留既有五态与规格兼容性，同时给死 `writer.pid` / `daemon.pid` / `rebuild.pid` 明确出口；仅删除可证明已死的产物，不触碰存活写者。
- **备选**: 复用 `stale-recoverable` 扩大语义（会改变既有规格与测试断言）。

### DD2: 确定性清理内核与竞态保护（承接探索 D3、D6）
- **选择**: 新增 `cleanupCodegraphStaleArtifacts(projectRoot, options)`：复用 `readCodegraphSnapshot` + `evaluateCodegraphLock` 结论；逐个删除前重新读取原内容并比对快照（不一致跳过并记 WARN）；仅删除 `state=parsed` 且 PID 已死的产物；`unparsable` 保留；fs / `isProcessAlive` 可注入。
- **理由**: 纯判决 + 可注入 I/O 便于单测；删除前复核抵御清理与新 acquire 的竞态；fail-safe 语义清晰。
- **备选**: 调用 `codegraph unlock`（不删 `writer.pid`，且对存活 `codegraph.lock` 会无条件删除，不安全）。

### DD3: 新增 `iagent codegraph status/cleanup` 子命令（承接探索 D2、D4）
- **选择**: 新建 `src/commands/codegraph.ts`，注册 `iagent codegraph status [--json]` 与 `iagent codegraph cleanup [--json] [--dry-run]`；同步 `IAGENT_COMMANDS` 补全表；`cleanup` 退出码始终 0（失败记 warnings 不阻断），`--dry-run` 只报告不删除。
- **理由**: 技能与 doctor 消费同一确定性入口，替代模型读原始文件推理；符合守则 3 的新增命令流程。
- **备选**: 仅扩展 `iagent doctor`（会破坏其只读定位，且无清理入口）。

### DD4: 协议新增任务后状态归还段落（承接探索 D2、D4）
- **选择**: 在 `codegraph-protocol.ts` 新增 `CODEGRAPH_RELEASE_PROTOCOL` / 渲染函数（按是否有 `Bash(iagent:*)` 区分可执行与只读降级形态）；`renderCodegraphLockLadder` 增加第六态行；`CODEGRAPH_CLI_BOUNDARY` 补充 `iagent codegraph status/cleanup`；8 个 CLI 型技能模板插值，3 个只读技能仅保留降级声明。
- **理由**: 单一源渲染避免多模板副本漂移；技能无需理解内部实现，只消费锁定动作。
- **备选**: 在各技能正文手写清理步骤（重复且易漂移）。

### DD5: doctor 只读复用与建议对齐（承接探索 D6）
- **选择**: `addCodegraphLockFindings` 增加 `stale-cleanable` warning finding，`fix` 指向 `iagent codegraph cleanup`；`stale-recoverable` / `stale-suspect` 的 fix 建议同步指向统一入口；不执行任何删除。
- **理由**: 保持 doctor「只报不修」定位，同时与清理内核口径一致。
- **备选**: doctor 提供 `--fix`（违反只读定位）。

### DD6: `writer.pid` `ready:false` 纳入 `stale-suspect`（承接探索 D5）
- **选择**: `evaluateCodegraphLock` 对 `writer.pid` 满足 `ready === false` 的存活写者判 `stale-suspect`（与既有协议第 4 条对齐），不删除。
- **理由**: 补齐规格与实现之间的判定缺口，避免启动期半写者被误判为健康。
- **备选**: 维持忽略 `ready`（与协议文字不一致）。

## Risks / Trade-offs

| 风险 | 缓解 |
| :--- | :--- |
| 清理与新写者 acquire 竞态导致误删新锁 | 删除前重读原内容与快照比对，不一致跳过该项并记 WARN |
| PID 被系统复用导致误删无关进程的 pid 文件 | 仅删 PID 已死的产物；存活 PID 一律保留；三元不一致判 `stale-suspect` 不删 |
| 既有五态测试 / 协议断言回归 | 仅追加枚举值与分支；保留全部既有导出与语义，扩展测试覆盖新态 |
| 技能正文体积超预算 | 状态归还协议以常量插值 + references 承载，`test/skill-size-budget.test.ts` 守护 |
| Windows 进程探测与删除差异 | 不发送终止信号；仅依赖 `process.kill(pid,0)` 语义与 `fs.unlinkSync`；注入测试避免真实 PID |
| 新增 CLI 命令遗漏补全表 / 版本信号 | 守则 3 同步 `cli/index.ts` + `completion.ts`；`version-bump.ts` 命令信号自动判定 minor |
