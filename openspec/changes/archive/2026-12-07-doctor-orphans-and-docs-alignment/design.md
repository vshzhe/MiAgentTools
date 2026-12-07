## Context

`iagent doctor` 是只读体检内核（`src/core/doctor.ts`），六个检查面：config / changes / skills / orphans / git / deps。orphans 面调用 `scanReconcileOrphans(projectRoot, effectiveWorkflows)`（`src/core/reconcile.ts:79`），该函数用第二参构造 `Set` 后逐产物比对 `workflowId`。

`doctor.ts:204` 传入了 `resolveActiveTools(...).map(t => t.value)`，即 `['claude','pi','opencode']`。三个工具 id 不是任何 workflow id，导致每个已装产物都 `!set.has(wfId)` —— 全部被判孤儿。

正确的调用已存在于 `init.ts:416` 与 `update.ts`：`scanReconcileOrphans(projectRoot, resolved.workflows)`，其中 `resolved = resolveWorkflows(projectConfig?.workflows)`（`src/core/profiles.ts:91`，返回 `{ workflows, injected }`，已做依赖注入的不动点迭代）。

`DoctorOptions` 已支持 `detectGit` / `checkCli` 注入，但 orphans 面不可注入 —— 测试需通过真实临时目录 + 真实 config 驱动。

文档侧：`docs/project/` 四份文档（README / architecture / modules / security）生成于 2026-11-09~13，此后约 20 个提交未对齐；`AGENTS.md` 与 `README.md` 的同类数字同样过期。

### 架构影响

| 受影响模块 | 模块职责 | 本变更的影响 | 断裂风险 |
| :--- | :--- | :--- | :--- |
| `src/core/doctor.ts` | 只读体检内核 | orphans 分支改判据（+1 import） | 若误用空集回退，会把全部产物判孤儿（由 D2 与用例覆盖） |
| `src/core/reconcile.ts` | 孤儿扫描 | 无改动（仅调用方修正） | 无 |
| `src/core/profiles.ts` | 生效集解析 | 被 doctor 复用 | 无 |
| `test/doctor.test.ts` | 体检测试 | 新增 orphans 判据用例 | 无 |
| `docs/project/**`、`AGENTS.md`、`README.md` | 项目知识文档 | 增量对齐过期事实 | 过度改写会丢失既有证据锚点（由 D3 约束） |

## Goals / Non-Goals

**Goals**:
- doctor 孤儿判定与 init/update 同源，输出条数回到真实值
- 补回归用例锁定判据（正向 / 反向 / 默认集回退三条）
- 文档中可机械核对的数字与清单与实测一致
- 保留既有文档结构与证据锚点

**Non-Goals**:
- 不改 `scanReconcileOrphans` 的函数签名或扫描逻辑
- 不改 init / update 的孤儿提示行为
- 不对文档做全量重扫重写（见 design D3）
- 不新增 doctor 检查面

## Decisions

### D1: doctor 孤儿判据改用生效 workflow 集
- **选择**: `resolveWorkflows(config?.workflows).workflows` 传给 `scanReconcileOrphans`
- **理由**: 与 init / update 同口径；改动单行、不改函数签名；`resolveWorkflows` 已含依赖注入补全
- **备选**: 在 `scanReconcileOrphans` 内部读 config（否决：把 I/O 塞进纯扫描函数，破坏可测试性）；删除孤儿检查（否决：丢失真实诊断能力）

### D2: config 缺失回退默认集
- **选择**: `config?.workflows` 为 `undefined` 时，`resolveWorkflows(undefined)` 返回默认集
- **理由**: 默认集产物是「正常安装」的结果，不应判孤儿；空集会全量误报
- **备选**: 回退空集（否决：与本变更要修的缺陷同类）

### D3: 文档增量对齐
- **选择**: 只改已实证过期项；保留章节结构、证据锚点风格、人工域说明
- **理由**: 全量重写会覆盖刚在 `align-config-rules` 中定向补写的 `rules` 条目形态说明
- **备选**: 全量重扫（否决：冲突风险 + 成本高）；不改（否决：文档继续漂移）

### D4: 文档数字以实测为准
- **选择**: 命令数取 `iagent --help` 顶层命令数（15，不含 `help`）；测试规模取 `ls test/*.test.ts`（96）与 vitest 输出的用例数（2028）；子命令取各自 `--help`
- **理由**: 机械可核对，避免再次漂移
- **备选**: 沿用旧值（否决：正是本次要修的问题）

## Risks / Trade-offs

| 风险 | 缓解 |
| :--- | :--- |
| 文档对齐时误删既有证据锚点 | 只做定点 Edit，不整篇 Write；改后 `git diff` 逐条复核 |
| doctor 用例依赖真实文件系统 | 沿用既有 `mkdtempSync` + 临时目录模式；不引入新依赖 |
| 命令数与「命令实现文件数」不同（15 vs 16，`onboarding.ts` 非命令） | 文档统一写「顶层命令 15 个（命令实现文件 16 个，`onboarding.ts` 为引导文本非命令）」 |
| 后续新增命令文档再次漂移 | 文档在命令清单处标注核对命令与日期 |
