# project-init rules 初始化一致性 — 探索

## Background

用户诉求（原文）：

> 优化project-init功能，初始化config.yaml中rules规则，当前默认impl\test，实际已经使用coding-rules\testing-rules，文档初始化时没有自动更新

初步理解：`project-init`（及 `iagent init`）生成的 `.iagent/config.yaml` 的 `rules:` 默认写类型 id（`impl` / `test` / `spec`），而 `rules/` 下实际文件名是语义名（`coding-rules.md` / `testing-rules.md` / `spec.md`）；本仓 `.iagent/config.yaml` 已手工写成 `coding-rules` / `testing-rules` / `spec`（文件名形态），但解析器按类型 id 过滤，`coding-rules` 与 `testing-rules` 被静默丢弃（实测 `config show` 只显示 `rules: spec`）。同时 README / getting-started / docs/project 文档仍保留 `- impl` / `- test` 示例，project-init 在「文档初始化」时不会自动对齐。

## 项目规则基线

| 源 | 相关性 | 存在 | 读取 | 关键约束摘要 / 不需要读的理由 |
| :--- | :--- | :--- | :--- | :--- |
| `.iagent/config.yaml` | always | 是 | 已读 | 本仓 rules 列表为 `coding-rules` / `testing-rules` / `spec`（文件名形态，与文档声明的类型 id 形态不一致）；tools 含 claude/pi/opencode |
| `AGENTS.md` | always | 是 | 已读（随会话注入） | 改模板后须 `pnpm build && pnpm generate:skills`；YAML 回写禁止重新序列化；单一真源优先；测试经沙箱 home |
| `.iagent/rules/spec.md` | phase | 是 | 已读 | 变更真源为 Markdown；定稿前过就绪门；终检顺序 partial → ready → strict → handoff 包 |
| `.iagent/rules/coding-rules.md` | on-demand | 是 | 已读 | 配置回写逐行段替换、禁止重新序列化 YAML；新增 CLI 命令须同步 completion 表；技能模板/单一真源规则 |
| `.iagent/rules/testing-rules.md` | on-demand | 是 | 已读 | Vitest 3.2.6、`test/**/*.test.ts`、主目录沙箱、CLI 端到端跑 `dist/` |
| `CLAUDE.md`（项目根） | always | 否 | 未读 | 不存在（全局 CLAUDE.md 另行生效，不属于项目规则源） |

> `iagent rules --json --type spec` 实测：always = config.yaml + AGENTS.md；phase = spec.md；onDemand = coding-rules.md + testing-rules.md；`fallback=false`。

## 项目技能基线

| 源 | 存在 | 读取 | 完整性 | 关键约束摘要 |
| :--- | :--- | :--- | :--- | :--- |
| `.iagent/skills/backend-design.md` | 是 | 已读 | ok | 三层架构（模板层→生成层→命令层）；单一真源优先、派生而非复制；配置写入非破坏；失败非阻断；新增公共能力面同步版本判定信号 |

> `iagent skills --json --phase design` 仅返回 `backend-design`（`backend-implement` 为 implement-only，设计阶段不加载）。技能与代码冲突时以代码事实为准。

## 提示词基线 (Prompt Baseline)

**原始提示词**: 优化project-init功能，初始化config.yaml中rules规则，当前默认impl\test，实际已经使用coding-rules\testing-rules，文档初始化时没有自动更新

**确认后的提示词基线**: [待确认 — 见本回合提示词校验门，尚未确认]

> 下游（提案 / 设计 / 规格 / 任务）以提示词基线为唯一语义来源；基线若变更 MUST 回到 1.1.2 重新确认。

## 功能流程图

```mermaid
flowchart TD
    N1[N1 config.yaml 存在?] -->|不存在| N2[N2 created: 写默认模板 类型 id + 三份语义名规则文件]
    N1 -->|存在| N3[N3 旧装机迁移 / 规则文件修复]
    N2 --> N4
    N3 --> N4[N4 解析 rules 列表 readListSection]
    N4 --> N5[N5 逐条目归一化: isSkillType 或 ruleFileTypeFor]
    N5 -->|可归一化| N6[N6 归一化为 SkillType, 首次出现去重]
    N5 -->|不可归一化| N7[N7 丢弃并 WARN, 保留原文条目]
    N6 --> N8[N8 按 RULE_FILE_NAMES 展开规则文件]
    N8 -->|文件缺失| N9[N9 记 missingRuleFiles, doctor WARN]
    N8 -->|文件存在| N10[N10 注入规则行, 三层归类]
    N7 --> N8
    N6 --> N11[N11 config rules 对齐判定]
    N11 -->|管理型三类型均被覆盖| N13[N13 空操作, 字节不变]
    N11 -->|存在缺失管理型类型| N12[N12 writeRulesToConfig 段替换追加]
    N12 --> N13
    N13 --> N14[N14 project-init Step 10.5 核对并对齐]
    N14 -->|写失败| N15[N15 WARN 非阻断]
    N14 -->|成功/无需| N16[N16 初始化继续]
```

| 节点 | 操作 | 触发条件 | 证据位置 | 异常路径 |
| :--- | :--- | :--- | :--- | :--- |
| N1 | 判定 config.yaml 是否存在并选择 created / exists 分支 | 每次 init / config 命令 | `ensureProjectConfig` (`src/core/project-config.ts:954`) | — |
| N2 | created 分支写默认模板（类型 id 形态）并生成三份语义名规则文件 | config.yaml 不存在 | `defaultConfigFileContent` (`src/core/project-config.ts:335`)、`ensureProjectConfig:975` | 写入失败 → 抛错（既有行为） |
| N3 | 旧装机迁移与规则文件修复（旧名删除 / 缺失重建 / 常量对齐） | config.yaml 已存在 | `repairRuleFiles` (`src/core/project-config.ts:859`)、`update.ts:169` | 失败 → WARN → N4 |
| N4 | 逐行读取 `rules:` 列表原文 | 解析配置 | `parseProjectConfig` (`src/core/project-config.ts:645`)、`readListSection:725` | 段缺失 → 空列表 → N11 |
| N5 | 逐条归一化：`isSkillType` → `ruleFileTypeFor(<entry>.md)` | N4 返回非空 | 新增 `normalizeRuleEntry`（`src/core/project-config.ts`） | — |
| N6 | 归一化为 `SkillType`，同类型按首次出现去重 | 条目可归一化 | 同上（D1） | — |
| N7 | 不可归一化 → 丢弃并 WARN，原文条目保留在文件 | 条目非法（如 `custom-rule` / `tr_impl`） | `parseProjectConfig` 现状（静默过滤，改为 WARN） | → N8（继续其余条目） |
| N8 | 按 `RULE_FILE_NAMES` 映射定位规则文件并读取规则行 | 类型集合确定 | `readProjectConfig` (`src/core/project-config.ts:772`) | 读取失败 → 记缺失 |
| N9 | 规则文件缺失 → `missingRuleFiles` + doctor WARN | N8 定位不到文件 | `readProjectConfig:799`、`doctor.ts:107` | — |
| N10 | 规则行注入并供三层归类 | 文件存在且有内容 | `readRuleFile:751`、`rule-selection.ts:56` | — |
| N11 | 对齐判定：管理型三类型（impl/test/spec）是否均被任一形态覆盖 | exists 分支 / update / project-init | 新增（`ensureProjectConfig` 内） | — |
| N12 | `writeRulesToConfig` 只追加缺失类型，保留顺序、注释、未知条目与其它段 | N11 判定有缺失 | 新增（`src/core/project-config.ts`，复用 `replaceConfigSectionInRaw:1037`） | 写失败 → WARN |
| N13 | 空操作（已覆盖 / 已对齐），文件字节不变 | N11 判定全覆盖 | 幂等要求（B8） | — |
| N14 | project-init Step 10.5 核对 rules 并对齐（CLI 语义） | 规则蒸馏（Step 10）完成后 | `src/core/templates/workflows/project-init.ts:322` 之后新增 | 不可用 → WARN 跳过 |
| N15 | 对齐失败记 WARN 非阻断 | N12/N14 写入异常 | 非阻断约定 | — |
| N16 | 初始化流程继续（不因对齐失败中断） | 对齐完成或跳过 | `src/core/templates/workflows/project-init.ts:339` | — |

> `[新建]` 标记：N5/N6（归一化函数）、N11/N12（对齐判定与 `writeRulesToConfig`）、N14（project-init 新步骤）。其余节点均有既有代码证据。
>
> 本流程图 = **流程基准**（待流程最终确认门确认后生效）。

## 需求发散

| 维度 | 内容 | 证据 / 标注 |
| :--- | :--- | :--- |
| 直接影响 | `parseProjectConfig` 的 rules 解析（归一化 + WARN）；`ensureProjectConfig` exists 分支新增对齐；`defaultConfigFileContent` 注释补充；project-init 新增 Step 10.5 | `src/core/project-config.ts:645`、`:954`、`:335`；`src/core/templates/workflows/project-init.ts:322` |
| 间接影响 | `runConfigShow` 展示的类型数由 1 变为 3（本仓）；`iagent generate` 骨架注入的规则来源扩展；`doctor` 不再误判本仓规则缺失；`iagent rules --json` 的 `rules` 字段不变（原文） | `src/commands/config.ts:90`、`src/commands/generate.ts:61`、`src/core/doctor.ts:107`、`src/commands/rules.ts:135` |
| 契约影响 | ① `parseProjectConfig` 的 rules 语义扩展（向后兼容：类型 id 行为不变，语义名由丢弃改为生效）；② `ensureProjectConfig` 契约表述收窄为「除 rules 段外逐字保留」（`iagent-rules-config` 规格需修订）；③ 未知条目的 `warnings` 出口属新增（`ResolvedProjectConfig` 无 warnings 字段，需决定出口） | `openspec/specs/iagent-rules-config/spec.md`（需修订）、`src/core/project-config.ts:83`（`ResolvedProjectConfig`） |
| 同类场景 | `workflows:` / `tools:` 列表同为「列表项 vs 派生值」模式，当前无别名形态，无需扩展；`skills:` 两级列表不受影响 | `writeWorkflowsToConfig:1143`、`writeToolsToConfig:1258`、`writeSkillsToConfig:1186` |
| 非功能影响 | 幂等（重复 init/update 字节稳定，B8）；性能无影响（逐行解析，规则文件数 ≤ 9 类型）；无安全面（本地配置文本） | B8；`readListSection:725` |

> 五维均有内容，无 `无` 字面量；流程门确认后作为 propose 的五维基线。

## Analysis

### Deep Analysis Trigger
- Triggered: Yes
- Reason: 输入含「优化」，属修改既有代码/行为
- Scope: `src/core/project-config.ts`（解析/回写/默认内容）、`src/commands/init.ts`、`src/commands/update.ts`、`src/commands/config.ts`、`src/commands/rules.ts`、`src/core/rule-selection.ts`、`src/core/templates/workflows/project-init.ts`、README / docs

## Codebase Findings

### Discovered Files
- `src/core/project-config.ts`: 默认 config 模板（rules 默认 impl/test/spec）、`RULE_FILE_NAMES` 类型→语义名映射、`parseProjectConfig`（按 `isSkillType` 过滤列表项）、`readProjectConfig`（按映射展开规则文件）、`ensureProjectConfig`（created 分支写默认模板；exists 分支转 repairRuleFiles）、段替换回写原语（context / workflows / tools / skills）
- `src/commands/init.ts`: 调用 `ensureProjectConfig` + `writeToolsToConfig`；config.yaml 已存在时逐字保留，不触碰 rules 段
- `src/commands/update.ts`: `repairRuleFiles` 只处理 `rules/*.md` 文件，不改 config.yaml 的 rules 列表
- `src/commands/config.ts`: `runConfigShow` 展示解析后的 rules 类型；`runConfigSet` 只写 workflows
- `src/commands/rules.ts`: `readDeclaredRules` 逐行读 rules 列表原文（不做类型过滤），`collectRuleSources` 输出 sources + classification
- `src/core/rule-selection.ts`: 三层归类依赖 `ruleFileNameFor(type)` 匹配文件名
- `src/core/templates/workflows/project-init.ts`: Step 9 回写 context、Step 10 蒸馏 coding-rules.md / testing-rules.md 人工域，无「对齐 config rules 列表」步骤
- `README.md`、`docs/getting-started.md`、`docs/project/security/安全规范.md`、`AGENTS.md`: 文档示例仍以 `- impl` / `- test` 类型 id 呈现

### Identified Symbols
- `defaultConfigFileContent` (`src/core/project-config.ts:335`): 默认模板 rules 为 `impl` / `test` / `spec`
- `RULE_FILE_NAMES` (`src/core/project-config.ts:395`): impl→coding-rules.md、test→testing-rules.md、spec→spec.md
- `ruleFileNameFor` / `ruleFileTypeFor` (`src/core/project-config.ts:425` / `:435`): 命名派生与反查单一源（旧名 impl.md/test.md 反查返回 null）
- `parseProjectConfig` (`src/core/project-config.ts:625`): `readListSection(raw, /^rules:/).filter(isSkillType)` —— 非类型 id 的条目被静默丢弃
- `readProjectConfig` (`src/core/project-config.ts:772`): 逐类型按映射展开规则文件；缺失记 `missingRuleFiles`
- `writeWorkflowsToConfig` / `writeContextToConfig` / `writeToolsToConfig` (`src/core/project-config.ts:1143` / `:1235` / `:1258`): 逐行段替换回写；**无** `writeRulesToConfig`
- `ensureProjectConfig` (`src/core/project-config.ts:954`): created 分支写默认模板；exists 分支不重生成 config
- `runConfigShow` (`src/commands/config.ts:90`): 展示 `Object.keys(projectConfig.rules)`
- `readDeclaredRules` (`src/commands/rules.ts:135`): 原始列表读取，不校验类型
- project-init Step 9 / Step 10 (`src/core/templates/workflows/project-init.ts:314` / `:322`): context 回写与规则蒸馏，无 config rules 对齐

### Pattern Matches
- 段替换回写模式：`replaceConfigSectionInRaw` + `findListSectionEnd`（config.yaml 其它段已具备，可复用于 rules 段）
- 旧名/语义名双形态：`RULE_FILE_NAMES` / `ruleFileTypeFor` 已是单一真源
- 非阻断修复模式：`repairRuleFiles` 失败只 WARN 不中断

### Capability Exploration Memory (injected)

- `openspec/specs/iagent-rules-config/explorations.md`（integrate-init-rules，2026-10-25）：
  - 语义名文件与类型→语义名映射为唯一真源；`impl.md`/`test.md` 旧名整体删除、不做兼容读取（D-Q3 + D-Q9）
  - `openSpec/rules` 蒸馏进模板常量而非运行时读（D-Q1）
  - 对齐算法与 created 分支不覆盖（D-5 / D-Q5）
  - **未覆盖**：config.yaml `rules` 列表在「文件名形态」与「类型 id 形态」之间的歧义与纠偏
- `openspec/specs/project-init-rule-distill/explorations.md`（integrate-init-rules）：
  - 蒸馏时点为文档完成后；落点人工域；零猜测；跨宿主统一（D-Q2 / D-Q5 / D-Q7 / D-Q8）
  - **未覆盖**：project-init 是否应对齐 config.yaml 的 rules 声明

### CodeGraph 扫描记录
- 2026-12-07：主通道 `codegraph_explore` 一次广查询完成（31 符号 / 5 文件），命中 project-init 模板、project-config、rules 命令与相关测试
- `codegraph_impact` 未在宿主暴露：影响面以 Grep 引用计数估算（`readProjectConfig` 6 处消费、`parseProjectConfig` 测试 4 文件），标注为估算

## 决策树（1.3.1）

```text
D0 rules 列表的规范形态（父决策）
├── D1 解析层是否兼容文件名形态
│   └── D1.1 非类型 id 条目如何处置（静默丢弃 / WARN / 归一化）
├── D2 project-init 是否新增 config rules 对齐步骤
│   └── D2.1 对齐策略（只补缺失 / 全量重写 / 仅告警）
├── D3 默认模板 defaultConfigFileContent 的 rules 写法
├── D4 「文档」同步范围（README / docs / docs/project）
└── D5 兼容与迁移：已有 impl/test 形态是否保持生效（强制：是）
```

## Questions

<!-- 1.3 grill：批量 1（L1-L3）已确认；批量 2（L4-L5）与流程门合并呈现 -->

### 批量 1（L1-L3，已确认）

- **L1 意图**：消除 `.iagent/config.yaml` 的 `rules:` 声明与 `rules/*.md` 实际文件之间的**静默不一致**（本仓 `coding-rules` / `testing-rules` 被解析器静默丢弃，仅 `spec` 生效），并让 project-init 在初始化时自动对齐、文档示例同步更新。
- **L2 方案**：canonical 仍为**类型 id**（`impl` / `test` / `spec`），解析层兼容**语义文件名**形态并经 `ruleFileTypeFor` 归一化为类型 id；新增 `writeRulesToConfig` 段替换原语（复用 `replaceConfigSectionInRaw`，不重新序列化 YAML）；project-init 新增「config rules 对齐」步骤；README / docs 示例改为与默认模板一致。
- **L3 异常**：规则文件缺失 / 解析失败 / 写回失败 / config 只读 → 一律 WARN 非阻断；MUST NOT 删除用户已声明但文件缺失的条目（缺文件走 `missingRuleFiles` 告警）；MUST NOT 破坏未知条目。
- **L4 一致性**：已扫描（D1-D5 两两无技术选型冲突、无依赖环、无约束互斥）→ 自动直通。
- **L5 边界**：见「边界场景」段（与流程门合并呈现）。

## 术语表 (NEW)

| 术语 | 定义 | 避免使用 |
|------|------|---------|
| 规则条目形态（rule entry form） | `rules:` 列表项可写作两种形态：**类型 id**（`impl` / `test` / `spec`，canonical）与**语义名 stem**（`coding-rules` / `testing-rules`，兼容形态；带 `.md` 亦可）。两形态归一化后指向同一类型 → 同一规则文件 | 裸文件名、别名类型 |
| rules 归一化（rules normalization） | 解析 `rules:` 列表时把每个条目解析为 `SkillType`：先按 `isSkillType`，再按 `ruleFileTypeFor(<entry>.md)`；解析失败丢弃并 WARN。同类型多次出现按**首次出现**去重 | 类型过滤、别名映射 |
| config rules 对齐（rules alignment） | init/update 与 project-init 对已存在 config.yaml 的 `rules:` 段执行的非破坏补齐：只追加**未被任一形态覆盖**的管理型三类型（impl/test/spec），保留用户条目顺序、注释、未知条目与其它段 | 规则重写、全量重置 |

## 架构决策 (NEW)

无 ADR

## 边界场景 (NEW)

- [ ] B1：config 同时含 `impl` 与 `coding-rules` → 归一化去重后只注入一次 `coding-rules.md`，对齐不重复追加
- [ ] B2：config 只含语义名形态（本仓现状）→ 三个类型全部生效；对齐判定为「已覆盖」，不改写段
- [ ] B3：config 含未知条目（如 `custom-rule`）→ 保留原文、解析丢弃并 WARN，对齐 MUST NOT 删除
- [ ] B4：config 含 `tr_impl`（旧类型 id）→ 仍被视为非法条目（`isSkillType` 与 `ruleFileTypeFor` 均不认），解析丢弃；旧装机改名由 legacy-migration 负责
- [ ] B5：`rules:` 段缺失 → created 分支写规范默认；exists 分支按「appendWhenMissing=true」追加段（沿用 `replaceConfigSectionInRaw` 既有语义）
- [ ] B6：规则文件缺失（声明了但文件不存在）→ 保留声明、计入 `missingRuleFiles`，doctor WARN，对齐 MUST NOT 删除该条目
- [ ] B7：config 只读 / 写入 IO 失败 → WARN 非阻断，init/update 与 project-init 均继续
- [ ] B8：重复执行 init/update → `rules:` 段字节稳定（幂等，不累积空行、不重复追加）

## Decision Process (NEW)

### Decision: rules 列表规范形态

**Options Considered**:
- Option A: 类型 id 为 canonical，解析兼容语义名（归一化 + WARN）
- Option B: 语义名（文件名）为 canonical，解析兼容类型 id
- Option C: 双形态并列合法，不归一化

**Pros/Cons**:
- A: 与既有 specs（`agent-tool-identity` / `iagent-rules-config`）的「列表项是类型 id」契约一致；默认模板与 `generate --type` 同语义；需新增归一化函数 vs 与 README 现状（类型 id）一致，用户认知成本低
- B: 与文件实际名直观对应 vs 需改多处规格与默认模板，且 `generate --type` 仍用类型 id，形成第二套心智模型
- C: 实现最小 vs 规范长期双轨，再次漂移风险高

**Chosen**: Option A
**Rationale**: 用户确认；类型 id 是既有契约与现有 specs 的既有表述，扩展解析层即向后兼容，改动面最小且不引入双轨规范。

### Decision: 已有 config 的对齐动作

**Options Considered**:
- Option A: 新增 `writeRulesToConfig`，init/update + project-init 三处对齐
- Option B: 仅 project-init 技能步骤对齐
- Option C: 只检测告警

**Pros/Cons**:
- A: CLI 路径与技能路径统一；`ensureProjectConfig` 的 exists 分支可复用 repair 语义 vs 需修订「config.yaml 已存在逐字保留」的契约表述（收窄为「除 rules 段外的段逐字保留」）
- B: 不动 CLI 契约 vs CLI 路径仍留不一致，需 doctor 兜底
- C: 最保守 vs 与「自动更新」诉求不符

**Chosen**: Option A
**Rationale**: 用户确认；自动对齐需要确定性 CLI 入口（与 D-Q5「双挂点」历史决策同构：技能侧 + CLI 侧）。

## Decisions

- **D1** rules 列表 canonical 形态为**类型 id**（`impl` / `test` / `spec`）；解析层 MUST 兼容语义名 stem 与语义名 `.md`，经 `ruleFileTypeFor` 归一化；归一化失败丢弃并 WARN；同类型按首次出现去重。
- **D2** 新增 `writeRulesToConfig(projectRoot, rules: SkillType[])` 段替换原语（复用 `replaceConfigSectionInRaw` / `findListSectionEnd`，MUST NOT 重新序列化 YAML）；`ensureProjectConfig` created 分支写类型 id 默认；exists 分支（及 `iagent update`）**只追加未被任一形态覆盖的管理型三类型**，保留用户条目顺序、注释、未知条目与其它段。
- **D3** `defaultConfigFileContent()` 的 `rules:` 保持类型 id（`impl` / `test` / `spec`），注释补充「也可写语义名（coding-rules / testing-rules），两者等价」。
- **D4** 文档同步范围：`README.md`、`docs/getting-started.md`、`docs/project/security/安全规范.md`、`AGENTS.md`（规则条目形态与「config.yaml 已存在逐字保留」表述收窄）。
- **D5** 向后兼容：存量 `impl` / `test` 写法行为不变；存量语义名写法由「静默丢弃」改为「正常生效」；`tr_impl` 等旧类型 id 仍不识别（旧装机改名归 legacy-migration）。
- **D6** project-init 技能新增 Step 10.5「config rules 对齐」：在规则蒸馏之后核对 `rules:` 覆盖并调用同一 CLI 语义（`iagent init`/`update` 已对齐时为空操作），失败 WARN 非阻断。

## 硬约束 (NEW)

- 回写 `rules:` 段 MUST 走逐行段替换，MUST NOT 重新序列化整个 YAML（保留注释与未知段） — source: D2
- 对齐 MUST NOT 删除用户已声明条目、MUST NOT 改变既有条目顺序 — source: D2
- 归一化 MUST 去重（同类型只注入一次），MUST NOT 因两形态并存造成重复注入 — source: D1
- 旧类型 id（`tr_impl` / `tr_test`）MUST NOT 被解析为合法类型 — source: D5
- project-init 对齐失败 MUST WARN 并继续，MUST NOT 中断初始化 — source: D6
- `iagent generate --type` 参数取值 MUST 仍为类型 id（`SKILL_TYPES`） — source: D1

## Scope Changes (NEW)

| 变更时间 | 变更类型 | 变更描述 | 原因 |
|---------|---------|---------|------|

## Pending (enhanced)

### For Phase 2 Impact Analysis（已全部承接，见 proposal §Impact Analysis）
- `parseProjectConfig` (`src/core/project-config.ts:625`): rules 列表语义是否需要接受文件名形态 — 已解决：接受并归一化（D1），任务 1.1/1.2
- `defaultConfigFileContent` (`src/core/project-config.ts:335`): 默认模板 rules 形态 — 已解决：保持类型 id + 注释说明等价写法（D3），任务 4.1
- `project-init` Step 9/10 (`src/core/templates/workflows/project-init.ts:314`): 是否新增 config 对齐步骤 — 已解决：新增 Step 10.5（D6），任务 5.1/5.2
- README / getting-started / docs/project 示例更新 — 已解决：任务 6.1-6.4（D4）
- `test/completion-config.test.ts:143`（断言 parsed rules = impl/test/spec）— 已解决：行为不变，无需改断言；任务 7.3 覆盖回归

### Security Concerns
- 无（配置本地文件读写，无凭据面）

### Business Validation
- 本仓 `.iagent/config.yaml` 已是文件名形态，但解析只保留 `spec`：是否为用户预期？— 已答：非预期，属本次要修复的缺陷（用户于 grill 批量 1 确认 L1 意图），对比见 `.iagent/config.yaml` rules 段与 `iagent config show` 实测输出

### Unresolved Decisions
- 无（rules 列表语义归属已由 D1 解决：类型 id 为 canonical、语义名兼容；用户确认于 grill 批量 1）
