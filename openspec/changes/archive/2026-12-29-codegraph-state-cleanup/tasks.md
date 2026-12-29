# Tasks: codegraph-state-cleanup

## 1. 锁判定与清理内核（codegraph-state.ts）

- [x] 1.1 [代码] 扩展 `LockState` / `LockAction` 与 `evaluateCodegraphLock`：追加 `stale-cleanable` / `cleanup-once`，`writer.pid` 的 `ready:false` 判 `stale-suspect`，保持既有五态语义不变 [N2][N3][N4b]
  - 文件：`src/core/codegraph-state.ts`
  - 验证：`pnpm build` 通过；既有 `test/codegraph-state.test.ts` 不回归
  - Spec Ref：codegraph-lock-state / CodeGraph 锁产物采集与判定

- [x] 1.2 [代码] 新增 `cleanupCodegraphStaleArtifacts` 清理内核：仅删除 parsed 且 PID 已死的锁产物；存活 / unparsable 保留；删除前复核原内容；支持注入 fs / 存活探测 / 删除与 dry-run；返回 `removed` / `preserved` / `skipped` / `warnings` / `wouldRemove` [N4b][N8][N9]
  - 文件：`src/core/codegraph-state.ts`
  - 验证：`pnpm build` 通过；纯函数测试无真实进程副作用
  - Spec Ref：codegraph-lock-state / CodeGraph 陈旧锁产物确定性清理

- [x] 1.3 [测试][单元][P0] 覆盖锁产物判定六态、`ready:false`、`stale-cleanable` 边界与既有五态回归 [N2][N4b]
  - 文件：`test/codegraph-state.test.ts`
  - 验证：`pnpm test -- test/codegraph-state.test.ts`
  - Spec Ref：codegraph-lock-state / CodeGraph 锁产物采集与判定
  - Scenario Ref：三元一致判定为健康写者
  - Scenario Ref：PID 复用判定为 stale-suspect
  - Scenario Ref：死写锁判定为可恢复
  - Scenario Ref：重建进行中不触发解锁
  - Scenario Ref：四类锁全部缺失
  - Scenario Ref：解析失败按 stale-suspect 处理
  - Scenario Ref：日志读取有界且容忍缺失
  - Scenario Ref：daemon.pid 存活但 socket 不通时只读复用
  - Scenario Ref：存活探测 EPERM 视为存活
  - Scenario Ref：已死 PID 产物且无存活写者判定为 stale-cleanable
  - Scenario Ref：存在任一存活产物时不判 stale-cleanable
  - Scenario Ref：writer.pid ready:false 判 stale-suspect

- [x] 1.4 [测试][单元][P0] 覆盖清理内核：已死产物删除、存活保护、不可解析保留、竞态跳过、dry-run、清理后回到 `no-lock` [N4b][N8]
  - 文件：`test/codegraph-state.test.ts`
  - 验证：`pnpm test -- test/codegraph-state.test.ts`
  - Spec Ref：codegraph-lock-state / CodeGraph 陈旧锁产物确定性清理
  - Scenario Ref：清理已死 writer.pid 与 daemon.pid
  - Scenario Ref：存活写者存在时一个文件也不删
  - Scenario Ref：不可解析产物保留
  - Scenario Ref：竞态内容变化时跳过删除
  - Scenario Ref：dry-run 不执行删除
  - Scenario Ref：清理后状态回到 no-lock

## 2. CLI 子命令与注册

- [x] 2.1 [代码] 新建 `src/commands/codegraph.ts`：实现 `status [--json]` 与 `cleanup [--json] [--dry-run]`，复用 `codegraph-state.ts` 唯一判定 / 清理内核，失败记 warnings 且退出码 0 [N2][N4b][N8]
  - 文件：`src/commands/codegraph.ts`
  - 验证：`node bin/iagent.js codegraph status --json` 输出合法 JSON
  - Spec Ref：codegraph-state-cli / iagent codegraph status 子命令
  - Spec Ref：codegraph-state-cli / iagent codegraph cleanup 子命令

- [x] 2.2 [代码] 在 `src/cli/index.ts` 注册 `iagent codegraph` 顶层命令与 `status` / `cleanup` 子命令，并在 `src/commands/completion.ts` 的 `IAGENT_COMMANDS` 表加入 `codegraph` [N2][N4b]
  - 文件：`src/cli/index.ts`、`src/commands/completion.ts`
  - 验证：`node bin/iagent.js codegraph --help` 与补全脚本输出含 `codegraph`
  - Spec Ref：codegraph-state-cli / iagent codegraph 命令注册与补全表同步

- [x] 2.3 [测试][单元][P0] 覆盖 `iagent codegraph status`：JSON 输出、未初始化 `no-lock`、人类可读输出 [N2]
  - 文件：`test/codegraph-cli.test.ts`
  - 验证：`pnpm test -- test/codegraph-cli.test.ts`
  - Spec Ref：codegraph-state-cli / iagent codegraph status 子命令
  - Scenario Ref：status --json 输出判定结论与证据
  - Scenario Ref：未初始化项目返回 no-lock 而不报错
  - Scenario Ref：人类可读输出展示状态与动作

- [x] 2.4 [测试][单元][P0] 覆盖 `iagent codegraph cleanup`：已死清理、dry-run、存活保留、不可解析保留、幂等、失败不阻断 [N4b][N8]
  - 文件：`test/codegraph-cli.test.ts`
  - 验证：`pnpm test -- test/codegraph-cli.test.ts`
  - Spec Ref：codegraph-state-cli / iagent codegraph cleanup 子命令
  - Scenario Ref：清理已死 PID 的陈旧锁产物
  - Scenario Ref：dry-run 只报告不删除
  - Scenario Ref：存活写者产物被保留
  - Scenario Ref：不可解析锁产物被保留
  - Scenario Ref：无陈旧产物时幂等 no-op
  - Scenario Ref：清理失败不阻断调用方

- [x] 2.5 [测试][单元][P1] 覆盖命令注册与补全表：补全脚本含 `codegraph`，`codegraph --help` 列出 `status` / `cleanup` [N2][N4b]
  - 文件：`test/codegraph-cli.test.ts`
  - 验证：`pnpm test -- test/codegraph-cli.test.ts`
  - Spec Ref：codegraph-state-cli / iagent codegraph 命令注册与补全表同步
  - Scenario Ref：补全表包含 codegraph
  - Scenario Ref：命令帮助列出子命令

## 3. 协议单一源与技能模板

- [x] 3.1 [代码] 扩展 `codegraph-protocol.ts`：锁阶梯追加 `stale-cleanable` / `cleanup-once` 分流，新增任务后状态归还协议渲染（可执行 / 只读降级两形态），CLI 边界补充 `iagent codegraph status/cleanup`；保留 `CODEGRAPH_LOCK_LADDER` 等既有导出 [N1][N3][N4][N4b][N5][N7][N8]
  - 文件：`src/core/templates/codegraph-protocol.ts`
  - 验证：`pnpm build`；`test/codegraph-protocol.test.ts` 更新后通过
  - Spec Ref：codegraph-call-protocol / CLI subcommand boundary
  - Spec Ref：codegraph-call-protocol / 任务后状态归还（post-task state release）

- [x] 3.2 [代码] 在 8 个 CLI 型消费技能（spec-explore / debug / spec-archive / spec-bulk-archive / project-init / migration / workflow / auto-workflow）插入状态归还动作与第六态锁阶梯；不扩大任何白名单 [N6][N8]
  - 文件：`src/core/templates/workflows/spec-explore.ts`、`debug.ts`、`spec-archive.ts`、`spec-bulk-archive.ts`、`project-init.ts`、`migration.ts`、`workflow.ts`、`auto-workflow.ts`
  - 验证：`pnpm build && pnpm generate:skills`
  - Spec Ref：spec-workflow-skills / CodeGraph 消费技能的任务后状态归还
  - Spec Ref：spec-workflow-skills / workflow / auto-workflow 影响分析后的状态归还

- [x] 3.3 [代码] 3 个只读 MCP 技能（feature-doc / frontend-skill-gen / backend-skill-gen）仅声明无清理通道时只读降级，不扩 `allowedTools` [N8]
  - 文件：`src/core/templates/workflows/feature-doc.ts`、`frontend-skill-gen.ts`、`backend-skill-gen.ts`
  - 验证：`test/allowed-tools.test.ts` 通过
  - Spec Ref：spec-workflow-skills / workflow / auto-workflow 影响分析后的状态归还

- [x] 3.4 [测试][单元][P0] 覆盖协议单一源：CLI 边界第六态与清理命令、状态归还协议、只读形态不带清理指令 [N1][N3][N4][N4b][N5][N7][N8]
  - 文件：`test/codegraph-protocol.test.ts`
  - 验证：`pnpm test -- test/codegraph-protocol.test.ts`
  - Spec Ref：codegraph-call-protocol / 任务后状态归还（post-task state release）
  - Scenario Ref：CLI 型技能任务收尾执行一次清理
  - Scenario Ref：只读 MCP 技能声明只读降级
  - Scenario Ref：清理失败不阻断主流程
  - Scenario Ref：不主动停止存活 daemon

- [x] 3.5 [测试][单元][P0] 覆盖锁阶梯 CLI 边界新场景：`stale-cleanable` 清理恰一次、无权限不调用清理命令 [N3][N4b]
  - 文件：`test/codegraph-protocol.test.ts`
  - 验证：`pnpm test -- test/codegraph-protocol.test.ts`
  - Spec Ref：codegraph-call-protocol / CLI subcommand boundary
  - Scenario Ref：未知子命令改用 MCP
  - Scenario Ref：CLI 不越权执行写操作
  - Scenario Ref：死写锁可执行一次解锁
  - Scenario Ref：unlock 不处理 writer.pid
  - Scenario Ref：stale-cleanable 执行清理恰一次
  - Scenario Ref：无 iagent CLI 权限时不调用清理命令

- [x] 3.6 [测试][单元][P1] 覆盖技能模板状态归还：spec 系列、debug / project-init / migration、workflow / auto-workflow、只读技能不扩白名单 [N6][N8]
  - 文件：`test/codegraph-protocol.test.ts`、`test/allowed-tools.test.ts`
  - 验证：`pnpm test -- test/codegraph-protocol.test.ts test/allowed-tools.test.ts`
  - Spec Ref：spec-workflow-skills / CodeGraph 消费技能的任务后状态归还
  - Scenario Ref：spec-explore 任务后归还状态
  - Scenario Ref：spec-archive 任务后归还状态
  - Scenario Ref：spec-bulk-archive 主代理单点归还状态
  - Scenario Ref：debug、project-init 与 migration 消费锁阶梯新状态
  - Scenario Ref：任务后清理不阻断技能主流程

- [x] 3.7 [测试][单元][P1] 覆盖 workflow / auto-workflow 影响分析后清理与只读 MCP 技能不扩白名单 [N6][N8]
  - 文件：`test/codegraph-protocol.test.ts`、`test/allowed-tools.test.ts`
  - 验证：`pnpm test -- test/codegraph-protocol.test.ts test/allowed-tools.test.ts`
  - Spec Ref：spec-workflow-skills / workflow / auto-workflow 影响分析后的状态归还
  - Scenario Ref：影响分析完成后执行清理
  - Scenario Ref：只读 MCP 技能不扩白名单

## 4. doctor 集成

- [x] 4.1 [代码] `addCodegraphLockFindings` 新增 `stale-cleanable` warning finding 并把清理建议指向 `iagent codegraph cleanup`；保持只读不执行修复 [N2][N9]
  - 文件：`src/core/doctor.ts`
  - 验证：`pnpm build`；`test/doctor.test.ts` 通过
  - Spec Ref：codegraph-lock-state / CodeGraph 锁判定与 doctor 集成

- [x] 4.2 [测试][单元][P0] 覆盖 doctor 锁集成：残留写锁、三元不一致、warning 不阻断、`stale-cleanable` 报告与建议 [N2][N9]
  - 文件：`test/doctor.test.ts`
  - 验证：`pnpm test -- test/doctor.test.ts`
  - Spec Ref：codegraph-lock-state / CodeGraph 锁判定与 doctor 集成
  - Scenario Ref：残留写锁被报告
  - Scenario Ref：三元不一致被报告
  - Scenario Ref：锁健康不影响 doctor 放行判定
  - Scenario Ref：stale-cleanable 被报告并给出清理建议

## 5. 产物刷新、文档与版本

- [x] 5.1 [代码] 重建并刷新静态快照：`pnpm build && pnpm generate:skills`，确认技能体积预算与白名单测试通过 [N8]
  - 文件：`skills/**`
  - 验证：`pnpm test -- test/skills-parity.test.ts test/skill-size-budget.test.ts test/allowed-tools.test.ts`
  - Spec Ref：spec-workflow-skills / CodeGraph 消费技能的任务后状态归还

- [x] 5.2 [使用说明] 更新 `AGENTS.md` 守则 15（新增 `stale-cleanable` / `cleanup-once` 与 `iagent codegraph` 入口）及仓库地图模块条目 [N9]
  - 产出：`AGENTS.md`
  - 验证：只补不改既有守则措辞；锚点校验通过
  - Spec Ref：codegraph-lock-state / CodeGraph 陈旧锁产物确定性清理

- [x] 5.3 [使用说明] 运行版本递增并更新 `CHANGELOG.md` / `README.md`（新增 CLI 命令触发 minor） [N9]
  - 产出：`CHANGELOG.md`
  - 验证：`node bin/iagent.js version` 判定为 minor；`package.json` 版本与变更日志同步
  - Spec Ref：codegraph-state-cli / iagent codegraph 命令注册与补全表同步

### Caller Updates

| 影响模块 | 承接任务 |
| :--- | :--- |
| `src/core/codegraph-state.ts` | 1.1、1.2、1.3、1.4 |
| `src/commands/codegraph.ts`、`src/cli/index.ts`、`src/commands/completion.ts` | 2.1、2.2、2.3、2.4、2.5 |
| `src/core/templates/codegraph-protocol.ts` | 3.1、3.4、3.5 |
| `src/core/templates/workflows/*.ts` | 3.2、3.3、3.6、3.7 |
| `src/core/doctor.ts` | 4.1、4.2 |
| `skills/**`、`AGENTS.md`、`CHANGELOG.md`、`README.md` | 5.1、5.2、5.3 |

## 不测清单

无（全部 Scenario 均可测）
