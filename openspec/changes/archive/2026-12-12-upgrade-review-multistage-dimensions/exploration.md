# 探索：code_review 能力（设计 / 实现 / 代码三阶段审查）

> 创建时间：2026-12-12 | 模式：delegated（auto-workflow Phase 1）
> 状态：提示词校验门待确认（`[待确认]` 项见「提示词基线」）

## Background

用户原始诉求（原文）：

> 对项目新增 code_review 能力，code_review 需要包含前后端、数据库、数据安全以及其他通用 review 项目能力；同时需要把 review 可以用于功能设计、实现、及最后的代码 review 中；在 explore、propose、apply 等步骤中就包含 review 能力，使最后完成功能既满足设计、又可以不存在漏洞和安全隐患

已知代码事实（只读扫描，非流程推进）：

- 当前已存在 `iagent_review`（type=`review`，命令 `/iagent:review`），正文五维度：正确性 / 安全性 / 性能 / 可维护性 / 规范符合度（`src/core/templates/workflows/review.ts:27-35`），并含「变更关联检测」与「提案↔实现一致性检查」两个条件步骤（`review.ts:44`、`review.ts:62`）。
- `iagent_proposal_review`（type=`impl`）已有 8 维度完整性检查：参数配置 / 输入输出 / 数据库操作 / 前端交互 / 错误处理 / 日志记录 / 安全性 / 兼容性（`src/core/templates/workflows/proposal-review.ts:494-577`）。
- 编排侧已在实现后强制内联调用 `iagent_review`：`auto-workflow.ts:166-170`（4.5）、`workflow.ts:383-385`（4.4）、`debug.ts:501`（7.3）；证据文件 `review-report.md` 已纳入归档就绪检查（`auto-workflow.ts:179`）。
- 提案侧已有确定性压缩自检 `renderVerifyChecklist({ variant: 'propose-selfcheck' })`（`src/core/templates/verify-checklist.ts:56-63`、`spec-propose.ts:191-193`），验证侧 D1-D10 + B1-B7 单一源在 `verify-checklist.ts`。
- 技能模板注册表共 23 对 skill/command（`test/templates.test.ts:27-28`）；主 SKILL.md 预算 ≤500 行 / ≤20000 字符（`test/skill-size-budget.test.ts`）。
- 项目技能维度体系为 8 维度（`domain` / `architecture` / `data-contracts` / `frontend` / `service` / `integration` / `testing` / `build-release`，`src/core/skill-coverage.ts:19-27`）。

## 项目规则基线

| 源 | 相关性 | 存在 | 读取 | 关键约束摘要 / 不需要读的理由 |
| :--- | :--- | :--- | :--- | :--- |
| `.iagent/config.yaml` | always | 是（主检出 `D:/ai_workspace/MiAgentTools/.iagent/config.yaml`；worktree 因 .gitignore 不含该目录） | 已读 | 技术栈 TS5.9 / Node≥20.19 / Commander14 / Vitest3；分层：模板层→生成层→命令层；im 域约束「零猜测 / 设计先行 / 严格分层 / 四状态 UI」 |
| `CLAUDE.md` | always | 是（`~/.claude/CLAUDE.md` → RTK.md） | 已读 | 仅工具代理约定，无技能模板约束 |
| `AGENTS.md` | always | 是（worktree 根） | 已读 | 修改守则 1-12：模板改后 `pnpm build && pnpm generate:skills`；白名单三层；新增 CLI 命令三处同步；单一源（验证清单 / 规则三层 / spec 模板 / 分支隔离 / 教训库） |
| `.iagent/rules/spec.md` | phase | 是 | 已读 | 变更真源为 Markdown；`iagent spec validate` 校验循环；提案实现前须过 90% 评分门；就绪门五判定；终检顺序 partial→ready→strict→handoff |
| `.iagent/rules/coding-rules.md` | on-demand | 是 | 已读 | 零猜测；设计先行；严格分层；allowedTools 走共享常量；模板改后 build+generate:skills |
| `.iagent/rules/testing-rules.md` | on-demand | 是 | 未读 | 本次为设计阶段；测试框架约束（Vitest 3、沙箱 home、20000ms 超时）在实现阶段读取 |

`iagent rules --json --type spec` 在 worktree 返回 `fallback=true`（worktree 无 `.iagent/`），已按主检出实际规则文件补读并记 WARN；MUST NOT 因此全量读取。

## 项目技能基线

`iagent skills --json --phase design` 在 worktree 返回空 groups（无 `.iagent/`）；主检出配置声明两个 backend 技能：

| 源 | 存在 | 读取 | 完整性 | 关键约束摘要 |
| :--- | :--- | :--- | :--- | :--- |
| `.iagent/skills/backend-design.md` | 是（主检出） | 已读 | 未校验（非 `iagent skills` 输出） | 三层架构；单一真源优先；派生而非复制；扩展点接口化；宿主机制解耦；MUST NOT 硬编码 allowedTools / 重新序列化 YAML / 全量通配委派 |
| `.iagent/skills/backend-implement.md` | 是（主检出） | 已读 | 未校验 | 新增模板成对注册 `WORKFLOW_PAIRS`；产物写 `generatedFingerprint`；改模板后 build+generate:skills；测试不得触碰真实主目录 |

## 提示词基线 (Prompt Baseline)

**原始提示词**: 见 Background 原文。

### 提示词校验结论（1.1.2 门）

- 目标 Goal：✅ 明确（新增审查能力）
- 对象 Object：⚠️ 实质（「code_review 能力」是升级既有 `iagent_review` 还是新增技能未定）
- 范围 Scope：⚠️ 实质（前后端 / 数据库 / 数据安全 / 通用 的维度边界未定）
- 约束 Constraints：✅（AGENTS.md 单一源、白名单、预算已约束）
- 验收 Acceptance：⚠️ 实质（三阶段接入强度与阻断语义未定）
- 歧义 Ambiguity：❌（新技能 vs 升级既有；阶段演进形态）

→ 判定**不明确**，已进入优化流程（门出口：确认 / 修改 / 拒绝 / 显式授权按推断）。

### 【优化后提示词】

**目标**：为 MiAgentTools 建立可在**设计 / 实现 / 代码**三阶段复用的审查能力，覆盖前端、后端、数据库、数据安全与通用工程质量；并在 explore / propose / apply / verify 中被消费，使交付功能同时满足设计意图且无漏洞与安全隐患。

**对象**：技能模板体系（`src/core/templates/**`）、技能注册表与 workflow 配置、编排技能（explore / propose / apply / auto-workflow / workflow / debug / review）、验证清单单一源、allowedTools 白名单、`skills/` 静态快照、测试与文档。

**范围**：

1. **维度目录（单一源）**：通用正确性 / 前端 / 后端（服务端）/ 数据库 / 数据安全 / 通用安全 / 性能 / 可维护性与规范 / 兼容性；按项目类型裁剪适用性（无前端或无数据库的项目标 `not-applicable`，不计分）。
2. **阶段接入**：
   - **设计阶段**（explore + propose）：设计与安全审查镜头 → 探索产物的审查段 + proposal 审查段；提案期为确定性自检，不新增用户门。
   - **实现阶段**（apply）：批次 / 收尾增量审查，P0（正确性 / 安全 / 数据安全）阻断，P1/P2 记录。
   - **代码阶段**（verify / review / 编排 4.4-4.5）：终审报告，P0/P1 阻断归档。
3. **证据与分级**：每条结论带 `文件:行`；分级 P0/P1/P2；报告落盘 `.openspec-tmp/pipeline-<change>/review-report.md`，纳入归档就绪检查。

**约束**：

- 审查维度只在**一处**定义，禁止各技能手写副本
- MUST NOT 改动 D1-D10 编号、90% 阈值与总分公式
- MUST NOT 把 allowedTools 扩大为 `Bash(*)`；新增命令走 `tool-whitelist.ts` 共享常量
- 主 SKILL.md ≤500 行且 ≤20000 字符，细则下沉 `references/`
- 模板改动后执行 `pnpm build && pnpm generate:skills`
- 安全边界：模板与报告不写入凭据值或可利用的绕过细节

**验收**：

- `iagent list` 可见升级后（或新增）的审查能力，`/iagent:review` 可用
- explore / propose / apply / verify 正文均含审查接入点，且有测试守护
- 非适用维度按项目类型标 `not-applicable` 且不计分
- 归档前 review 证据为 `pass | not-applicable` 才放行

**显式待确认项**（本轮门内一并裁决）：
- A. 技能形态：升级既有 `iagent_review` / 新增 `code-review` 技能 / 两者并存
- B. 三阶段接入强度：分级阻断 / 全非阻断 / 全阶段阻断
- C. 维度目录：9 维 + 项目类型裁剪 / 复用 proposal-review 8 维 / 精简 6 维

**确认后的提示词基线**（用户已裁决 A/B/C）：

> 升级既有 `iagent_review`（技能总数保持 23），建立 9 维审查目录（按项目类型裁剪适用性），在 **设计 / 实现 / 代码** 三阶段以**分级阻断**方式接入：设计阶段 P0 阻断、实现阶段 P0 阻断、代码阶段 P0/P1 阻断归档；审查维度由单一源 `src/core/templates/review-dimensions.ts` 定义，证据统一落盘 `.openspec-tmp/pipeline-<change>/review-report.md`（单文件 + `stage` 列）。

> 下游（提案 / 设计 / 规格 / 任务）以提示词基线为唯一语义来源；基线若变更 MUST 回到校验门重新确认。

## 功能流程图

```mermaid
flowchart TD
    N1[N1 解析审查上下文<br/>项目类型 + 规则/技能基线] --> N2[N2 维度适用性裁剪<br/>9 维 × applicable/not-applicable]
    N2 --> S{当前阶段}
    S -->|设计 · explore| D1[N3 设计审查<br/>需求/契约/数据安全镜头]
    S -->|设计 · propose| D2[N4 提案审查<br/>制品级确定性自检]
    S -->|实现 · apply| I1[N5 实现审查<br/>批后增量]
    S -->|代码 · verify/review| C1[N6 代码终审<br/>9 维 + 提案一致性]
    D1 --> G1{N7 分级判定<br/>design: P0 阻断}
    D2 --> G1
    I1 --> G2{N8 分级判定<br/>apply: P0 阻断本批}
    C1 --> G3{N9 分级判定<br/>code: P0/P1 阻断归档}
    G1 --> R[N10 写入 review-report.md<br/>stage 列 + summary]
    G2 --> R
    G3 --> R
    R --> A[N11 归档就绪检查<br/>读 summary]
```

| 节点 | 操作 | 触发条件 | 证据位置 | 异常路径 |
| :--- | :--- | :--- | :--- | :--- |
| N1 | 解析项目类型与规则/技能基线，决定审查上下文 | 审查开始（任一阶段入口） | `src/core/project-scan.ts:47-50`（`scan-baseline.json`）、`src/core/project-type.ts:17-25`；规则三层 `src/core/templates/rule-loading-protocol.ts` | 基线缺失 → 读 `.iagent/config.yaml` context 关键词 → 均无则全部 `conditional` + WARN → N2 |
| N2 | 按 9 维目录判定适用性（`applicable` / `not-applicable` / `conditional`） | N1 完成 | `[新建]` `src/core/templates/review-dimensions.ts`（维度定义 + `resolveReviewApplicability`）| 未知维度 id → 忽略 + WARN，不计入分母 → N3/N4/N5/N6 |
| N3 | 设计阶段审查：对探索产物做需求 / 契约 / 数据安全镜头检查 | 阶段 = explore | `src/core/templates/workflows/spec-explore.ts:527`（1.5.5）、`:1383`（`renderDivergenceSection`）、`[新建]` `renderReviewSection('design')` | 维度不适用 → 记 `not-applicable` 不计分 → N7 |
| N4 | 提案审查：对 proposal/design/specs/tasks 做制品级确定性自检 | 阶段 = propose | `src/core/templates/workflows/spec-propose.ts:191-193`（`renderVerifyChecklist({variant:'propose-selfcheck'})`）、`[新建]` 审查自检项并入 | 制品缺失 → SKIP + WARN，不误判 P0 → N7 |
| N5 | 实现阶段审查：每批完成后的增量审查（只看本批改动文件） | 阶段 = apply，批后 | `src/core/templates/workflows/spec-apply.ts`（批调度 §6 批后收束）、`[新建]` `renderReviewSection('implement')` | 批后编译失败 → 先走编译修复，审查延后（不叠加阻断） → N8 |
| N6 | 代码终审：9 维全量 + 提案↔实现一致性（语义层） | 阶段 = verify / review / 编排 4.4-4.5 | `src/core/templates/workflows/review.ts:13-104`（现有审查）、`:44`/`:62`（变更关联 + 一致性）、`workflow.ts:385`、`auto-workflow.ts:170`、`debug.ts:501` | 无代码改动 → `not-applicable` 留痕直通 → N10 |
| N7 | 设计阶段分级判定（P0 阻断设计确认门；P1/P2 记录） | N3/N4 完成 | `[新建]` 分级规则并入 `review-dimensions.ts`；门语义 `src/core/templates/prompt-gate.ts` | P0 未修复 → 阻断并报告 `文件:行`，同上下文修复 ≤3 → 耗尽暂停 |
| N8 | 实现阶段分级判定（P0 阻断本批；P1/P2 记录） | N5 完成 | `spec-apply.ts` 批次收束段 | P0 未修复 → 暂停本批，MUST NOT 勾选任务，MUST NOT 进入后续批次 |
| N9 | 代码阶段分级判定（P0/P1 阻断归档；P2 记录） | N6 完成 | `workflow.ts:139`（既有 P0/P1 → 回 Phase 4 修复循环 ≤3） | P0/P1 未收束 → `summary: fail`，阻断归档确认门 |
| N10 | 写入 `review-report.md`（`stage` 列 + 固定 `**summary**:` 行） | 任一阶段分级完成 | `[新建]` 报告模板；路径约定 `auto-workflow.ts:179` | 工作区不可写 → 降级系统临时目录 + WARN，MUST NOT 阻断审查本身 |
| N11 | 归档就绪检查只读 `summary` 行 | Phase 5 / 归档前 | `auto-workflow.ts:179`、`workflow.ts:392` | `summary` 缺失或不可解析 → 视为未通过，MUST NOT 归档 |

> 确认后的流程图 = **流程基准**。提案 / 验证阶段发现遗漏节点 MUST 回到 1.5.5 更新并重新确认，MUST NOT 在 tasks.md 静默补节点。

## 需求发散

| 维度 | 结论 | 证据 |
| :--- | :--- | :--- |
| 直接影响 | 6 个模板文件需改正文：`review.ts`（升级 9 维 + 三阶段）、`spec-explore.ts`（设计审查镜头）、`spec-propose.ts`（自检并入）、`spec-apply.ts`（批后审查）、`workflow.ts` / `auto-workflow.ts`（编排措辞对齐 `stage` 列）；新增 1 个维度单一源模块 `review-dimensions.ts` | `src/core/templates/workflows/review.ts:13-104`、`spec-explore.ts:527/1383`、`spec-propose.ts:191`、`spec-apply.ts:280`、`workflow.ts:385`、`auto-workflow.ts:170` |
| 间接影响 | ① `proposal-review.ts` 的 8 维标题段改引用单一源；② `skills/` 静态快照需重新生成；③ `test/templates.test.ts:27`、`template-consistency.test.ts:141/153`、`skills-parity.test.ts:123`、`command-reference-refs.test.ts:273` 均硬编码 23，本变更不新增技能故不变（但需确认）；④ `README.md:197` / `:237` 审查相关描述 | `proposal-review.ts:494-577`、`test/skills-parity.test.ts:123`、`README.md:197/237` |
| 契约影响 | **无破坏性**：`review-report.md` 的 `**summary**:` 行格式保持（`pass\|not-applicable\|fail`），归档就绪检查读取口径不变；新增 `stage` 列属增量列，旧报告仍可被解析（缺列 → 视为 `code` 阶段）。`.iagent/config.yaml` MUST NOT 新增审查配置段 | `auto-workflow.ts:179`（消费侧口径） |
| 同类场景 | ① `debug.ts:501` 的 7.3 已内联调用 `iagent_review`，升级后自动获益；② `spec-verify.ts:30` 的「证据消费」段已有 `conformance-report`/`test-report` 读取范式，可复用同一「读 summary 行」模式接入 review 证据；③ `iagent-review` 指令产物由 `deriveCommandContent` 自动派生，无需手改 | `debug.ts:501`、`spec-verify.ts:20-24`、`src/core/templates/derive-command.ts` |
| 非功能影响 | ① **Token 预算**：`review.ts` 主 SKILL 当前约 91 行（`skills/iagent-review/SKILL.md`），9 维会显著增长 → 须下沉 `references/review-dimensions.md` 并守 ≤500 行 / ≤20000 字符；② **白名单**：审查仍需 `Bash(iagent:*)`、`Read`、`Glob`、`Grep`、`Bash(git:*)`，**不扩大**；③ **提示注入面**：审查报告会引用被审代码，安全边界约束「不写入可利用绕过细节」继续生效（`skill-distill.ts:76` 同款约束）；④ **性能**：实现阶段批后审查须增量（只看本批 diff），禁止全量重扫 | `test/skill-size-budget.test.ts:17-18`、`review.ts` allowedTools、`src/core/templates/skill-distill.ts:76` |

## Analysis

### 能力脉络（初步，待扫描补全）

- 审查能力当前分散在三个技能：`review`（代码）、`proposal_review`（提案质量深度层）、`spec_verify_proposal`（D1-D10 评分门）。
- 探索 / 提案 / 实现三阶段的「审查」目前只有：探索 grill L4-L5 一致性、提案压缩自检（确定性）、实现后 review。**设计阶段没有安全 / 数据安全的审查门**，这是用户诉求的主要缺口。
- 维度定义存在三套并行事实：review 五维、proposal-review 八维、skill-coverage 八维（面向项目技能蒸馏，非审查）。存在「第二份真源」风险，按 AGENTS.md 单一源守则需收敛。

## Codebase Findings

### Discovered Files

- `src/core/templates/workflows/review.ts`：现有代码审查技能（五维 + 变更关联 + 一致性）
- `src/core/templates/workflows/proposal-review.ts`：提案 8 维完整性检查（大量既有 Security / DB / 前端检查项）
- `src/core/templates/verify-checklist.ts`：验证清单单一源（D1-D10 + B1-B7 + propose-selfcheck 变体）
- `src/core/templates/workflows/spec-explore.ts` / `spec-propose.ts` / `spec-apply.ts`：三阶段接入点
- `src/core/templates/workflows/auto-workflow.ts` / `workflow.ts` / `debug.ts`：review 调用与证据门
- `src/core/templates/tool-whitelist.ts`：allowedTools 单点真源（`skillDelegation()`）
- `src/core/skill-coverage.ts`：8 维度项目技能矩阵（审查维度可借鉴但语义不同）

### Identified Symbols

- `getReviewSkillTemplate`（`review.ts:13`）、`getProposalReviewSkillTemplate`（`proposal-review.ts:415`）
- `renderVerifyChecklist` / `VERIFY_DIMENSIONS` / `PROPOSE_SELF_CHECK_ITEMS`（`verify-checklist.ts:24/56/71`）
- `skillDelegation` / `normalizeDelegationSkillId`（`tool-whitelist.ts:85/63`）
- `getSkillTemplates` / `WORKFLOW_PAIRS`（`registry.ts:97/101`）

### Pattern Matches

- 「单一源 + 渲染变体」模式：`verify-checklist.ts`（orchestrator / propose-selfcheck）是本变更最合适的承载范式
- 「阶段接入 + 证据文件 + summary 行」模式：compile/test/conformance/review 四证据（`auto-workflow.ts:179`）

## Questions

<!-- grill 追问与回答在此累积 -->

## 术语表

| 术语 | 定义 | 避免使用 |
|------|------|---------|
| 审查维度（review dimension） | 审查清单的最小可判定单元，含 id、名称、检查项、分级提示与证据要求；本变更定义 R1-R9 | 检查项、检查点（歧义） |
| 审查阶段（review stage） | 审查能力被消费的时点，取 `design` / `implement` / `code` 三值，写入 `review-report.md` 的 `stage` 列 | 评审阶段、review phase |
| 适用性（applicability） | 维度对当前项目的适用判定：`applicable` / `not-applicable` / `conditional`；`not-applicable` 不计入分母 | 启用状态 |
| 分级阻断（graded blocking） | 按阶段设定阻断阈值：design/implement 阻断 P0，code 阻断 P0/P1；P2 仅记录 | 全阻断、硬阻断 |

## 架构决策

无 ADR

理由已复核 ADR 三条件：本变更为模板正文与单一源模块的增量改造，可逆（回滚模板即可），不满足「难以逆转」；无跨文档意外的隐性权衡。

## 边界场景

- [ ] **BS-1 项目类型不适用**：CLI 项目（如本仓库）无前端 / 无数据库 → R2 前端、R4 数据库标 `not-applicable`，分母只计其余 7 维；MUST NOT 因此报 P0。
- [ ] **BS-2 基线缺失**：`.iagent/scan-baseline.json` 不存在（旧装机或 worktree）→ 回退读 `.iagent/config.yaml` 的 context 关键词；仍无 → 全部 `conditional` + WARN，审查照常执行。
- [ ] **BS-3 无代码改动**：纯文档 / 制品变更 → 代码阶段 `not-applicable` 直通，`summary: not-applicable`，MUST NOT 阻断归档。
- [ ] **BS-4 实现阶段与编译门叠加失败**：批后编译失败 → 先走编译修复循环；审查延后到编译通过后，MUST NOT 双重阻断、MUST NOT 跳过审查。
- [ ] **BS-5 报告被人工改写**：`review-report.md` 的 `summary` 行被改成 `pass` 但正文有 P0 → 就绪检查以 `summary` 为准（与既有口径一致），MUST NOT 引入第二份解析真源；如实记录该风险。
- [ ] **BS-6 旧报告无 `stage` 列**：存量 `review-report.md` 缺 `stage` 列 → 视为 `code` 阶段，MUST NOT 判定不可解析。
- [ ] **BS-7 安全敏感发现**：审查发现可利用漏洞 → 报告中只写 `文件:行`、漏洞类别、触发条件类别与修复方向，MUST NOT 写可直接复现的攻击载荷。
- [ ] **BS-8 维度单一源改造后的既有测试**：`proposal-review.ts` 引用单一源导致正文变化 → `test/skills-parity.test.ts` 需重新生成快照，MUST 用 `pnpm build && pnpm generate:skills` 而非手改 `skills/`。

## Decision Process

### Decision: 审查维度真源收敛

**Options Considered**:
- Option A: 三套维度各自保留，新增 code-review 技能带来第四套
- Option B: 新建 `review-dimensions.ts` 单一源，按阶段渲染不同变体，既有 review / proposal-review 逐步引用

**Pros/Cons**:
- Option A: 改动小 vs 四份真源漂移，违反 AGENTS.md 单一源守则
- Option B: 单一源清晰、可被探索/提案/实现/验证四处引用 vs 改动面较大，需同步测试

**Chosen**: Option B（用户裁决「全部引用单一源」）

## Decisions

- **D1 技能形态**：升级既有 `iagent_review`（`iagent_review` → workflow id `review` 不变），**不新增技能**，技能总数保持 23；`/iagent:review` 命令与 `iagent-review` 宿主技能 ID 均不变，避免两套 review 语义并存。证据：`src/core/templates/workflows/review.ts:13`、`src/core/templates/registry.ts:101`。
- **D2 维度目录**：9 维 —— R1 正确性、R2 前端、R3 后端服务、R4 数据库、R5 数据安全、R6 通用安全、R7 性能、R8 可维护性与规范、R9 兼容性；按项目类型裁剪适用性，`not-applicable` 不计入分母。R5（数据安全）与 R6（通用安全）必须分列 —— 用户明确要求「数据安全」独立能力，且二者的修复责任人与验证手段不同（数据分类/脱敏/最小必要 vs 注入/越权/CSRF/XSS）。
- **D3 维度单一源**：新建 `src/core/templates/review-dimensions.ts` 为唯一维度源（维度定义 + 适用性判定 + 分级规则 + 三阶段渲染函数）；`review` 全量引用，`proposal-review` 的 8 维标题段改为「引用维度源 + 保留其专有的合规检查项」，`spec-verify-proposal` 只引用不重写。MUST NOT 在任一技能正文另写维度清单副本。
- **D4 三阶段接入与阻断**：设计阶段（explore 1.5.5 合并呈现 + propose 5.1 自检）阻断 P0；实现阶段（apply 批后）阻断 P0（仅本批）；代码阶段（verify / review / 编排 4.4-4.5）阻断 P0/P1。P2 全程仅记录。
- **D5 证据落盘**：单文件 `.openspec-tmp/pipeline-<change>/review-report.md`，新增 `stage` 列（`design` / `implement` / `code`），每阶段追加行；固定 `**summary**: status=pass|not-applicable|fail, stage=<...>, p0=<n>, p1=<n>, p2=<n>` 行。既有消费侧只读 `summary` 行的口径不变（`auto-workflow.ts:179`）。
- **D6 适用性判定**：优先 `.iagent/scan-baseline.json` 的 `projectType`（v3）→ 缺失则读 `.iagent/config.yaml` 的 `context` 关键词 → 均无则全部 `conditional` + WARN。MUST NOT 每次审查全量扫描代码。
- **D7 设计阶段不新增用户门**：设计审查结论并入既有流程最终确认门（1.5.5）与 propose 的 5.1 压缩自检呈现，MUST NOT 新增停点；门预算不变。
- **D8 不动项**：不改 D1-D10 验证维度编号、不改 90% 阈值与总分公式、不改 `verify-checklist.ts` 的既有变体内容、不扩大 allowedTools、不改 CLI（`src/commands/**`、`src/core/spec/**`）、不新增 `.iagent/config.yaml` 配置段。

## 硬约束

- `review-report.md` 的 `**summary**:` 行 MUST 保持可被既有消费侧解析（`pass|not-applicable|fail` 为 status 首值）— source: D5
- 审查维度定义 MUST 只存在于 `src/core/templates/review-dimensions.ts`，任一技能正文 MUST NOT 另写维度清单 — source: D3
- 设计阶段 MUST NOT 新增用户确认停点（结论并入 1.5.5 与 propose 5.1）— source: D7
- `not-applicable` 维度 MUST NOT 计入评分分母，也 MUST NOT 判为缺陷 — source: D2
- MUST NOT 改动 D1-D10 编号、90% 阈值与总分公式 — source: D8
- 审查报告与模板 MUST NOT 写入凭据值或可直接复现的攻击载荷 — source: D2（安全边界，对齐 `src/core/templates/skill-distill.ts:76`）

## Scope Changes

| 变更时间 | 变更类型 | 变更描述 | 原因 |
|---------|---------|---------|------|
| — | — | — | — |

## Pending (enhanced)

### For Phase 2 Impact Analysis

- `getReviewSkillTemplate`（`src/core/templates/workflows/review.ts:13`）- Priority: HIGH
- `renderVerifyChecklist`（`src/core/templates/verify-checklist.ts:71`）- Priority: HIGH
- `getSpecExploreSkillTemplate`（`src/core/templates/workflows/spec-explore.ts`）- Priority: HIGH
- `getSpecProposeSkillTemplate`（`src/core/templates/workflows/spec-propose.ts:16`）- Priority: HIGH
- `getSpecApplyChangeSkillTemplate`（`src/core/templates/workflows/spec-apply.ts:280`）- Priority: HIGH
- `getAutoWorkflowSkillTemplate` / `getWorkflowSkillTemplate` / `getDebugSkillTemplate` - Priority: MEDIUM
- `WORKFLOW_PAIRS`（`src/core/templates/registry.ts:101`）- Priority: MEDIUM

### Security Concerns

- 审查维度涉及「数据安全」时必须有明确边界：不得把真实凭据 / 可利用绕过细节写入技能模板或报告（对齐 `docs/project/security/安全规范.md`）
- review 技能 allowedTools 不得扩张为 `Bash(*)`；新增扫描命令须走共享常量

### Business Validation

- 审查发现是否阻断：需定义 P0/P1/P2 分级与阻塞语义（用户「不存在漏洞和安全隐患」的验收口径）

### Unresolved Decisions

（已全部裁决，见 `## Decisions` D1-D8）

## 决策树（grill）

- 根决策 D1（技能形态）→ 已裁决「升级 iagent_review」
  - 子决策 D2（维度目录）→ 9 维 + 裁剪
    - 孙决策 D3（单一源范围）→ 全部引用
    - 孙决策 D6（适用性判定）→ 基线 → context → 全条件
  - 子决策 D4（阻断强度）→ 分级阻断
    - 孙决策 D5（证据形态）→ 单文件 + stage 列
    - 孙决策 D7（设计阶段门）→ 不新增停点
- 横切约束 D8（不动项）

## Implementation Deep-Dive

### Design Rationale

<!-- 修改既有 review 技能前需理解其为何只有五维：来源为 improve-verify-review 变更，刻意「扩展不改名、不新增 D 编号、不动白名单」 -->

### Constraints

<!-- 500 行 / 20000 字符主 SKILL 预算；references 下沉；allowedTools 三层；模板改后 build+generate:skills -->

### Trade-offs

无

### Pattern Usage

无

### Historical Context

- `openspec/changes/archive/2026-11-13-improve-verify-review/`：review 五维 + 变更关联 + 一致性检查的来源；明确「不新增维度编号、不改总分公式、不改 CLI」
- `openspec/changes/archive/2026-12-10-add-lesson-capture`：教训库与规则三层分离，可作为「独立加载入口」范式参考

### Implicit Assumptions

- 用户所说「code_review 能力」不是要一个新命令名，而是审查覆盖面的实质提升 —— 已由 D1 裁决确认（升级既有 `iagent_review`）。
- 用户接受「审查维度按项目类型裁剪」（CLI 项目不会有前端 / 数据库维度）—— 已由 D2/D6 确认。
