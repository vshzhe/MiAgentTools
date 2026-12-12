## MODIFIED Requirements

### Requirement: CodeGraph 探测顺序与锁阶梯单一源

CodeGraph 的**能力探测顺序**、**锁阶梯**与**锁冲突识别**文本 SHALL 收敛到 `src/core/templates/codegraph-protocol.ts` 的共享常量/渲染函数（`renderCodegraphProbeOrder({ withCli })` / `renderCodegraphLockLadder({ withCli })` / `CODEGRAPH_LOCK_CONFLICT_PATTERNS`），供正文需要该口径的技能模板插值引用；MUST NOT 在模板中手写第二份探测顺序、锁阶梯或锁冲突文案识别逻辑。

- **探测顺序（三通道）**：MCP 具名工具 → `codegraph_explore` 返回的时效横幅 → 经 Bash 运行 `codegraph status --json`；任一通道成功即视为可用，「工具名缺失」≠「索引不可用」。
- **两形态**：`withCli=true` 渲染三通道全文与 unlock 指令（调用方 MUST 同时具备 `CODEGRAPH_CLI`）；`withCli=false` 只渲染前两通道并声明「本技能不执行 CLI，第三通道不适用」，且**不渲染 unlock 指令**——用于不持 CLI 权限的技能（如 `iagent_migration` / `iagent_workflow` / `iagent_auto_workflow`），MUST NOT 另立第二份手写文本。
- **锁阶梯覆盖四类锁产物**：`codegraph.lock`（**裸 PID 文本**写锁）、`writer.pid` / `rebuild.pid` / `daemon.pid`（**JSON**）；判定 SHALL 复用 `src/core/codegraph-state.ts` 的 `evaluateCodegraphLock` 结论，MUST NOT 由 LLM 逐步推理替代确定性判定。
- **三元一致性**：判定「活跃写者」SHALL 同时满足 ① 锁记录 PID 存活；② `daemon.log` 中存在该 PID 的 `Listening` 记录且时间戳与锁记录 `startedAt` 差 ≤ 60 秒。任一不满足 → `stale-suspect`。
- **stale-suspect**：只读复用既有索引，查询失败降级 Glob/Grep + WARN；MUST NOT `codegraph unlock`、MUST NOT 删除任何锁产物、MUST NOT 显式 `codegraph sync`。
- **stale-recoverable**：仅当「`codegraph.lock` 存在 + 其 PID 已死 + 无任何存活写者」时，执行**一次** `codegraph unlock` 并重试读取一次；仍失败 → `skipped-lock` + 降级。
- **`unlock` 语义**：`codegraph unlock` 删除 `codegraph.lock` 并清理陈旧 daemon 产物，**不删除 `writer.pid`**；`writer.pid` 的死 PID 由 CodeGraph 下次 acquire 自愈。MUST NOT 把「`writer.pid` 不存活」写成 unlock 的触发条件。
- **锁冲突与 busy 分流**：`CodeGraph database is locked by another process (PID N)` 与 `CodeGraph index rebuild is in progress` MUST 识别为锁冲突并进入锁阶梯；仅 `busy serving other concurrent requests` 进入 busy 阶梯。锁冲突 MUST NOT 被判为 busy。
- **既有护栏保留**：MUST NOT 用「`.codegraph/` 目录是否存在」判定索引可用性（点号目录的 Glob 假阴性会把 CodeGraph 误判为未初始化）；读取锁产物属显式路径读取（判占用），不违反该护栏 —— 两条判据的区分 MUST 写进协议文本。
- **同步责任**：显式 `codegraph sync` 仅在 `lockState=no-lock`（确认无 daemon 且无写锁）时按需执行一次；`healthy-writer` / `stale-suspect` / `rebuild-in-progress` 时 MUST NOT 显式 sync。
- **引用面**：`iagent_spec_archive` / `iagent_spec_bulk_archive` / `iagent_spec_explore` / `iagent_debug` / `iagent_project_init` 插值引用 `renderCodegraphLockLadder({ withCli: true })`（正文确有 CLI 调用者另含 `CODEGRAPH_CLI`）；`iagent_migration` 及其他不持 CLI 权限的技能插值引用 `renderCodegraphLockLadder({ withCli: false })`，MUST NOT 手写旧「`codegraph_status` 优先」或「`writer.pid` 不存活 → unlock」措辞。

#### Scenario: 探测顺序与锁阶梯由共享常量产出

- **WHEN** 在技能模板中检索探测顺序、锁阶梯或锁冲突识别文本
- **THEN** 该文本仅在 `codegraph-protocol.ts` 定义一次，模板一律以常量/渲染函数插值引用，MUST NOT 出现手写副本

#### Scenario: daemon 存活禁止解锁

- **WHEN** 锁阶梯判定 `writer.pid` 的 PID 存活且三元一致性通过（`healthy-writer`）
- **THEN** 技能只读复用既有索引，MUST NOT 执行 `codegraph unlock`、MUST NOT 显式 `codegraph sync`

#### Scenario: 三元不一致按 stale-suspect 处理

- **WHEN** `writer.pid` 的 PID 存活但 `daemon.log` 无该 PID 记录，或 `|startedAt - 日志时间戳| > 60 秒`
- **THEN** 技能按 `stale-suspect` 处理：MUST NOT `unlock`、MUST NOT 显式 `sync`、MUST NOT 删除任何锁产物，只读复用索引；查询失败则降级 Glob/Grep 并记 WARN

#### Scenario: writer.pid 不可解析时按存活处理

- **WHEN** `.codegraph/writer.pid` 存在但 JSON 解析失败、`pid` 非正整数或 `ready` 为 `false`
- **THEN** 技能按 `stale-suspect` 处理：MUST NOT `unlock`、MUST NOT 显式 `sync`，只读复用索引；查询失败则降级 Glob/Grep 并记 WARN
- **AND** MUST NOT 因解析失败而删除该文件（删除活跃锁会损坏索引）

#### Scenario: 死写锁执行一次解锁

- **WHEN** `codegraph.lock` 存在且其裸 PID 已死、无任何存活写者
- **THEN** 技能经 CLI 执行 `codegraph unlock` **恰一次**并重试读取一次
- **AND** 仍失败时记 `skipped-lock` 并降级 Glob/Grep + WARN

#### Scenario: writer.pid 不存活不触发 unlock

- **WHEN** 仅 `writer.pid` 存在且其 PID 已死，`codegraph.lock` 不存在
- **THEN** 技能 MUST NOT 执行 `codegraph unlock`（该命令不处理 `writer.pid`，死 PID 由 CodeGraph 下次 acquire 自愈）
- **AND** SHALL 按只读复用或按需 `sync` 处置

#### Scenario: 锁冲突不进入 busy 阶梯

- **WHEN** CodeGraph 调用返回 `CodeGraph database is locked by another process (PID N)`
- **THEN** 技能 SHALL 进入锁阶梯重新判定，MUST NOT 按 busy 阶梯重试或误判为索引不可用

#### Scenario: 重建进行中不触发解锁

- **WHEN** 调用返回 `CodeGraph index rebuild is in progress`，或 `rebuild.pid` 的 PID 存活
- **THEN** 技能 SHALL 等待后重试一次；仍失败记 `skipped-lock` + 降级，MUST NOT 执行 `unlock`

#### Scenario: 无 CLI 形态不渲染解锁指令

- **WHEN** 检索 `iagent_migration` 等不持 CLI 权限技能的正文
- **THEN** 其锁阶梯 SHALL 为 `withCli: false` 形态，MUST NOT 含 `codegraph unlock` / `codegraph sync` 指令
- **AND** 存活探测不可得时 SHALL 按存活处理（fail-safe）

#### Scenario: 目录存在性不构成可用性判据

- **WHEN** 技能判定索引是否可用
- **THEN** 只走三通道探测；MUST NOT 以「`.codegraph/` 目录存在 / 不存在」作结论
- **AND** 读取锁产物仅用于判占用状态，不得反向用于判索引可用性

#### Scenario: 无 daemon 才按需同步

- **WHEN** 判定为 `no-lock`（确认无 daemon 且无写锁）且需要更新索引
- **THEN** 技能经 CLI 执行 `codegraph sync` 恰一次；失败仅 WARN，不阻断流程

#### Scenario: 旧「先跑 status」口径不留残留

- **WHEN** 检查任一引用 CodeGraph 的模板
- **THEN** MUST NOT 出现「`codegraph_status` 必须是首个动作」类硬约束，也 MUST NOT 出现旧「遵循 `codegraph_status` 优先规则」措辞
