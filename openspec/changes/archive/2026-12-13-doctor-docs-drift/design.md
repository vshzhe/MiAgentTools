## Context

`iagent doctor` 有七个只读检查面：config / changes / skills / orphans / git / lessons / deps。`archive-docs-sync` 让归档收尾做 docs 对账，但那只在归档时运行。

日常开发中的盲区：改了测试文件、加了 CLI 命令、或文档被手改错，在下次归档前无人发现。实测已发生：`AGENTS.md:120` 与 `docs/project/` 的测试文件数声明（109）与实测（113）脱节。

`archive-docs-sync` 的 D5 决策把 `iagent docs --check` 排除在范围外。本次复用 `iagent doctor` 而非新增命令，兑现该能力。

### 架构影响

| 受影响模块 | 模块职责 | 本变更的影响 | 断裂风险 |
| :--- | :--- | :--- | :--- |
| `src/core/docs-drift.ts`（新增） | 机械事实提取 / 声明识别 / 漂移判定 | 新模块 | 低：纯逻辑 + 只读 I/O |
| `src/core/doctor.ts` | 只读体检内核 | 新增 `docs` 面与 `commandCount` 选项 | 低：新增面，既有面不变 |
| `src/commands/doctor.ts` | doctor 命令装配 | 注入命令数 | 低 |
| `src/commands/completion.ts` | 补全表（`IAGENT_COMMANDS`） | 新增 `listIagentCommandNames` 导出 | 低：只读导出，表本身不变 |

**分层约束**：`src/core/` MUST NOT 依赖 `src/cli/` / `src/commands/`。命令清单的权威来源在命令层，故 `commandCount` 必须由调用方注入。

## Goals / Non-Goals

**Goals**:
- 让 docs 漂移在日常体检中可见（不必等到下次归档）。
- 复用 `iagent doctor`，不新增 CLI 命令。
- 命令数与 CLI 注册同源，并有测试守护。

**Non-Goals**:
- 不核对测试**用例数**（需运行 vitest，`it.each` 使静态计数不准）。
- 不修改任何文档（doctor 只报不修）。
- 不替代归档的 docs 对账（两者定位不同：体检 vs 主动对齐）。
- 不覆盖模块 / 命令**清单条目**的逐项比对（本次只做数字；条目比对留给归档对账）。

## Decisions

### DD1: 只核三项可确定性复算的事实
- **选择**：`commandCount` / `testFileCount` / `templateCount`。
- **理由**：这三项无需启动外部进程即可精确复算，重复执行必得同结论。
- **备选**：全部机械项（用例数需跑 vitest，不可行）；只核测试文件数（覆盖不足）。

### DD2: 不核测试用例数
- **选择**：显式排除。
- **理由**：需实际运行 vitest；`it.each` 使静态计数不准（实测静态 2382 vs 运行 2428）。健康检查 MUST NOT 为核对一项数字而启动测试进程，那会把毫秒级体检变成秒级。
- **备选**：用静态 `it(` 计数（不准，会产生假漂移）；跑 vitest（太重）。

### DD3: 命令数由调用方注入
- **选择**：`DoctorOptions.commandCount?: number`，`buildDoctorCommand` 注入。
- **理由**：`src/core/` 不得依赖 cli / commands 层（分层约束）；命令清单权威来源在命令层。
- **备选**：core 直接 import CLI（违反分层）；硬编码 16（会漂移）。

### DD4: 命令数来源 = `IAGENT_COMMANDS`
- **选择**：新增 `listIagentCommandNames()` 导出，读取既有的 `IAGENT_COMMANDS` 表。
- **理由**：该表已由项目规则强制与 CLI 注册同步（`AGENTS.md` 修改守则第 3 条），是最接近权威的单一来源。
- **备选**：在 core 里跑 `buildProgram()`（跨层）；另建清单（第二真源）。

### DD5: 声明识别用负向先行断言排除「命令实现文件」
- **选择**：`/(\d+)\s*个命令(?!实现)/g`。
- **理由**：初版正则误把「17 个命令**实现文件**」读成命令数，产生假阳性。文件数与命令数是不同事实。
- **备选**：完全不用正则、改用人工维护的断言表（维护成本高，且文档措辞会变）。

### DD6: 数值相等即一致，不看格式
- **选择**：只比较数值。
- **理由**：文档措辞与排版会变，格式差异不应产生假漂移。
- **备选**：比对整行文本（措辞一变就误报）。

### DD7: 未注入命令数时记 info 跳过
- **选择**：`docs-check-skipped`（info）。
- **理由**：库调用与测试可能不关心命令数；跳过比猜测安全，且不改变 `ok` 语义。

## Risks / Trade-offs

| 风险 | 缓解 |
| :--- | :--- |
| 正则误匹配非命令数的数字 | DD5 负向断言 + 测试覆盖「命令实现文件」用例 |
| 文档措辞变化导致漏检 | 模式覆盖常见变体（「个测试文件」/「个 vitest 测试文件」/「个 `*.test.ts` 文件」）；漏检只会少报，不会误报 |
| 命令数与 CLI 注册漂移 | DD4 单一来源 + 测试断言 `listIagentCommandNames()` ≡ `buildProgram().commands` |
| 与归档 docs 对账双重维护 | 两者范围与机械项一致，但 doctor 只读、归档可写；口径若分歧，以本变更的机械项定义为准（已在规格中说明） |
| 新检查面增加 doctor 耗时 | 只读 4 份小文件 + 一次 `test/` 递归；毫秒级 |
