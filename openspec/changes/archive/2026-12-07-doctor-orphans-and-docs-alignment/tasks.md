# Tasks: doctor-orphans-and-docs-alignment

> 流程基准：`exploration.md` §功能流程图 N1-N9（已确认，2026-12-07）。
> 决策来源：`exploration.md` §Decisions D1-D4、§硬约束 4 条。

## 1. 事实基线与证据采集

- [x] 1.1 [代码] 采集本轮实测基线：`iagent --help` 顶层命令数、`iagent spec --help` / `iagent git --help` 子命令清单、`ls test/*.test.ts` 文件数、`npx vitest run` 用例数、`src/core` 模块清单，记为文档更新的唯一数据源 [N7]
  - 文件：`openspec/changes/doctor-orphans-and-docs-alignment/exploration.md`（追加实测记录段）
  - 验证：每项数字均有可复现命令
  - Spec Ref：doctor-health-check / 文档事实与实测一致
  - Scenario Ref：命令数与帮助输出一致
  - Scenario Ref：测试规模与仓库一致

## 2. doctor 孤儿判据修复

- [x] 2.1 [代码] `src/core/doctor.ts` 的 orphans 分支改用 `resolveWorkflows(config?.workflows).workflows` 作为 `scanReconcileOrphans` 第二参；新增 `resolveWorkflows` import，移除该分支对 `resolveActiveTools` 的误用（若他处仍用则保留 import） [N1][N2][N3]
  - 文件：`src/core/doctor.ts`
  - 验证：`iagent doctor` 在本仓报 12 个而非 172 个
  - Spec Ref：doctor-health-check / 孤儿判定以生效 workflow 集为唯一判据
  - Scenario Ref：已装且属于生效集的产物不判孤儿
  - Scenario Ref：非生效集产物判为孤儿

- [x] 2.2 [代码] config 缺失时回退默认集：`resolveWorkflows(config?.workflows)` 在 `config` 为 `null` 时传 `undefined`，MUST NOT 传空数组 [N1][N2]
  - 文件：`src/core/doctor.ts`
  - 验证：无 config 的项目中默认集技能不判孤儿
  - Spec Ref：doctor-health-check / 孤儿判定以生效 workflow 集为唯一判据
  - Scenario Ref：config 缺失时回退默认集

- [x] 2.3 [代码] orphans 分支注释补「与 init/update 同源」说明，明确工具 id 与 workflow id 属不同命名空间 [N3]
  - 文件：`src/core/doctor.ts`
  - 验证：注释与实现一致
  - Spec Ref：doctor-health-check / 孤儿判定以生效 workflow 集为唯一判据
  - Scenario Ref：与 init 及 update 口径一致

## 3. 回归用例

- [x] 3.1 [测试][单元][P0] doctor orphans 三条用例：①已装且属生效集的技能不判孤儿；②非生效集技能判孤儿（info 级 + `fix` 提示）；③无 config 时默认集技能不判孤儿 [N3][N4][N5]
  - 文件：`test/doctor.test.ts`
  - 验证：`pnpm test test/doctor.test.ts` 全绿
  - Spec Ref：doctor-health-check / 孤儿判定以生效 workflow 集为唯一判据
  - Scenario Ref：已装且属于生效集的产物不判孤儿
  - Scenario Ref：非生效集产物判为孤儿
  - Scenario Ref：config 缺失时回退默认集

- [x] 3.2 [测试][功能][P1] 口径一致性：同一临时项目上 `runDoctor` 的孤儿集合与 `runInit` 的 `reconcileOrphans` 集合一致 [N9]
  - 文件：`test/doctor.test.ts`（复用既有 helper）或 `test/reconcile.test.ts`（扩展）
  - 验证：两者集合相等断言通过
  - Spec Ref：doctor-health-check / 孤儿判定以生效 workflow 集为唯一判据
  - Scenario Ref：与 init 及 update 口径一致

## 4. docs/project 增量对齐

- [x] 4.1 [使用说明] `docs/project/README.md`：命令数 13→15（附核对命令与日期）、更新生成时间与对齐范围说明；「不适用」两节依据保持
  - 文件：`docs/project/README.md`
  - 产出：`docs/project/README.md`（原地更新）
  - 验证：数字与 `iagent --help` 一致；未过期章节逐字保留
  - Spec Ref：doctor-health-check / 文档事实与实测一致
  - Scenario Ref：命令数与帮助输出一致
  - Scenario Ref：保留既有结构与人工域

- [x] 4.2 [使用说明] `docs/project/architecture/技术框架.md`：用例规模 74→96、命令 13→15、目录树同步（`src/core` 新增模块、`test` 计数）、顶部对齐日期
  - 文件：`docs/project/architecture/技术框架.md`
  - 产出：`docs/project/architecture/技术框架.md`（原地更新）
  - 验证：数字与实测一致；版本判定记录与技术栈章节不变
  - Spec Ref：doctor-health-check / 文档事实与实测一致
  - Scenario Ref：测试规模与仓库一致
  - Scenario Ref：保留既有结构与人工域

- [x] 4.3 [使用说明] `docs/project/modules/模块与功能点.md`：命令清单补 `doctor` 与 `git`（含子命令）、`spec` 子命令补 `sync` / `retire`；模块表补 `doctor.ts` / `retire.ts` / `specs-apply.ts` / `divergence-check.ts`；分层图命令数 13→15
  - 文件：`docs/project/modules/模块与功能点.md`
  - 产出：`docs/project/modules/模块与功能点.md`（原地更新）
  - 验证：清单与 `iagent --help` / `iagent spec --help` 一致；既有条目保留
  - Spec Ref：doctor-health-check / 文档事实与实测一致
  - Scenario Ref：命令数与帮助输出一致
  - Scenario Ref：保留既有结构与人工域

- [x] 4.4 [使用说明] `docs/project/security/安全规范.md`：配置键名表补齐 `testGate`（若缺）、更新对齐日期；机制章节保持不变
  - 文件：`docs/project/security/安全规范.md`
  - 产出：`docs/project/security/安全规范.md`（原地更新）
  - 验证：键名与 `.iagent/config.yaml` 实际段一致
  - Spec Ref：doctor-health-check / 文档事实与实测一致
  - Scenario Ref：保留既有结构与人工域

## 5. 根文档数字对齐

- [x] 5.1 [使用说明] `README.md`：开发章节的测试规模 1669 用例 / 75 文件 → 实测值
  - 文件：`README.md`
  - 产出：`README.md`（原地更新）
  - 验证：与 vitest 实测一致
  - Spec Ref：doctor-health-check / 文档事实与实测一致
  - Scenario Ref：测试规模与仓库一致

- [x] 5.2 [使用说明] `AGENTS.md`：命令数 13→15、测试文件 74→96；「常用命令」段若无 `doctor` / `git` 则补
  - 文件：`AGENTS.md`
  - 产出：`AGENTS.md`（原地更新）
  - 验证：与实测一致
  - Spec Ref：doctor-health-check / 文档事实与实测一致
  - Scenario Ref：命令数与帮助输出一致
  - Scenario Ref：测试规模与仓库一致

## 6. 验证与留痕

- [x] 6.1 [测试][单元][P2] 评估：`docs/project/**`、`README.md`、`AGENTS.md` 为纯文档变更，无可验证运行时行为（依据：不参与运行时）；一致性由人工逐项核对与本轮实测基线承担 [N8]
  - 文件：—（判定留痕）
  - 验证：无
  - Spec Ref：doctor-health-check / 文档事实与实测一致
  - Scenario Ref：命令数与帮助输出一致
  - Scenario Ref：测试规模与仓库一致
  - Scenario Ref：保留既有结构与人工域

- [x] 6.2 [代码] 全量回归：`pnpm build && pnpm lint && pnpm test` 全绿；本仓 `iagent doctor` 输出与 `iagent init` 孤儿列表一致 [N9]
  - 文件：`src/core/doctor.ts`、`test/doctor.test.ts`
  - 验证：三项命令通过；doctor 与 init 数量一致
  - Spec Ref：doctor-health-check / 孤儿判定以生效 workflow 集为唯一判据
  - Scenario Ref：与 init 及 update 口径一致

### Caller Updates

| 影响模块 | 承接任务 |
| :--- | :--- |
| `src/core/doctor.ts` | 2.1、2.2、2.3 |
| `test/doctor.test.ts` | 3.1、3.2 |
| `docs/project/README.md` | 4.1 |
| `docs/project/architecture/技术框架.md` | 4.2 |
| `docs/project/modules/模块与功能点.md` | 4.3 |
| `docs/project/security/安全规范.md` | 4.4 |
| `README.md` | 5.1 |
| `AGENTS.md` | 5.2 |
