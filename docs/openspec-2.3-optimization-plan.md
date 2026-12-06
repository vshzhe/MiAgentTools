# OpenSpec 2.3.0 对标优化方案（设计 / 流程 / 功能）

> 基线：OpenSpec `2.3.0`（`C:\Users\MaChunZh\Downloads\OpenSpec-main`）× 本项目 `4.18.0`。
> 现状梳理见 `docs/openspec-comparison.md`（其对比基准仍是 v1.12.0，需按本方案 P0 刷新）。
> 本文档是优化调整的总设计，按 **设计层（架构）/ 流程层（工作流）/ 功能层（CLI）** 三层组织，每项含：现状 → OpenSpec 做法 → 调整方案 → 影响面。

---

## 0. 总原则

1. **不推翻已有优势**：就绪门五判定、D1-D10 评分、handoff 包、回执台账、阶段迁移阻断、分支隔离、需求发散五维、规则三层加载 —— OpenSpec 2.3.0 均**没有**对应物，属本项目领先面，全部保留。
2. **借鉴其"单一事实源 + 契约先行"的方法论**，而非照搬其模块（YAML schema 化、store/workset 等按需取舍）。
3. 所有改动遵守本项目既有守则：单一源、`pnpm build && pnpm generate:skills`、白名单三层、Markdown-first、版本号随功能提交递增。

---

## 1. 设计层（架构）优化

### 1.1 制品依赖图：硬编码 DAG → 补齐"单一事实源"派生面 【P1】

- **现状**：`src/core/spec/schema.ts` 已是内置依赖图唯一源（ADR-0001，有意不读外部 YAML）；`status` / `instructions` / `validate` 大体由它派生。
- **OpenSpec 做法**（`src/core/artifact-graph/`）：
  - 完成态判定**只看文件系统**（`generates` glob + containment 校验，防 `../` 与 brace 爆炸）；
  - Kahn 拓扑**平级按 schema 声明顺序**打破平局（CLI 推荐的"下一个制品"= schema 作者写的顺序，非字母序）；
  - `apply.tracks` 与 `generates` 不一致只 **warning 不 fail**（宽松读、严格报）；
  - `skip_specs` 记 `skipped` 而非 `done`，依赖仍算满足。
- **调整方案**：
  - [ ] 核对 `getBuildOrder` 平级排序是否已按声明顺序（若是字母序，改为声明序，保证 `spec status` 推荐顺序稳定）；
  - [ ] `instructions` / `status` 输出补齐 `blocked`（缺哪些依赖）、`unlocks`、`nextSteps`（见 1.3）三个派生面，全部从 `SPEC_DRIVEN_SCHEMA` 单点计算；
  - [ ] 可选依赖（`design?`）缺失的展示对齐 `skipped` 语义：状态显示 `optional` 而非隐式 done。
- **影响面**：`src/core/spec/schema.ts`、`status.ts`、`instructions.ts` + 对应测试。

### 1.2 新增 `docs/agent-contract.md` —— 字段级 agent 协作契约 【P0】

- **现状**：CLI `--json` 形状散落在各命令源码与测试中；无统一诊断信封、无 exit code 表、无"何时调哪条命令"的权威文档。
- **OpenSpec 做法**（`docs/agent-contract.md`，150 行，从发码源核对）：
  - `--json` 模式 stdout **恰好一份** JSON，人类文案全走 stderr；
  - 统一诊断信封 `{severity, code(snake_case), message, target?, fix?}`，错误 = `{...nullShape, status:[d]}` + exit 1；
  - 逐命令字段级 shape + root 选择优先级 + **exit code 表**（0 健康 / 1 失败 / 130 取消）+ **诊断码目录**。
- **调整方案**：
  - [ ] 新建 `docs/agent-contract.md`：覆盖 `iagent spec` 全部 10 个子命令 + `rules` / `skills` / `git` 的 JSON shape、exit code、诊断码；
  - [ ] 抽 `src/core/spec/diagnostics.ts`：`SpecDiagnostic {severity, code, message, filePath?, line?, fix?}` 单一类型，`validate` / `conformance` / `status` / `readiness` 共用（现有 `diagnostics[]` 已有 `severity/code/message/filePath/line`，**只补 `fix` 字段并归一 code 命名**）；
  - [ ] 错误路径统一为 `{...nullShape, status:[diag]}` 单文档 + exit 1（现有部分命令直接 `{error}`，逐步归一）。
- **影响面**：新文档 + `src/core/spec/*` 诊断类型；测试断言同步。

### 1.3 `status` 输出 `nextSteps[]` + `actionContext` —— "下一个动作"唯一权威 【P1】

- **现状**：`spec status` 给 `artifactStatuses / applyRequires / isPlanningComplete / planningHome`，但**不直接告诉 agent 下一步做什么**；技能模板里的"下一步"靠散文约定。
- **OpenSpec 做法**（`src/core/change-status-policy.ts`）：`resolveNextStep()` **同一函数**构造 `command`（CLI 回显）与 `sentence`（JSON `nextSteps[]`），注释明言 *"both are built here so the two surfaces can never name a different next step"*；另给 `actionContext{allowedEditRoots, constraints}` —— 可编辑边界契约（store 场景下约束 agent "改其他仓库前先问"）。
- **调整方案**：
  - [ ] `ChangeStatusResult` 增 `nextSteps: [{command, sentence}]`，由 `status.ts` 单函数构造（如 `iagent spec instructions <firstReadyArtifact> --json` → `iagent spec validate --ready` → …）；
  - [ ] 增 `actionContext: {allowedEditRoots: ['openspec/changes/<name>'], constraints: [...]}`，handoff 包头部与回执直接引用该结构（与分支隔离协议、`## 硬约束` 节天然衔接）；
  - [ ] 技能模板（spec-propose / spec-apply）改为消费 `nextSteps` 而非散文推断。
- **影响面**：`status.ts`、`spec.ts`（CLI 输出）、`spec-propose.ts` / `spec-apply.ts` 模板、`skills/` 快照。

### 1.4 共享指引插值机制的补位 —— project-root guard 【P2】

- **现状**：已有成熟的"单一字符串源 + 插值"模式（`verify-checklist.ts` / `branch-isolation.ts` / `divergence.ts` / `rule-loading-protocol.ts`）。
- **OpenSpec 做法**：`project-root.ts::PROJECT_ROOT_GUARD` 注入**每个**模板 —— 首个写动作前必须 `list --json` 确认 root；`root:null` 时**任何分支都不得把 `openspec/` 当副作用建出来**（修复"技能在无关仓库乱初始化" #1645）。
- **调整方案**：
  - [ ] 新增 `src/core/templates/project-root-guard.ts` 单一源，插值进 `spec-propose` / `spec-apply` / `workflow` / `auto-workflow`：写制品前先 `iagent spec status --json` 确认 change 存在；在非目标仓库时 MUST NOT 自动 `iagent spec new`；
  - [ ] 白名单如需新增 `Bash(iagent:*)` 条目走 `tool-whitelist.ts` 共享常量。
- **影响面**：新模板片段 + 4 个 workflow 模板 + `generate:skills`。

### 1.5 lifecycle 钩子 【P3 —— 不实施（无需求）】

- **OpenSpec 2.3 做法**：`openspec/config.yaml` 声明 `lifecycle:` 动作挂在 `change.create.before/completed`、`change.apply.*`、`change.archive.*`；**CLI 只解析不执行**（`lifecycle actions --json` 只读），钩子字段搭 `instructions *` 回执便车 —— 不加新命令。
- **本项目已具备的等价底座**：回执台账（`receipt-store.ts`）+ 门账本 + `evaluatePhaseTransition` 已覆盖「阶段推进的确定性判定」；
  生命周期钩子的价值在于**外部系统回调**（通知 / 度量 / 第三方集成），属外部集成需求。
- **结论**：**当前无明确需求，不实施**。若将来需要，按 OpenSpec 同一模式落地即可：
  `.iagent/config.yaml` 声明 `lifecycle:` → `spec status/instructions --json` 回执携带 `lifecycle` 字段 →
  技能侧执行（CLI 只解析、不执行；NOT 新增独立命令）。**该模式已记录，无需预置代码。**

---

## 2. 流程层（工作流）优化

### 2.1 `iagent spec sync` —— delta→主规格合并独立化与确定性保障 【P1，反向差距 6.5】

- **现状**：delta spec → 主 spec 合并由 `spec-archive` 技能**内联 AI 合并**，无确定性代码保障（`docs/openspec-comparison.md` 6.5 早已列为反向差距）；归档与合并耦合。
- **OpenSpec 做法**：`src/core/specs-apply.ts` 提供**确定性预校验**（early-sync 幂等 / scenario-drift / fingerprint 防漂移 / near-miss / unaccountedContent）；2.3 起 `archive` 的确定性合并进入 *maintenance mode*，方向转向技能侧，并把 **sync 独立为 `openspec sync`**（core profile 自动 archive→sync 依赖）。
- **调整方案**：
  - [ ] 新增 `src/core/spec/specs-apply.ts`：确定性合并内核 —— 预校验 delta 结构、幂等（重复 sync 无变化）、scenario 漂移检测、主规格指纹防漂移、未记账内容告警；
  - [ ] 新增 CLI `iagent spec sync --change <name> [--json] [--dry-run]`（dry-run 出 diff，`--json` 走诊断信封）；
  - [ ] `spec-archive` 模板第 4 步改为"先 `spec sync --dry-run` 预检 → AI 只处理确定性内核报出的冲突 → 再执行 sync → 归档"，合并门仍走 `destructive-change`；
  - [ ] 同步：`AGENTS.md` 规则、`IAGENT_COMMANDS` 表、`completion` 补全、版本信号（`collectFileSignals` 加 CLI 命令信号 → minor）。
- **影响面**：新模块 + CLI 注册 + archive 模板 + 测试（幂等 / 漂移 / dry-run）。

### 2.2 中断续写：`instructions` 补齐"部分完成制品"检查 【P2】

- **现状**：`spec-propose` 分步起草，但中断后重入无"glob 制品 done 但文件缺失"的补齐检查。
- **OpenSpec 做法**（`continue-change.ts::PARTIAL_ARTIFACT_CHECK`，#2034）：重入时对照 `artifactPaths.<id>.existingOutputPaths` 补齐缺失文件，并校验路径在 changeRoot 内（含 symlink 解析）。
- **调整方案**：
  - [ ] `instructions <artifact> --json` 增 `partialArtifact: {expected[], missing[]}`（从 schema `generates` 推导，与 1.1 的文件存在性判定同源）；
  - [ ] `spec-propose` 模板 Step 4 开头插入检查：`missing[]` 非空先补齐再继续。
- **影响面**：`instructions.ts`、`schema.ts`、`spec-propose.ts`。

### 2.3 router 入口技能 + `references/` 按需加载 【P3 —— 已评估，结论：不实施】

- **现状实测（2026-12-06）**：23 个技能主文件全部在双预算内（≤500 行 / ≤20,000 字符），
  最大为 `spec_apply` 19,394 字符、`debug` 19,393、`spec_propose` 19,337 —— **无一项超预算**。
- **OpenSpec 做法**（2.2/2.3）：`openspec` router 技能是唯一入口，自身零步骤，只含路由表 +
  `references/answers.md` 等按需加载；profile 决定"装哪些"。
- **已评估但否决的改造**：把 11 个技能正文内联的「门白名单与 MUST NOT 确认清单」改为
  `references/gate-whitelist.md` 按需加载。实测结果：
  - 收益仅 **约 470 字符（2.4%）**（每个技能少 20 行，但需新增指针段与 references 文件，
    生成产物含 48 个参考文件而非 37 个）；
  - **违背既有安全契约**：`test/templates.test.ts`「编排技能门白名单」断言要求每个编排技能
    **正文内联 5 类必留门文本**（门必须在上下文常驻，防止 agent 未读取 references 就漏门）；
  - 故已回滚，保持门清单内联（单一源仍为 `prompt-gate.ts`，仅"渲染位置"在正文）。
- **结论**：
  - **不新增 router 技能** —— 本项目 `iagent-workflow` / `iagent-auto-workflow` 已是一站式入口；
  - **不把门清单下沉** —— 安全门的常驻性优先于 0.5k 字符的体积；
  - 其余段落（触发词中英双语、references 机制）现状已满足，无需改动。
- **影响面**：无（仅文档结论）。

### 2.4 保留不动的流程资产（明确不对标）

| 本项目资产 | OpenSpec 对应 | 结论 |
|---|---|---|
| 就绪门五判定 + `READINESS_EFFECTIVE_DATE` 存量分界 | 无 | 保留 |
| D1-D10 / B1-B7 / 90% 阈值（`verify-checklist.ts` 单一源） | 无 | 保留 |
| handoff 包六节 + `## 硬约束` + 阶段结论 | 无 | 保留 |
| 回执台账 + `evaluatePhaseTransition`（能力→门→回执→执行方式） | 无 | 保留 |
| 分支隔离协议 + 合并门 + 需求发散五维 | 无 | 保留 |
| 规则三层加载（always/phase/on-demand） | config rules 按 artifact 过滤（较弱） | 保留 |
| Markdown-first + JSON 只读兼容 | 同为 Markdown-first | 一致 |

---

## 3. 功能层（CLI）优化

### 3.1 `iagent doctor` —— 只读体检 【P2】

- **现状**：无统一诊断命令；问题靠 `validate` / `skills` / `rules` 各自报。
- **OpenSpec 做法**（`relationship-health.ts`）：只读组合层，四类发现（root / metadata / reference / relationship），每条带 `code` + `fix`（一句话可粘贴命令）；**"Nothing here clones, syncs, or repairs"** —— 诊断与修复彻底分离。
- **调整方案**：
  - [ ] 新增 `iagent doctor [--json]`：检查 `.iagent/config.yaml` 合法性、`openspec/changes` 孤立制品（复用 `reconcile.ts`）、已安装技能完整性（复用 `project-skills.ts`）、Git 能力（复用 `git-capability.ts`）、`.claude/settings.json` 权限合并状态（复用 `permissions.ts`）、依赖 CLI（codegraph / openspec，复用 `dependencies.ts`）；
  - [ ] 输出走 1.2 诊断信封，每条带 `fix` 命令；**只报不修**。
  - [ ] 注册 + `IAGENT_COMMANDS` + 补全 + 版本信号（minor）。
- **影响面**：新 `src/commands/doctor.ts` + CLI 注册 + 测试。

### 3.2 未知子命令统一错误（组级 action） 【P2】

- **现状**：`iagent spec <typo>` 走 Commander 默认错误，无 fix 提示。
- **OpenSpec 做法**：组级 `allowUnknownOption` + 统一 action 回 `unknown_spec_subcommand` 诊断，**带正确示例**（JSON/文本双表面）。
- **调整方案**：
  - [ ] `buildSpecCommand`（及 `version` / `git` 组）加组级未知子命令处理：输出 `unknown_subcommand` 诊断 + 最近子命令建议 + `iagent spec --help` 指引，exit 1；`--json` 时走信封。

### 3.3 校验体系补强：fence-aware + 占位符常量 【P2 —— 已补全（单一源收敛）】

- **现状（改造前）**：三处各自实现围栏判断，且**两处有缺陷**：
  - `parser/markdown-parser.ts` 的 `parseHeadings` 用简易翻转（任一 ``` 或 ~~~ 都切换状态）
    —— 混合围栏下错位：**围栏内的 `##` 被误识别为标题**；
  - `parser/task-parser.ts` **完全没有围栏处理** —— 代码示例里的 `- [ ]` 被当作真实任务
    （直接污染 `parseTaskProgress` 的进度统计）；
  - `validation/divergence-check.ts` 第三份实现（同样的简易翻转缺陷）。
- **改造**：新增 `markFencedLines()` 作为**围栏状态机单一源**（对齐 CommonMark：关闭标记必须同字符
  且不短于开启标记），`parseHeadings` / `parseTasks` / `specs-apply` / `divergence-check` 全部改走它
  —— 三份重复实现收敛为一份。
- **覆盖**：`test/fence-awareness.test.ts`（14 用例：状态机边界 / 标题 / 任务 / spec 段 / 发散段 / 合并）。
- **占位符常量**：本项目主规格 Purpose 占位符已有单一源 `purposePlaceholder(changeName)`
  （`specs-apply.ts`，写入方与检测方共用）；无第二份手写副本，无需额外改造。
- **影响面实测**：`readiness` / `conformance` / `status` 既有断言全部通过（1973 用例全绿），
  围栏遮蔽只减少误报，未改变合规文档的判定结果。

### 3.4 `spec sidecar init` 补 `--json`、CLI 头注释修正等文档/一致性清理 【P0，低成本】

- [ ] `src/cli/index.ts` 文件头注释：spec 子命令 8 → 10（补 `fingerprint` / `migrate` / `conformance`）；
- [ ] `src/core/templates/workflows/spec-propose.ts:218`："四类判定" → "五类判定"；
- [ ] `docs/openspec-comparison.md`：对比基准 v1.12.0 → **2.3.0**，总表 "D1-D9" → "D1-D10"，反向差距 6.x 逐条标注已解决（6.4 已补齐）/ 本方案承接（6.5 → 2.1）/ 有意取舍（6.8）；
- [ ] `spec sidecar init` 增 `--json`（对齐其余子命令契约）；
- [ ] `docs/project/` 知识文档同步（模块与功能点表补 doctor/sync 等新命令）。

### 3.5 明确不实施（记录取舍）

| OpenSpec 能力 | 不实施理由 |
|---|---|
| YAML 外部 schema（artifact-graph 三级解析） | ADR-0001 有意取舍：内置 DAG 更确定、无外部依赖；1.1 只补派生面不改数据源 |
| store（多仓库规划仓）/ workset / context / `.code-workspace` | 本项目无多仓库规划需求；"声明不机械"模式记录备查 |
| 40+ 工具适配器 | 本项目定位 claude/pi/opencode 三宿主；三层解耦（Content/Adapter/invocation 改写）已在 `command-generation/` 具备，扩工具时按此加 |
| CLI 懒加载（`await import()`） | 13 个命令规模收益有限；命令数增长后再评估 |
| 全局技能 scope（global/project） | 现行 `.claude/` 项目级安装模型够用 |
| feedback / onboard 技能 | 无对应需求 |

---

## 4. 实施批次与版本信号

| 批次 | 内容 | 状态 | 版本等级 |
|---|---|---|---|
| **P0** | 3.4 文档/文案清理；1.2 `agent-contract.md` + 诊断信封归一 | ✅ 已完成（`0c8a3c8`，4.19.0） | patch |
| **P1** | 2.1 `spec sync` + `specs-apply.ts` 确定性合并；1.3 `nextSteps`/`editBoundary`；1.1 依赖图派生面 | ✅ 已完成（`7e0a960`，4.20.0） | **minor** |
| **P2** | 3.1 `doctor`；3.2 未知子命令；3.3 fence-aware；2.2 partial-artifact 检查 | ✅ 已完成（`cdda9a2`，4.21.0） | minor |
| **P3** | 1.5 lifecycle 钩子；2.3 router / references 下沉；1.4 project-root guard | ✅ 已完成（1.5 与 2.3 判定不实施；1.4 已补护栏） | patch |

**P3 结论摘要**：
- 1.5 lifecycle：无外部集成需求，**不实施**（落地模式已记录）。
- 2.3 router + references 下沉：技能体积全部在预算内（实测无超标），门清单下沉实测仅省
  约 470 字符且违背「门必须常驻正文」的既有安全契约 → **不实施**（已实验并回滚）。
- 1.4 project-root guard：已在 `spec-propose` Step 2 补「仓库根护栏（强制）」——
  创建前 MUST 确认当前目录是目标项目根，不确定时先询问，**MUST NOT 静默创建 `openspec/`**
  （此前仅靠 `editBoundary.constraints` 的规划期写边界，缺"创建前"这道前置检查）。

每个批次走本项目自身流程：`iagent spec new` → 提案 → 就绪门 → 实现 → 验证 → 归档
（P1/P2 各为独立变更，便于回滚与评审）。

---

## 5. 验收标准（横向）

- [ ] `pnpm build && pnpm test && pnpm lint` 全绿；改模板后 `pnpm generate:skills` 且 `skills-parity` 通过；
- [ ] 新 CLI 命令：注册 + `IAGENT_COMMANDS` + 补全 + `--json` 信封 + e2e 测试四件套齐全；
- [ ] 诊断码全部 snake_case、进 `agent-contract.md` 目录；
- [ ] `version bump` 判定与实际影响面一致（P1 批次为 minor）；
- [ ] `docs/openspec-comparison.md` 基线刷新为 2.3.0，反向差距表状态更新。
