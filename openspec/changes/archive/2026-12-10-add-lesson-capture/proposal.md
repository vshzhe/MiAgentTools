# 提案：新增教训沉淀（lesson capture）闭环

## Why

用户原始诉求（`exploration.md` §提示词基线，2026-12-10 经确认）：

> 新增 cli 能力，用于在使用 iagent 操作时，能自动在使用过程中发现问题，并对发现问题在 agents.md、claude.md 或者新增规则文档进行记录，在后续功能技能使用中，自动加载发现问题，防止在使用中犯同样问题

经提示词校验门与两轮 grill 确认（`exploration.md` §Decisions D1-D14），诉求收敛为：

1. **落点选独立教训库**（D1）：`.iagent/lessons/<topic>.md`，不写 `AGENTS.md` / `CLAUDE.md` 正文，不占 `.iagent/rules/*.md` 人工域
2. **判定主体为阶段收尾自评**（D2）：agent 在技能收尾段判定并**自动写入**，不设用户确认门
3. **加载走独立入口**（D6）：`iagent lessons list --json --type/--scope`，不并入 `iagent rules` 的 `always` 层

现状缺口（`exploration.md` §Codebase Findings，证据 `文件:行`）：

1. **失败经验无沉淀载体**：`.iagent/rules/*.md` 是**事前约束**（人写、`project-init` 蒸馏，`src/core/project-config.ts:406` 的 `RULE_FILE_NAMES`）；`openspec/specs/<cap>/explorations.md` 是**探索期**按能力累积的决策记忆（`src/core/templates/workflows/spec-archive.ts:142-159` 的归档同步）。两者都不承载「实现期踩过的坑」——`debug` 根因、`spec-apply` 编译/测试失败、`verify-proposal` 反复失分、`review` P0/P1 修复，这些**实然反馈**在流程收尾后即丢失。
2. **同一坑可被反复踩**：`src/core/templates/verify-checklist.ts` 的 D1-D10 + B1-B7 与 `src/core/templates/workflows/review.ts:64-73` 的 CRITICAL/WARNING/SUGGESTION 都是**当轮**检查项；跨变更无任何机制把当轮的 FAIL 理由带给下一轮。
3. **规则三层加载已就位但只服务「应然」**：`src/core/rule-selection.ts:56` 的 `classifyRuleSources` 把源分为 `always` / `phase` / `onDemand`，`RuleSourceKind`（`src/commands/rules.ts:21`）只有 `config` / `rule-file` / `claude-md` / `agents-md` 四种——没有任何「运行期反馈」源类型。

## What Changes

新增**教训沉淀闭环**，由两个能力承载：教训库内核与 CLI（`lesson-capture`）+ 阶段收尾自评与加载协议（`lesson-loading-contract`）。

1. **教训库载体**（D1 / D3 / D4）：`.iagent/lessons/<topic>.md`，topic 取 kebab-case；每条教训为 `## L-<序号> <标题>` 段，含 症状 / 根因 / 正确做法 / 证据 / 适用范围（技能类型标签 + 路径 glob）/ 发现于 / 状态（`active` / `待合并` / `superseded`）。
2. **CLI 命令组**（D5）：`iagent lessons` 下 `add` / `list` / `verify`，`--json` 契约风格对齐 `iagent spec`（`docs/agent-contract.md` §1-§2 的总则与诊断信封）。
3. **去重与冲突**（D8 / D10）：标题 + 根因归一化后 `sha256` 前 12 位为**教训指纹**；完全一致 → `duplicate` no-op；内容不同 → 新增条目并把旧条目置 `待合并`；教训不覆盖、不删除，冲突条目以 `superseded（由 L-xx 取代）` 保留历史。
4. **阶段收尾自评**（D2 / D7）：首批接入 4 个技能——`debug`（根因定位成功）、`spec-apply`（编译或测试失败后修复成功）、`spec-verify-proposal`（FAIL 修复后 PASS）、`review`（P0/P1 修复；P2 不写）。协议正文单一源，4 个技能只插值引用。
5. **自动加载协议**（D6 / D11）：技能在规则基线之后调用 `iagent lessons list --json --type <id> [--scope <glob>]`；有证据条目进**必读集合**，无证据条目只作**参考**；MUST NOT 启动期全量读取。
6. **失败处置**（D9 / BS-9）：写入失败、读取失败、无 Write 授权一律只 WARN，MUST NOT 阻断收尾或归档。
7. **健康度检查**（非功能承接）：`iagent doctor` 增 lessons 检查（无证据 / `待合并` 积压 / 悬空 `superseded` / 超大 topic）。

**非目标**（显式排除，防范围蔓延）：

- 不写 `AGENTS.md` / `CLAUDE.md` 正文（D1）
- 不并入 `iagent rules --json` 的输出形状与三层语义（D6，硬约束）
- 不做跨项目共享、不做语义 / 向量检索、不做自动条目合并（D8 / BS-10）
- 不引入文件锁（D13）
- 不改写 `.gitignore`（BS-8）
- 不改 openspec 制品协议，不把教训写进 `explorations.md`

## Capabilities

### New Capabilities

- `lesson-capture`: 教训库内核与 CLI —— 条目模型与写回（`appendLesson`）、指纹去重（`computeLessonFingerprint` / `findByFingerprint`）、`add` / `list` / `verify` 三命令、状态机（`active` / `待合并` / `superseded`）、诊断码与 `--json` 契约、惰性目录创建例外（D12）、`iagent doctor` 的教训健康度检查（只报不修）。
- `lesson-loading-contract`: 阶段收尾自评与自动加载协议 —— 收尾自评触发点与判定问句、条目字段组装契约、按证据强度分级（必读 / 参考）、`lessonsRead` / `lessonsWritten` 回执字段、协议正文单一源（`src/core/templates/lessons-protocol.ts`）、4 技能接入清单、与规则三层加载的边界（教训 MUST NOT 计入 `always` / `phase` / `onDemand`）。

### Modified Capabilities

无。

> 说明：`rule-loading-contract` 与 `doctor` 的既有行为**不变**（`classifyRuleSources` 输出、`DoctorReport` 既有字段与退出码语义均不动）；本变更对二者的影响表现为**新增**内容——教训加载边界写在新能力 `lesson-loading-contract` 内，`doctor` 的 lessons 检查项写在新能力 `lesson-capture` 内。据此不产出 MODIFIED delta，避免对不存在的主规格发起整块改写。

## Impact

### Impact Analysis

| 符号 | 位置 | 直接上游影响 | 波及的测试面 | 改动要求 |
| :--- | :--- | :--- | :--- | :--- |
| （新增）`src/core/lessons.ts` | [新建] | `src/commands/lessons.ts`、`src/core/doctor.ts` | `test/lessons.test.ts`（[新建]） | 路径解析 / frontmatter 无关（纯 Markdown 段解析）/ 指纹 / 解析 / 追加 / 校验，纯函数优先 |
| （新增）`src/commands/lessons.ts` | [新建] | `src/cli/index.ts:468-475`（`program.addCommand`）、`src/commands/completion.ts:45` 的 `IAGENT_COMMANDS` | `test/lessons-command.test.ts`（[新建]） | `add` / `list` / `verify` 三子命令，`--json` 与诊断信封对齐 `docs/agent-contract.md` |
| （新增）`src/core/templates/lessons-protocol.ts` | [新建] | `debug.ts` / `spec-apply.ts` / `spec-verify-proposal.ts` / `review.ts` 的正文插值；`skills/` 快照 | `test/template-consistency.test.ts`、`test/lessons-protocol.test.ts`（[新建]） | 协议正文单一源（收尾自评 + 加载 + 回执字段），MUST NOT 多模板手写副本 |
| `src/cli/index.ts` | `src/cli/index.ts:468-475` | `iagent --help` 命令面（13 → 14） | `test/commands.test.ts`、`test/completion-config.test.ts` | 注册 `buildLessonsCommand()` |
| `IAGENT_COMMANDS` | `src/commands/completion.ts:45` | `generateBashCompletion` / `generatePowerShellCompletion` | `test/completion-config.test.ts` | 增 lessons 条目与子命令 flags（`add` / `list` / `verify`） |
| `getDebugSkillTemplate` | `src/core/templates/workflows/debug.ts` | `registry.ts` 的 `WORKFLOW_PAIRS`；`skills/` 快照；`.claude/` dogfood 产物 | `test/template-consistency.test.ts`、`test/skill-size-budget.test.ts`、`test/allowed-tools.test.ts` | 在 Phase 7 收尾段插入自评协议引用；`allowedTools` 增 `Bash(iagent:*)` 所需条目（走 `tool-whitelist.ts`） |
| `getSpecApplyChangeSkillTemplate` | `src/core/templates/workflows/spec-apply.ts:495-530` | 同上 | 同上 | 在 Step 10 清理前插入自评段；不改编译 / 测试门语义 |
| `getSpecVerifyProposalSkillTemplate` | `src/core/templates/workflows/spec-verify-proposal.ts` | 同上 | 同上 | 在 PASS 收束段插入自评段 |
| `getReviewSkillTemplate` | `src/core/templates/workflows/review.ts:62-80` | 同上 | 同上 | 在输出报告后插入自评段（仅 CRITICAL/WARNING 触发） |
| `DYNAMIC_RULE_LOADING_FULL` | `src/core/templates/rule-loading-protocol.ts:10` | 各技能 `references/dynamic-rule-loading.md` | `test/rule-loading-contract.test.ts` | 增「教训加载」小节，声明与三层的边界 |
| `runDoctor` | `src/core/doctor.ts:89` | `src/commands/doctor.ts`、`docs/agent-contract.md` | `test/doctor.test.ts` | 增 lessons 检查项（只报不修） |
| `IAGENT_COMMANDS` 契约文档 | `docs/agent-contract.md` §3 | agent 调用面 | `test/doc-anchors.test.ts` | 增 `lessons` 命令的 `--json` 形状与 §5 诊断码 |

### 直接影响的文件

- `src/core/lessons.ts`（新增）：内核。
- `src/commands/lessons.ts`（新增）：CLI。
- `src/core/templates/lessons-protocol.ts`（新增）：协议正文单一源。
- `src/cli/index.ts`、`src/commands/completion.ts`：命令注册与补全。
- `src/core/templates/workflows/{debug,spec-apply,spec-verify-proposal,review}.ts`：4 技能接入。
- `src/core/templates/rule-loading-protocol.ts`：教训加载边界小节。
- `src/core/doctor.ts`：健康度检查。
- `docs/agent-contract.md`、`README.md:262-286`、`docs/getting-started.md:31-45`：契约与文档。
- `test/lessons.test.ts`、`test/lessons-command.test.ts`、`test/lessons-protocol.test.ts`（新增）；`test/allowed-tools.test.ts`、`test/skill-size-budget.test.ts`、`test/template-consistency.test.ts`、`test/doctor.test.ts`、`test/completion-config.test.ts`（调整）。
- `docs/project/architecture/技术框架.md`：命令数 13 → 14、测试文件数同步。
- `CONTEXT.md`：新增「教训条目 / 教训库 / 教训指纹 / 阶段收尾自评 / 教训加载 / 待合并」术语。

### 向后兼容

**无 BREAKING**：

- `iagent rules --json` 输出形状**不变**（教训不进 `sources` / `classification`）—— 硬约束 D6。
- `.iagent/config.yaml` 结构**不变**（教训库无需配置段）—— 硬约束 D12 的反向保证。
- 既有项目无 `.iagent/lessons/` → 全部命令返回空集合（exit 0），4 个技能的收尾自评判定为「无教训」直通。
- 技能回执新增 `lessonsWritten` / `lessonsRead` 为**可选字段**，缺失视为空；旧回执解析不因缺字段失败。
- 新增面（`iagent lessons` 命令组、5 个诊断码）属 minor 级增量：新增 CLI 命令 → `version bump` 判定 minor。

### 需求发散承接

| 能力 / 影响类别 | 影响条目 | 承接需求 / 任务 |
| :--- | :--- | :--- |
| 直接影响 | 新增内核 / CLI / 协议三模块；`src/cli/index.ts` 注册；`completion.ts:45` 补全；4 技能接入；`doctor` 检查 | `lesson-capture / 教训库内核与写回`、`lesson-capture / CLI 命令组`；任务 1.x / 2.x |
| 间接影响 | 新增 3 个测试文件；5 个既有测试调整；`技术框架.md` 命令与文件数；`CONTEXT.md` 术语 | `lesson-loading-contract / 技能接入与回执`；任务 4.x（测试）/ 5.x（文档） |
| 契约影响 | 新增 `iagent lessons` 面与 5 个诊断码；`rules --json` 不变；回执新增可选字段 | `lesson-capture / 诊断码与 JSON 契约`；任务 2.4 / 3.3 |
| 同类场景 | 与 `.iagent/skills/`（人写规范）、`explorations.md`（探索期记忆）、`rules/*.md`（事前约束）三者分离且不互相替代；`verify` 仅提示 `possible-rule-duplicate` | `lesson-capture / 健康度校验`；任务 2.3 |
| 非功能影响 | 上下文成本受控（禁全量读取、单次 ≤50 条、只留指针）；纯文件读写；`doctor` 纳入；协议单一源 | `lesson-loading-contract / 自动加载协议`；任务 3.1 / 3.2 / 最低成本断言 4.5 |
