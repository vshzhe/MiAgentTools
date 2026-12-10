## Background

用户诉求（原文，未经改写）：

> 新增cli能力，用于在使用iagent操作时，能自动在使用过程中发现问题，并对发现问题在agents.md、cluade.md或者新增规则文档进行记录，在后续功能技能使用中，自动加载发现问题，防止在使用中犯同样问题

解读：希望把「使用 iagent 过程中踩过的坑」沉淀为可复用知识，并在后续技能运行中自动加载，避免重复犯错。涉及三段能力：① 问题发现（何时、由谁判定）；② 问题记录（落到哪里、什么格式、如何去重）；③ 自动加载（技能如何消费）。

## 项目规则基线

| 源 | 相关性 | 存在 | 读取 | 关键约束摘要 / 不需要读的理由 |
| :--- | :--- | :--- | :--- | :--- |
| `.iagent/config.yaml` | always | 否 | — | 本 worktree 未初始化 `.iagent/`（gitignore 排除）；规则基线只能取 AGENTS.md |
| `CLAUDE.md` | always | 否 | — | 本仓库根无 CLAUDE.md（用户全局 `~/.claude/CLAUDE.md` 存在但属用户级，不属于项目规则源） |
| `AGENTS.md` | always | 是 | 已读 | 关键约束：技能模板改后必须 `pnpm build && pnpm generate:skills`；改模板命令须同步 `allowedTools` 且走 `tool-whitelist.ts` 共享常量；新增 CLI 命令须同步 `src/cli/index.ts` 注册与 `completion.ts` 的 `IAGENT_COMMANDS` 表；模板正文中文、标识符英文；旧品牌 token 只能在 `legacy-migration.ts` |
| `.iagent/rules/spec.md` | phase | 否 | — | 不存在，`iagent rules --json --type spec` 返回 `fallback=true` |

规则基线结论：`iagent rules --json --type spec` 实测 → `always: ["AGENTS.md"]`、`phase: []`、`onDemand: []`、`fallback: true`。按 fallback 语义只用常驻基线继续（MUST NOT 回退为全量读取），记 WARN 一行。

## 项目技能基线

| 源 | 存在 | 读取 | 完整性 | 关键约束摘要 |
| :--- | :--- | :--- | :--- | :--- |
| （无） | 否 | — | — | 配置为空：`iagent skills --json` 实测返回 `{ "groups": [] }` —— 无技能配置 |

## 提示词基线 (Prompt Baseline)

**原始提示词**: 见 Background 原文。

**确认后的提示词基线**: 经用户确认（2026-12-10）：

- **落点**：方案 A —— 独立教训库 `.iagent/lessons/<topic>.md`（不写 AGENTS.md / CLAUDE.md 正文，不占用 `rules/*.md` 人工域）
- **判定主体与时机**：agent 在**阶段收尾自评**时判定并**自动写入**教训条目（不需要用户确认门）
- **目标**：使用过程中发现的问题被记录，后续技能调用时自动加载相关条目，防止重复犯错
- **范围**：新增 CLI 命令 + 教训加载协议 + 若干技能模板接入；不改 openspec 制品协议、不做跨项目共享、不做语义检索
- **非目标**：不修改 AGENTS.md / CLAUDE.md 正文（用户已排除 B/C 的正文改写路径）

**校验结论**：原始输入经确认门授权按方案 A + 阶段收尾自评自动写入推进；其余细节（载体组织、加载入口、触发点、去重）进入 L1-L3 grill。

> 下游（提案 / 设计 / 规格 / 任务）以提示词基线为唯一语义来源；基线若变更 MUST 回到 1.1.2 重新确认。

## 功能流程图

```mermaid
flowchart TD
    A[N1 阶段收尾触发] --> B{N2 自评判定是否有教训}
    B -- 否 --> Z1[N10 收尾继续]
    B -- 是 --> C[N3 组装条目字段]
    C --> D[N4 计算教训指纹]
    D --> E{N5 指纹是否命中既有条目}
    E -- 完全一致 --> Z2[N11 返回 duplicate no-op]
    Z2 --> Z1
    E -- 内容不同 --> F[N6 旧条目置待合并]
    E -- 未命中 --> G[N7 写入 topic 文件]
    F --> G
    G --> H[N8 返回 lessonId 与路径]
    H --> Z1

    S1[N20 技能启动] --> S2[N21 lessons list --type/--scope]
    S2 --> S3{N22 命中活跃条目?}
    S3 -- 否 --> S4[N25 记无相关教训 继续]
    S3 -- 是 --> S5[N23 按证据强度分级 必读/参考]
    S5 --> S6[N24 加载进上下文并声明读取]
    S6 --> S4
```

> 确认后的流程图 = **流程基准**（独立于提案自身的交叉验证锚点）；未经用户确认的流程图 MUST NOT 作为提案的生成锚点。
> 提案 / 验证阶段发现遗漏节点 MUST 回到 1.5.5 更新并重新确认，MUST NOT 在 tasks.md 中静默补节点。

| 节点 | 操作 | 触发条件 | 证据位置 | 异常路径 |
| :--- | :--- | :--- | :--- | :--- |
| N1 | 阶段收尾自评触发 | 技能进入收尾段（debug Phase 7 / apply Step 10 / verify-proposal PASS / review 报告后） | [新建] `src/core/templates/lessons-protocol.ts` + 4 个技能模板收尾段 | — |
| N2 | 自评判定是否有教训 | 本阶段出现过失败 / 重试 / 修复 | [新建] 模板正文判定问句 | 无教训 → N10 |
| N3 | 组装条目字段 | N2 判定为是 | [新建] `src/core/lessons.ts` 的 `buildLessonEntry` | 字段非法 → 报诊断并跳过 |
| N4 | 计算教训指纹 | 标题 + 根因已归一化 | [新建] `src/core/lessons.ts` 的 `computeLessonFingerprint` | — |
| N5 | 指纹命中判定 | 读取既有 topic 文件 | [新建] `src/core/lessons.ts` 的 `findByFingerprint` | 文件不存在 → 视为未命中（BS-2） |
| N6 | 旧条目置 `待合并` | 指纹命中且内容不同 | [新建] 同上，原地改写状态行 | 写失败 → WARN，仍写新条目 |
| N7 | 写入 topic 文件 | N5 未命中，或 N6 已完成 | [新建] `src/core/lessons.ts` 的 `appendLesson` | 无 `.iagent/` → 惰性创建（BS-1）；无权限 → WARN（BS-9） |
| N8 | 返回 lessonId 与路径 | 写入成功 | [新建] `src/commands/lessons.ts` `--json` 输出 | — |
| N10 | 收尾继续 | N2 否 / N8 / N11 后 | 既有技能收尾逻辑 | — |
| N11 | 返回 duplicate no-op | N5 完全一致 | [新建] `src/commands/lessons.ts` | — |
| N20 | 技能启动 | 技能进入规则基线读取段 | [新建] `src/core/templates/lessons-protocol.ts` | — |
| N21 | `lessons list --json --type --scope` | 规则基线建立后 | [新建] `src/commands/lessons.ts` 的 `list` | 库不存在 → 空集合（BS-2） |
| N22 | 命中活跃条目判定 | N21 返回非空 | [新建] `src/core/lessons.ts` 的状态与标签过滤 | — |
| N23 | 按证据强度分级 | N22 命中 | [新建] 协议正文（有证据 = 必读；无证据 = 参考，BS-3/L3-3） | — |
| N24 | 加载进上下文并声明读取 | N23 分级完成 | [新建] 协议正文 + 技能回执 `lessonsRead` | 读取失败 → WARN 标未读 |
| N25 | 记「无相关教训」继续 | N22 未命中 | [新建] 协议正文 | — |

## 需求发散

### 直接影响

- 新增 `src/core/lessons.ts`（内核：路径解析 / frontmatter / 指纹 / 解析 / 追加 / 校验）与 `src/commands/lessons.ts`（`add` / `list` / `verify`）。
- 新增 `src/core/templates/lessons-protocol.ts`（单一源：收尾自评协议 + 加载协议，供多模板插值）。
- `src/cli/index.ts` 注册 `lessons` 命令组；`src/commands/completion.ts:45` 的 `IAGENT_COMMANDS` 增条目。
- 4 个技能模板接入：`debug.ts` / `spec-apply.ts` / `spec-verify-proposal.ts` / `review.ts`。
- `src/core/doctor.ts` 增加 lessons 健康度检查（可选，见非功能）。
- `docs/agent-contract.md` 增 `lessons` 命令的 `--json` 形状与诊断码。
- `README.md:262` CLI 命令表增行；`docs/getting-started.md` 增 `.iagent/lessons/` 说明。

### 间接影响

- `test/` 新增 `lessons.test.ts` / `lessons-command.test.ts`；`test/allowed-tools.test.ts` 需容纳 4 个技能新增的 `Bash(iagent lessons:*)` 或 `Write` 条目；`test/skill-size-budget.test.ts` 需容纳 4 个主 SKILL 的行数增长。
- `docs/project/architecture/技术框架.md` 的命令数（13 → 14）与测试文件数需同步。
- `openspec/CONTEXT.md`（根 `CONTEXT.md`，295 行）增加「教训条目」等术语。

### 契约影响

- **新增面**：`iagent lessons` 命令组、`--json` 输出形状、诊断码（`invalid-lesson-topic` / `dangling-supersession` / `lesson-without-evidence` / `duplicate` / `possible-rule-duplicate`）。
- **不破坏**：`iagent rules --json` 输出形状**不变**（教训不进 `sources` / `classification`）；`iagent skills` 不变；`.iagent/config.yaml` 结构不变（教训库无需配置段）。
- **兼容**：既有项目无 `.iagent/lessons/` → 全部命令返回空结果，零影响。
- 技能回执新增 `lessonsWritten` / `lessonsRead` 字段（可选，缺省视为空）；旧回执解析不因缺字段失败。

### 同类场景

- 与 `.iagent/skills/`（项目技能）的对照：技能是**设计规范**（人写、`project-init` 蒸馏），教训是**运行反馈**（阶段收尾自动产出）。二者目录分隔（`.iagent/skills/` vs `.iagent/lessons/`），不混用，`iagent skills` 命令也不得枚举教训。
- 与 `openspec/specs/<cap>/explorations.md`（能力探索记忆）的对照：后者是**探索期**的决策 / 术语累积、按能力归档；教训是**实现期**的失败反馈、按 topic 组织。归档技能 MUST NOT 把教训写进 `explorations.md`。
- 与 `.iagent/rules/*.md` 人工域：规则是**事前约束**（应然），教训是**事后反馈**（实然）。`lessons verify` 报 `possible-rule-duplicate` 仅提示，不自动迁移。

### 非功能影响

- **上下文成本**：教训 MUST NOT 启动期全量读取；`list --type` 单次 ≤50 条（BS-6），主 SKILL 只插值协议指针，条目正文按需 `Read`。
- **性能**：纯文件读写，无子进程、无网络；`add` 在单 topic 文件超过 500 条时建议拆分（`verify` 给 WARN 而非自动拆分）。
- **可观测性**：`iagent doctor` 增 lessons 检查（无证据 / 待合并积压 / 悬空 superseded / 超大 topic），纳入 `--json` 与退出码（仅 error 级才 exit 1）。
- **可维护性**：协议正文单一源，4 个技能只插值；新增接入技能只需引用常量。

## Codebase Findings

### Discovered Files

- `src/commands/rules.ts`：规则源枚举（`collectRuleSources`）与三层分类输出的现有落点；新记录载体若进入规则源需在此扩展 `RuleSourceKind`。
- `src/core/rule-selection.ts`：三层归类内核（`classifyRuleSources`，纯函数）；`always` 层当前只认 `config` / `claude-md` / `agents-md` 三种 kind。
- `src/core/project-config.ts`：`RULE_FILE_NAMES` / `ruleFileNameFor` / `RULE_CONSTANT_LINES` / `MANUAL_DOMAIN_MARKS`（`<!-- 人工域:开始 -->`）—— 规则文件「常量块 + 人工域」的写回算法；新规则文档若要被 `iagent update` 常量对齐保护，须纳入该机制而非裸写。
- `src/core/project-skills.ts`：项目技能载体（frontmatter 解析 / 完整性校验 / sha256 指纹），是「结构化 Markdown 条目 + 机器校验」的既有范式，可作为教训条目格式的参照。
- `src/core/doctor.ts`：只读体检内核（config / changes / skills / orphans / git / deps），可作为「教训条目健康度（重复 / 过期 / 无证据）」报告的挂载点。
- `src/cli/index.ts`：全部命令注册处；`src/commands/completion.ts:45` 的 `IAGENT_COMMANDS` 是补全单一表（新增命令必须同步）。
- `src/core/templates/rule-loading-protocol.ts`：三层加载细则单一源（各技能 `references/dynamic-rule-loading.md` 由它渲染）—— 新「自动加载」语义的正文落点。
- `src/core/templates/verify-checklist.ts`：D1-D10 + B1-B7 清单单一源；「重复犯错」的可回收信号来自验证 FAIL / review P0-P1 / debug 根因。
- `src/core/templates/workflows/{debug,spec-update,spec-apply,spec-verify,review}.ts`：问题暴露与修复闭环的现有落点。

### Identified Symbols

- `classifyRuleSources` (`src/core/rule-selection.ts:56`)：三层归类；新增层或新 kind 的唯一改动点。
- `collectRuleSources` (`src/commands/rules.ts:52`)：规则源枚举与 `--json` 输出。
- `RuleSourceKind` (`src/commands/rules.ts:21`)：`'config' | 'rule-file' | 'claude-md' | 'agents-md'`。
- `RULE_FILE_NAMES` (`src/core/project-config.ts:406`)：类型 → 规则文件语义名映射（impl/test/spec）。
- `MANUAL_DOMAIN_MARKS` (`src/core/project-config.ts:427`)：规则文件人工域标记（自动更新逐字保留）。
- `deriveSkillId` (`src/core/skill-id.ts`)：宿主技能 ID 派生。
- `IAGENT_COMMANDS` (`src/commands/completion.ts:45`)：补全命令表。
- `runDoctor` (`src/core/doctor.ts:89`)：只读体检入口。

### Pattern Matches

- 结构化条目 + frontmatter + sha256 指纹：`src/core/project-skills.ts`（项目技能）。
- 常量块 + 人工域区间的非破坏写回：`src/core/project-config.ts`（`composeRuleFileContent` / `parseManualDomains`）。
- 单一源常量 + 多模板插值：`src/core/templates/tool-whitelist.ts`、`verify-checklist.ts`、`rule-loading-protocol.ts`。
- 只读体检 + JSON 契约：`src/core/doctor.ts` + `docs/agent-contract.md`。

### CodeGraph

CodeGraph 不可用 —— `codegraph status --json` 返回 `{"initialized":false}`，MCP 亦拒绝（无 `.codegraph/`）。已用 Glob / Grep / Read 降级完成扫描（`skipped-unavailable`）。

## Analysis

### Deep Analysis Trigger

- Triggered: Yes
- Reason: 诉求为「新增能力」，但必然改动既有规则加载链路（`rule-selection` / `rules` 命令 / 多个技能模板），属修改既有代码。
- Scope: `src/core/rule-selection.ts`、`src/commands/rules.ts`、`src/core/project-config.ts`、`src/core/templates/rule-loading-protocol.ts`、若干 `src/core/templates/workflows/*.ts`、`src/cli/index.ts`、`src/commands/completion.ts`。

## Questions

### 批量 1（L1 意图 / L2 方案 / L3 异常）—— 2026-12-10 用户确认

| 编号 | 问题 | 采纳结论 |
| :--- | :--- | :--- |
| L1-1 | 条目组织形态 | **每主题一文件** `.iagent/lessons/<topic>.md`，topic 取 kebab-case，多条目顺序追加 |
| L1-2 | 条目字段结构 | `## L-<序号> <标题>` + 症状 / 根因 / 正确做法 / 证据 / 适用范围（技能类型标签 + 路径 glob）/ 发现于 / 状态（active / superseded / 待合并） |
| L1-3 | CLI 命令面 | `iagent lessons` 子命令组：`add` / `list` / `verify`，复用 `iagent spec` 的 `--json` 契约风格 |
| L2-1 | 技能侧加载入口 | **独立入口** `iagent lessons list --json --type <id> [--scope <glob>]`；**不**并入 `iagent rules` 的 `always` 层（避免恒读撑爆上下文，符合 AGENTS.md 第 8 条） |
| L2-2 | 自评触发技能 | 首批 4 个：`debug`（根因定位成功）/ `spec-apply`（编译或测试失败后修复成功）/ `spec-verify-proposal`（FAIL 修复后 PASS）/ `review`（P0/P1 修复，P2 不写） |
| L2-3 | 去重策略 | 标题 + 根因归一化后 `sha256` 前 12 位指纹；完全一致 → no-op 返回 `duplicate`；内容不同 → 新增条目并把旧条目标 `待合并`，由 `verify` 报出 |
| L3-1 | 写入失败 | **非阻断**：只 WARN，不阻断收尾、不阻断归档；目录惰性创建 |
| L3-2 | 条目冲突 | 不覆盖；新增 + 旧条目 `superseded（由 L-xx 取代）`，保留历史 |
| L3-3 | 无证据条目 | `add` 允许 `--evidence` 为空；`verify` 报 `lesson-without-evidence` WARN；无证据条目**不进入必读集合**，只作参考 |

## 术语表

| 术语 | 定义 | 避免使用 |
|------|------|---------|
| 教训条目（lesson） | `.iagent/lessons/<topic>.md` 中的一条结构化记录，含症状 / 根因 / 正确做法 / 证据 / 适用范围 / 状态 | 经验、笔记 |
| 教训库（lesson store） | `.iagent/lessons/` 目录整体 | 知识库（过泛）、记忆库 |
| 教训指纹（lesson fingerprint） | 标题 + 根因归一化后的 `sha256` 前 12 位，用于去重判定 | 哈希（指代不清） |
| 阶段收尾自评（phase-end self-review） | 技能在阶段结束前对本阶段失败与修复的回顾，判定是否产出教训条目 | 自检、复盘 |
| 教训加载（lesson loading） | 技能按 `--type` / `--scope` 从教训库拉取相关题目的只读动作 | 注入（与 config context 注入混淆） |
| 待合并（pending-merge） | 与既有条目标题 + 根因相同但内容不同的新条目，或与其冲突的旧条目状态，由 `lessons verify` 报出 | 冲突、重复 |

## 架构决策

无 ADR。（三条件复核：本变更为新增旁路目录与只读加载入口，可逆、不意外、无重大权衡；不新增 ADR。相关边界记于 D12 / D13。）

## Decision Process

### Decision: 教训库是否并入规则三层加载

**Options Considered**:
- Option A: 扩 `iagent rules --json` 增加 `lessons` 源并落入 `always` 层
- Option B: 独立 `iagent lessons list --json --type/--scope` 入口

**Pros/Cons**:
- Option A：复用现有分类器；但 `always` 层恒读会让每次技能启动都加载全量教训，违背 AGENTS.md 第 8 条「MUST NOT 启动期全量读取」，且把「应然约束」与「实然反馈」混为同一语义层
- Option B：按标签精准筛选、零改动现有 `rules` 契约；代价是多一个 CLI 入口与一份协议正文

**Chosen**: Option B
**Rationale**: 上下文成本与语义纯净度优先；见 D6 / 硬约束。

<!-- 批量 2 已确认（2026-12-10） -->

| 编号 | 场景 | 处置（已确认） |
| :--- | :--- | :--- |
| BS-1 | 无 `.iagent/` 的裸仓库执行 `lessons add` | 惰性创建 `.iagent/lessons/`，**不创建** config.yaml / rules/（代码注释须显式写明该例外） |
| BS-2 | 教训库不存在时 `lessons list` | 返回 `{ lessons: [], topics: [] }` exit 0 |
| BS-3 | `--topic "Bad Name!"` | `invalid-lesson-topic`，exit 1（kebab-case，与 `generate --name` 同规则） |
| BS-4 | 并发写入同一 topic | 读-追加-写回（无锁）；冲突由 `verify` 重复报告兜底；不引入文件锁 |
| BS-5 | `superseded` 指向不存在条目 | `verify` 报 `dangling-supersession` WARN |
| BS-6 | 教训库超大（>200 条） | `list --type` 单次 ≤50 条 + `truncated: true` |
| BS-7 | 证据字段含 Windows 反斜杠 | 写入原样保留，比对归一化为正斜杠 |
| BS-8 | `.iagent/` 被 gitignore | 入库随 `.iagent/` 整体策略，CLI MUST NOT 改写 `.gitignore` |
| BS-9 | 技能无 Write 授权 | 只 WARN + 收尾摘要提示，不阻断 |
| BS-10 | 教训条目与 `rules/*.md` 重复 | 不自动合并；`verify` 报 `possible-rule-duplicate` WARN |

## 决策过程补充：L4 一致性门

聚合一致性门扫描 9 条决策（L1-1..L3-3），三类硬冲突检查：
- 技术选型冲突：无（纯 Markdown + 现有 `fs`/`crypto`，零新依赖）
- 依赖方向冲突：无（CLI 内核 → 技能模板单向）
- 约束互斥：1 处软冲突 —— `project-config.ts:985`「无 `.iagent/` 时 MUST NOT 凭空创建配置目录」vs BS-1 惰性创建。**已裁决**：教训写入是主动动作，允许创建 `.iagent/lessons/` 但**不创建** `config.yaml` / `rules/`；例外须在代码注释显式写明。

**结论：0 个未解决硬冲突**，门通过。

## Decisions

<!-- 确认决策（2026-12-10）。每条带稳定 id；id 一经分配 MUST NOT 复用、重排或删除后重编号 -->

| id | 决策 | 来源 |
| :--- | :--- | :--- |
| D1 | 落点选方案 A：独立教训库 `.iagent/lessons/<topic>.md`；不写 AGENTS.md / CLAUDE.md 正文，不占 `rules/*.md` 人工域 | 提示词门用户确认 |
| D2 | 判定主体为 agent 阶段收尾自评，教训条目**自动写入**，不设用户确认门 | 提示词门用户确认 |
| D3 | topic 取 kebab-case，每主题一文件，多条目顺序追加（L1-1） | grill 1 |
| D4 | 条目字段：标题 / 症状 / 根因 / 正确做法 / 证据 / 适用范围（技能类型标签 + 路径 glob）/ 发现于 / 状态（L1-2） | grill 1 |
| D5 | CLI 面为 `iagent lessons` 子命令组 `add` / `list` / `verify`，`--json` 契约对齐 `iagent spec`（L1-3） | grill 1 |
| D6 | 加载走独立入口 `iagent lessons list --json --type/--scope`，**不并入** `iagent rules` 的 always 层（L2-1） | grill 1 |
| D7 | 首批接入 4 技能：debug / spec-apply / spec-verify-proposal / review（L2-2） | grill 1 |
| D8 | 去重：标题 + 根因归一化 sha256 前 12 位；一致 no-op 返回 duplicate；不同则新增 + 旧条目 `待合并`（L2-3） | grill 1 |
| D9 | 写入失败非阻断：只 WARN，不阻断收尾与归档；目录惰性创建（L3-1） | grill 1 |
| D10 | 条目冲突不覆盖：新增 + 旧条目 `superseded（由 L-xx 取代）`，保留历史（L3-2） | grill 1 |
| D11 | 无证据条目允许写入，`verify` 报 WARN；不进必读集合，只作参考（L3-3） | grill 1 |
| D12 | BS-1 例外：`lessons add` 可惰性创建 `.iagent/lessons/`，但 MUST NOT 创建 `config.yaml` / `rules/`；该例外须在代码注释显式写明（L4 软冲突裁决） | grill 2 |
| D13 | 并发写入不引入文件锁：读-追加-写回，冲突由 verify 兜底（BS-4） | grill 2 |
| D14 | `list` 单次 ≤50 条并给 `truncated`（BS-6）；`.gitignore` 由 CLI MUST NOT 改写（BS-8）；Windows 路径写入原样、比对归一（BS-7）；无 Write 授权只 WARN（BS-9）；与 rules 重复只提示（BS-10）；悬空 superseded 报 WARN（BS-5）；topic 非法报 `invalid-lesson-topic` exit 1（BS-3）；库不存在返回空集合 exit 0（BS-2） | grill 2 |

## 硬约束

- 教训条目 MUST NOT 写入 AGENTS.md 或 CLAUDE.md 正文 — source: D1
- 教训加载 MUST NOT 并入 `iagent rules` 的 `always` 层（避免恒读） — source: D6
- `iagent rules --json` 的输出形状 MUST NOT 因本变更改变 — source: D6
- `lessons add` 在无 `.iagent/` 时 MUST NOT 创建 `config.yaml` 或 `rules/` — source: D12
- MUST NOT 引入文件锁 — source: D13
- CLI MUST NOT 改写 `.gitignore` — source: D14
- 写入失败 MUST NOT 阻断阶段收尾或归档 — source: D9
- 教训条目冲突时 MUST NOT 覆盖或删除旧条目 — source: D10
- `iagent lessons list` 单次返回 MUST NOT 超过 50 条（须给 `truncated`） — source: D14

## Scope Changes

| 变更时间 | 变更类型 | 变更描述 | 原因 |
|---------|---------|---------|------|

## Pending

### For Phase 2 Impact Analysis

- `classifyRuleSources` (`src/core/rule-selection.ts:56`) - Priority: HIGH
- `collectRuleSources` (`src/commands/rules.ts:52`) - Priority: HIGH
- `RuleSourceKind` (`src/commands/rules.ts:21`) - Priority: HIGH
- `RULE_FILE_NAMES` / `MANUAL_DOMAIN_MARKS` (`src/core/project-config.ts:406,427`) - Priority: MEDIUM
- `IAGENT_COMMANDS` (`src/commands/completion.ts:45`) - Priority: MEDIUM
- `runDoctor` (`src/core/doctor.ts:89`) - Priority: LOW

### Security Concerns

- 无（新增写路径仅触碰项目内 Markdown 配置文档，不引入凭据 / 网络 / 外部进程）。

### Business Validation

- ~~教训条目的「自动加载」如何被技能真正执行（而非仅出现在规则列表）？~~ → **已解决**：由 `lesson-loading-contract` 的「教训自动加载协议」Requirement 与 4 个接入技能正文承载（D6 / D7）。
- ~~记录位置：AGENTS.md / CLAUDE.md / 新规则文档，三者如何取舍与共存？~~ → **已解决**：落点选独立教训库 `.iagent/lessons/`（D1），三者互不替代，边界见 `lesson-capture / 教训库与既有载体的边界`。

### Unresolved Decisions

- 无（全部决策在 grill 批量 1 / 批量 2 与提示词门内确认，见 `## Decisions` D1-D14）。
