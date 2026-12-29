# 探索：CodeGraph 状态归还与历史进程信息清理

## Background

优化项目中所有使用 CodeGraph 的位置，对读取、更新、同步、状态更新等流程的节点读写进行优化。
当前操作后会留下 `writer.pid`、`daemon.pid` 等历史进程信息，后续操作时会造成阻塞或者状态异常
（无法读取 / 写入 / 同步）。调整为：任务操作后及时归还状态，清理历史使用信息。

## 项目规则基线

| 源 | 相关性 | 存在 | 读取 | 关键约束摘要 / 不需要读的理由 |
| :--- | :--- | :--- | :--- | :--- |
| `.iagent/config.yaml` | always | 是 | 已读 | TypeScript 5.9 + Node ≥20.19 ESM CLI；单一真源：CodeGraph 锁判定 `src/core/codegraph-state.ts`；模板改动后 `pnpm build && pnpm generate:skills` |
| `AGENTS.md` | always | 是 | 已读 | 守则 15：锁判定单一源 `codegraph-state.ts`，unlock 仅 stale-recoverable 恰一次，其余状态禁止删除锁产物；模板正文中文；白名单走 `tool-whitelist.ts` |
| `.iagent/rules/spec.md` | phase | 是 | 已读 | 变更真源 Markdown；提案前 90% 评分门；制品含验证锚点与就绪门；终检顺序固定 |
| `.iagent/rules/coding-rules.md` | on-demand | 是 | 已读 | 零猜测；设计先行；外部进程调用走 `child-process.ts`；CodeGraph 锁判定只在 `codegraph-state.ts`；路径断言归一化 |
| `.iagent/rules/testing-rules.md` | on-demand | 是 | 已读 | Vitest；纯函数内核优先单测；进程存活判定必须注入 `isProcessAlive`；外部 CLI 注入 runner；模板改动后须 build + generate:skills |

## 项目技能基线

| 源 | 维度 | 存在 | 读取 | 完整性 | 关键约束摘要 |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `.iagent/skills/domain.md` | domain | 是 | 已读 | ok | 领域分层（模板层 / 生成层 / 命令层 / 制品层）；CodeGraph 锁状态状态机五态，仅 `stale-recoverable` 允许 unlock 恰一次（`codegraph-state.ts:486`） |
| `.iagent/skills/architecture.md` | architecture | 是 | 已读 | ok | 单一真源与纯函数内核惯例；`codegraph-state.ts` 为采集与判定内核 |
| `.iagent/skills/data-contracts.md` | data-contracts | 是 | 已读 | ok | 结构化契约与字段可机器校验约定 |
| `.iagent/skills/integration.md` | integration | 是 | 已读 | ok | 外部 CLI 调用经注入 runner，不产生真实副作用 |
| `.iagent/skills/testing.md` | testing | 是 | 已读 | ok | 单测与 CLI 端到端用例约定 |
| `.iagent/skills/build-release.md` | build-release | 是 | 已读 | ok | 版本递增与 CHANGELOG 约定 |

## 提示词基线 (Prompt Baseline)

**原始提示词**: 优化项目中所有使用codegraph位置，对读取、更新、同步、状态更新等流程读写节点进行优化，当前操作后会留下writer.pid、daemon.pid等历史进程信息，后续操作时会造成阻塞或者状态异常无法读取写入、同步等问题，调整为任务操作后，及时归还状态，清理历史使用信息

**确认后的提示词基线**: [待确认] 见 Questions（提示词校验门与 grill 批量 1 同轮确认）

## 功能流程图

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

| 节点 | 操作 | 触发条件 | 证据位置 | 异常路径 |
| :--- | :--- | :--- | :--- | :--- |
| N1 | 能力探测（MCP 具名工具 → 时效横幅 → CLI `status --json`） | 任务开始 | `src/core/templates/codegraph-protocol.ts:41`（`renderCodegraphProbeOrder`） | 三通道全失败 → `skipped-unavailable` → N9 并 WARN |
| N2 | 锁状态判定：`iagent codegraph status --json` 消费 `evaluateCodegraphLock` 返回 lockState | N1 可用 / 锁冲突重判 | [新建] `src/commands/codegraph.ts` + `src/core/codegraph-state.ts:486` | 判定失败 → 按 `stale-suspect` → N6 只读复用 + WARN |
| N3 | 按 lockState 分流处置 | N2 返回 | `src/core/templates/codegraph-protocol.ts:175`（`renderCodegraphLockLadder`） | 未知状态 → 按 `stale-suspect` 只读 → N6 |
| N4 | `stale-recoverable`：`codegraph unlock` 恰一次 + 回 N2 重判 | lockState=stale-recoverable | `src/core/templates/workflows/spec-archive.ts:305`；`codegraph-protocol.ts:153` | 仍失败 → `skipped-lock` → N9 |
| N4b | `stale-cleanable`：`iagent codegraph cleanup` 恰一次 + 回 N2 重判 | lockState=stale-cleanable | [新建] `src/core/codegraph-state.ts` 清理内核 + `src/commands/codegraph.ts` | 清理失败/竞态 → `skipped-lock` + WARN → N9 |
| N5 | `no-lock`：按需 `codegraph sync` 恰一次 | lockState=no-lock | `src/core/templates/workflows/spec-archive.ts:307` | sync 失败 → WARN → N6 / N9 |
| N6 | CodeGraph 任务操作（读取 / 更新 / 同步 / 状态更新） | N3 放行或 N5 完成 | `src/core/templates/workflows/spec-explore.ts:410`；`spec-archive.ts:297` | busy → N7；锁冲突 → N2 |
| N7 | busy 阶梯：等待 5–10s 重试同调用 ≤2 次 → 降级 Glob/Grep + WARN | 收到 busy 文案 | `src/core/templates/codegraph-protocol.ts:80`（`CODEGRAPH_BUSY_LADDER`） | 耗尽 → `skipped-busy` → N8 |
| N8 | 任务收尾状态归还：`iagent codegraph cleanup --json`（仅删已死 PID 陈旧锁产物） | N6 / N7 结束 | [新建] `src/commands/codegraph.ts` + `src/core/templates/codegraph-protocol.ts` 释放协议常量 | 清理失败 / 不可判定 → WARN 不阻断 → N9 |
| N9 | 记录清理 / 跳过摘要（removed / preserved / skipped）并继续主流程 | N8 完成或任一跳过出口 | [新建] `src/core/codegraph-state.ts` 清理结果契约 | — |

## Analysis

### Deep Analysis Trigger
- Triggered: Yes
- Reason: 用户输入含「优化」修改意图，且涉及既有 CodeGraph 锁判定 / 协议 / doctor / 多技能模板
- Scope: `src/core/codegraph-state.ts`、`src/core/templates/codegraph-protocol.ts`、`src/core/doctor.ts`、消费 CodeGraph 的技能模板

## Codebase Findings

### Discovered Files
- `src/core/codegraph-state.ts`: 锁产物采集（四类锁 + daemon.log 尾部）与五态判定内核
- `src/core/templates/codegraph-protocol.ts`: 探测顺序、调用纪律、busy 阶梯、锁阶梯、CLI 边界单一源
- `src/core/doctor.ts`: `addCodegraphLockFindings` 只读消费快照与判定
- `src/core/dependencies.ts`: codegraph CLI / MCP 安装检测
- `src/core/templates/workflows/spec-explore.ts`: 1.2.1 强制扫描插入锁阶梯
- `src/core/templates/workflows/debug.ts`: 2.2.0 能力探测 + 锁阶梯
- `src/core/templates/workflows/spec-archive.ts`: 4.6 探测 + 6.5 归档后 sync（锁阶梯）
- `src/core/templates/workflows/spec-bulk-archive.ts`: Step 2.5 探测 + Step 11 批量 sync（锁阶梯）
- `src/core/templates/workflows/project-init.ts`: 预扫描 CodeGraph 段 + 锁阶梯
- `src/core/templates/workflows/migration.ts`: 无 CLI 形态锁阶梯
- `src/core/templates/workflows/{workflow,auto-workflow}.ts`: 影响分析广查询（无锁阶梯）
- `src/core/templates/workflows/{feature-doc,frontend-skill-gen,backend-skill-gen}.ts`: 只读 CodeGraph MCP 消费
- `test/codegraph-state.test.ts` / `test/codegraph-protocol.test.ts`: 现有锁判定与协议断言

### Identified Symbols
- `readCodegraphSnapshot` (`src/core/codegraph-state.ts:383`): 采集四类锁与日志尾部
- `evaluateCodegraphLock` (`src/core/codegraph-state.ts:486`): 五态判定
- `renderCodegraphLockLadder` (`src/core/templates/codegraph-protocol.ts:175`): 锁阶梯双形态渲染
- `CODEGRAPH_CLI_BOUNDARY` (`src/core/templates/codegraph-protocol.ts:110`): CLI 子命令白名单
- `addCodegraphLockFindings` (`src/core/doctor.ts:94`): doctor 锁健康 finding
- `defaultIsProcessAlive` (`src/core/codegraph-state.ts:195`): 默认存活探测

### Pattern Matches
- 锁五态：`no-lock` / `healthy-writer` / `stale-suspect` / `stale-recoverable` / `rebuild-in-progress`
- 仅 `stale-recoverable`（`codegraph.lock` 裸 PID 已死）触发 `codegraph unlock`；死 `writer.pid` / 死 `daemon.pid` 落入 `stale-suspect` 或阻止 `no-lock`，无清理出口
- `codegraph unlock` 实际行为（1.6.2 源码）：删除 `codegraph.lock` + `clearStaleDaemonArtifacts`（先经 writer lock 仲裁与 socket 身份探测），不删除 `writer.pid`
- CodeGraph daemon 空闲 300s 自动优雅退出并释放 `writer.pid` / `daemon.pid`；非优雅终止会留下陈旧 pid 文件
- 1.6.2 CLI 无脚本化 `daemon stop`（`codegraph daemon` 为交互式选择器，非 TTY 仅列出）

## Questions

### Q1（提示词 / 需求澄清：清理对象）
"及时归还状态、清理历史使用信息" 的清理面：
- A. 仅清理**已死进程**留下的陈旧锁产物（`writer.pid` / `daemon.pid` / `rebuild.pid` / `codegraph.lock` 的 PID 已死，或 daemon socket 身份不匹配），绝不触碰存活写者
- B. A + 任务结束后**主动停止存活 daemon**（即使健康也终止，立即移除 `writer.pid` / `daemon.pid`；可能中断并发 MCP 会话，下一次 CodeGraph 调用需重新拉起）
- C. 仅新增只读诊断，不自动清理

### Q2（需求澄清：触发时机）
清理动作在哪些位置执行：
- A. 每次任务/技能收尾（所有消费 CodeGraph 的技能在读取 / 同步 / 状态查询完成后）执行一次状态归还清理；同时在新操作前的锁阶梯中清理陈旧产物
- B. 仅写操作（sync / archive / index）结束后清理
- C. 仅当新操作遇到 `stale-suspect` 等异常态时清理

### Q3（需求澄清：损坏文件）
不可解析的 `writer.pid` / `daemon.pid` / `rebuild.pid`（JSON 损坏、非正整数 PID）：
- A. 保留不删（沿用现行规格，只报告）
- B. 视为历史残留，备份为 `*.stale.<timestamp>` 后清理
- C. 直接删除

## 术语表

| 术语 | 定义 | 避免使用 |
|------|------|---------|
| 任务后状态归还（post-task state release） | 消费 CodeGraph 的技能在读取 / 更新 / 同步 / 状态查询等任务操作完成后执行的一次确定性陈旧锁产物清理动作（`iagent codegraph cleanup`）；仅清理可证明已死的锁产物，存活写者与不可判定态不删 | 锁释放（易与 CodeGraph 内部 release 混淆）、自动解锁 |
| stale-cleanable | 新增锁状态（六态之一）：存在已死 PID 的锁产物且无任何存活写者 / 索引锁 / daemon / 重建意图；动作 `cleanup-once`，执行 `iagent codegraph cleanup` 恰一次 | stale-suspect（那是不可判定）、死锁 |

## 架构决策

无 ADR

## 边界场景

- [x] `writer.pid` PID 存活但无日志记录（PID 复用）——按三元一致性判 stale，不得误删存活进程
- [x] `daemon.pid` PID 存活但 socket 不响应——不主动探测 socket、不杀进程、不删 `daemon.pid`
- [x] 清理期间有新写者 acquire（竞态）——删除前复核文件原内容与快照一致，不一致跳过该项并记 WARN
- [x] 不可解析 / 混合存活（任一类锁产物 PID 存活）——整个清理步骤不删任何文件，只报告
- [x] 无 CLI 权限的只读技能（feature-doc / skill-gen）——不扩白名单，仅声明只读降级
- [x] Windows 下不发送终止信号（D1），跨平台仅基于 PID 存活探测与文件删除
- [x] 清理成功后下一次判定回到 `no-lock` 或存活写者态；清理幂等（无陈旧产物时 no-op，`removed: []`）

## Decision Process

### Decision: D1 清理对象与触发面
- **Options Considered**:
  - A: 仅清理已死进程留下的陈旧锁产物，不停止存活 daemon（推荐）
  - B: A + 任务结束后主动停止存活 daemon
  - C: 仅诊断不清理
- **Chosen**: A
- **Rationale**: 安全优先；存活 daemon 由 CodeGraph 空闲超时自愈，清理仅针对已死 / 陈旧残留，避免误杀并发 MCP 会话的活跃写者。

### Decision: D2 触发时机
- **Options Considered**:
  - A: 所有消费 CodeGraph 的技能在任务收尾统一执行一次状态归还清理 + 新操作前锁阶梯中清理陈旧产物（推荐）
  - B: 仅写操作后清理
  - C: 仅异常态清理
- **Chosen**: A
- **Rationale**: 用户目标是「任务操作后及时归还状态」，且新操作前的锁阶梯也需消除陈旧产物阻塞。

### Decision: D3 不可解析文件处理
- **Options Considered**:
  - A: 保留不删，只报告（推荐）
  - B: 备份后清理
  - C: 直接删除
- **Chosen**: A
- **Rationale**: fail-safe；不可判定不删除，沿用现行规格的 stale-suspect 语义。

### Decision: D4 清理实现单源
- **Options Considered**:
  - A: 扩展 `src/core/codegraph-state.ts` 纯函数判定 + 新增确定性清理内核，新增 `iagent codegraph` 子命令（`status` / `cleanup`）作为唯一执行入口（推荐）
  - B: 仅扩展协议文本、让模型手工删文件
- **Chosen**: A
- **Rationale**: 判定与清理都必须确定性可单测；技能正文不应自行判断并删除锁文件；`iagent codegraph status --json` 让跨项目技能消费同一判定结论。

### Decision: D5 存活与不可判定保护
- **Options Considered**:
  - A: 任何存活 PID 的 writer / indexLock / daemon / rebuild 均不清理，整体只读复用（推荐）
  - B: 仅 writer 存活保护
- **Chosen**: A
- **Rationale**: 误删活跃锁会损坏索引；并吸收 `writer.pid` 的 `ready:false` 判 `stale-suspect` 的规格缺口。

### Decision: D6 失败语义
- **Options Considered**:
  - A: 清理失败 / 竞态 / 不可判定均记 WARN 不阻断主流程（推荐）
  - B: 清理失败阻断
- **Chosen**: A
- **Rationale**: CodeGraph 是可选增强；清理失败不得阻断归档 / 探索 / 调试主流程，沿用 `skipped-*` 统一出口。

## Decisions

- D1: 清理对象仅限已死进程留下的陈旧锁产物；不主动停止存活 daemon（确认于 grill 批量 1）。
- D2: 所有消费 CodeGraph 的技能在任务收尾统一执行一次状态归还清理，并在新操作前锁阶梯中清理陈旧产物（确认于 grill 批量 1）。
- D3: 不可解析的锁产物保留不删、只报告，按 stale-suspect 处理（确认于 grill 批量 1）。
- D4: 清理与判定单源落在 `src/core/codegraph-state.ts`；新增 `iagent codegraph` 子命令（`status --json` / `cleanup --json`）作为唯一执行入口（确认于 grill 批量 1）。
- D5: 任意存活 PID 的 writer / indexLock / daemon / rebuild 一律不清理，整体只读复用（确认于 grill 批量 1）。
- D6: 清理失败 / 竞态 / 不可判定记 WARN 不阻断主流程（确认于 grill 批量 1）。

## 硬约束

- 仅清理可证明已死 PID 的锁产物；存活写者（writer / indexLock / daemon / rebuild 任一存活）MUST NOT 删除任何锁产物 — source: D1
- 不可解析的锁产物 MUST NOT 删除，按 stale-suspect 只读处理 — source: D3
- 锁状态判定与清理内核只在 `src/core/codegraph-state.ts` 实现，MUST NOT 另立第二份判定 — source: D4
- 清理失败 MUST NOT 阻断主流程 — source: D6

## Scope Changes

| 变更时间 | 变更类型 | 变更描述 | 原因 |
|---------|---------|---------|------|

## Pending

### For Phase 2 Impact Analysis
- `readCodegraphSnapshot` / `evaluateCodegraphLock` (`src/core/codegraph-state.ts`) - Priority: HIGH
- `renderCodegraphLockLadder` / `CODEGRAPH_CLI_BOUNDARY` (`src/core/templates/codegraph-protocol.ts`) - Priority: HIGH
- `addCodegraphLockFindings` (`src/core/doctor.ts`) - Priority: MEDIUM
- `iagent` CLI 命令注册（若新增清理命令）`src/cli/index.ts` / `src/commands/completion.ts` - Priority: HIGH
- 11 个 CodeGraph 消费技能模板 - Priority: HIGH

### Unresolved Decisions
- Q1 / Q2 / Q3 见 Questions
