## Context

### 现状（实测 CodeGraph v1.6.2）

技能侧的占用判定集中在 `src/core/templates/codegraph-protocol.ts`：

- `CODEGRAPH_LOCK_LADDER`（`:119`）只读 `.codegraph/writer.pid`，把它当唯一占用信号；
- `CODEGRAPH_BUSY_LADDER`（`:79`）只认 `busy serving other concurrent requests`；
- `CODEGRAPH_SKIP_POLICY`（`:94`）声明了 `skipped-lock`，但产出者只有 `spec-archive` / `spec-bulk-archive`；
- `renderCodegraphProbeOrder`（`:41`）是唯一按形态注入的渲染函数（13 处调用）。

消费侧分布：`spec-archive.ts:244`、`spec-bulk-archive.ts:354` 使用锁阶梯；`spec-explore.ts:384`、`debug.ts:36`、`project-init.ts:243`、`migration.ts:138`、`workflow.ts:262`、`auto-workflow.ts:60` 只消费探测 / busy / CLI 边界。

CodeGraph 真实实现（只读 `~/.codegraph/bundles/win32-x64-1.6.2/lib/dist/` 核实）：

- `utils.js:FileLock` —— `codegraph.lock` 内容为**裸 PID 文本**；acquire 时若 PID 已死则删锁重写，否则抛 `CodeGraph database is locked by another process (PID N)`；
- `mcp/writer-lock.js:tryAcquireWriterLock` —— `writer.pid` 为 JSON，被死 PID 持有时自愈重试一次；**不属 `unlock` 的清理面**；
- `mcp/writer-lock.js:RebuildInProgressError` —— `rebuild.pid` 持有期间抛 `CodeGraph index rebuild is in progress`；
- `bin/codegraph.js:2093-2108` —— `unlock` 只删 `codegraph.lock` 并调 `clearStaleDaemonArtifacts`（清理陈旧 `daemon.pid`，带 socket 身份探测）；
- `mcp/query-pool.js:128` —— busy 文案；
- `mcp/daemon.js:339` —— daemon 把 `Listening ... (pid N, vX)` 与 `Shutting down` 写入 `.codegraph/daemon.log`。

本机实测：`writer.pid` = `{"pid":6452,"mode":"daemon","startedAt":1797078442344,"ready":true}`；`daemon.pid` = pid 6452；`daemon.log` 末条 `[2026-12-12T12:27:22.389Z] Listening ... (pid 6452)` —— 三元一致。日志含 2026-10 的旧 `Listening (pid 20336)`，参与判定前必须限定「同一 PID + 最近时间戳」。

### 架构影响

| 受影响模块 | 模块职责 | 本变更的影响 | 断裂风险 |
| :--- | :--- | :--- | :--- |
| `src/core/codegraph-state.ts`（新增） | 锁产物采集与判定内核（纯函数） | 新增模块，导出 `readCodegraphSnapshot` / `evaluateCodegraphLock` / 类型 | 中：新增公共模块须同步版本信号（`version-bump.ts:collectFileSignals`）；注入式 fs 需与现有 `utils/file-system.ts` 风格一致 |
| `src/core/templates/codegraph-protocol.ts` | CodeGraph 协议文本唯一源 | 锁阶梯改渲染函数（保留旧常量导出）、新增锁冲突模式常量、busy 阶梯加分流句 | 高：2 处既有调用点 + 7 处 busy 消费点；常量名若删除会断链 |
| `src/core/templates/workflows/{spec-explore,debug,project-init,migration}.ts` | 技能正文 | 新增锁阶梯插值（migration 用无 CLI 形态） | 中：技能体积预算 ≤500 行；须重新生成 `skills/` 快照 |
| `src/core/templates/workflows/{spec-archive,spec-bulk-archive}.ts` | 归档技能正文 | daemon 感知段改引用新渲染函数 | 中：既有 daemon 感知语义不得回退 |
| `src/core/doctor.ts` | 只读体检内核 | deps 区新增锁健康 finding | 低：复用既有 `DoctorFinding` 契约，只报不修 |
| `test/codegraph-protocol.test.ts` / 新增 `test/codegraph-state.test.ts` | 协议与内核断言 | 扩展 + 新增 | 低 |

## Goals / Non-Goals

**Goals**:
- 占用判定覆盖四类锁产物与日志时间戳，能确定性区分「健康写者 / 疑似残留 / 可恢复 / 重建中 / 无锁」五态
- 历史残留（PID 复用、陈旧日志、死 PID 写锁）不再让技能永久卡在只读降级
- 锁冲突不再被 busy 阶梯吞掉，给出可执行动作
- 判定可单测、可被 `iagent doctor` 复用（单一真源）
- 无 CLI 权限的技能保持无 CLI 形态，MUST NOT 因本次改动扩大白名单

**Non-Goals**:
- 不清理 `.codegraph/` 产物、不替代 CodeGraph 自身的 lock 仲裁逻辑
- 不改 `codegraph` CLI 边界（仍只有 `status` / `unlock` / `sync`）
- 不给 `spec-update` / `spec-verify` / `review` / `proposal-review` 增加 CodeGraph 锁处理（这些技能当前无 CodeGraph 消费）
- 不新增 `iagent codegraph` 子命令
- 不改 `writer.pid` / `daemon.pid` 的写入语义（那是 CodeGraph 的职责）

## Decisions

### DD1: 判定内核纯函数化，fs 与存活探测注入
- **选择**: 新增 `src/core/codegraph-state.ts`，`readCodegraphSnapshot(projectRoot, options?)` 负责 I/O、`evaluateCodegraphLock(snapshot)` 是纯函数；`options.fs` / `options.isProcessAlive` 可注入。
- **理由**: 五态 × 四锁产物的判定组合无法靠 LLM 文本推理稳定复现；纯函数可直接单测（对齐 `readiness.ts` / `version-bump.ts` 惯例），doctor 复用同一结论。
- **备选**: 只扩写协议文本（不可测、不可复用）；新增 CLI 子命令（超出修复面，须同步补全表）。

### DD2: 锁阶梯渲染函数双形态，保留旧常量名
- **选择**: 新增 `renderCodegraphLockLadder({ withCli })`；`CODEGRAPH_LOCK_LADDER` 保留为 `renderCodegraphLockLadder({ withCli: true })` 的求值结果，既有 2 处调用点无需改动即可继续工作。
- **理由**: 无 CLI 技能不能出现 `unlock` 指令，但既有调用点用常量插值；保留同名常量既避免断链又让新渲染函数成为唯一真源。
- **备选**: 直接把常量改成函数（须同步 2 处调用点并可能被外部消费方误用）。

### DD3: 三元一致性以「同 PID 最近日志行」为准
- **选择**: 只取 `daemon.log` 中与锁记录 PID **相同**的最近一条 `Listening`/`Shutting down` 行，比较其时间戳与 `startedAt`，容差 60 秒；找不到同 PID 记录即判 `stale-suspect`。
- **理由**: 日志不轮转（本机 201KB，含 2026-10 旧行），按「最近一行」比较会被无关旧记录污染；按 PID 过滤才能抵御历史残留。60 秒覆盖 daemon 启动到写 `ready:true` 的正常跨度。
- **备选**: 取日志最后一行（会被旧行误导）；不比时间戳只比 PID（无法发现 PID 复用）。

### DD4: 锁冲突与 busy 分属两条阶梯
- **选择**: `CODEGRAPH_LOCK_CONFLICT_PATTERNS` 集中登记 `database is locked by another process` / `index rebuild is in progress`；命中即进锁阶梯，仅 busy 文案进 busy 阶梯。
- **理由**: 两者失败语义不同（排队 vs 争锁），处置也不同（等待重试 vs 重新判定锁状态）；混在一起会让锁冲突永远得不到 unlock/降级之外的路径。
- **备选**: 统一按 busy 处理（现状，导致锁冲突被静默吞掉）。

### DD5: doctor 复用同一判定，只报不修
- **选择**: `runDoctor` 在 deps 区调用 `readCodegraphSnapshot` + `evaluateCodegraphLock`，把异常态转成 `DoctorFinding`（`area='deps'`），`fix` 仅给建议命令。
- **理由**: doctor 的定位是「诊断与修复彻底分离」；复用内核保证技能与体检口径一致，避免第二份判定。
- **备选**: doctor 自己读文件判（双份真源，容易漂移）。

## Risks / Trade-offs

| 风险 | 缓解 |
| :--- | :--- |
| 判定在锁文件同时变化时读到撕裂快照 | 判定为只读建议而非强制动作；`stale-recoverable` 才 unlock，其余 fail-safe 只读；判定失败一律降级 |
| 60 秒容差过严，正常启动被判 stale-suspect | stale-suspect 的后果仅是「只读复用 + 查询失败降级」，不删文件、不 unlock；误判代价低 |
| migration / workflow 无 CLI，无法执行 unlock | 无 CLI 形态只输出只读判定与降级路径，MUST NOT 渲染 unlock 指令 |
| 日志读取引入大文件 I/O | 只读尾部 ≤200 行且限定同 PID；日志缺失按「无日志证据」处理而非抛错 |
| 新增公共模块触发版本递增 | 按 `version-bump.ts` 既有信号（新增技能模板/命令/类型 → minor）；本变更属 minor |
| 技能正文体积超 500 行预算 | 锁阶梯以渲染函数插值一行引用，明细留 `references/`；`test/skill-size-budget.test.ts` 守护 |
