## Why

`project-init` 第 11 步把维度技能写入 `.iagent/skills/` 并登记到 `.iagent/config.yaml` 的 `skills:` 段，但**声明集与磁盘集没有任何确定性对账**——两者可以静默漂移，且当前本机已经漂移：

- `.iagent/config.yaml`（`project-init` 运行结果）声明 8 条：`backend: [backend-design, backend-implement]` + `project: [domain, architecture, data-contracts, integration, testing, build-release]`。
- `.iagent/skills/` 实际只有 6 个文件（6 个维度技能，全部 `validation.status=ok`、评分 100）。
- `backend-design` / `backend-implement` 是维度化改造（ADR-0005）**之前**的侧别技能名，文件从未存在。

根因不是「某次漏生成」，而是三处结构性缺口：

1. **写回语义分裂**：`registerSkillInConfig` 只追加、无对称的移除/对账（`src/core/project-config.ts:1378`）；`writeSkillsToConfig` 整段替换（`src/core/project-config.ts:1353`）。两者并存却无人调用做对账。
2. **对账缺口**：`reconcileCoverage` 只对账**覆盖清单** `skill-coverage.json`，不做对账 config 声明；`reviewCoverage` 把缺失文件归入 `legacy` 而非「疑似漂移」（`src/core/skill-coverage.ts:646-649`），因此 `iagent skills --json` 的 `missing` 恒为空。
3. **模板措辞自相矛盾**：第 11 步 6 同时要求「统一写 `skills:` 段」与「逐行段替换、保留注释与未知段」——前者是整段替换语义，后者是追加语义（`src/core/templates/workflows/project-init.ts:392`）。

反向方向同样不可见：目录中存在但未声明的文件不会出现在任何输出中（`collectAllEntries` 只遍历 config，`src/core/project-skills.ts:665`）。

两条正确但被误用的规则放大了问题：

- 「存量侧别技能 MUST NOT 删除或改写」正确，但它约束的是**文件**，被连带套用到了**配置声明**上，导致 2 条无效声明永续。
- 「legacy 不计入 missing」正确，但它假设 legacy 文件存在；对缺失文件也如此归类，等于把「不一致」显式掩盖。

## What Changes

- **新增确定性对账纯函数** `src/core/project-skills.ts`：
  - `scanSkillFiles(projectRoot)` —— 扫描 `.iagent/skills/` 顶层 `*.md`，返回文件名主干集合。
  - `auditSkillDeclarations(groups, files)` —— 纯函数，输出 `{ missing: [{ role, name }], undeclared: [{ name, path }] }`。
- **`iagent skills` 增量子字段**：`--json` 输出新增 `declarationAudit`（既有 `groups` / `coverage` 语义不变）；文本模式新增「声明对账」段。
- **`iagent skills --prune <names>`**：按名称移除**缺失声明**（解析为 `exists=false`）；名称有效或未声明 → 拒绝并非零退出（防误删有效声明）；写回走逐行段替换。
- **`src/core/project-config.ts` 新增** `removeSkillFromConfig(projectRoot, names)`（对称于 `registerSkillInConfig`，只删条目、不删组、逐字保留其余行）。
- **`src/core/doctor.ts` 增补**：`skill-declaration-drift` 新增 `undeclared` 类 warning（既有 `missing-project-skill` 保留），两类漂移都可见。
- **`project-init` 模板第 11 步**新增 11.9 子步骤：读取 `declarationAudit` → 逐份确认（移除 / 保留，沿用既有「确认重新生成 / 修改 / 跳过」语义）→ 确认后调用 `--prune`；未声明文件仅报告、不登记。同时修正 11.6 的写回措辞为「按对账结论逐项追加 / 逐项移除，均为逐行段替换」。
- **澄清「不删除」的适用边界**：`skill-distill.ts` 的 `SKILL_DISTILL_EXISTING_HANDLING` 补充一句——禁令约束技能文件，不约束 config 声明；声明处置按第 11 步对账执行。
- **本机现状收敛**：经逐份确认后移除 `backend-design` / `backend-implement` 两条残留声明（用户已确认 4-A）。

破坏性变更：**无**。`declarationAudit` 为增量字段；`--prune` 为新增子命令，无既有调用方；`removeSkillFromConfig` 为新导出。

## Capabilities

### New Capabilities

- `project-skill-declaration-audit`: 项目技能声明集与磁盘集的确定性对账——扫描磁盘文件、双向求差、`skills --json` 增量暴露、`--prune` 受守护移除、`doctor` 双层告警。供 `project-init` 第 11 步与日常只读体检共同消费。

### Modified Capabilities

- `project-skill-config`: `skills:` 段新增对称的移除入口（`removeSkillFromConfig` / `--prune`），明确「声明条目可逐份确认移除、技能文件不可删除」的边界。
- `project-skill-distillation`: 第 11 步在「注册」之外新增「对账 + 逐份确认」子步骤；修正写回语义措辞（追加 vs 整段替换）；澄清「不删除存量」只约束文件。
- `doctor-health-check`: skills 区新增 `undeclared` 类漂移 warning（`skill-declaration-drift`）。

## Impact

### Impact Analysis

| 符号 | 位置 | 直接上游影响 | 波及的测试面 | 改动要求 |
| :--- | :--- | :--- | :--- | :--- |
| `collectProjectSkills` | `src/core/project-skills.ts:753` | `commands/skills.ts`、`core/doctor.ts` | `test/project-skills.test.ts`、`test/skills-command.test.ts` | 输出新增 `declarationAudit` 字段（增量，不改既有字段） |
| `scanSkillFiles`（新增） | `src/core/project-skills.ts` | `auditSkillDeclarations` | `test/project-skills.test.ts` | 新增导出：扫 `.iagent/skills/` 顶层 `*.md` |
| `auditSkillDeclarations`（新增） | `src/core/project-skills.ts` | `collectProjectSkills`、doctor | `test/project-skills.test.ts` | 新增纯函数：双向求差 |
| `registerSkillInConfig` | `src/core/project-config.ts:1378` | 模板第 11 步、两个生成侧 | `test/project-config-skills.test.ts` | 保持追加语义不变；与新增 `removeSkillFromConfig` 对称 |
| `removeSkillFromConfig`（新增） | `src/core/project-config.ts` | `commands/skills.ts` `--prune` | `test/project-config-skills.test.ts` | 新增导出：逐行删除条目、保留组与注释 |
| `writeSkillsToConfig` | `src/core/project-config.ts:1353` | `registerSkillInConfig`、生成侧 | `test/project-config-skills.test.ts` | 不改语义；模板措辞改为不暗示「整段替换对账」 |
| `buildSkillsCommand` | `src/commands/skills.ts:27` | `src/cli/index.ts:475` | `test/skills-command.test.ts` | 新增 `--prune <names>` 选项与文本报告段 |
| `runDoctor` | `src/core/doctor.ts:188` | `commands/doctor.ts:11` | `test/doctor.test.ts` | 新增 `skill-declaration-drift`（undeclared）finding |
| `getProjectInitSkillTemplate` | `src/core/templates/workflows/project-init.ts:182` | `skills/` 快照、`test/project-skill-templates.test.ts` | `test/project-skill-templates.test.ts`、`test/skills-parity.test.ts` | 11.6 改措辞 + 新增 11.9 对账子步骤 |
| `SKILL_DISTILL_EXISTING_HANDLING` | `src/core/templates/skill-distill.ts` | 三个模板（project-init / frontend / backend） | `test/skill-distill-selfcheck.test.ts` | 补一句「禁令约束文件，不约束 config 声明」 |

### 直接影响的文件

- `src/core/project-skills.ts`: 新增 `scanSkillFiles` / `auditSkillDeclarations` 并在 `collectProjectSkills` 输出 `declarationAudit`
- `src/core/project-config.ts`: 新增 `removeSkillFromConfig`
- `src/commands/skills.ts`: 新增 `--prune` 与文本对账段
- `src/core/doctor.ts`: 新增 `undeclared` 漂移 warning
- `src/core/templates/workflows/project-init.ts`: 11.6 措辞修正 + 11.9 对账子步骤
- `src/core/templates/skill-distill.ts`: 「不删除」边界澄清
- `test/project-skills.test.ts` / `test/project-config-skills.test.ts` / `test/skills-command.test.ts` / `test/doctor.test.ts` / `test/project-skill-templates.test.ts`: 新增对账、prune 守护、漂移告警、模板正文用例
- `skills/**`: `pnpm build && pnpm generate:skills` 重新生成静态快照

### 向后兼容

无破坏性变更。`declarationAudit` 为增量字段，既有消费方只读 `groups` / `coverage` 不受影响；`--prune` 为新增选项，未传时行为不变；`removeSkillFromConfig` 为新导出。存量声明在用户未确认前一律保留（`doctor` 继续报 warning），不自动删除。
