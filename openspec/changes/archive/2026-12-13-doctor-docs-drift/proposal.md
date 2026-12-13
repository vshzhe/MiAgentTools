## Why

`archive-docs-sync` 已让归档在收尾做 docs 对账，但那只在**归档发生时**运行。日常开发中若有人改了测试文件、加了 CLI 命令，或文档被手改错，在下次归档前**没有任何通道能发现**——`iagent doctor` 的七个检查面里没有 docs。

实测证据：本次开发过程中，`AGENTS.md:120` 与 `docs/project/` 的测试文件数声明（109）与实测（113）已脱节，直到手动核对才被发现。这正是 doctor 该覆盖而没覆盖的盲区。

`archive-docs-sync` 的探索曾显式把 `iagent docs --check` 类通道排除在范围外（决策 D5，理由：避免范围膨胀）。本次是那次权衡的延期兑付：把同一组机械项定义接入 doctor 的只读检查面，**不新增独立 CLI 命令**（复用 `iagent doctor`）。

## What Changes

- **新增 `src/core/docs-drift.ts`**：机械事实的提取、声明识别与漂移判定（纯逻辑 + 只读文件访问）。
  - `collectDocsFacts(root, { commandCount })`：测试文件数（递归 `test/**/*.test.ts`）+ 注入的命令数 + 技能模板数
  - `extractDocsClaims(root)`：从四份文档提取数字声明（带路径与行号）
  - `findDocsDrift(claims, facts)`：纯函数比对，数值相等即一致（不看格式，避免假漂移）
- **`iagent doctor` 新增 `docs` 检查面**：`docs-fact-drift`（warning）报告声明值与实测值不符；`docs-check-skipped` / `no-docs-claims` / `docs-unreadable` 为 info 降级。
- **命令数由命令层注入**：`src/core/` MUST NOT 依赖 `src/cli/` / `src/commands/`，故 `buildDoctorCommand` 注入 `listIagentCommandNames().length`（新增导出，与 CLI 注册强制同步的 `IAGENT_COMMANDS` 同源）。
- **不核测试用例数**：需实际运行 vitest，且 `it.each` 使静态计数不准（实测静态 2382 vs 运行 2428）；健康检查 MUST NOT 为此启动测试进程。

破坏性变更：**无**。`DoctorOptions.commandCount` 为可选字段；未注入时该检查记 info 跳过（MUST NOT 猜测）。

## Capabilities

### New Capabilities

（无）

### Modified Capabilities

- `doctor-health-check`: 新增 `docs` 检查面（`docs-fact-drift`）与「命令数清单单一来源」要求；明确与归档 docs 对账共用同一组机械项定义但保持只读定位。

## Impact

### Impact Analysis

| 符号 | 位置 | 直接上游影响 | 波及的测试面 | 改动要求 |
| :--- | :--- | :--- | :--- | :--- |
| `collectDocsFacts`（新增） | `src/core/docs-drift.ts` | `runDoctor` 的 docs 面 | `test/docs-drift.test.ts` | 命令数须由调用方注入，不得自行推导 |
| `extractDocsClaims`（新增） | 同上 | 同上 | 同上 | 声明模式需负向排除「命令实现文件」 |
| `findDocsDrift`（新增） | 同上 | 同上 | 同上 | 纯函数、数值比对 |
| `runDoctor` | `src/core/doctor.ts:198` | `commands/doctor.ts`、全部 doctor 测试 | `test/doctor.test.ts`、`test/doctor-declaration-drift.test.ts` | 新增 docs 面；既有面不变 |
| `DoctorOptions` | `src/core/doctor.ts` | 同上 | 测试注入面 | 新增可选 `commandCount` |
| `buildDoctorCommand` | `src/commands/doctor.ts:12` | `src/cli/index.ts:476` | CLI 端到端 | 注入命令数 |
| `listIagentCommandNames`（新增） | `src/commands/completion.ts` | `buildDoctorCommand`、`runDoctorCommand` | `test/docs-drift.test.ts` | 新增导出，与 `IAGENT_COMMANDS` 同源 |

### 直接影响的文件

- `src/core/docs-drift.ts`（新增）：机械事实提取与漂移判定
- `src/core/doctor.ts`：新增 `docs` 检查面与 `commandCount` 选项
- `src/commands/doctor.ts`：注入命令数
- `src/commands/completion.ts`：新增 `listIagentCommandNames` 导出
- `test/docs-drift.test.ts`（新增）：19 个用例
- `AGENTS.md` / `docs/project/**`：修正检测出的漂移（测试文件数 109/113 → 114）

### 向后兼容

无破坏性变更。`commandCount` 为可选注入项，缺省时 docs 检查记 info 跳过；既有七个检查面与 `ok` 语义不变；`docs-fact-drift` 为 warning，不改变退出码。
