## Context

`project-init` 第 11 步（`src/core/templates/workflows/project-init.ts:392`）负责把维度技能写入 `.iagent/skills/` 并登记到 `.iagent/config.yaml` 的 `skills:` 段。当前实现只覆盖「生成 → 追加登记」单向路径：

- `registerSkillInConfig`（`src/core/project-config.ts:1378`）幂等追加，**没有对称的移除函数**。
- `writeSkillsToConfig`（`src/core/project-config.ts:1353`）整段替换，但只被 `registerSkillInConfig` 内部调用。
- `collectAllEntries`（`src/core/project-skills.ts:665`）枚举来源**只有** config 声明，目录中多出的文件不可见。
- `reviewCoverage`（`src/core/skill-coverage.ts:658`）把「声明存在但文件缺失」归入 `legacy`，`missing` 恒为空。
- `doctor`（`src/core/doctor.ts:267`）只报 `missing-project-skill` 单向问题。

本机已漂移：config 声明 8 条，磁盘 6 个文件，2 条为维度化之前的侧别名（`backend-design` / `backend-implement`）。

### 架构影响

| 受影响模块 | 模块职责 | 本变更的影响 | 断裂风险 |
| :--- | :--- | :--- | :--- |
| `src/core/project-skills.ts` | 项目技能枚举、完整性校验、覆盖重建 | 新增 `scanSkillFiles` / `auditSkillDeclarations`；`collectProjectSkills` 输出增量 `declarationAudit` | 低：新增字段，既有字段不变；`--json` 消费方需容忍新字段 |
| `src/core/project-config.ts` | `.iagent/` 配置读写（逐行段替换） | 新增 `removeSkillFromConfig`（对称于 `registerSkillInConfig`） | 中：写回必须是逐行段替换；若误用整段替换会吞注释 → 用 `replaceConfigSectionInRaw` 现成实现 |
| `src/commands/skills.ts` | skills 命令入口 | 新增 `--prune <names>` 与文本对账段 | 低：新增选项 |
| `src/core/doctor.ts` | 只读体检 | 新增 `skill-declaration-drift`（undeclared） | 低：只报不修 |
| `src/core/templates/workflows/project-init.ts` | 第 11 步编排协议 | 11.6 措辞修正 + 11.9 对账子步骤 | 中：模板改动触发 `pnpm build && pnpm generate:skills` 与 parity 测试 |
| `src/core/templates/skill-distill.ts` | 共享蒸馏协议常量 | 「不删除」边界澄清一句 | 低：三个模板共享同一常量 |

## Goals / Non-Goals

**Goals**:
- 让「声明集 ↔ 磁盘集」两个方向的漂移都能被**确定性**检出（纯函数 + CLI 字段 + doctor 告警）。
- 提供**受守护**的移除通道：只允许移除解析为 `exists=false` 的声明，其余拒绝。
- 让 `project-init` 第 11 步在注册之后执行对账，并把处置权交给用户（逐份确认）。
- 收敛本机现状：经确认后移除 2 条残留声明。

**Non-Goals**:
- 不自动删除或改写任何 `.iagent/skills/*.md` 文件。
- 不自动登记「目录中存在但未声明」的文件（可能是用户自建或尚未完成）。
- 不改动 `rules:` 段与 `workflows:` 段的同类漂移（记入 Pending，后续单独评估）。
- 不改 `reviewCoverage` 的 `legacy` 语义（既有覆盖复核契约保持不变），漂移由新增 `declarationAudit` 承担。

## Decisions

### D1: 对账实现放在 `project-skills.ts`，而非新建模块
- **选择**：`scanSkillFiles` + `auditSkillDeclarations` 放在 `src/core/project-skills.ts`，与 `collectProjectSkills` 同文件。
- **理由**：对账输入（config 声明、技能文件路径解析）已在该模块内；新模块会重复 `resolveActiveTools` / `readProjectConfig` 依赖。
- **备选**：新建 `skill-declaration-audit.ts` —— 否决，模块数量增加而职责边界未变清晰。

### D2: 对账结果是纯函数，I/O 只在 `scanSkillFiles`
- **选择**：`auditSkillDeclarations(groups, files)` 无 I/O；`scanSkillFiles(projectRoot)` 只做一次目录列举。
- **理由**：纯函数可单测全部分支（声明多 / 文件多 / 双向 / 空集），与 `resolveCoverage` / `evaluateCodegraphLock` 的既有风格一致。
- **备选**：在 `collectProjectSkills` 里直接比对 —— 否决，无法独立测试，且 doctor 需要复用同一结论。

### D3: `--prune` 采用「缺失声明白名单」守护
- **选择**：`iagent skills --prune a,b` 在写盘前逐名校验：解析路径为 `null`（`exists=false`）才允许移除；任一名称有效或未声明 → 整体拒绝、非零退出、不写盘。
- **理由**：这是**破坏性操作**的护栏。整体拒绝（而非部分成功）保证语义可预测，且避免「一半删了一半没删」的模糊状态。
- **备选**：部分成功 + 报告 —— 否决，违反「破坏性改动先暂停并确认」的规则基线。

### D4: 输出字段为 `declarationAudit` 增量字段
- **选择**：`iagent skills --json` 顶层新增 `declarationAudit: { missing: [{role,name}], undeclared: [{name,path}] }`。
- **理由**：既有 `coverage` 承载「维度覆盖」语义（矩阵驱动），与「声明漂移」是两个正交问题；混入会污染覆盖复核口径。
- **备选**：扩展现有 `coverage.missing` —— 否决，会让 `coverage.missing` 同时表示「维度未生成」与「声明无文件」两种含义。

### D5: `doctor` 新增对 `undeclared` 的告警，与既有 `missing-project-skill` 并存
- **选择**：`missing-project-skill` 保留（声明 → 文件方向）；新增 `skill-declaration-drift`（文件 → 声明方向）。两者 severity 均为 warning。
- **理由**：两个方向的处置动作不同（前者可 prune，后者只报告），合并成一条会丢失可操作性。
- **备选**：合并为一条 —— 否决，`fix` 字段无法同时表达两种处置。

### D6: 模板第 11 步新增 11.9「声明对账与逐份确认」，放在注册（11.6）与覆盖清单（11.7）之间
- **选择**：顺序为 11.6 注册 → **11.9 对账** → 11.7 覆盖清单 → 11.8 报告。编号使用 11.9 以保持既有编号不动（既有 11.6/11.7/11.8 语义不变）。
- **理由**：对账必须在注册之后（注册会改变声明集），覆盖清单落盘之前（清单要反映最终一致的声明集）。
- **备选**：改编号为 11.7…… —— 否决，既有正文与测试大量引用 11.6/11.7，重编号会制造无谓 diff。

### D7: 本机收敛通过 CLI 执行，不手改 config
- **选择**：执行 `iagent skills --prune backend-design,backend-implement`，由程序做守护校验与逐行写回。
- **理由**：与用户手动编辑相比，程序路径有守护校验、幂等、可测试。
- **备选**：直接编辑 `.iagent/config.yaml` —— 否决，绕过守护且不可测。

### D8: ADR-0006 记录「不删除」的边界澄清
- **选择**：新增 `openspec/docs/adr/0006-skill-file-declaration-boundary.md`。
- **理由**：该边界（同一句「不删除」对文件与声明适用不同）脱离上下文会令人意外，且是真实权衡（自动收敛 vs 破坏性风险），需要长期稳定。
- **备选**：只写在规格正文 —— 否决，会被后续变更的措辞演进覆盖。

## Risks / Trade-offs

| 风险 | 缓解 |
| :--- | :--- |
| `--prune` 误删有效声明 | D3 白名单守护 + 整体拒绝 + 单测覆盖「有效名 / 未声明名 / 混合」三态 |
| `removeSkillFromConfig` 写回吞注释 | 复用 `replaceConfigSectionInRaw`（既有逐行段替换实现），单测断言注释与其它组逐字保留 |
| 模板新增子步骤导致 `skills/` 快照漂移 | 改动后执行 `pnpm build && pnpm generate:skills`，由 `test/skills-parity.test.ts` 守护 |
| `declarationAudit` 让 `--json` 消费方解析失败 | 增量字段，仅追加顶层键；既有字段与类型不变 |
| 用户选择「保留」残留声明后 doctor 持续告警 | 预期行为：告警即信号。模板要求保留时记 WARN 并写明保留理由 |
| `undeclared` 告警误报用户自建文件 | 只报告不处置；模板明确「仅报告、不登记」 |
