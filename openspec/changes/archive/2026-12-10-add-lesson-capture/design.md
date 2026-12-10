# 设计：教训沉淀（lesson capture）闭环

## Context

本仓库是「AI Agent 技能生成与管理 CLI」，规则与技能的加载已有一套成熟骨架：

- `src/core/rule-selection.ts:56` 的 `classifyRuleSources` 把规则源分为 `always` / `phase` / `onDemand` 三层（纯函数，无 I/O）；
- `src/commands/rules.ts:52` 的 `collectRuleSources` 枚举源并输出 `--json`（`RuleSourceKind`，`src/commands/rules.ts:21`）；
- `src/core/templates/rule-loading-protocol.ts:10` 的 `DYNAMIC_RULE_LOADING_FULL` 是各技能 `references/dynamic-rule-loading.md` 的单一源；
- `src/core/project-skills.ts` 提供了「结构化 Markdown 条目 + frontmatter + 完整性校验 + sha256 指纹」的范式；
- `src/core/project-config.ts:540-575` 的 `parseManualDomains` / `composeRuleFileContent` 提供「常量块 + 人工域」的非破坏写回；
- `src/core/doctor.ts:89` 的 `runDoctor` 是只读体检入口，`docs/agent-contract.md` 是其 `--json` 契约。

现状缺口：上述载体都服务「事前应然」（规则 / 技能规范）与「探索期记忆」（`explorations.md`），**没有承载实现期实然反馈**的位置。`debug` 根因、`apply` 编译/测试失败、`verify-proposal` 反复失分、`review` P0/P1 修复，这些信号在当轮结束即丢失，同一坑可跨变更重复发生。

**流程基准**（来自 `exploration.md` §功能流程图，经用户确认）：见 `exploration.md`，本设计不重新发明流程，任务清单按其节点 id 标注。

### 架构影响

| 受影响模块 | 模块职责 | 本变更的影响 | 断裂风险 |
| :--- | :--- | :--- | :--- |
| `src/core/lessons.ts`（新增） | 教训条目模型 / 解析 / 指纹 / 追加 / 校验 | 新增纯逻辑内核，按 `project-skills.ts` 同构分层（解析与 I/O 分离） | 低。新增模块，无既有调用方 |
| `src/commands/lessons.ts`（新增） | CLI `add` / `list` / `verify` | 复用 `docs/agent-contract.md` 的 JSON 与诊断信封 | 低。新命令组 |
| `src/core/templates/lessons-protocol.ts`（新增） | 收尾自评 + 加载协议正文单一源 | 4 个技能模板插值引用 | 中。正文若与既有收尾段冲突会改变技能行为；缓解：只**插入**段落，不改既有门与证据语义 |
| `src/cli/index.ts:468-475` | 命令注册 | 增 `buildLessonsCommand()` | 低。单行注册；命令数 13 → 14 需同步文档与测试 |
| `src/commands/completion.ts:45` | 补全单一表 | 增 `lessons` 条目与子命令 flags | 低。表驱动，已有测试守护 |
| `src/core/templates/workflows/{debug,spec-apply,spec-verify-proposal,review}.ts` | 4 个技能正文 | 收尾段插入自评引用；`allowedTools` 复用既有 `Bash(iagent:*)` | 中。`skill-size-budget.test.ts` 与 `allowed-tools.test.ts` 会拦截越界 |
| `src/core/templates/rule-loading-protocol.ts:10` | 三层加载细则单一源 | 增「教训加载」边界小节 | 低。仅追加段落；`classifyRuleSources` 与 `rules --json` 形状不变（硬约束） |
| `src/core/doctor.ts:89` | 只读体检 | 增 lessons 检查项 | 低。追加发现项，`ok` 语义不变 |

## Goals / Non-Goals

**Goals**:

- 提供可机器校验的教训条目载体（`.iagent/lessons/<topic>.md`）与三命令 CLI。
- 以指纹去重 + 三态机保证教训库不退化（不重复、不丢历史、可追溯取代链）。
- 让 4 个高信号技能在收尾期自动沉淀教训，无用户停点。
- 让后续技能按类型 / 路径精准加载相关教训，且不扩大启动期上下文成本。
- 全部故障非阻断；不改变 `iagent rules` 的既有契约。

**Non-Goals**:

- 不写 `AGENTS.md` / `CLAUDE.md` 正文（D1）。
- 不做语义 / 向量检索、不做自动条目合并、不做跨项目共享。
- 不引入文件锁（D13），不改写 `.gitignore`（BS-8）。
- 不把教训并入规则三层，不改 `classifyRuleSources` 行为。
- 不改变 openspec 制品协议，不把教训写入 `explorations.md`。

## Decisions

### DD1: 教训加载走独立 CLI 入口而非扩 `iagent rules`

- **选择**：新增 `iagent lessons list --json --type/--scope`，技能按标签拉取。
- **理由**：`always` 层语义是「恒读基线」，把教训放进去会让每次技能启动都加载全库，直接违背 AGENTS.md 第 8 条「MUST NOT 启动期全量读取」；同时会把「事前约束」与「事后反馈」混为同一语义层。独立入口可按标签精准筛选，且零改动既有 `rules` 契约。
- **备选**：扩 `RuleSourceKind` 增 `lessons` 并入 `onDemand` 层 —— 否决：`onDemand` 的判据是「与本阶段是否相关」的人工声明，教训需要按类型自动筛，语义不同。

### DD2: 指纹取「标题 + 根因」而非全字段

- **选择**：`sha256(normalize(title) + "\n" + normalize(rootCause))` 取前 12 位。
- **理由**：标题与根因是教训的**身份**；「正确做法」可能因表述优化而变化，若纳入指纹会导致同一问题的改进版被判为新教训，从而绕过「不覆盖、置待合并」的保护逻辑。取 12 位与 `collectRuleSources` 的 `sha256` 展示口径一致。
- **备选**：全字段哈希 —— 否决：改一个标点即视为新条目，去重失效。

### DD3: 状态机用「待合并」而非「冲突」或自动合并

- **选择**：`active` / `待合并` / `superseded`；同指纹不同内容时**旧条目标待合并**，新条目正常落盘。
- **理由**：自动合并需要语义判断（不可确定性实现）；直接覆盖会丢历史（违反 D10）；只新增不标记则库里出现两条互相矛盾的 `active`，加载时无所适从。「待合并」把裁决显式交给人，并由 `verify` 难看地报出来（可见性即治理）。
- **备选**：以创建时间取最新覆盖旧版 —— 否决：会静默丢失旧结论。

### DD4: 收尾自评只在 4 个高信号技能接入

- **选择**：`debug` / `spec-apply` / `spec-verify-proposal` / `review`。
- **理由**：这 4 个技能的收尾期天然带「失败 → 修复」证据对；其余技能（explore / propose / archive）没有可比对的前后态，接入只会产出噪声条目，稀释必读集合的信号强度。
- **备选**：全部技能接入 —— 否决：噪声会让人不再读教训，闭环失效。

### DD5: `lessons add` 允许惰性创建 `.iagent/lessons/`，但不创建 config / rules

- **选择**：仅创建教训库目录；`config.yaml` 与 `rules/` 保持不存在。
- **理由**：`repairRuleFiles` 的「无 `.iagent/` 时不凭空创建配置目录」保护的是**配置**语义（避免 `iagent rules` 显示半个配置）；教训写入是用户/agent 的显式主动动作，与 init 的自动建目录性质不同。只建 lessons 子目录可精确满足需求而不破坏该保护。
- **备选**：完全禁止在无 `.iagent/` 时写入 —— 否决：会让「先用后 init」的项目直接丢失教训；备选二：完整 init —— 否决：越权创建配置。

### DD6: 协议正文单一源 + 4 技能插值

- **选择**：`lessons-protocol.ts` 导出 `LESSON_CAPTURE_PROTOCOL` / `LESSON_LOADING_PROTOCOL` 常量，技能模板以模板字符串插值。
- **理由**：与 `verify-checklist.ts` / `branch-isolation.ts` / `rule-loading-protocol.ts` 的既有范式一致；协议改动只改一处，避免判据漂移。
- **备选**：各技能手写 —— 否决：违反 AGENTS.md 第 7 条单一源原则。

### DD7: 教训健康度并入 `doctor` 而不新开校验命令

- **选择**：`runDoctor` 增一组 `lessons` 发现；`lessons verify` 复用同一内核。
- **理由**：`doctor` 已是「只读体检」的统一入口，用户与 agent 都会跑；新开命令会增加发现路径的碎片化。复用内核保证两份输出同源。
- **备选**：只做 `lessons verify` —— 否决：agent 侧习惯于 `doctor` 一次性体检，遗漏率更高。

## Risks / Trade-offs

| 风险 | 缓解 |
| :--- | :--- |
| 教训条目膨胀，必读集合变噪声 | 三态机 + `verify` 报 `pending-merge` / `oversized-topic`；4 技能限量接入（DD4）；`list` 默认只返 `active` |
| 协议插入 4 个技能后主 SKILL 行数超预算 | `test/skill-size-budget.test.ts` 守护；协议正文下沉 `references/`，主文件只留指针与判定问句 |
| 收尾自评消耗额外 token / 时间 | 判定为「无教训」时零写入、零输出；有教训时只一次 `add` 调用 |
| 教训与规则文件内容重复，职责边界模糊 | `verify` 报 `possible-rule-duplicate` 仅提示；文档显式说明「应然 vs 实然」边界 |
| 指纹碰撞（12 位截断） | 碰撞概率可忽略；即便碰撞，处置是「旧条目标待合并 + 新条目落盘」，**不丢数据**，只会多一次人工裁决 |
| `lessons add` 误创 `.iagent/` 导致 `iagent rules` 呈现半个配置 | D12 限定只建 `lessons/` 子目录；`collectRuleSources` 对不存在的 `config.yaml` 本就返回 `exists: false`，无歧义 |
| Windows 路径与换行差异导致指纹不稳 | 证据字段写入原样保留、比对前归一化正斜杠；指纹只取标题与根因，不含路径 |
