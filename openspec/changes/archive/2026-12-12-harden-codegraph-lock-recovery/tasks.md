# Tasks: harden-codegraph-lock-recovery

## 1. 判定内核

- [x] 1.1 [代码] 新增锁快照采集（四类锁产物 + 日志尾部有界读取）与纯函数判定内核骨架 [N1]
  - 文件：`src/core/codegraph-state.ts`
  - 验证：`pnpm build` 通过；`readCodegraphSnapshot` 的 `fs` / `isProcessAlive` 可注入；`evaluateCodegraphLock` 无 I/O
  - Spec Ref：codegraph-lock-state / CodeGraph 锁产物采集与判定
  - Scenario Ref：codegraph-lock-state / CodeGraph 锁产物采集与判定 / 四类锁全部缺失
  - Scenario Ref：codegraph-lock-state / CodeGraph 锁产物采集与判定 / 日志读取有界且容忍缺失

- [x] 1.2 [代码] 实现三元一致性与五态判定映射 [N3][N4][N5][N6][N7][N12]
  - 文件：`src/core/codegraph-state.ts`
  - 验证：`healthy-writer`/`stale-suspect`/`stale-recoverable`/`rebuild-in-progress`/`no-lock` 与动作建议一一对应
  - Spec Ref：codegraph-lock-state / CodeGraph 锁产物采集与判定
  - Scenario Ref：codegraph-lock-state / CodeGraph 锁产物采集与判定 / 三元一致判定为健康写者
  - Scenario Ref：codegraph-lock-state / CodeGraph 锁产物采集与判定 / PID 复用判定为 stale-suspect
  - Scenario Ref：codegraph-lock-state / CodeGraph 锁产物采集与判定 / 死写锁判定为可恢复
  - Scenario Ref：codegraph-lock-state / CodeGraph 锁产物采集与判定 / 重建进行中不触发解锁
  - Scenario Ref：codegraph-lock-state / CodeGraph 锁产物采集与判定 / 解析失败按 stale-suspect 处理

- [x] 1.3 [测试][单元][P0] 五态判定与三元一致性用例 [N3]
  - 文件：`test/codegraph-state.test.ts`
  - 验证：`pnpm test test/codegraph-state.test.ts` 全绿；覆盖 healthy / PID 复用 / 时间戳不符 / 死写锁 / 重建 / 无锁 / 解析失败
  - Spec Ref：codegraph-lock-state / CodeGraph 锁产物采集与判定
  - Scenario Ref：codegraph-lock-state / CodeGraph 锁产物采集与判定 / 三元一致判定为健康写者
  - Scenario Ref：codegraph-lock-state / CodeGraph 锁产物采集与判定 / PID 复用判定为 stale-suspect
  - Scenario Ref：codegraph-lock-state / CodeGraph 锁产物采集与判定 / 死写锁判定为可恢复
  - Scenario Ref：codegraph-lock-state / CodeGraph 锁产物采集与判定 / 重建进行中不触发解锁
  - Scenario Ref：codegraph-lock-state / CodeGraph 锁产物采集与判定 / 解析失败按 stale-suspect 处理

- [x] 1.4 [测试][单元][P1] 快照有界读取与缺失容错用例 [N1]
  - 文件：`test/codegraph-state.test.ts`
  - 验证：日志不存在 / 超 200 行 / 含旧 PID 记录三种输入均不抛错，四锁缺失判 `no-lock`
  - Spec Ref：codegraph-lock-state / CodeGraph 锁产物采集与判定
  - Scenario Ref：codegraph-lock-state / CodeGraph 锁产物采集与判定 / 四类锁全部缺失
  - Scenario Ref：codegraph-lock-state / CodeGraph 锁产物采集与判定 / 日志读取有界且容忍缺失
  - Scenario Ref：codegraph-lock-state / CodeGraph 锁产物采集与判定 / daemon.pid 存活但 socket 不通时只读复用
  - Scenario Ref：codegraph-lock-state / CodeGraph 锁产物采集与判定 / 存活探测 EPERM 视为存活

## 2. 协议单一源改写

- [x] 2.1 [代码] 锁阶梯改渲染函数（双形态）并保留旧常量导出 [N3][N5][N6][N7][N12][N14][N15]
  - 文件：`src/core/templates/codegraph-protocol.ts`
  - 验证：`renderCodegraphLockLadder({ withCli: true })` 含 unlock 指令；`withCli: false` 不含；`CODEGRAPH_LOCK_LADDER` 仍导出
  - Spec Ref：tool-call-whitelist / CodeGraph 探测顺序与锁阶梯单一源
  - Scenario Ref：tool-call-whitelist / CodeGraph 探测顺序与锁阶梯单一源 / 无 CLI 形态不渲染解锁指令

- [x] 2.2 [代码] 新增锁冲突模式常量并接入 busy 阶梯分流 [N9][N10][N11][N12][N15]
  - 文件：`src/core/templates/codegraph-protocol.ts`
  - 验证：`CODEGRAPH_LOCK_CONFLICT_PATTERNS` 覆盖 `database is locked` / `rebuild is in progress`；busy 阶梯含「锁冲突 MUST NOT 判为 busy」
  - Spec Ref：codegraph-call-protocol / Serial call discipline and busy ladder
  - Scenario Ref：codegraph-call-protocol / Serial call discipline and busy ladder / 锁冲突进入锁阶梯而非 busy 阶梯
  - Scenario Ref：codegraph-call-protocol / Serial call discipline and busy ladder / 重建进行中等待重试一次

- [x] 2.3 [代码] CLI 边界补充 unlock 触发条件与效果 [N7][N15]
  - 文件：`src/core/templates/codegraph-protocol.ts`
  - 验证：`CODEGRAPH_CLI_BOUNDARY` 声明 unlock 不删 `writer.pid`、触发条件为死写锁且仅一次
  - Spec Ref：codegraph-call-protocol / CLI subcommand boundary
  - Scenario Ref：codegraph-call-protocol / CLI subcommand boundary / 死写锁可执行一次解锁
  - Scenario Ref：codegraph-call-protocol / CLI subcommand boundary / unlock 不处理 writer.pid

- [x] 2.4 [测试][单元][P0] 锁阶梯与探测协议文本断言 [N3][N7]
  - 文件：`test/codegraph-protocol.test.ts`
  - 验证：断言双形态渲染、unlock 语义句、daemon 存活禁止解锁、三元不一致降级
  - Spec Ref：tool-call-whitelist / CodeGraph 探测顺序与锁阶梯单一源
  - Scenario Ref：tool-call-whitelist / CodeGraph 探测顺序与锁阶梯单一源 / 探测顺序与锁阶梯由共享常量产出
  - Scenario Ref：tool-call-whitelist / CodeGraph 探测顺序与锁阶梯单一源 / daemon 存活禁止解锁
  - Scenario Ref：tool-call-whitelist / CodeGraph 探测顺序与锁阶梯单一源 / 三元不一致按 stale-suspect 处理
  - Scenario Ref：tool-call-whitelist / CodeGraph 探测顺序与锁阶梯单一源 / writer.pid 不可解析时按存活处理
  - Scenario Ref：tool-call-whitelist / CodeGraph 探测顺序与锁阶梯单一源 / 死写锁执行一次解锁
  - Scenario Ref：tool-call-whitelist / CodeGraph 探测顺序与锁阶梯单一源 / writer.pid 不存活不触发 unlock
  - Scenario Ref：tool-call-whitelist / CodeGraph 探测顺序与锁阶梯单一源 / 锁冲突不进入 busy 阶梯
  - Scenario Ref：tool-call-whitelist / CodeGraph 探测顺序与锁阶梯单一源 / 重建进行中不触发解锁
  - Scenario Ref：tool-call-whitelist / CodeGraph 探测顺序与锁阶梯单一源 / 无 CLI 形态不渲染解锁指令
  - Scenario Ref：tool-call-whitelist / CodeGraph 探测顺序与锁阶梯单一源 / 目录存在性不构成可用性判据
  - Scenario Ref：tool-call-whitelist / CodeGraph 探测顺序与锁阶梯单一源 / 无 daemon 才按需同步

- [x] 2.5 [测试][单元][P0] busy 与 CLI 边界协议文本断言 [N7]
  - 文件：`test/codegraph-protocol.test.ts`
  - 验证：断言 busy 阶梯的三次上限与锁冲突分流、CLI 三子命令白名单
  - Spec Ref：codegraph-call-protocol / Serial call discipline and busy ladder
  - Scenario Ref：codegraph-call-protocol / Serial call discipline and busy ladder / 首次 busy 后重试成功
  - Scenario Ref：codegraph-call-protocol / Serial call discipline and busy ladder / 重试耗尽后本步骤降级
  - Scenario Ref：codegraph-call-protocol / Serial call discipline and busy ladder / 禁止并行发起 CodeGraph 调用

- [x] 2.6 [测试][单元][P0] CLI 子命令边界协议文本断言 [N7]
  - 文件：`test/codegraph-protocol.test.ts`
  - 验证：断言 `unknown command` 改用 MCP、`lockState=healthy-writer` 不越权写
  - Spec Ref：codegraph-call-protocol / CLI subcommand boundary
  - Scenario Ref：codegraph-call-protocol / CLI subcommand boundary / 未知子命令改用 MCP
  - Scenario Ref：codegraph-call-protocol / CLI subcommand boundary / CLI 不越权执行写操作

- [x] 2.7 [测试][单元][P0] 锁冲突分流协议文本断言 [N7][N7b][N7c]
  - 文件：`test/codegraph-protocol.test.ts`
  - 验证：断言 `CODEGRAPH_LOCK_CONFLICT_PATTERNS` 与 busy 阶梯分流句、重建等待重试句
  - Spec Ref：codegraph-call-protocol / Serial call discipline and busy ladder
  - Scenario Ref：codegraph-call-protocol / Serial call discipline and busy ladder / 锁冲突进入锁阶梯而非 busy 阶梯
  - Scenario Ref：codegraph-call-protocol / Serial call discipline and busy ladder / 重建进行中等待重试一次

- [x] 2.8 [测试][单元][P0] unlock 语义协议文本断言 [N5d]
  - 文件：`test/codegraph-protocol.test.ts`
  - 验证：断言 CLI 边界声明 unlock 触发条件为死写锁且仅一次、不处理 `writer.pid`
  - Spec Ref：codegraph-call-protocol / CLI subcommand boundary
  - Scenario Ref：codegraph-call-protocol / CLI subcommand boundary / 死写锁可执行一次解锁
  - Scenario Ref：codegraph-call-protocol / CLI subcommand boundary / unlock 不处理 writer.pid

## 3. 消费点接入

- [x] 3.1 [代码] spec-explore 基础扫描插入锁阶梯 [N1][N2][N3][N4][N5][N6][N7][N8][N13][N14][N15]
  - 文件：`src/core/templates/workflows/spec-explore.ts`
  - 验证：1.2.1 段引用 `renderCodegraphLockLadder({ withCli: true })`
  - Spec Ref：spec-workflow-skills / spec-explore 探索技能
  - Scenario Ref：spec-workflow-skills / spec-explore 探索技能 / 历史残留锁不阻塞探索
  - Scenario Ref：spec-workflow-skills / spec-explore 探索技能 / PID 复用不被误判为健康
  - Scenario Ref：spec-workflow-skills / spec-explore 探索技能 / 锁判定不阻断探索

- [x] 3.2 [代码] debug 排查段插入锁阶梯 [N1][N3][N5][N6][N8][N13]
  - 文件：`src/core/templates/workflows/debug.ts`
  - 验证：2.2 段引用锁阶梯渲染函数
  - Spec Ref：spec-workflow-skills / spec-explore 探索技能
  - Scenario Ref：spec-workflow-skills / spec-explore 探索技能 / 锁判定不阻断探索

- [x] 3.3 [代码] project-init 预扫描段插入锁阶梯 [N1][N3][N7][N8][N13]
  - 文件：`src/core/templates/workflows/project-init.ts`
  - 验证：CodeGraph 探测段后接锁阶梯；白名单已含 `CODEGRAPH_CLI`
  - Spec Ref：tool-call-whitelist / CodeGraph 探测顺序与锁阶梯单一源
  - Scenario Ref：tool-call-whitelist / CodeGraph 探测顺序与锁阶梯单一源 / 死写锁执行一次解锁

- [x] 3.4 [代码] migration 插入无 CLI 形态锁阶梯 [N6][N8][N13]
  - 文件：`src/core/templates/workflows/migration.ts`
  - 验证：使用 `withCli: false`；allowedTools 仍无 `CODEGRAPH_CLI`
  - Spec Ref：tool-call-whitelist / CodeGraph 探测顺序与锁阶梯单一源
  - Scenario Ref：tool-call-whitelist / CodeGraph 探测顺序与锁阶梯单一源 / 无 CLI 形态不渲染解锁指令

- [x] 3.5 [代码] 归档两技能 daemon 感知段改引用新渲染函数 [N1][N4][N5][N6][N7][N8][N12][N13][N15]
  - 文件：`src/core/templates/workflows/spec-archive.ts`、`src/core/templates/workflows/spec-bulk-archive.ts`
  - 验证：`lockState` 五态分流表与渲染函数引用一致
  - Spec Ref：spec-workflow-skills / spec-archive 归档技能
  - Scenario Ref：spec-workflow-skills / spec-archive 归档技能 / daemon 活跃时不同步也不解锁
  - Scenario Ref：spec-workflow-skills / spec-archive 归档技能 / 三元不一致时只读降级
  - Scenario Ref：spec-workflow-skills / spec-archive 归档技能 / 死写锁解锁一次
  - Scenario Ref：spec-workflow-skills / spec-archive 归档技能 / 重建进行中不误判为可恢复
  - Scenario Ref：spec-workflow-skills / spec-archive 归档技能 / 无 daemon 时按需同步一次
  - Scenario Ref：spec-workflow-skills / spec-archive 归档技能 / CodeGraph 同步失败非阻塞

- [x] 3.6 [测试][功能][P0] 模板消费与 skills 快照一致性 [N3]
  - 文件：`test/skills-parity.test.ts`、`test/codegraph-protocol.test.ts`
  - 验证：`pnpm build && pnpm generate:skills` 后快照与模板一致；六个模板均含预期锁阶梯形态
  - Spec Ref：spec-workflow-skills / spec-explore 探索技能
  - Scenario Ref：spec-workflow-skills / spec-explore 探索技能 / 历史残留锁不阻塞探索
  - Scenario Ref：spec-workflow-skills / spec-explore 探索技能 / PID 复用不被误判为健康
  - Scenario Ref：spec-workflow-skills / spec-explore 探索技能 / 锁判定不阻断探索

- [x] 3.7 [测试][功能][P0] 归档技能五态分流与快照一致性 [N3]
  - 文件：`test/skills-parity.test.ts`、`test/codegraph-protocol.test.ts`
  - 验证：归档两技能正文含五态分流表；`skills/` 快照与模板一致
  - Spec Ref：spec-workflow-skills / spec-archive 归档技能
  - Scenario Ref：spec-workflow-skills / spec-archive 归档技能 / daemon 活跃时不同步也不解锁
  - Scenario Ref：spec-workflow-skills / spec-archive 归档技能 / 三元不一致时只读降级
  - Scenario Ref：spec-workflow-skills / spec-archive 归档技能 / 死写锁解锁一次
  - Scenario Ref：spec-workflow-skills / spec-archive 归档技能 / 重建进行中不误判为可恢复
  - Scenario Ref：spec-workflow-skills / spec-archive 归档技能 / 无 daemon 时按需同步一次
  - Scenario Ref：spec-workflow-skills / spec-archive 归档技能 / CodeGraph 同步失败非阻塞

## 4. doctor 集成

- [x] 4.1 [代码] doctor deps 区新增 CodeGraph 锁健康检查 [N16][N17][N18]
  - 文件：`src/core/doctor.ts`
  - 验证：复用 `readCodegraphSnapshot` + `evaluateCodegraphLock`；输出 `area='deps'` finding；不执行任何修复
  - Spec Ref：codegraph-lock-state / CodeGraph 锁判定与 doctor 集成
  - Scenario Ref：codegraph-lock-state / CodeGraph 锁判定与 doctor 集成 / 残留写锁被报告
  - Scenario Ref：codegraph-lock-state / CodeGraph 锁判定与 doctor 集成 / 三元不一致被报告
  - Scenario Ref：codegraph-lock-state / CodeGraph 锁判定与 doctor 集成 / 锁健康不影响 doctor 放行判定

- [x] 4.2 [测试][单元][P1] doctor 锁健康 finding 用例 [D3]
  - 文件：`test/doctor.test.ts`
  - 验证：残留写锁 / 三元不一致各产出 warning；`ok` 保持 true
  - Spec Ref：codegraph-lock-state / CodeGraph 锁判定与 doctor 集成
  - Scenario Ref：codegraph-lock-state / CodeGraph 锁判定与 doctor 集成 / 残留写锁被报告
  - Scenario Ref：codegraph-lock-state / CodeGraph 锁判定与 doctor 集成 / 三元不一致被报告
  - Scenario Ref：codegraph-lock-state / CodeGraph 锁判定与 doctor 集成 / 锁健康不影响 doctor 放行判定

## 5. 收尾

- [x] 5.1 [代码] 同步版本判定信号与版本递增 [N13]
  - 文件：`src/core/version-bump.ts`
  - 验证：`node bin/iagent.js version` 判为 minor；新增 `codegraph-state.ts` 纳入 `collectFileSignals`
  - Spec Ref：tool-call-whitelist / CodeGraph 探测顺序与锁阶梯单一源
  - Scenario Ref：tool-call-whitelist / CodeGraph 探测顺序与锁阶梯单一源 / 探测顺序与锁阶梯由共享常量产出

- [x] 5.2 [代码] 重新生成 skills 静态快照
  - 文件：`skills/**`
  - 验证：`pnpm build && pnpm generate:skills` 无 diff 残留
  - Spec Ref：spec-workflow-skills / spec-explore 探索技能
  - Scenario Ref：spec-workflow-skills / spec-explore 探索技能 / 锁判定不阻断探索

### Caller Updates

| 影响模块 | 承接任务 |
| :--- | :--- |
| `src/core/codegraph-state.ts` | 1.1、1.2、1.3、1.4 |
| `src/core/templates/codegraph-protocol.ts` | 2.1、2.2、2.3、2.4、2.5、2.6、2.7、2.8 |
| `src/core/templates/workflows/spec-explore.ts` | 3.1、3.6 |
| `src/core/templates/workflows/debug.ts` | 3.2、3.6 |
| `src/core/templates/workflows/project-init.ts` | 3.3、3.6 |
| `src/core/templates/workflows/migration.ts` | 3.4、3.6 |
| `src/core/templates/workflows/spec-archive.ts` | 3.5、3.7 |
| `src/core/templates/workflows/spec-bulk-archive.ts` | 3.5、3.7 |
| `src/core/doctor.ts` | 4.1、4.2 |
| `src/core/version-bump.ts` | 5.1 |
| `skills/**` | 5.2 |
