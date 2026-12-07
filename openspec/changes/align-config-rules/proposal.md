## Why

`.iagent/config.yaml` 的 `rules:` 列表声明与 `.iagent/rules/*.md` 的实际文件之间会**静默不一致**：`parseProjectConfig` 用 `isSkillType` 过滤列表项（`src/core/project-config.ts:645`），只认类型 id（`impl` / `test` / `spec`）；用户按文件实际名写成 `coding-rules` / `testing-rules` 时条目被静默丢弃，规则**不生效也无任何提示**。

本仓即为实例：`config.yaml` 写的是 `coding-rules` / `testing-rules` / `spec`，而 `iagent config show` 实测只显示 `rules: spec`（两个 impl/test 域规则文件整体失效）。同时：

- `defaultConfigFileContent()`（`src/core/project-config.ts:335`）默认写 `impl` / `test` / `spec`，与文件实际名不同形；
- `project-init` 只有「context 回写」（Step 9）与「规则蒸馏」（Step 10），**没有**核对/对齐 config `rules:` 段的步骤（`src/core/templates/workflows/project-init.ts:314` / `:322`）；
- `iagent init` / `iagent update` 对已存在的 config.yaml 遵循「逐字保留」，`repairRuleFiles` 只维护 `rules/*.md` 文件，同样不碰 `rules:` 段（`src/core/project-config.ts:859`、`update.ts:169`）；
- 文档示例仍是类型 id 形态（`README.md:362-364`、`docs/getting-started.md:50-52`、`docs/project/security/安全规范.md:71`），且未说明语义名写法同样合法。

结果：初始化得到的规则声明与规则文件可能长期不一致，且无诊断可发现（`doctor` 的 `missing-rule-file` 只覆盖「声明了但文件缺失」，不覆盖「文件存在但声明写法未生效」）。

## What Changes

- **rules 归一化（解析层）**：`parseProjectConfig` 的 `rules:` 解析改为逐条目归一化 —— 先 `isSkillType`，再 `ruleFileTypeFor(<entry>.md)`；归一化失败丢弃并产出 WARN（不再静默）；同类型按首次出现去重（D1）。
- **`writeRulesToConfig` 段替换原语**：复用 `replaceConfigSectionInRaw` / `findListSectionEnd` 写回 `rules:` 段，MUST NOT 重新序列化 YAML（D2）。
- **config rules 对齐**：`ensureProjectConfig` 的 exists 分支（及 `iagent update`）只追加**未被任一形态覆盖**的管理型三类型（`impl` / `test` / `spec`），保留用户条目顺序、注释、未知条目与其它段；全已覆盖时为空操作（幂等）（D2 / D5）。
- **`defaultConfigFileContent()` 注释补充**：`rules:` 保持类型 id canonical，注释说明 `coding-rules` / `testing-rules` 语义名写法等价（D3）。
- **`project-init` 新增 Step 10.5「config rules 对齐」**：在规则蒸馏（Step 10）之后核对并对齐，失败 WARN 非阻断（D6）。
- **文档同步**：`README.md`、`docs/getting-started.md`、`docs/project/security/安全规范.md`、`AGENTS.md` 更新规则条目形态说明；`iagent-rules-config` 契约表述收窄为「除 rules 段外的段逐字保留」（D4）。
- **诊断出口**：`ResolvedProjectConfig` 新增 `ruleWarnings: string[]`（仿 `compileCheckWarnings`），由 `iagent config show` 呈现非法条目告警（探索阶段 `[假设]`，见 design）。

**非 BREAKING**：类型 id 写法行为不变；语义名写法由「静默丢弃」变为「正常生效」；旧类型 id（`tr_impl` / `tr_test`）仍不识别（旧装机改名归 legacy-migration）（D5）。

## Capabilities

### New Capabilities

无（本次不新增能力，仅在既有能力上扩展行为）。

### Modified Capabilities

- `iagent-rules-config`: `rules:` 列表条目形态扩展为「类型 id canonical + 语义名兼容」并归一化去重；新增 config rules 对齐要求（init / update / project-init 非破坏补齐）；新增非法条目 WARN 出口。
- `project-init-rule-distill`: 规则蒸馏之后新增「config rules 对齐」步骤，核对并补齐 `rules:` 段声明。

## Impact

### Impact Analysis

| 符号 | 位置 | 直接上游影响 | 波及的测试面 | 改动要求 |
| :--- | :--- | :--- | :--- | :--- |
| `parseProjectConfig` | `src/core/project-config.ts:625` | `readProjectConfig`、`readSkillsSection` 调用方（`iagent config show`、`doctor`、`generate`、`project-skills`、`init`/`update`） | `test/project-config-context.test.ts:151`（断言旧 id 被过滤）、`test/completion-config.test.ts:141` | rules 段落改为归一化函数；新增 `ruleWarnings` 收集 |
| `readProjectConfig` | `src/core/project-config.ts:772` | `init.ts:235`、`update.ts:173`、`config.ts:60/91`、`generate.ts:114`、`doctor.ts:96`、`project-skills.ts:324` | 上述命令的测试 | 透传 `ruleWarnings`；缺失规则文件判定不变 |
| `defaultConfigFileContent` | `src/core/project-config.ts:335` | `ensureProjectConfig:975`、`replaceConfigSection:1093`、`config.ts:59` | `test/completion-config.test.ts:114-143`、`test/project-config-context.test.ts:212` | 仅注释补充形态说明，rules 值保持类型 id |
| `ensureProjectConfig` | `src/core/project-config.ts:954` | `init.ts:411`、`config.ts:59/175`、多测试 | `test/commands.test.ts:483`、`test/completion-config.test.ts:155-196`、`test/project-config-rules.test.ts:452/495` | exists 分支新增 `alignRulesInConfig`；created 分支不变 |
| 新增 `writeRulesToConfig` / `normalizeRuleEntry` / `alignRulesInConfig` | `src/core/project-config.ts`（新增） | `ensureProjectConfig`、`update.ts` | 新增测试文件 | 段替换 + 归一化 + 幂等对齐 |
| `repairRuleFiles` 调用点 | `src/commands/update.ts:169` | `iagent update` 输出 | `test/commands.test.ts`（update 相关） | 对齐结果并入报告（新增字段或 warnings） |
| project-init 模板 Step 10 | `src/core/templates/workflows/project-init.ts:322` | 技能与指令产物（`skills/`、`.claude/` 等） | `test/skills-parity.test.ts`、`test/skill-size-budget.test.ts`、`test/command-reference-refs.test.ts` | 新增 Step 10.5，需重新 build + generate:skills |
| `runConfigShow` | `src/commands/config.ts:90` | CLI 输出 | `test/commands.test.ts`（config show） | 追加 `ruleWarnings` 行渲染 |
| `ResolvedProjectConfig` | `src/core/project-config.ts:83` | 上述全部消费方类型 | — | 新增 `ruleWarnings: string[]` |

### 直接影响的文件

- `src/core/project-config.ts`: 归一化函数、`writeRulesToConfig`、`alignRulesInConfig`、`parseProjectConfig` 改造、`ResolvedProjectConfig.ruleWarnings`、默认模板注释
- `src/commands/update.ts`: 对齐接入（`repairRuleFiles` 之后、读 config 之前或之后）
- `src/commands/config.ts`: `config show` 呈现 `ruleWarnings`
- `src/core/templates/workflows/project-init.ts`: 新增 Step 10.5
- `README.md`、`docs/getting-started.md`、`docs/project/security/安全规范.md`、`AGENTS.md`: 规则条目形态说明
- `test/project-config-rules-align.test.ts`（新增）、`test/project-config-context.test.ts`、`test/completion-config.test.ts`: 测试调整与新增
- `skills/`（生成快照）：`pnpm build && pnpm generate:skills` 后更新

### 向后兼容

- 类型 id 写法（`impl` / `test` / `spec`）行为与字节输出不变。
- 语义名写法（`coding-rules` / `testing-rules` / 带 `.md`）由「静默丢弃」改为「正常生效」——对存量为**修复**而非破坏。
- 未知条目（如 `custom-rule`）仍不生效，但由静默改为 WARN；文件原文与对齐逻辑均保留该条目。
- 旧类型 id（`tr_impl` / `tr_test`）仍不识别，旧装机改名仍由 `legacy-migration` 负责。
- config.yaml 的「已存在逐字保留」收窄为「除 `rules:` 段外的段逐字保留」，且在 rules 段已覆盖管理型三类型时为空操作（字节不变）。需同步修订 `iagent-rules-config` 能力规格的表述。

### 需求发散承接

| 能力 / 影响类别 | 影响条目 | 承接需求 / 任务 |
| :--- | :--- | :--- |
| 直接影响 | `parseProjectConfig` 归一化 + WARN；`ensureProjectConfig` exists 分支对齐；默认模板注释；project-init Step 10.5 | Requirement「rules 列表归一化」/「config rules 对齐」/「project-init 对齐步骤」；任务 2.x / 3.x / 4.x |
| 间接影响 | `config show` 展示 3 类（本仓现状）；`generate` 骨架规则注入来源扩展；`doctor` 缺文件告警语义不变；`rules --json` 的 `rules` 字段仍为原文 | Requirement「rules 列表归一化」（消费方派生）；任务 2.4 / 3.3 / 5.x |
| 契约影响 | `parseProjectConfig` 语义扩展（向后兼容）；`ensureProjectConfig` 契约表述收窄；`ResolvedProjectConfig` 新增 `ruleWarnings` | Requirement「非法条目诊断出口」；任务 2.3 / 6.x（规格修订） |
| 同类场景 | `workflows:` / `tools:` 列表无别名形态，不扩展；`skills:` 两级列表不变 | 无（任务 7.1 记录判定结论） |
| 非功能影响 | 幂等（重复 init/update 字节稳定）；性能无影响；无安全面 | Requirement「对齐幂等」；任务 5.x（幂等测试） |
