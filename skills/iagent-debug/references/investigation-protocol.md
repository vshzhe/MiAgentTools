### 2.2 CodeGraph 排查（分层结构）

把工作流的 CodeGraph 查询体系（状态预检 → 文件扫描 → 符号 + 上下文 → 调用链 + 影响 → **分级** → 探索 + 深度分析）适配到调试排查场景。所有发现实时写入诊断记录（在**每一步**查询之后写入，不得在末尾批量补写），以便 Phase 6 持久化完整排查路径。

#### 2.2.0 能力探测（探测顺序，不是单一工具硬约束）

追踪代码前先按能力探测顺序判定 CodeGraph 是否可用（任一通道成功即视为可用）：

**CodeGraph 能力探测（按顺序尝试，三条通道任一成功即视为可用）**：
1. 先调用 MCP 具名工具（`codegraph_explore` / `codegraph_status` 等）——能返回结果即视为可用；
2. 若 MCP 具名工具未暴露，改看 `codegraph_explore` 返回的**时效横幅**（含索引构建/滞后提示）——横幅存在即视为可用；
3. 若前两条通道均不可得，再经 Bash 运行 `codegraph status --json`——命令成功并返回 JSON 即视为可用。
- **工具名缺失 ≠ 索引不可用**：某一通道在当前宿主不存在，只说明该通道不可用，MUST NOT 据此断言索引未初始化。
- MUST NOT 用「`.codegraph/` 目录是否存在」判定索引可用性（点号目录的 Glob 存在假阴性）；目录存在性不构成可用性判据。

- 任一路径可用：继续使用 2.2.1–2.2.4 的 CodeGraph 工具
- 三通道全部不可用：**仅在此时**才降级（回退）到 Glob（文件结构）与 Grep（符号搜索），并在诊断记录记「CodeGraph 不可用 —— 使用 Glob/Grep 降级」

Grep/Glob 是**最后手段**，仅在能力探测三通道全部失败后允许 —— MUST NOT 作为跳过 CodeGraph 的捷径。降级（回退）MUST NOT 阻断排查，但 MUST NOT 在可用性探测之前采用。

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

#### 2.2.1 文件结构与符号扫描（主通道 `codegraph_explore`）

- 用 `codegraph_explore` 一次查询获取相关文件树与符号，识别与 bug 描述相关的目录、文件与符号
- 将发现写入诊断记录的代码库发现 > 已发现文件段，格式为 "<file-path>: <relevance-reason>"；符号写入已识别符号段
- 所有文件路径 MUST 用 `path.join()` 构造以兼容跨平台（Windows/macOS/Linux）—— 不得硬编码分隔符
- 宿主同时暴露 `codegraph_files` / `codegraph_search` 时 MAY 追加使用；缺失时 MUST NOT 记为不可用
- 降级（回退）（三通道探测全部失败时）：用 Glob 做文件结构发现、Grep 做符号搜索
- **仅增量（摘要命中范围跳过）**: MUST NOT 重跑已覆盖的 CodeGraph 查询 —— **仅增量查询**（见 2.1.5）；摘要未覆盖的范围照常扫描

#### 2.2.2 任务级上下文（主通道追问式查询）

- 用 `codegraph_explore` 以「<bug 描述> 的入口点、相关符号与关键代码」为查询，构建有范围的排查上下文
- 将上下文化结论记入诊断记录（入口点 / 相关符号 / 关键代码位置）
- 降级（回退）：用 Grep 做符号搜索
- **仅增量（摘要命中范围跳过）**: MUST NOT 重跑已覆盖的 CodeGraph 查询 —— **仅增量查询**（见 2.1.5）；摘要未覆盖的符号与上下文照常定位

#### 2.2.3 调用链追踪与影响半径

- **主通道**：以 `codegraph_explore` 返回的调用路径（Flow）与受影响符号/文件估算调用链与影响半径
- **可选通道**：宿主同时暴露 `codegraph_callers` / `codegraph_callees` / `codegraph_impact` 时以其结果为准（更精确）；缺失时以上述主通道结果替代，MUST NOT 记为不可用，MUST NOT 反复调用缺失工具
- 将调用链（适用时附 ASCII 图）与受影响符号记入诊断记录，供根因确认
- **仅增量（摘要命中范围跳过）**: MUST NOT 重跑已覆盖的 CodeGraph 查询 —— **仅增量查询**（见 2.1.5）；摘要未覆盖的调用链与影响半径照常追踪

#### 2.2.3.5 排查深度分级（事前选定排查路径）

**⚠️ 强制: 本步在常规查询（2.2.1–2.2.3）之后、深度探索（2.2.4）之前执行。** 四条分级信号全部产自常规查询，故本步不得前移；编号采用**十进制插入**（`2.2.3.5`）以**不重排既有编号**（2.2.0–2.2.4 的编号与语义均不变）。

**分级信号（四条客观信号，任一命中即深度路径）**：

- **(a) 影响半径**：`codegraph_impact` 在 depth ≤ 2 的受影响符号数 **≥ 5**，或受影响文件数 **≥ 3**
- **(b) 跨模块**：受影响范围跨 **≥ 2** 个模块 / 目录
- **(c) 根因清晰度**：2.2.2（主通道 `codegraph_explore` 的任务级上下文）**未能**一步定位单一高置信根因
- **(d) 需求面扩展**：受影响模块 **超出** 原需求 / 提案声明的影响面（对照变更 `proposal.md` 的 `### Impact Analysis` 与 `### 直接影响的文件`）—— 命中即倾向深度路径，因为「面外」往往是共享契约或同类调用点被遗漏

**分级结果（两条路径）**：

- **轻量路径（路径 A）**：止步于 2.2.1–2.2.3，**不执行** 6 维根因深度分析
- **深度路径（路径 B）**：进入 2.2.4 执行 `codegraph_explore` + 6 维根因深度分析

**保守取值**：信号缺失或落在阈值边界（无法判定是否超阈）时**取深度路径** —— 误走深度路径的代价是查询成本，误走轻量路径的代价是**漏检根因**（不可逆），宁可多查不漏。

**信号降级（CodeGraph 不可用时分级仍生效）**：

- 信号 **(a)** 降级为 **Grep 代理指标**（以 2.2.1 的文件结构扫描结果计受影响文件数，阈值同 3）
- 信号 **(b)(c)** 不依赖 CodeGraph，照常判定
- 诊断记录 MUST 标注「信号降级」；**MUST NOT 因 CodeGraph 不可用而跳过分级**

**信号可追溯（反幻觉硬约束）**：信号取值 MUST 可追溯至 `codegraph_explore` 主通道结果（可选通道 `codegraph_impact` / `codegraph_files` 存在时以之为准；降级时为 Grep）的**实测查询结果**并在诊断记录留痕；MUST NOT 以"半径小"等未经实测的结论支撑轻量路径判定（违反零猜测原则）。

**与 2.4 解耦**：分级结果**只**影响 2.2.4 是否执行；2.4 诊断确认包内的缺陷链路对两条路径**均强制**产出，轻量路径 MUST NOT 豁免。

**两轨同等生效**：复现优先轨道与证据优先轨道 MUST 共用同一分级口径 —— 轨道只决定 Phase 1 的证据形态，MUST NOT 改变分级信号、路径选择或排查步骤（证据优先轨道 MUST NOT 跳过 2.2.1–2.2.3 的常规查询，也 MUST NOT 免于本步分级）。

**记录规范**：分级结论（三条信号取值 + 所选路径 + 是否降级）随 Step 2.2 的记录规范一并实时写入诊断记录，供 Phase 6 随根因分析持久化到变更 `exploration.md`。

#### 2.2.4 深度探索与根因深度分析（条件触发）

**Trigger**: 满足以下任一条件时执行本节 ——

1. **分级为深度路径（2.2.3.5 路径 B）** —— 大范围 / 跨模块缺陷即便已一步定位单一高置信根因，仍须经 6 维分析确认是否存在未检视的系统性根因（设计意图 / 约束 / 权衡 / 模式 / 历史边界 / 隐式假设）
2. **升级兜底**：轻量路径（路径 A）下 2.2.1–2.2.3 **未能**定位单一高置信根因（多候选或置信不足）

**仅当**分级为轻量路径 **且** 已定位单一高置信根因时，SKIP 本节以让简单缺陷走轻量路径。

**⚠️ 兜底是触发条件，不是独立步骤**：本节的内容与编号（2.2.4）**保持不变**；升级兜底即上述条件 2，MUST NOT 为其新建独立章节或编号。

**两轨同等触发**：上述触发条件在复现优先与证据优先两条轨道下**同等生效**，轨道 MUST NOT 改变 2.2.4 的触发判定。

触发时：
- `codegraph_explore` —— 深度探索疑似代码区域
- 6 维根因深度分析（改写自 workflow 的实现深度分析，重心移到根因定位 —— 根因常隐藏在「代码为何如此设计」之中）：
  - **设计意图（Design Rationale）** —— 代码为何如此设计（代码注释、docstring、ADR）—— 根因可能是被违背的设计意图
  - **约束（Constraints）** —— 塑造该代码的硬约束（配置文件、linter 规则）—— 根因可能是已不再成立的约束
  - **权衡（Trade-offs）** —— 被有意接受的多方案权衡（TODO/FIXME/HACK 注释）—— 根因可能是在新条件下失效的权衡
  - **模式运用（Pattern Usage）** —— 采用的设计模式（类/接口结构）—— 根因可能是模式误用
  - **历史背景（Historical Context）** —— 设计演进（`git log --follow`、`git blame`）—— 根因可能是被有意接受的历史边界情形（交叉参照能力记忆的边界场景）
  - **隐式假设（Implicit Assumptions）** —— 无文档的假设（类型守卫、默认值、缺失的空值检查）—— 根因常隐藏于此
- 将发现写入诊断记录的实现深度分析段；无发现的维度标注 "<!-- No findings -->"
- 衔接 2.4 诊断确认包：多候选 → 先 STOP 让用户选根因，再确认对应链路；单一高置信根因把证据与链路放入同一确认包；深度分析洞见辅助确认

#### 2.2.4.5 摘要增量写入（与诊断记录并行）

**⚠️ 强制: 2.2.1–2.2.4 每步完成后执行。** 每一步的结论 MUST 以**增量追加**方式写入 `.openspec-tmp/debug-<keyword>/investigation-digest.md` —— 按步骤顺序追加，不批量补写、不重写已有段落。

**并行写入、互不替代**：本步与「实时写诊断记录」（见下节 记录规范）**并行执行** —— 摘要写入 MUST NOT 替代诊断记录，诊断记录写入也 MUST NOT 替代摘要，两者各自独立完整。

#### 记录规范（所有子节共用）

所有 CodeGraph 发现（已发现文件 / 已识别符号 / 调用链 / 影响半径 / 实现深度分析）MUST 结构化写入诊断记录的对应子段，并在**每一步**查询之后实时更新（不得在排查末尾批量补写）。CodeGraph 不可用而使用 Glob/Grep 降级（回退）时，发现仍遵循同一结构并注明降级 —— MUST NOT 因降级而丢失排查可追溯性。

**CodeGraph 任务后状态归还（强制；任务操作完成后执行）**：
- 读取 / 更新 / 同步 / 状态更新等 CodeGraph 任务操作结束后，执行一次 `iagent codegraph cleanup --json` 并记录结果（`removed` / `preserved` / `skipped`）；
- 仅清理可证明已死 PID 的陈旧锁产物（`writer.pid` / `daemon.pid` / `rebuild.pid` / `codegraph.lock`）；存活写者与不可解析产物一律保留，不发送终止信号、不主动停止存活 daemon；
- 清理失败 / 竞态 / 不可判定只记 WARN，MUST NOT 阻断主流程，也 MUST NOT 表述为「状态已归还」；无陈旧产物时为 no-op（`removed: []`）。

