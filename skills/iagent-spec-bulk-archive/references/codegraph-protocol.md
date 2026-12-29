# 批量归档 CodeGraph 协议

执行「批量归档前的 CodeGraph 能力探测」与「批量 CodeGraph 同步 + 验证」时按本文件逐步执行。

## 能力探测顺序

**CodeGraph 能力探测（按顺序尝试，三条通道任一成功即视为可用）**：
1. 先调用 MCP 具名工具（`codegraph_explore` / `codegraph_status` 等）——能返回结果即视为可用；
2. 若 MCP 具名工具未暴露，改看 `codegraph_explore` 返回的**时效横幅**（含索引构建/滞后提示）——横幅存在即视为可用；
3. 若前两条通道均不可得，再经 Bash 运行 `codegraph status --json`——命令成功并返回 JSON 即视为可用。
- **工具名缺失 ≠ 索引不可用**：某一通道在当前宿主不存在，只说明该通道不可用，MUST NOT 据此断言索引未初始化。
- MUST NOT 用「`.codegraph/` 目录是否存在」判定索引可用性（点号目录的 Glob 存在假阴性）；目录存在性不构成可用性判据。

**CodeGraph 锁阶梯（四类锁产物 + 日志时间戳；误删活跃锁会损坏索引）**：
1. **采集**：读取 `.codegraph/` 下四类锁产物 —— `codegraph.lock`（**裸 PID 文本**）、`writer.pid` / `rebuild.pid` / `daemon.pid`（**JSON**）；并读取 `.codegraph/daemon.log` 的**尾部**（至多 200 行，MUST NOT 全量读取）。
2. **判定**：按 `src/core/codegraph-state.ts` 的 `evaluateCodegraphLock(snapshot)` 结论分流（`readCodegraphSnapshot` 负责采集，`fs` / 存活探测可注入）。MUST NOT 由模型逐步推理替代该判定。
3. **三元一致性**：判 `healthy-writer` MUST 同时满足 ① 锁记录 PID 存活；② `daemon.log` 中存在该 PID 的最近记录；③ 该记录时间戳与锁记录 `startedAt` 差 **≤ 60 秒**。任一不满足 → `stale-suspect`（PID 复用 / 历史残留）。日志按 PID 过滤取最近一条，MUST NOT 取全文件最后一行。
4. **解析失败**：`writer.pid` 的 JSON 解析失败 / `pid` 非正整数 / `ready:false` → `stale-suspect`；MUST NOT 删除该文件。
5. **`unlock` 语义**：`codegraph unlock` 删除 `codegraph.lock` 并清理陈旧 daemon 产物，**不删除 `writer.pid`**（其死 PID 由 CodeGraph 下次 acquire 自愈）。MUST NOT 把「`writer.pid` 不存活」写成 unlock 的触发条件。
6. **判定失败非阻断**：锁快照采集失败或判定不可得时，按 `stale-suspect` 只读复用并记 WARN，MUST NOT 中止技能主流程。
7. 判占用是显式路径读取（失败即视为无锁），与「MUST NOT 用 `.codegraph/` 目录存在性判索引可用性」是两条独立判据，MUST NOT 混用。

- 判定入口：可经 `iagent codegraph status --json` 获取与 `evaluateCodegraphLock` 一致的确定性结论（需 `Bash(iagent:*)` 权限）。

**六态分流（完整形态）**：
| lockState | 语义 | 动作 |
| :--- | :--- | :--- |
| `healthy-writer` | 锁记录 PID 存活 + 日志同 PID 时间戳一致（三元一致性通过） | 只读复用既有索引；禁止 unlock / sync |
| `stale-suspect` | PID 复用、时间戳不符或解析失败（证据不足以证明活跃） | 只读复用；查询失败降级 Glob / Grep + WARN；**禁止 unlock、禁止删除任何锁产物** |
| `rebuild-in-progress` | `rebuild.pid` 的 PID 存活（`codegraph index` 重建中） | 等待后重试**一次**；仍失败记 `skipped-lock` + 降级；禁止 unlock |
| `stale-recoverable` | `codegraph.lock` 的 PID 已死且无任何存活写者 | 执行 `codegraph unlock` **恰一次** + 重试读取一次；仍失败记 `skipped-lock` + 降级 |
| `stale-cleanable` | 存在已死 PID 的锁产物且无任何存活写者 / 索引锁 / daemon / 重建意图 | 执行 `iagent codegraph cleanup --json` **恰一次** + 重试判定一次；仍失败记 `skipped-lock` + 降级 |
| `no-lock` | 四类锁产物全部缺失（纯 CLI 首次使用） | 可按需执行 `codegraph sync` **恰一次**；失败只记 WARN |

**CodeGraph 调用纪律（主通道优先，串行执行）**：
1. **主通道**是 `codegraph_explore`（文件结构发现 / 符号定位 / 任务级上下文均可用一次自然语言查询完成）；`codegraph_impact` 为**可选增强**；
2. `codegraph_files` / `codegraph_search` / `codegraph_context` / `codegraph_node` / `codegraph_callers` / `codegraph_callees` 为「**宿主暴露时可选**」通道：缺失时改用主通道，MUST NOT 记为「索引不可用」，MUST NOT 反复调用缺失工具；
3. **一次广查询优先**：多符号或多主题合并为一次 `codegraph_explore`；单次查询 `maxFiles` 默认不超过 12；
4. **串行**：同一时刻只发一个 CodeGraph 调用；需要多次查询时串行执行，MUST NOT 并行发起多个调用（并发正是 busy 排队的来源）。

**CodeGraph busy 阶梯（排队不是错误，也不是索引不可用；耗尽即跳过，不阻塞流程）**：
1. 识别 `busy serving other concurrent requests` 一类排队文案时，**等待 5–10 秒**；
2. 重试**同一调用**（同一查询参数），至多 **2 次**（合计至多 3 次调用，MUST NOT 超出）；
3. 仍 busy → 该 CodeGraph **步骤**记为 `skipped-busy`，改用内置工具（Glob / Grep）补足该步骤所需信息并记 WARN，**随后继续流程**；Glob / Grep 也无法覆盖时，该步骤结论记「未覆盖（CodeGraph busy 跳过）」，MUST NOT 据此停止或反复重试；
4. MUST NOT 因 busy 判「索引不可用」，MUST NOT 执行 `codegraph unlock` 或显式 `codegraph sync`；同一会话内已记 `skipped-busy` 的同类调用 MUST NOT 再次发起（避免重复排队）。
5. **锁冲突 MUST NOT 判为 busy**：失败文案含 `CodeGraph database is locked by another process` 或 `CodeGraph index rebuild is in progress` 时，按**锁阶梯**重新判定并分流（见 `CODEGRAPH_LOCK_CONFLICT_PATTERNS`），MUST NOT 走本阶梯的「重试 2 次后静默降级」路径。

**CodeGraph CLI 边界（子命令白名单）**：
1. CLI 仅允许 `codegraph status --json` / `codegraph unlock` / `codegraph sync`（后两者受锁阶梯约束）；锁状态查询与陈旧锁产物清理 MAY 经 `iagent codegraph status --json` / `iagent codegraph cleanup --json` 执行（需 `Bash(iagent:*)` 权限，无权限技能 MUST NOT 调用）；
2. MUST NOT 把 MCP 工具名当 CLI 子命令：`codegraph search` / `codegraph files` / `codegraph context` / `codegraph impact` 均**不存在**；
3. 遇 `unknown command` → 立即改用 MCP 主通道完成该次检索，MUST NOT 重试同类 CLI 子命令。
4. **`unlock` 触发条件与效果**：仅当 `codegraph.lock` 的裸 PID 已死且无任何存活写者（`lockState=stale-recoverable`）时执行**恰一次**；它删除 `codegraph.lock` 并清理陈旧 daemon 产物，**不删除 `writer.pid`**（死 PID 由 CodeGraph 下次 acquire 自愈）。MUST NOT 把「`writer.pid` 不存活」当作 unlock 的触发条件。
5. **`sync` 触发条件**：仅当 `lockState=no-lock`（确认无 daemon 且无写锁）时按需执行**恰一次**；`healthy-writer` / `stale-suspect` / `rebuild-in-progress` 时 MUST NOT 显式 sync。
6. **`cleanup` 触发条件与效果**：`lockState=stale-cleanable` 或任务操作收尾时执行 `iagent codegraph cleanup --json` **恰一次**；仅删除可证明已死 PID 的锁产物，存活与不可解析产物一律保留；不发送终止信号、不停止存活 daemon。

**CodeGraph 步骤可跳过（统一出口）**：
- 以下任一情形，该 CodeGraph 步骤 MUST 记为 `skipped-*` 并**继续主流程**，不得停止、不得反复重试：`skipped-busy`（busy 阶梯耗尽）/ `skipped-lock`（锁阶梯不可解）/ `skipped-unavailable`（能力探测三通道全失败）；
- 跳过 MUST 在产物中留痕（一行：步骤名 + 跳过原因 + 降级所用工具），使「没查到」与「项目中确实没有」可区分；
- 跳过 MUST NOT 被表述为「已完成 CodeGraph 检查」；
- 同一会话内对同一 CodeGraph 步骤至多发起一轮完整阶梯，后续同类步骤直接复用该次跳过结论，MUST NOT 重复排队。

## 批量特有约束

- CodeGraph 同步是**项目粒度**的，不是按变更的：整批在所有变更归档后只运行一次同步（Step 11）；daemon 活跃时只读复用、不显式同步。
- 同步与验证只由主代理执行，MUST NOT 在归档子代理内执行（项目级单次同步可避免知识图谱 DB 并发写入）。
- 验证查询只针对成功归档的变更（不含失败 / 跳过），且**仅一次**。

**CodeGraph 任务后状态归还（强制；任务操作完成后执行）**：
- 读取 / 更新 / 同步 / 状态更新等 CodeGraph 任务操作结束后，执行一次 `iagent codegraph cleanup --json` 并记录结果（`removed` / `preserved` / `skipped`）；
- 仅清理可证明已死 PID 的陈旧锁产物（`writer.pid` / `daemon.pid` / `rebuild.pid` / `codegraph.lock`）；存活写者与不可解析产物一律保留，不发送终止信号、不主动停止存活 daemon；
- 清理失败 / 竞态 / 不可判定只记 WARN，MUST NOT 阻断主流程，也 MUST NOT 表述为「状态已归还」；无陈旧产物时为 no-op（`removed: []`）。