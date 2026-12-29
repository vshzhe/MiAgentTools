## CodeGraph 扫描与深度分析

### 1.2.1 强制 CodeGraph 基础扫描（强制检查点）

**⚠️ 强制：追问开始之前执行 CodeGraph 基础扫描**

结构化格式初始化之后，系统 MUST 执行强制的 CodeGraph 基础扫描：

0. **探测 CodeGraph 可用性（能力探测顺序，不是单一工具硬约束）**：

   **CodeGraph 能力探测（按顺序尝试，三条通道任一成功即视为可用）**：
1. 先调用 MCP 具名工具（`codegraph_explore` / `codegraph_status` 等）——能返回结果即视为可用；
2. 若 MCP 具名工具未暴露，改看 `codegraph_explore` 返回的**时效横幅**（含索引构建/滞后提示）——横幅存在即视为可用；
3. 若前两条通道均不可得，再经 Bash 运行 `codegraph status --json`——命令成功并返回 JSON 即视为可用。
- **工具名缺失 ≠ 索引不可用**：某一通道在当前宿主不存在，只说明该通道不可用，MUST NOT 据此断言索引未初始化。
- MUST NOT 用「`.codegraph/` 目录是否存在」判定索引可用性（点号目录的 Glob 存在假阴性）；目录存在性不构成可用性判据。

   可用时：继续使用下面的 CodeGraph 工具。
   三通道全部不可用 → 记录 "CodeGraph 不可用 — 降级到 Glob/Grep" 并跳到下面的降级路径。
   Grep/Glob 是最后手段，**只有**在能力探测三通道全部失败后才允许使用 —— 绝不作为跳过 CodeGraph 的捷径。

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

1. 用 **主通道 `codegraph_explore`** 扫描项目文件结构并检索相关符号（**单次广查询**：多主题合并为一个查询，MUST NOT 并行或拆分）；busy 阶梯耗尽即记 `skipped-busy`，改用 Glob / Grep 完成该步骤，探索 MUST NOT 因此停止
   - 一次自然语言查询同时获取：相关文件树、符号及其 `file:line`、关键代码
   - 识别与探索主题相关的目录与文件 → 写入 `## Codebase Findings > Discovered Files`
   - 记录发现的符号及其 file:line 位置 → 写入 `## Codebase Findings > Identified Symbols`
   - 宿主同时暴露 `codegraph_files` / `codegraph_search` 时 MAY 追加使用；缺失时 MUST NOT 记为不可用

2. **任务级上下文**延后到 1.4（追问之后、任务描述更清晰时），默认复用 1.2.1 的广查询结果；仅对未覆盖缺口做增量查询（同一符号不重复查询，见下方分析结果复用纪律）。

3. 在探索文件中**记录扫描结果**：
   ```markdown
   ## Codebase Findings

   ### Discovered Files
   - <file-path>: <relevance-reason>

   ### Identified Symbols
   - <symbol-name> (<file-path>:<line>): <reason>

   ### Pattern Matches
   - <pattern-name>: <example-location>
   ```

**降级（回退，最后手段）**：**只有**在能力探测三通道全部不可用（未初始化或报错）后才允许：
- 文件结构发现降级到 Glob 工具
- 符号检索降级到 Grep 工具
- 在探索文件中记录："CodeGraph 不可用 — 已用 Glob/Grep 降级"

**强制检查点**：
- 进入 1.3 追问之前，系统 MUST 执行基础扫描
- CodeGraph 与 Glob/Grep 都失败时，系统 MUST 告警但不阻塞
- 继续之前 MUST 把扫描结果写入探索文件

**分析结果复用与查询纪律（共享规则，参见 `src/core/templates/explore-analysis.ts`）**：

- 1.2.1 基础扫描的一次 `codegraph_explore` 广查询结果 SHALL 写入 `## Codebase Findings` 并供 1.2.3 深度分析与 1.4 分析复用；
- 1.2.3 / 1.4 默认复用已有结果，仅对未覆盖缺口发起增量查询；**同一符号 MUST NOT 在 1.2.1 / 1.2.3 / 1.4 重复发起 CodeGraph 查询**；
- 复用范围与跳过 / 降级（`skipped-busy` / `skipped-lock` / `skipped-unavailable` / WARN）SHALL 在 exploration.md 留痕；
- CodeGraph 不可用 / busy / 锁冲突时仍按既有探测、锁阶梯与 busy 阶梯出口降级，复用规则 MUST NOT 阻塞降级或重复排队。

### 1.2.1.5 多项目 CodeGraph 扫描（条件触发 — 检测到其他项目路径时执行）

> 完整细则见 `references/multi-project-scan.md`；检测到其他项目路径时 MUST 先 `Read` 该文件。

### 1.2.2 智能判定：新增功能 vs 修改既有代码

**目的**：判断是否触发深度分析（`codegraph_explore` + `codegraph_impact`）。

**判定逻辑**：
1. **分析用户输入关键词**中的修改意图（共享关键词源 `src/core/templates/explore-analysis.ts`，中英文双写）：
   - 修改意图（modify、update、change、edit、refactor、enhance、优化、修改、调整、增强、重构、改进）→ 触发深度分析
   - 新增意图（add、create、new、introduce、implement、新增、添加、增加、引入、实现）→ 可跳过深度分析

2. **与 CodeGraph 发现结果交叉核对**：
   - 基础扫描找到相关既有符号 → 很可能是修改既有代码
   - 基础扫描未找到相关符号 → 很可能是新增功能

3. **判定**：
   - **检测到修改既有代码**：由 1.2.2.5 探索深度分级决定——深度 / 标准路径进入 1.2.3 深度分析（复用 1.2.1 结果，仅缺口增量查询）；轻量路径跳过并在 `## Analysis > ### Exploration Depth` 记录跳过原因
   - **纯新增功能**：可跳过深度分析，仅保留基础扫描结果（命中 Depth.Deep / 跨模块影响时由深度分级升级为深度路径）
   - **无法确定**：默认触发深度分析（更安全）

4. 在探索文件中**记录判定**：
   ```
   ## Analysis
   ### Deep Analysis Trigger
   - Triggered: Yes/No
   - Reason: <detection rationale>
   - Scope: <affected symbols/files>
   ```

### 1.2.2.5 探索深度分级（强制检查点）

**⚠️ 强制：delegated 模式在 1.2.2 判定后执行确定性探索深度分级，结论写入探索文件 `## Analysis > ### Exploration Depth`（`tier` / `reason` / `evidence`）并随探索回执携带 `depthTier`。**

| 强度 | 判定依据（按序命中） | 行为差异 |
| :--- | :--- | :--- |
| 深度（deep） | 命中 Depth.Deep 关键词；影响范围跨模块；或「修改既有代码 + 命中既有符号」 | 1.2.3 深度分析、1.3.4.5 实现细节镜头与 1.4.5 实现深潜全部强化执行 |
| 标准（standard） | 输入含糊；新增/修改意图未知；命中既有符号；其他证据不足 | 执行 1.2.1 基础扫描 + 常规 1.2.3 / 1.4 分析（复用 1.2.1 结果，仅缺口增量） |
| 轻量（light） | 纯新增功能且基础扫描未命中既有符号；或纯文档 / 纯配置 / 概念探讨且未命中关键词类目 | 复用既有结论，跳过重复深潜；1.2.3 / 1.4.5 可跳过并在 `## Exploration Depth` 记录「跳过原因」；未命中类目时显式记「无」 |

**硬约束**：轻量路径 MUST NOT 跳过规则 / 技能基线、纸迹校验与 1.5.5 流程最终确认门；分级证据不足 MUST 取标准或深度保守侧；存量探索文件无分级声明时记 WARN 并按「标准」处理（MUST NOT 回溯迁移旧文件或静默降级为轻量）。

### 1.2.3 CodeGraph 深度分析（条件触发 — 基于触发器）

**触发**：由 1.2.2.5 探索深度分级决定（深度 / 标准路径在检测到修改意图或 Scope.Modify 时执行；轻量路径跳过并记录原因），或命中 Depth.Deep / 跨模块影响时触发。

触发后执行深度分析（**可选增强，按 CodeGraph 统一出口处理**）：
- **复用优先**：默认复用 1.2.1 的广查询结果，仅对未覆盖缺口做增量查询；同一符号 MUST NOT 重复查询（共享规则见 `src/core/templates/explore-analysis.ts`）。
1. `codegraph_explore` — 对具体符号做深度探索（**与第 2 步合并为一次广查询**：核心符号合并进同一查询，MUST NOT 拆成多次串行调用）
2. `codegraph_impact` — 分析受影响符号的影响半径（**仅宿主暴露时**；缺失或 busy 耗尽即记 `skipped-busy` / `skipped-unavailable`，影响半径改由 Grep 引用计数估算并标注「估算」，MUST NOT 据此阻塞探索）
3. 把结果写入 exploration.md 的 `## Implementation Deep-Dive` 段；被跳过的步骤 MUST 在该段留痕

**范围控制**（按触发级别）：
- 🔴 自动（Scope.Modify）：全部 6 个分析维度，最多 10 个核心符号
- 🟡 提示（Scope.Add）：理由 + 约束 + 假设，最多 10 个核心符号
- 🟢 手动（Depth.Deep）：由用户选定维度

### 1.2.4 扫描后更新探索文件

基础扫描（以及触发时的深度分析）之后：
1. 用发现的所有文件与符号更新 `## Codebase Findings` 段
2. 用架构与业务流发现更新 `## Analysis` 段（含 `### Exploration Depth` 分级结论）
3. 用识别出的符号更新 `## Pending > For Phase 2 Impact Analysis`
4. 若执行了 1.2.1.5 多项目扫描，把其结果并入 Codebase Findings 段的 `### Other Project Findings` 下
5. 记录："CodeGraph 扫描完成 — 发现 <N> 个文件、<M> 个符号"
6. **任务后状态归还**（基础扫描与 1.4 深度分析完成后各执行一次）：

   **CodeGraph 任务后状态归还（强制；任务操作完成后执行）**：
- 读取 / 更新 / 同步 / 状态更新等 CodeGraph 任务操作结束后，执行一次 `iagent codegraph cleanup --json` 并记录结果（`removed` / `preserved` / `skipped`）；
- 仅清理可证明已死 PID 的陈旧锁产物（`writer.pid` / `daemon.pid` / `rebuild.pid` / `codegraph.lock`）；存活写者与不可解析产物一律保留，不发送终止信号、不主动停止存活 daemon；
- 清理失败 / 竞态 / 不可判定只记 WARN，MUST NOT 阻断主流程，也 MUST NOT 表述为「状态已归还」；无陈旧产物时为 no-op（`removed: []`）。