# CodeGraph 锁占用与历史残留治理 — 探索记录

## Background

用户诉求（原文）：

> 优化修复 explore、workflow、auto-workflow、debug、archive 及其他相关功能中关于 codegraph 功能使用逻辑，对存在 read、write、daemon pid 文件占用、阻塞存在时，需要验证对应 pid、log 日志时间戳，防止因历史数据导致 codegraph 处于占用阻塞状态，数据读取、写入、同步等情况无法使用问题。

## 项目规则基线

| 源 | 相关性 | 存在 | 读取 | 关键约束摘要 / 不需要读的理由 |
| :--- | :--- | :--- | :--- | :--- |
| `.iagent/config.yaml` | always | 是 | 已读 | TypeScript 5.9 + Node ≥20.19 ESM + Commander 14 + Vitest 3；本地 CLI（无服务端/无 DB/无 HTTP）；分层：模板层 → 生成层 → 命令层；单一真源优先；技能模板改动后须 `pnpm build && pnpm generate:skills` |
| `AGENTS.md` | always | 是 | 已读 | 修改守则 1（模板改动后 build + generate:skills）、守则 2（allowedTools 三层组合与 CodeGraph MCP 双写 / CLI 条目）、守则 9（spec 模板单一源 + CMD:SKIP）、项目约定「CodeGraph 协议单一源」；`iagent doctor` 为只读体检 |
| `.iagent/rules/spec.md` | phase | 是 | 已读 | 变更真源 Markdown；制品须含验证锚点；就绪门五判定；终检顺序固定 |
| `.iagent/rules/coding-rules.md` | on-demand | 是 | 已读（impl 域蒸馏相关） | 技能模板正文唯一源；单一真源优先（skill-id / command-references / command-artifacts / tool-whitelist）；配置写入非破坏；外部进程走 child-process；路径归一化 |
| `.iagent/rules/testing-rules.md` | on-demand | 是 | 未读 | 本次为设计阶段，测试框架约定在实现阶段读取（Vitest 3，实现期以现有测试为范例） |

## 项目技能基线

| 源 | 维度 | 存在 | 读取 | 完整性 | 关键约束摘要 |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `.iagent/skills/backend-design.md` | —（scope=backend，phases=design） | 是 | 已读 | ok | 三层架构与单一真源优先；派生而非复制；适配器隔离；宿主机制解耦；委派 fail-safe；配置写入非破坏；失败非阻断；新增公共能力面须同步版本判定信号 |

> 说明：`iagent skills --json --phase design` 仅返回 backend-design 一项；无前端侧技能。本次变更不改前端。

## 提示词基线 (Prompt Baseline)

**原始提示词**: 优化修复 explore、workflow、auto-workflow、debug、archive 及其他相关功能中关于 codegraph 功能使用逻辑，对存在 read、write、daemon pid 文件占用、阻塞存在时，需要验证对应 pid、log 日志时间戳，防止因历史数据导致 codegraph 处于占用阻塞状态，数据读取、写入、同步等情况无法使用问题。

**确认后的提示词基线**: 同原始提示词（清晰输入，一句话复述即直通）

> 一句话复述理解：把 CodeGraph 的「占用 / 阻塞」判定从单一 `writer.pid` 扩展为「多锁文件 + PID 存活 + 日志与 startTime 时间戳交叉验证」，让 explore / debug / project-init / migration / workflow / auto-workflow / archive 在遇到历史残留锁时能确定性恢复或确定性降级，而不是长期卡在「占用」状态。

## 功能流程图

```mermaid
flowchart TD
    S[技能进入 CodeGraph 步骤] --> N1[N1 采集锁快照<br/>四类锁文件 + daemon.log 尾部]
    N1 --> N2[N2 能力探测三通道<br/>MCP → 时效横幅 → CLI status]
    N2 -->|三通道全失败| N14[N14 skipped-unavailable<br/>降级 Glob/Grep + WARN]
    N2 -->|任一可用| N3[N3 锁判定 evaluateCodegraphLock<br/>纯函数]
    N3 -->|no-lock| N4[N4 只读查询<br/>确认无写者才按需 sync 一次]
    N3 -->|healthy-writer| N5[N5 只读复用索引<br/>禁止 unlock / sync]
    N3 -->|stale-suspect| N6[N6 只读复用 + 查询失败降级<br/>禁止 unlock / 删文件]
    N3 -->|stale-recoverable| N7[N7 codegraph unlock 恰一次<br/>重试读取一次]
    N3 -->|rebuild-in-progress| N12[N12 等待后重试一次]
    N7 -->|仍失败| N15[N15 skipped-lock<br/>降级 Glob/Grep + WARN]
    N7 -->|成功| N8[N8 查询 / 同步]
    N4 --> N8
    N5 --> N8
    N6 --> N8
    N8 --> N9[N9 错误归类<br/>锁冲突 / busy / rebuild 分流]
    N9 -->|busy| N10[N10 busy 阶梯<br/>等待 5-10s 重试 ≤2]
    N9 -->|锁冲突| N11[N11 回锁阶梯重新判定]
    N9 -->|rebuild in progress| N12
    N12 -->|仍失败| N15
    N8 --> N13[N13 留痕 + 继续主流程]
    N10 --> N13
    N11 --> N13
    N12 --> N13
    N13 --> E[进入技能后续步骤]

    N16[N16 doctor 采集同一份锁快照] --> N17[N17 锁健康判定]
    N17 --> N18[N18 输出只读 finding<br/>残留 / 三源不一致 / rebuild 疑似卡住]
```

| 节点 | 操作 | 触发条件 | 证据位置 | 异常路径 |
| :--- | :--- | :--- | :--- | :--- |
| N1 | 采集锁快照：读 `codegraph.lock`（裸 PID）、`writer.pid`、`rebuild.pid`、`daemon.pid`（JSON）与 `daemon.log` 尾部 ≤200 行 | 技能任一 CodeGraph 步骤开始前 | `.codegraph/*`；实测格式见 Codebase Findings 表；`~/.codegraph/bundles/win32-x64-1.6.2/lib/dist/utils.js:FileLock.acquire`、`mcp/writer-lock.js:decodeWriterLockInfo`、`mcp/daemon-paths.js` | 文件缺失 → 记 `absent` 并继续；JSON 解析失败 → 记 `unparsable` |
| N2 | 能力探测三通道（MCP 具名工具 → 时效横幅 → CLI `status --json`） | N1 之后 | `src/core/templates/codegraph-protocol.ts:41` `renderCodegraphProbeOrder` | 三通道全失败 → N14 |
| N3 | `evaluateCodegraphLock(snapshot)` 纯函数判定五态 | 快照就绪 | `[新建] src/core/codegraph-state.ts` — 预期导出 `readCodegraphSnapshot` / `evaluateCodegraphLock` | 快照不可判定 → `stale-suspect` → N6 |
| N4 | 无锁 → 只读查询；仅「确认无 daemon 且无写锁」时按需 `codegraph sync` 一次 | N3=no-lock | `codegraph-protocol.ts:126`（既有条件句） | sync 失败 → WARN 继续 |
| N5 | daemon 是合法写者 → 只读复用 | N3=healthy-writer | `codegraph-protocol.ts:124` | 查询失败 → 降级 Glob/Grep |
| N6 | stale-suspect → 只读复用，查询失败降级 | N3=stale-suspect（PID 复用 / 时间戳不符 / 解析失败） | 新增，承载 D4 硬约束 | 查询失败 → N13 |
| N7 | `codegraph unlock` 恰一次后重试读取一次 | N3=stale-recoverable（`codegraph.lock` 的 PID 已死且无存活写者） | `codegraph-protocol.ts:125`（既有，但触发条件须按 D6 更正） | 仍失败 → N15 |
| N8 | 执行实际查询 / 同步 | 判定完成 | 各技能既有步骤（如 `spec-archive.ts:244`、`spec-bulk-archive.ts:354`） | 错误 → N9 |
| N9 | 错误归类：`database is locked by another process (PID N)` / `index rebuild is in progress` → 锁冲突；`busy serving other concurrent requests` → busy | N8 出错 | `~/.codegraph/.../utils.js:FileLock.acquire:287,312`、`writer-lock.js:RebuildInProgressError`、`mcp/query-pool.js:128` | 文案不匹配 → 记为普通失败并降级 → N13 |
| N10 | busy 阶梯 | N9=busy | `codegraph-protocol.ts:79` | 耗尽 → `skipped-busy` → N13 |
| N11 | 回锁阶梯重新判定 | N9=锁冲突 | `codegraph-protocol.ts:119`（更正后） | 不可判定 → `skipped-lock` → N15 |
| N12 | rebuild 进行中：等待后重试一次，仍失败 `skipped-lock` | N9=rebuild 或 N3=rebuild-in-progress | `writer-lock.js:assertNoRebuild` | 仍失败 → N15 |
| N13 | 留痕（步骤名 + 跳过原因 + 降级工具）并继续主流程 | 任一出口 | `codegraph-protocol.ts:94` `CODEGRAPH_SKIP_POLICY` | — |
| N14 | `skipped-unavailable` → 降级 Glob/Grep + WARN | 三通道全失败 | 同上 | 不阻断流程 |
| N15 | `skipped-lock` → 降级 Glob/Grep + WARN | 锁不可解 / 重建未完成 | 同上 | 不阻断流程 |
| N16 | doctor 采集同一份锁快照（复用 `readCodegraphSnapshot`） | `iagent doctor` 运行 | `src/core/doctor.ts:297`（deps 区扩展） | 快照失败 → 记 info 不阻断 |
| N17 | 锁健康判定（复用 `evaluateCodegraphLock`） | N16 之后 | `[新建] src/core/codegraph-state.ts` | 不可判定 → info 级 finding |
| N18 | 输出只读 finding（残留 / 三源不一致 / rebuild 疑似卡住） | N17 之后 | `src/core/doctor.ts` findings 契约（`area`/`severity`/`code`/`message`/`fix`） | 只报不修，无失败路径 |

> **流程基准确认状态**：已确认（2026-12-12 流程最终确认门，用户回复「确认，继续」）

## 需求发散

| 维度 | 结论 | 证据 |
| :--- | :--- | :--- |
| 直接影响 | `codegraph-protocol.ts` 的锁阶梯 / busy 阶梯 / 跳过出口三个常量重写；`spec-archive.ts` / `spec-bulk-archive.ts` 的 daemon 感知段改引用新渲染函数；`spec-explore.ts` / `debug.ts` / `project-init.ts` / `migration.ts` 新增锁阶梯消费 | `src/core/templates/codegraph-protocol.ts:79,94,119`；`workflows/spec-archive.ts:244`；`workflows/spec-bulk-archive.ts:354`；`workflows/spec-explore.ts:384`；`workflows/debug.ts:36`；`workflows/project-init.ts:243`；`workflows/migration.ts:138` |
| 间接影响 | `src/core/doctor.ts` deps 区新增锁健康检查；`test/codegraph-protocol.test.ts` 断言扩展；`skills/` 静态快照须重新生成（`pnpm build && pnpm generate:skills`）；版本递增（新增公共模块 → minor 信号） | `src/core/doctor.ts:297`；`test/codegraph-protocol.test.ts`；`AGENTS.md` 修改守则 1；`src/core/version-bump.ts:545` |
| 契约影响 | 无 CLI 权限形态（migration / workflow / auto-workflow）必须保持「无 CLI」前提，MUST NOT 因新增锁阶梯而要求 `Bash(codegraph:*)` 白名单；`CODEGRAPH_LOCK_LADDER` 若改为函数则属模块契约变更，须保留原名导出或同步全部 2 处调用点 | `workflows/migration.ts:138`、`workflows/workflow.ts:461`、`workflows/auto-workflow.ts:243` 的 allowedTools 无 `CODEGRAPH_CLI`；`codegraph-protocol.ts:119` 的 2 个调用点 |
| 同类场景 | `spec-update.ts` 与 `spec-verify.ts` 无 CodeGraph 消费（`grep` 零命中），本次不扩面；`reconcile` / `uninstall` 不涉及锁 | `grep -rn "codegraph" src/core/templates/workflows/{spec-update,spec-verify,review,proposal-review}.ts` 无输出 |
| 非功能影响 | 判定必须可单测（纯函数 + 注入 fs/存活探测）；doctor 只读不修；锁冲突不再被 busy 阶梯吞掉会改变既有重试次数观测（busy 上限仍为 3 次）；日志读取须有界（只读尾部，MUST NOT 全量读 201KB 文件） | `test/codegraph-protocol.test.ts`；`src/core/doctor.ts` 文件头「Nothing here clones, syncs, or repairs」；`.codegraph/daemon.log` 实测 201KB |


## Analysis

### Deep Analysis Trigger
- Triggered: Yes（输入含「优化 / 修复」，且为修改既有协议）
- Reason: 修改既有 `codegraph-protocol.ts` 单一源与 6 个模板的消费点
- Scope: `src/core/templates/codegraph-protocol.ts`、`spec-explore.ts`、`debug.ts`、`project-init.ts`、`migration.ts`、`spec-archive.ts`、`spec-bulk-archive.ts`、`workflow.ts`、`auto-workflow.ts`；可能新增只读判定内核与 doctor 体检项

## Codebase Findings

### Discovered Files
- `src/core/templates/codegraph-protocol.ts`：探测顺序 / 调用纪律 / busy 阶梯 / CLI 边界 / 跳过出口 / 锁阶梯的**唯一真源**（129 行）
- `src/core/templates/workflows/spec-archive.ts:189,244`：唯一按「daemon 感知」实现锁阶梯的技能（4.6 探测 + 6.5 同步）
- `src/core/templates/workflows/spec-bulk-archive.ts:354`：批量归档同构实现（2.5 + 11）
- `src/core/templates/workflows/spec-explore.ts:384-493,655-700`：强制 CodeGraph 基础扫描 + 多项目扫描；**只消费 probe / busy / CLI 边界 / skip 策略，未消费锁阶梯**
- `src/core/templates/workflows/debug.ts:30-140`：分层排查协议（2.2.1–2.2.4）；同样未消费锁阶梯
- `src/core/templates/workflows/project-init.ts:242-253`：项目预扫描的 CodeGraph 探测与降级
- `src/core/templates/workflows/migration.ts:138`：仅 MCP（无 CLI 权限）的调用纪律形态
- `src/core/templates/workflows/workflow.ts:262`、`auto-workflow.ts:60`：提案前影响分析「一次广查询」，无 CLI 权限
- `src/core/doctor.ts:297-303`：deps 区仅检测 `codegraph` CLI 可用性（无锁 / 索引健康）
- `test/codegraph-protocol.test.ts`：协议文本断言（busy / CLI / 探测 / 模板消费）

### Identified Symbols
- `CODEGRAPH_LOCK_LADDER` (`src/core/templates/codegraph-protocol.ts:119`)：当前只读 `writer.pid`，把「不可判定」按存活处理；「不存活 → unlock」与 CodeGraph 实际实现不符
- `CODEGRAPH_BUSY_LADDER` (`:79`)：只识别 `busy serving other concurrent requests`；未覆盖 `database is locked (PID N)` / `index rebuild is in progress`
- `CODEGRAPH_SKIP_POLICY` (`:94`)：声明了 `skipped-lock`，但仅归档技能会产出该状态
- `renderCodegraphProbeOrder` (`:41`)：可注入的两/三通道探测（13 处调用）
- `evaluateLockState`（待建，`src/core/codegraph-state.ts`）：确定性判定内核候选

### 事实核查（CodeGraph v1.6.2 安装包实证）

只读检查 `~/.codegraph/bundles/win32-x64-1.6.2/lib/dist/**` 与 `.codegraph/` 实际文件：

| 锁/诊断产物 | 真实格式 | 谁写 | 谁清 | 当前协议是否覆盖 |
| :--- | :--- | :--- | :--- | :--- |
| `codegraph.lock` | **裸 PID 文本**（`String(process.pid)`） | CLI 索引 / sync（`FileLock`） | 进程退出释放；死 PID 自我覆盖；`codegraph unlock` 删除 | ❌ 未提及 |
| `writer.pid` | **JSON** `{pid,mode,startedAt,ready}` | 唯一 writer（daemon / direct / fallback） | 持有者释放；**死 PID 由下次 acquire 自愈**；`unlock` **不会**删除它 | ✅（但动作语义有误） |
| `rebuild.pid` | JSON（同 writer 结构） | `codegraph index` 重建 | 重建结束释放 | ❌ 未提及 |
| `daemon.pid` | JSON `{pid,version,socketPath,startedAt}` | daemon | `codegraph unlock` 的 `clearStaleDaemonArtifacts` 清理（先用 socket 身份探测） | ❌ 未提及 |
| `~/.codegraph/daemons/<hash>.json` | JSON（root/pid/version/socketPath/startedAt） | daemon 启动 | 优雅退出删除；读者按 pid 存活修剪 | ❌ 未提及 |
| `daemon.log` | 文本行 `[ISO 时间戳] [CodeGraph daemon] Listening ... (pid N, vX)`、`Auto-synced`、`Shutting down` | daemon | 不轮转（本机已 201KB，含 2026-10-12 旧记录） | ❌ 未提及 |

本机实测一致性（2026-12-12）：`writer.pid` = `{"pid":6452,"mode":"daemon","startedAt":1797078442344,"ready":true}`；`daemon.pid` = pid 6452；`daemon.log` 末段 `[2026-12-12T12:27:22.389Z] Listening ... (pid 6452)`。三者互相印证 —— 说明「pid + startedAt + 日志时间戳」三元交叉验证**在当前机器上可判定**，也说明日志里大量 2026-10 的旧 `Listening (pid 20336)` 记录会误导只看日志的判断。

### 已识别的缺陷（本次要修的问题）

1. **锁产物集合不完整**：协议只认 `writer.pid`，实际有 5 类锁/诊断产物。仅凭 `writer.pid` 无法覆盖 CLI 索引器占 `codegraph.lock`、`codegraph index` 重建占 `rebuild.pid`、陈旧 `daemon.pid` 指向已被复用的 PID 等场景。
2. **PID 复用未验证**：`process.kill(pid,0)` 存活只证明「PID 有人在用」，不证明「这是 CodeGraph daemon」。CodeGraph 自己用 socket identity probe 防 PID 复用；我们的协议只做裸存活探测 → 历史残留 + PID 复用会被误判为「健康 daemon」，导致长期只读降级、永不自愈。
3. **日志时间戳未参与判定**：用户明确要求验证 log 时间戳。当前协议完全不读 `daemon.log`，无法区分「刚启动的 daemon」与「几个月前的残留行」。
4. **`unlock` 语义错配**：协议写「`writer.pid` 不存活 → 执行一次 `codegraph unlock`」，但实测 `unlock` 只删 `codegraph.lock` + 清理陈旧 daemon 产物，**不删 `writer.pid`**；`writer.pid` 的死 PID 由下次 acquire 自愈。在无 `codegraph.lock` 的场合执行 unlock 是无效动作，会让技能误以为「已恢复」。
5. **`database is locked` 被误分类为 busy**：真实锁冲突文案是 `CodeGraph database is locked by another process (PID N)` 与 `CodeGraph index rebuild is in progress`，当前 busy 阶梯只认 `busy serving other concurrent requests`。锁冲突会被当成排队 → 重试 2 次 → 直接降级，永远不进入锁阶梯，也不会给出可执行建议。
6. **锁阶梯只被 2/8 个技能消费**：explore / debug / project-init / migration / workflow / auto-workflow 均无锁阶梯；探索与排查恰恰是最常读索引的环节，历史残留锁会让其长期 `skipped-*` 且无恢复路径。
7. **无确定性判定内核**：锁判定全靠 LLM 阅读长文本并按步骤推理，无法测试、无法在 doctor 中复用。
8. **doctor 不覆盖 CodeGraph 健康**：`iagent doctor` 的 deps 区只查 CLI 是否存在，不报告「锁残留 / 索引陈旧 / rebuild 卡住」。

### Pattern Matches
- 单一源协议常量 + 模板插值：`src/core/templates/lessons-protocol.ts`、`verify-checklist.ts`、`branch-isolation.ts`
- 纯函数判定内核：`src/core/spec/validation/readiness.ts`、`src/core/version-bump.ts`、`src/core/rule-selection.ts`
- 只读体检报告：`src/core/doctor.ts`（findings + severity + fix 建议）

## Questions

（grill 追问结果待写入）

## 术语表

| 术语 | 定义 | 避免使用 |
|------|------|---------|
| 锁产物（lock artifacts） | `.codegraph/` 下的 `codegraph.lock` / `writer.pid` / `rebuild.pid` / `daemon.pid` 四类文件，分别代表索引写锁、写者归属、重建意图、daemon 归属 | 锁文件（笼统） |
| 三元一致性 | PID 存活 + `writer.pid.startedAt` + `daemon.log` 中同 PID 的最近时间戳三者互相印证 | 存活校验（只覆盖第一项） |
| stale-suspect | 证据不足以证明「活跃」的占用状态（PID 复用、时间戳不符、解析失败）：只读降级，绝不 unlock / 删文件 | 死锁、不可用 |
| 历史残留 | 进程已退出但锁文件仍在（含日志中的旧 `Listening` 行），可从 pid 与时间戳判定 | 陈旧数据（含糊） |

## 架构决策

无 ADR

> ADR 三条件复核（2026-12-12）：① 难以逆转 —— 否，协议常量 + 纯函数，可回退；② 脱离上下文令人意外 —— 部分（stale-suspect 不 unlock 需要理由），但理由已由 D3 与 `## 硬约束` 逐字承载；③ 真实权衡 —— 是。三条件未同时满足，不新建 ADR。

## 边界场景

- [ ] B1：`writer.pid` 的 pid 存活但属于无关进程（PID 复用）→ 三元一致性失败 → stale-suspect，只读降级，不 unlock
- [ ] B2：`codegraph.lock` 存在且 PID 已死、`writer.pid` 不存在 → unlock 一次后成功
- [ ] B3：`rebuild.pid` 存活（重建进行中）→ 不 unlock，等待一次后仍失败 → skipped-lock
- [ ] B4：`daemon.log` 只有旧 pid 的 `Listening` 行（进程已换）→ 不可作为存活依据
- [ ] B5：所有锁文件缺失（纯 CLI 首次使用）→ 无 daemon，可按需 sync 一次
- [ ] B6：`daemon.pid` 存活但 socket 不通 → 归 CodeGraph 自身的 proxy 逻辑；我们只读复用，不删
- [ ] B7：无 CLI 权限的技能（migration / workflow / auto-workflow）→ 只读判定 + 降级，MUST NOT unlock
- [ ] B8：Windows 上 `process.kill(pid,0)` 对无权限进程抛 EPERM → 视为存活（与 CodeGraph 自身实现一致）

> 收敛说明：B1→`stale-suspect`（D3/D4）、B2→`stale-recoverable`（D5）、B3→`rebuild-in-progress`（D7）、B4→按 PID 过滤日志（D3）、B5→`no-lock`（D5 条件句）、B6→`healthy-writer` 只读复用不删（D4/D6）、B7→无 CLI 形态（D8）、B8→存活探测 EPERM 视为存活（D8）。八条均已落入规格 Scenario 或判定内核契约。

## Decision Process

### Decision: 锁判定实现形态
**Options Considered**:
- Option A: 纯函数内核 + 协议插值
- Option B: 仅扩写协议文本
- Option C: 内核 + 新 CLI 命令

**Pros/Cons**:
- A: 可单测、doctor 与模板共用一份结论、符合项目纯函数内核惯例 vs 需新增模块与测试
- B: 改动最小 vs 不可测试、判定全靠 LLM、无法复用
- C: 用户可手动诊断 vs 需同步 CLI 注册与补全表，超出本次修复面

**Chosen**: Option A
**Rationale**: 项目已有 readiness.ts / version-bump.ts / rule-selection.ts 的纯函数内核惯例；判定逻辑涉及 4 类锁 × 3 类一致性，必须可测。

### Decision: 只读技能动作边界
**Options Considered**:
- Option A: 证据充分才 unlock，否则只读降级
- Option B: 只读技能一律不 unlock
- Option C: 不可判定也 unlock

**Pros/Cons**:
- A: 历史残留可自愈，且不冒误删活跃锁的风险 vs 需精确定义「证据充分」
- B: 最保守 vs 残留锁会让探索长期降级，需用户手动介入
- C: 最省事 vs 违背 fail-safe，可能损坏索引

**Chosen**: Option A
**Rationale**: 「证据充分」可确定性定义为「`codegraph.lock` 存在且其 PID 已死且无任何存活写者」；其余一律 stale-suspect。

## Decisions

- **D1 判定范围**：锁判定 MUST 覆盖四类锁产物 —— `codegraph.lock`（裸 PID 写锁）、`writer.pid`（JSON 写者归属）、`rebuild.pid`（JSON 重建意图）、`daemon.pid`（JSON daemon 归属），并 MUST 读取 `.codegraph/daemon.log` 的时间戳作为交叉验证证据。
- **D2 判定内核**：新增纯函数内核 `src/core/codegraph-state.ts`，导出 `readCodegraphSnapshot()`（可选注入 fs / 存活探测，便于测试）与 `evaluateCodegraphLock(snapshot)`（纯函数）；协议文本与 `iagent doctor` 共用该结论，MUST NOT 在模板或 doctor 中另立第二份判定。
- **D3 三元一致性**：判定「活跃写者」MUST 同时满足 ① 锁记录 PID 存活；② 该 PID 与 `daemon.log` 最近一条 `Listening ... (pid N` 的 N 一致（或该锁 `mode` 非 daemon 且无相反证据）；③ 锁记录 `startedAt` 与该 PID 在日志中的时间戳差 ≤ 60 秒。任一条件被否定 → `stale-suspect`（PID 复用或历史残留）。
- **D4 stale-suspect 处置**：`stale-suspect` MUST 只读复用既有索引并在查询失败时降级 Glob/Grep，MUST NOT 执行 `codegraph unlock`、MUST NOT 删除任何锁产物、MUST NOT 显式 `codegraph sync`。
- **D5 stale-recoverable 处置**：仅当「`codegraph.lock` 存在 + 其 PID 已死 + 无任何存活写者」时才判定为可恢复，执行**一次** `codegraph unlock` 并重试读取一次；仍然失败 → `skipped-lock` + 降级。
- **D6 unlock 语义纠正**：`codegraph unlock` 只删除 `codegraph.lock` 并清理陈旧 daemon 产物，**不删除 `writer.pid`**；`writer.pid` 的死 PID 由 CodeGraph 下次 acquire 自愈。协议 MUST NOT 把「`writer.pid` 不存活」写成 unlock 的触发条件。
- **D7 锁冲突与 busy 分离**：`CodeGraph database is locked by another process (PID N)` 与 `CodeGraph index rebuild is in progress` MUST 识别为**锁冲突**并进入锁阶梯；仅 `busy serving other concurrent requests` 进入 busy 阶梯。锁冲突 MUST NOT 被判为 busy。
- **D8 无 CLI 形态**：不持有 CLI 权限的技能（migration / workflow / auto-workflow 等）SHALL 只读锁产物内容与时间戳；存活探测不可得时按**存活**处理（fail-safe），只读复用 + 查询失败降级，MUST NOT unlock / sync。
- **D9 doctor 只读体检**：`iagent doctor` 的 deps 区 SHALL 增加 CodeGraph 锁健康项（残留锁产物 / 三元不一致 / rebuild 疑似卡住），只报不修，附 fix 建议。
- **D10 单一源**：锁阶梯正文与锁冲突文案识别 MUST 收敛到 `codegraph-protocol.ts` 的渲染函数（`renderCodegraphLockLadder({ withCli })` / `CODEGRAPH_LOCK_CONFLICT_PATTERNS`），全部消费技能插值引用，MUST NOT 各写一份副本。

## 硬约束

- `stale-suspect` → MUST NOT 执行 `codegraph unlock`、MUST NOT 删除任何锁产物 — source: D4
- `codegraph unlock` 恰好一次，且仅在「`codegraph.lock` 的 PID 已死且无存活写者」时 — source: D5
- `codegraph unlock` 不删除 `writer.pid`，`writer.pid` 不存活 MUST NOT 作为 unlock 触发条件 — source: D6
- 锁冲突文案 MUST NOT 被判为 busy — source: D7
- 三元一致性时间差阈值 = 60 秒 — source: D3
- MUST NOT 在模板或 doctor 中另立第二份锁判定 — source: D2 / D10
- 无 CLI 形态：存活探测不可得时按存活处理 — source: D8
- `iagent doctor` 的 CodeGraph 锁检查只报不修 — source: D9

## Scope Changes

| 变更时间 | 变更类型 | 变更说明 | 原因 |
|---------|---------|---------|------|
| — | — | — | 暂无 |

## Pending (enhanced)

### For Phase 2 Impact Analysis
- `CODEGRAPH_LOCK_LADDER` (`src/core/templates/codegraph-protocol.ts:119`) - Priority: HIGH
- `CODEGRAPH_BUSY_LADDER` (`src/core/templates/codegraph-protocol.ts:79`) - Priority: HIGH（补锁冲突文案识别）
- `src/core/templates/workflows/spec-explore.ts` / `debug.ts` / `project-init.ts` / `migration.ts` / `spec-archive.ts` / `spec-bulk-archive.ts` / `workflow.ts` / `auto-workflow.ts` - Priority: HIGH（消费点）
- `src/core/doctor.ts` - Priority: MEDIUM（可选：锁健康只读体检）
- `test/codegraph-protocol.test.ts` - Priority: HIGH（断言扩展）

### Security Concerns
- 锁判定涉及删除类动作（`codegraph unlock`）：仅在证据充分时执行；不可判定时必须 fail-safe 为「只读复用 + 降级」，防止误删活跃写者的锁导致索引损坏

### Business Validation
- 是否需要同步给 `iagent doctor` 增加 CodeGraph 锁健康检查（只读）？
- 只读技能（explore / debug）是否允许在证据充分时自动 `unlock`？

### Unresolved Decisions
- 见 grill 批量确认
