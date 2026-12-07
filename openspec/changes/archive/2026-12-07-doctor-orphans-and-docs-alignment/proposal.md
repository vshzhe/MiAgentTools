## Why

`iagent doctor` 的孤儿检查给出了**方向性错误**的诊断：本仓 172 个已安装产物被判为「不在生效 workflow 集」，而 `iagent init` / `iagent update` 对同一仓库只报 12 个真实遗留。

根因在 `src/core/doctor.ts:204`：

```ts
const effective = resolveActiveTools(undefined, config?.tools, AI_TOOLS).map((tool) => tool.value);
const orphans = scanReconcileOrphans(projectRoot, effective);   // 期望 workflow id
```

`scanReconcileOrphans`（`src/core/reconcile.ts:79-82`）的第二参语义是 **workflow id 集合**，而这里传入的是 **工具 id**（`claude` / `pi` / `opencode`）。三个工具 id 不匹配任何 workflow id，因此所有已装技能、指令与宿主 agent 定义都被判为孤儿。`init` / `update` 用的是 `resolved.workflows`（23 项，含依赖注入），因此口径正确。

同时，`docs/project/` 五类知识文档自 2026-11-13 起未再对齐，累计约 20 个提交的漂移，已实证的过期事实包括：「13 个命令」（实际顶层 15 个）、「74 个测试文件」（实际 96 个）、`spec` 子命令清单缺项（实际 12 个）、`git` 子命令与 `doctor` 命令整段缺失、`src/core/doctor.ts` / `retire.ts` / `specs-apply.ts` / `divergence-check.ts` 未被任何文档收录；`AGENTS.md` 与 `README.md` 的同类数字同样过期。

这两项都会让使用者在「重新初始化后」看到不可信的自检结果与不可信的仓库文档。

## What Changes

- **修复 doctor 孤儿判据**（D1/D2）：`doctor.ts` 改为 `resolveWorkflows(config?.workflows).workflows` 后传给 `scanReconcileOrphans`；config 缺失时回退默认集而非空集。
- **补回归用例**（D1）：`test/doctor.test.ts` 新增 orphans 判据用例 —— 已装且属于生效集的产物不判孤儿；非生效集产物判孤儿；config 缺失回退默认集。
- **`docs/project/` 增量对齐**（D3/D4）：按本轮实测更新过期数字、补齐 `doctor` / `git` 子命令 / `spec` 子命令清单与新增模块条目；保留既有章节结构与证据锚点风格；无法实证的项标「未确认」。
- **`AGENTS.md` / `README.md` 同类数字对齐**（D3/D4）：命令数、测试文件与用例数。

**非 BREAKING**：`scanReconcileOrphans` 签名不变；doctor 的 `orphan-artifacts` 诊断码与字段不变，仅判据修正、条数下降（172 → 12）。

## Capabilities

### New Capabilities

- `doctor-health-check`: `iagent doctor` 只读体检的孤儿判定口径 —— 以生效 workflow 集（含依赖注入）为唯一判据，与 init / update 同源。

### Modified Capabilities

无（其余为文档事实对齐，不改变既有能力的行为契约）。

## Impact

### Impact Analysis

| 符号 | 位置 | 直接上游影响 | 波及的测试面 | 改动要求 |
| :--- | :--- | :--- | :--- | :--- |
| `runDoctor` | `src/core/doctor.ts:87` | `src/commands/doctor.ts`、`src/cli/index.ts` | `test/doctor.test.ts` | orphans 分支改判据 |
| `scanReconcileOrphans` | `src/core/reconcile.ts:79` | `doctor.ts:205`、`init.ts:416`、`update.ts` | `test/reconcile.test.ts`、`test/doctor.test.ts` | 仅修正调用方；函数本身不变 |
| `resolveWorkflows` | `src/core/profiles.ts:91` | 新增 imports 到 `doctor.ts` | `test/profiles`（间接） | 复用既有导出 |
| `docs/project/README.md` | 文档 | 无 | 无 | 命令数 13→15、日期与对齐范围 |
| `docs/project/architecture/技术框架.md` | 文档 | 无 | 无 | 测试文件 74→96、命令 13→15、目录树 |
| `docs/project/modules/模块与功能点.md` | 文档 | 无 | 无 | 命令清单补 `doctor`/`git`；spec 子命令补 `sync`/`retire`；模块表补新增模块 |
| `docs/project/security/安全规范.md` | 文档 | 无 | 无 | 配置键名表补 `testGate`（若缺）、对齐日期 |
| `AGENTS.md` | 文档 | 无 | `test/agents-doc`（无） | 命令数 13→15、测试文件 74→96 |
| `README.md` | 文档 | 无 | 无 | 用例数 1669/75 → 2028/96 |

### 直接影响的文件

- `src/core/doctor.ts`: orphans 判据修正 + import
- `test/doctor.test.ts`: 新增 orphans 判据用例
- `docs/project/README.md`、`docs/project/architecture/技术框架.md`、`docs/project/modules/模块与功能点.md`、`docs/project/security/安全规范.md`: 增量对齐
- `AGENTS.md`、`README.md`: 数字对齐

### 向后兼容

无破坏性变更。doctor 输出条数下降属**修复**（原先的 172 条为误报）；诊断码 `orphan-artifacts`、严重级别 `info`、`fix` 提示文本均保持不变。`init` / `update` 行为不变。

### 需求发散承接

| 能力 / 影响类别 | 影响条目 | 承接需求 / 任务 |
| :--- | :--- | :--- |
| 直接影响 | doctor orphans 判据；文档过期事实 | Requirement「孤儿判定以生效 workflow 集为唯一判据」；任务 2.x / 3.x / 4.x |
| 间接影响 | doctor 输出条数 172→12；与 init/update 口径一致 | Requirement「与 init/update 同源」；任务 2.2 / 5.2 |
| 契约影响 | `orphan-artifacts` 语义收窄为「与生效集不符」；无字段变更 | 任务 2.3（注释与文档说明） |
| 同类场景 | init / update 已正确，不改 | 任务 5.2（口径一致性断言） |
| 非功能影响 | 无性能影响；文档变更不影响运行时 | 任务 6.1（判定留痕：无可验证行为） |
