/**
 * impl 类型技能模板：一站式引导工作流（探索→提案→验证→实现→归档）。
 * 引导式工作流 —— 结构化探索（grill 追问 L1-L5）→ 提案委派生成 → 主 agent 单轮内联验证与证据
 * → 实现（委派 spec_apply）→ 归档（主 agent 内联 skill 调用 spec_archive）。合并自原 iagent_full_workflow。
 */
import type { SkillTemplate, CommandTemplate } from '../types.js';
import { deriveCommandContent } from '../derive-command.js';
import { GATE_PROTOCOL_PREAMBLE, renderGateWhitelistSection } from '../prompt-gate.js';
import { CODEGRAPH_MCP, skillDelegation } from '../tool-whitelist.js';
import { renderCodegraphReleaseProtocol } from '../codegraph-protocol.js';
import { VERIFY_THRESHOLD, renderVerifyChecklist, renderVerifyThreshold } from '../verify-checklist.js';
import {
    GATE_SKIP_IDS,
    LEGACY_AUTO_MODE_PARAM,
    renderDelegationModeOption,
    renderGateSkipOption,
} from '../../host-orchestration/delegation-contract.js';

const VERIFICATION_PROTOCOL_FULL = `### 3.1 自动执行验证（无用户询问）

**⚠️ 验证现为自动执行——不再出现用户选择询问**

全部制品在 Phase 2.5 生成并校验后，系统 MUST 不询问用户直接自动进入 Phase 3 验证：

1. **跳过按方式区分的提示** — 不展示 "Propose 方式一步生成，建议运行验证" 或 "已通过逐步迭代创建，验证可选"
2. **跳过用户选择** — 不询问 [立即验证] / [跳过验证]
3. **直接执行** — 进入 3.2 验证执行

### 3.2 验证执行（主 agent 内联，单轮）

**执行方式（强制）**：本阶段由**主 agent 内联**执行，**一次**完成下列合并清单，返回 \`executionMode=inline\` / \`independence=self\`；MUST NOT 派生 \`iagent_spec_verify_proposal\` / \`iagent_proposal_review\` 验证子代理（兼容窗内旧 \`subagent\` 回执记 deprecation WARN）。

${renderVerifyChecklist()}

**证据契约（强制）**：每条结论 MUST 带 \`文件:行\` 或制品章节锚点；**无证据的结论 MUST NOT 计入通过**（标为「缺证据」）。报告 MUST 落盘 \`.openspec-tmp/pipeline-<change-name>/verify-report.md\`；回执记 \`executionMode=inline\` / \`independence=self\` / \`readScope\`。

**任务跟踪清单**（主文件引用本文件时逐项加入宿主待办工具；无待办工具时以文字清单跟踪）：

\`\`\`
- [ ] Phase 3: D1-D10 + B1-B7 清单（内联）
- [ ] Phase 3: 逐项证据核对（文件:行 / 章节锚点）
- [ ] Phase 3: 验证报告落盘 verify-report.md
\`\`\`

### 3.3 量化评分报告

展示带评分的验证结果：

\`\`\`
## Verification Report

| Dimension | Coverage | Status |
|-----------|----------|--------|
| D1: Requirements | 85% | PASS |
| D2: Technical | 90% | PASS |
| D3: Tasks | 100% | PASS |
| D4: Boundaries | 70% | FAIL |
| D5: Pending | 100% | PASS |
| D6-D10: 条件维度 | N/A | SKIP（无触发） |

**Overall Score**: 89%
\`\`\`

评分口径（${renderVerifyThreshold('统一')}阈值——此前的 70%/90% 双档已移除）：
- ≥${VERIFY_THRESHOLD}%：质量达标，可进入实现（PASS——按 3.5 收束进入实现 + 测试桥）
- <${VERIFY_THRESHOLD}%：实现前需修订（FAIL——按 3.6 自动修复）

### 3.4 技术栈检测

从 \`openspec/config.yaml\` 的 context 字段检测技术栈：

\`\`\`bash
# Read config.yaml and parse context field
# Match keywords: TypeScript, Java/JSP, Python, Go, Rust
\`\`\`

检测到技术栈时：**直接执行技术栈专项校验**（不再询问），并在验证报告中说明已校验的项目。
> 例：检测到 [TypeScript] → 直接应用 TypeScript 专项规则，报告「技术栈专项校验：已执行（TypeScript）」

### 3.5 验证通过 → 收束并进入 Phase 3.7 交付桥

当全部清单项 PASS（≥${VERIFY_THRESHOLD}%，含 B1-B7 边界清单）时：

1. **深度复查已并入同一轮** — B1-B7 边界清单与 D1-D10 在**同一次内联验证**中完成，MUST NOT 另起 \`iagent_proposal_review\` 子代理，也不存在第二次独立复查轮次
2. 深度复查结论作为验证报告的一部分展示（每条结论附 \`文件:行\` 或章节锚点）
3. **报告落盘** — 验证报告写入 \`.openspec-tmp/pipeline-<change-name>/verify-report.md\`，回执记 \`executionMode=inline\` / \`independence=self\` / \`readScope\`
4. **无证据不计分** — 缺少证据的结论标为「缺证据」且 MUST NOT 计入通过；整体不得据此判定 PASS

5. **收束 —— 进入实现 + 测试桥前置** — 验证 PASS 后本阶段**不停顿**：把「提案摘要 + 验证评分与证据摘要 + 深度复查清单结论」交给 Phase 3.7 的实现 + 测试桥。需求文档桥已整体移除，MUST NOT 展示文档选项、MUST NOT 委派需求文档技能；验证 FAIL、重验循环中或证据不完整时 MUST NOT 进入实现桥。
   - 验证阶段由主 agent 内联执行；回执含 \`score\` / \`reviewSummary\` / 可选 \`reportPath\`
   - **自动修复后重建包**：若验证阶段自动修复改动制品，MUST 在验证通过后按新 \`sourceFingerprint\` 重建 handoff 包一次；重建失败 → \`incomplete\`，MUST NOT 进入 Phase 4

### 3.6 验证失败 → 同上下文自动修复并重跑

**FAIL 时不进入实现桥。** 仅在修复后经重新验证通过时才进入 Phase 3.7 实现 + 测试桥。

任一清单项 FAIL（<${VERIFY_THRESHOLD}%）时，系统 MUST 在**同一主上下文**内自动修复：

1. **自动生成修复建议**：
   - 对每个 FAIL 项生成具体修复项（缺失场景、未完成小节）
   - 示例：D4 缺失边界场景 → 在 specs 中补充 Scenario

2. 用 Edit 工具把修复**应用到制品文件**

3. 修复应用后**按 \`fixDiff\` 只重跑受影响清单项**（MUST NOT 重读未改动制品或从头全量重读，MUST NOT 新开验证代理）；循环上限 3 次

4. **展示修复摘要**：
   \`\`\`
   ## Auto-Fix Applied
   - D4: Added 2 boundary scenarios to specs/auth/spec.md
   - D1: Added 1 requirement scenario to specs

   Re-running affected checks in the same context...
   \`\`\`

5. **重跑通过**：进入 3.5（收束并进入实现 + 测试桥）
6. **重跑仍失败或循环超限**：暂停并展示剩余问题与证据缺口（无跳过直接 apply 的路径）：
   > [1] 手动编辑 — 自行修复制品
   > [2] 返回探索 — 补充缺失决策
   > [3] 查看详细差异报告

---
`;

/** 探索→提案纸迹衔接全文（写入 references/paper-trail-handoff.md；主文件仅保留索引句，保证 ≤500 行） */
const PAPER_TRAIL_HANDOFF_FULL = `### 探索→提案纸迹衔接（编排口径）

- **唯一过桥载体**：\`exploration.md\` 是探索阶段进入提案阶段的唯一过桥载体。Phase 2 委派 MUST 传 \`explorationFile\`，MUST NOT 以父级对话摘要、回执正文或临时记忆替代。
- **字段原样透传**：探索回执的 \`flowBaselineConfirmed\` 与 \`paperTrailStatus\` SHALL 由父级原样记录并透传，MUST NOT 被改写；字段缺失时 MUST NOT 静默补默认值。
- **父级复核纸迹自证**：收到 \`paperTrailStatus=complete\` 时，父级 SHALL 至少核对一次 \`exploration.md\` 的 Decisions / 术语表 / ADR 三项确实存在或有显式「无」字面量；核对不一致时 SHALL 记 WARN 并按实际值透传，MUST NOT 静默采信子级自证（复核纠偏不等于改写子级值）。
- **唯一停点不变**：纸迹校验 MUST 在探索的流程最终确认门之内完成，MUST NOT 在 Phase 2 追加第二次用户停顿，MUST NOT 因 \`paperTrailStatus=incomplete\` 自动阻断管线（由流程门内的用户处置决定）。
- **实现细节透传**：\`exploration.md\` 的 \`## 功能实现细节\` 段（若存在）同样纳入探索→提案过桥内容并原样透传；缺失时记 WARN 按「无」处理，不阻断、不新增门。
- **只读消费**：\`spec-verify\` / \`spec-apply\` / \`spec-archive\` 只读复用 handoff 包 \`## 硬约束\`；\`## 阶段结论\` 的追加只由具备 \`Write\` 权限的 apply / archive 执行（verify 只读，不声称已追加）。
`;

/** 实现后 review 环节细则（写入 references/review-protocol.md；主文件仅保留骨架指针，保证 ≤500 行） */
const REVIEW_PROTOCOL_FULL = `### 实现后 review 环节（4.4 细则）

- **调用形态**：由主 agent 内联调用 \`iagent_review\` skill（\`executionMode=inline\` / \`independence=self\`，self 记 WARN），MUST NOT 派发子代理；review 检查功能实现完整度（规格→实现对照、缺口行为、明显缺陷），MUST NOT 重复 spec_verify 的一致性清单。
- **报告落盘（强制）**：结论写入 \`.openspec-tmp/pipeline-<change-name>/review-report.md\`，文末汇总行 \`**summary**: status=pass|not-applicable|fail, stage=..., p0=<n>, p1=<n>, p2=<n>\`（**status 为首值**，既有消费侧按首值解析的口径不变）；报告纳入归档桥前置（5.1 就绪检查读取其一）。
- **问题分级与预算**：P0/P1 → 回 Phase 4 修复循环（与编译 / 测试共用既有 ≤3 预算）后重跑 review，3 次耗尽仍未收束 → 暂停并报告；未收束（\`fail\`）MUST NOT 进入 5.1 归档确认门。P2 → 记录到 review 报告，不阻断流程推进。
- **not-applicable 直通**：变更范围无代码改动（纯制品 / 文档变更）→ review 判定 \`not-applicable\` 并留痕，直接进入 Phase 5。
- **降级二分（strict / 显式 degraded）**：\`iagent_review\` 不可用（宿主不支持内联调用且未经显式 degraded 协商）→ strict 阻断并报告，记录「本阶段未发生内联技能调用」，MUST NOT 静默跳过、MUST NOT 伪装为「已审查」；仅宿主显式协商 degraded 时才降级为本地深度复查 + WARN 透明记录。
`;

export function getWorkflowSkillTemplate(): SkillTemplate {
    return {
        name: 'iagent_workflow',
        description: '一站式引导工作流：从探索到归档。创建持久化探索文件，追问澄清直至明确（grill-with-docs、L1-L5 逐级门），由主 agent 内联执行制品生成（iagent_spec_propose），主 agent 单轮内联验证（D1-D10 + B1-B7 + 证据），再内联实现（iagent_spec_apply）并内联归档（iagent_spec_archive），阶段间以确认桥衔接。当用户需要带追问（grill-with-docs）问答与自动质量验证的引导式端到端管道时使用；触发词"一站式引导工作流 / guided workflow / workflow from exploration / 引导式全流程"；NOT for 全自动无门管道（改用 iagent_auto_workflow）、单一阶段探索（改用 iagent_spec_explore）或调试（改用 iagent_debug）。',
        instructions: `
**适用项目护栏（impl 域蒸馏，见 .iagent/rules/coding-rules.md）。** 未定义项标 **[待确认]**，禁止猜测。

一站式引导工作流（探索 → 归档），内置验证与确认桥。

**Input**: \`/iagent:workflow\` 之后的参数是用户的主题描述（想构建什么）。

本工作流将引导你完成：
1. **探索阶段** - 持久化探索文件 + grill-with-docs 追问
2. **提案阶段** - 创建变更并生成全部制品
3. **验证阶段** - 主 agent 单轮内联质量校验（D1-D10 + B1-B7）+ 证据
4. **实现阶段** - 实现 + 测试桥（实现方案 + 测试计划预告）→ 委派 iagent_spec_apply（条件测试子阶段）
5. **归档阶段** - 确认桥 → 委派 iagent_spec_archive

阶段之间直接推进（无委派断层），验证通过后委派阶段实现与归档，阶段间以确认桥保证完整性。区别于 iagent_auto_workflow（全自动无门）。

${GATE_PROTOCOL_PREAMBLE}

${renderGateWhitelistSection()}

**handoff 包（跨阶段只读复用）**：\`iagent_spec_propose\` 在 Phase 2 定稿时产出 \`.openspec-tmp/pipeline-<change-name>/handoff-pack.md\`；Phase 3 / 4 / 5 的阶段入口读取该包（\`sourceFingerprint\` 与制品不一致 → 重建 + WARN），各阶段收尾只向 \`## 阶段结论\` 追加一行（\`phase\` / \`status\` / \`artifact\` / \`nextAllowed\`）；MUST NOT 另立包格式或重产整包。\`exploration.md\` 是探索→提案阶段的**唯一过桥载体**（Phase 2 委派 MUST 传 \`explorationFile\`，MUST NOT 以对话摘要 / 回执正文替代）；\`flowBaselineConfirmed\` / \`paperTrailStatus\` 原样透传（MUST NOT 补默认值），父级复核纸迹自证（MUST NOT 静默采信子级自证）与唯一停点口径见 \`references/paper-trail-handoff.md\`；包内 \`## 硬约束\` 为并列节、只读复用。

**执行方式与增量复验（强制）**：分级执行：Phase 1 / Phase 2 提案 / Phase 3 验证 / Phase 4 实现 / Phase 5 归档均由主 agent 内联（\`executionMode=inline\`）；仅 \`spec-bulk-archive\` 内部并行单元保留子代理。验证**一次**完成（合并 D1-D10 + B1-B7 清单），MUST NOT 派生验证子代理。兼容窗：propose / apply / verify / archive 的旧 \`subagent\` 回执记 deprecation WARN 并允许推进，下个 major 收紧。增量复验：验证 FAIL 后**在同一主上下文**按 fixDiff 增量重跑清单（≤3 次），禁止新开验证代理、禁止重读未改动制品与全量重读；禁止 resume 充当复验（contextReplay=true 记 WARN）。只读验证以固定清单 + 每条结论 \`文件:行\` 证据 + 报告落盘承担可信度。iagent_test 为 Phase 4 条件子阶段（主 agent 内联调用）。内联执行前先读 handoff 包「## 制品清单」并按锚点增量读取，回执写 readScope；「## 阶段结论」5 列（tokens 可用时填 tokens=<数值>，不可得填 —）。

## Phase 1: 探索（委派 iagent_spec_explore，交互阶段）

Phase 1 SHALL 由主 agent 内联委派阶段 \`iagent_spec_explore\`（传 \`${renderDelegationModeOption('delegated')}\`）执行强制检查点体系探索（强制建探索文件、**项目规则基线**、**项目技能基线**、提示词校验门、CONTEXT.md 检查、CodeGraph 基础扫描含多项目派发与深度分析、L1-L5 grill 追问、功能流程图与流程最终确认门、聚合一致性门、探索完成检测），MUST NOT 内联执行探索逻辑。探索是**交互阶段**，MUST NOT 放入隔离子代理（提示词门 / 流程门需与用户交互）；回执 SHALL 携带技能基线状态（\`## 项目技能基线\` 是否存在 / 完整性），供 propose 与实现阶段读取；基线段出现覆盖缺口时回执 SHALL 同时透传覆盖缺口计数（\`coverage.missing\` / \`coverage.legacy\` 条数，缺失维度名一并列出），MUST NOT 只写「已建立基线」而丢弃缺口 —— 缺口非阻断（MUST NOT 中止阶段推进），但 MUST 在后续阶段回执中保持可见。

委派完成后 SHALL 消费 \`iagent_spec_explore\` 输出的**结构化 handoff**（探索文件路径、提示词基线、流程基准确认状态 \`flowBaselineConfirmed\`、Pending 影响符号），并**在同一用户回合内**推进 Phase 2 —— 回执是中间状态，MUST NOT 以回执结束回合。

**Stage Envelope**：委派时只传路径与结构化字段（\`changeName\` / \`explorationFile\` / \`configPath\` / \`rulesPath\` / \`mode\` / \`resume\`），MUST NOT 内联制品正文或完整 SKILL.md。

**退出守卫**：被委派的 \`iagent_spec_explore\` 完成后 MUST NOT 自行进入提案或实现；阶段完成判定与推进主权归编排器。

## Phase 2: 提案

**⚠️ Phase 1 完成后本阶段立即开始 —— 不停顿、不宣告、不向用户提问。** 下一个动作 MUST 是 Phase 2.0 预迁移验证，MUST NOT 输出「探索完成」类单独消息等待确认。**worktree 约定**：Phase 2 propose 在制品生成开始时创建 worktree（\`iagent git worktree --create <change-name> --branch iagent/<change-name> --json\`，见 \`iagent_spec_propose\` 的 worktree 准入），Phase 2 → Phase 5 全程复用同一 worktree（MUST NOT 重复创建）；worktree 建立后流程内全部读写与命令 cwd 以 handoff \`## 分支状态\` 的 \`worktreePath\` 为根，\`.openspec-tmp/\` 证据落在 worktree 内；无 Git / 创建失败 → \`branchMode=none\` + WARN 在主工作区照常。

**任务跟踪**：把 Phase 2 事项加入宿主待办工具（可用时）或文字清单：
\`\`\`
- [ ] Phase 2: 预迁移验证
- [ ] Phase 2: 委派 iagent_spec_propose 生成全部制品
\`\`\`

### 2.0 预迁移验证（强制检查点）

**⚠️ 强制：Phase 2 推进前必须完成迁移验证**

在创建变更目录并迁移探索文件之前：

#### 验证步骤

1. **检查探索文件是否存在**
   \`\`\`bash
   # Read exploration.md from openspec/explorations/
   # If file missing, system MUST warn user
   \`\`\`

2. **CONTEXT.md 校验（强制检查点）**
   - 检查 \`openspec/CONTEXT.md\` 是否存在
   - 已存在时：校验 exploration.md 术语表中的全部术语都在 CONTEXT.md 中
     - 写入前 MUST 先读 CONTEXT.md；同名术语定义不一致时 MUST 显式裁决（更新定义，或保留旧定义并标注「已过时（由 <change-name> 取代）」）；MUST NOT 静默追加第二条同义条目；若有术语缺失，自动同步
   - 不存在时：从 exploration.md 的术语表段自动生成
     - 创建 \`openspec/CONTEXT.md\`，写全已消解的术语
   - **兼容（Task 12.1，已收窄）**：若探索文件不存在（经 1 次路径解析重试后），记录 WARN 日志"跳过 CONTEXT.md 检查：无探索文件"并**仅**跳过 CONTEXT.md 检查。该跳过不豁免委派的 spec_explore 聚合一致性门。
   - 记录："CONTEXT.md 已校验/已创建 — <N> 个术语"

3. **校验文件内容**
   - 检查文件是否含最低必需小节（Background、Decisions）
   - 若小节缺失，向用户告警并给出恢复选项

4. **处理文件缺失**
   - **选项 A**：依据探索记忆新建文件
   - **选项 B**：中止迁移并返回探索
   - 用户 MUST 先选定再推进

#### 迁移失败恢复

**迁移失败时**：
- 保留源文件（失败路径上 MUST NOT 删除它）
- 清理残缺的目标文件
- 报告错误并给出具体失败原因
- 提供重试或手动迁移指引
- 记录失败以便用户追踪

**失败处理流程**：
\`\`\`
1. Source file locked → Unlock or retry
2. Permission denied → Request permissions or manual migration
3. Disk full → Clean up space or manual migration
4. Network error → Retry or manual migration
\`\`\`

**强制检查点**：
- 无有效迁移时，系统 MUST NOT 进入制品生成
- 迁移失败时，系统 MUST 保留源文件
- 用户 MUST 被告知迁移状态与任何错误

#### 影响面触发检测

读取 exploration.md 的 Pending 段：
\`\`\`
If "### For Phase 2 Impact Analysis" section exists AND has symbols:
  Run impact analysis directly (no prompt)
\`\`\`

#### 影响分析自动执行

> "在探索文件中发现可做影响分析的符号——自动运行影响分析。确保制品包含影响面上下文。"

Pending 段含符号时，影响分析始终运行，不询问用户。

#### 影响分析执行（五维扩面）

**一次广查询 + 分维归集（强制，禁止逐维重复调用）**：以一次 \`codegraph_explore\` 广查询（主题合并、\`maxFiles\` ≤ 12）获取符号、文件与调用链，再按五维归集 —— MUST NOT 为每个维度单独发起查询（重复查询是 CodeGraph busy 排队的主要来源）。\`codegraph_impact\` 为可选增强（宿主暴露时使用），缺失或 busy 耗尽时降级 Grep 估算并记 WARN，MUST NOT 阻塞提案。

五维（镜头定义单一源见 \`src/core/templates/divergence.ts\`）：**直接影响** / **间接影响**（共享工具 / 数据模型 / 配置 / 公共组件 / 既有调用方）/ **契约影响**（API / CLI / 事件 / DB schema / 文件格式，含向后兼容）/ **同类场景**（同一模式的其它调用点）/ **非功能影响**（性能 / 并发 / 权限 / 可观测性 / 多语言与多平台）。

**来源优先**：探索产物已含经用户确认的影响面结论（分布在 \`## Decisions\` / \`## 边界场景\` / \`## Pending\`）时，MUST 以其为基线做增补，MUST NOT 重新发散或改写既有条目。

**CodeGraph 任务后状态归还**：任务操作完成后执行一次 \`iagent codegraph cleanup --json\` 并记录结果（完整协议见 \`references/codegraph-release.md\`）。

**影响面结果结构**：
\`\`\`
{
  risk: "HIGH" | "MEDIUM" | "LOW" | "CRITICAL",
  summary: { directCallers, processesAffected, modulesAffected },
  affected_processes: [...],
  affected_modules: [...],
  byDepth: {
    d1: [direct callers],
    d2: [indirect callers],
    d3: [transitive callers]
  }
}
\`\`\`

#### 落盘影响面结果

为制品生成存好结果：
- \`proposal.md\` 的 Impact：\`### Impact Analysis\` 符号级表 + \`### 直接影响的文件\`（影响承接）
- \`design.md\` 的 Context：架构影响小节
- tasks.md：包含 ### Caller Updates 小节

#### 影响面跳过处理

若未发现影响面符号：
- 不带影响面小节继续生成制品
- \`proposal.md\` 的 Impact / \`design.md\` 与 \`tasks.md\` 不含 Impact 内容

#### 直接转入委派提案生成

**⚠️ 复杂度评估与生成方式选择已从 Phase 2 移除。**

Phase 2.0 影响面分析完成（或跳过）后：
- 直接进入 Phase 2.3：委派 iagent_spec_propose（\`${renderDelegationModeOption('delegated')}\` + exploration-file）完成迁移与制品生成
- 不要计算复杂度评分，也不要展示生成方式选项
- 逐步式创建在本工作流之外仍可用（通过 iagent spec new）

**强制检查点**：
- 系统 MUST NOT 提示用户选择生成方式
- 系统 MUST NOT 展示复杂度评估结果
- 系统 MUST 从 Phase 2.0 直接推进到 Phase 2.3 的委派

### 2.3 提案生成（委派 iagent_spec_propose，自动阶段）

Phase 2.0 预迁移验证与影响分析完成后，探索文件迁移与全部制品生成（proposal.md / specs/**/*.md / design.md / tasks.md）SHALL 由主 agent 内联执行阶段 \`iagent_spec_propose\`（传 \`${renderDelegationModeOption('delegated')}\` + \`exploration-file=<Phase 1 探索文件路径>\`）完成；MUST NOT 派发 \`Agent\` / \`Task\` 子代理（兼容窗内旧 subagent 回执记 deprecation WARN）。制品生成遵循**项目规范** \`.iagent/rules/spec.md\` 的制品协议要点（Markdown-first 共享协议；该文件缺失时以 spec_propose 的内联要点为准并记 WARN，MUST NOT 阻断）。规则注入、schema 验证与 CLI 降级由 \`spec_propose\` 承担。

**Stage Envelope**：只传 \`changeName\` / \`changeRoot\` / \`explorationFile\` / \`handoffPackPath\` / \`mode\` / \`resume\` / \`configPath\` / \`rulesPath\`；MUST NOT 内联制品正文或完整 SKILL.md。子代理先读 handoff 包（若已存在），再按需增量读取探索文件。

**回执续跑**：子代理回执 SHALL 含 \`changeName\` / \`artifacts\` / \`applyReady\` / \`explorationFile\` / \`handoffPackPath\` / \`sourceFingerprint\` / \`readiness\`；父级校验通过后**在同一用户回合内**进入 Phase 3。**就绪门控（强制）**：\`readiness.status\` MUST 为 \`pass\` 才能推进；\`fail\` → 回 Phase 2 就地修复后重跑（不新增用户门）。回执缺 \`readiness\` 字段时 MUST 自行运行 \`iagent spec validate --change "<name>" --ready\` 复核，MUST NOT 默认视为通过。

**退出守卫**：被委派的 \`iagent_spec_propose\` 完成后 MUST NOT 自行进入实现或推进阶段；阶段推进主权归 \`iagent_workflow\`。

## Phase 3: 验证（主 agent 内联，单轮）

**⚠️ 提案制品生成完成后本阶段立即开始 —— 不停顿、不宣告、不向用户提问。**

**执行方式（强制）**：Phase 3 SHALL 由**主 agent 内联**执行**一次**验证并返回 \`executionMode=inline\` / \`independence=self\`；内联验证**合并两份清单**：D1-D10 核心维度（含 D6-D10 条件维度）+ B1-B7 边界清单。MUST NOT 再分别派生 \`iagent_spec_verify_proposal\` 与 \`iagent_proposal_review\` 两个验证子代理；兼容窗内旧的 \`subagent\` 回执记 deprecation WARN 并允许推进（下个 major 收紧为仅 \`inline\`）。被委派的 spec_propose 已抑制自身的 Phase 3 以避免重复评分。

**证据与复跑（强制）**：每条结论 MUST 带 \`文件:行\` 或制品章节锚点，**无证据的结论 MUST NOT 计入通过**；报告 MUST 落盘 \`.openspec-tmp/pipeline-<change-name>/verify-report.md\`，回执记 \`readScope\`。FAIL 后在**同一主上下文**按 \`fixDiff\` 只重跑受影响清单项（≤3），MUST NOT 新开验证代理、重读未改动制品或全量重读；读取范围 MUST FIRST 取 handoff 包「## 制品清单」并按锚点增量读取。

**任务跟踪**：把 Phase 3 事项（D1-D10 + B1-B7 清单 / 逐项证据核对 \`文件:行\` / 验证报告落盘）加入宿主待办工具（可用时）或文字清单（逐项清单见 \`references/verification-protocol.md\`）。

全部制品在 Phase 2.5 生成并校验后，自动进入 Phase 3 验证。

> **Phase 3 细则下沉**：自动执行、量化评分、技术栈检测、通过/失败处理见 \`references/verification-protocol.md\`；执行 Phase 3 前 MUST 先 \`Read\` 该文件。

## Phase 3.7: 实现 + 测试桥（强制检查点）

**⛔ GATE: 实现 + 测试桥（强制停止，单一阻塞门）** — 内联验证（D1-D10 + B1-B7 清单）收束后，**一次呈现**「提案摘要 + 验证评分与证据摘要 + 深度复查清单结论 + 实现方案 + 测试与一致性门预告」，等待用户**一次确认**后进入实现。预告 MUST 说明：实现后将执行**自动单测补齐**（\`testGate.autoGenerate\` 默认 true）、范围内测试门、**实现一致性门**与三类证据判定；任一失败会阻断归档。需求文档选项已移除；本桥 MUST NOT 提供文档生成选项，MUST NOT 在实现阶段再设第二个确认门。

- 就绪检查：proposal.md / design.md / specs/**/*.md / tasks.md 齐全；验证 PASS（≥${VERIFY_THRESHOLD}%）；深度复查清单（B1-B7）完成；apply instruction 状态 = ready（\`iagent spec instructions apply --change "<name>" --json\`；CLI 不可用读 tasks.md 推断）
- **三出口（一次呈现，禁止拆成多次停顿）**：① 确认 → 进入 Phase 4（含条件测试生成）；② 修改 → 回 Phase 2 调整制品或回 Phase 1 补决策，MUST NOT 进入实现；③ 拒绝 → 记录未确认状态并停止，不进入实现
- **FAIL 不进入实现**：验证 FAIL、重验循环中或深度复查未收束时 MUST NOT 呈现本桥
- 交付桥确认后 MUST 先写门账本再委派（见 Phase 4 首段）

---
## Phase 4: 实现（委派 iagent_spec_apply）

**⚠️ Phase 3.7 交付桥确认后本阶段立即开始 —— 不停顿、不宣告、不向用户提问。** MUST NOT 再输出对该技能的调用确认询问（确认已由 3.7 交付桥承载）。**worktree 复用**：本阶段只读复用 Phase 2 创建的 worktree（\`worktreePath\` 取自 handoff \`## 分支状态\`），MUST NOT 重新创建或覆盖；apply 的 worktree 准入对同一 \`<change-name>\` 幂等复用同一目录与分支，后续读写与命令 cwd 以 \`worktreePath\` 为根。

**门账本写入（U4，委派前强制）**：交付桥确认实现后**立即**把门承载 id \`design-confirmation\` 写入变更级 handoff 包 \`.openspec-tmp/pipeline-<change-name>/handoff-pack.md\` 的 \`## 已确认门\` 段（Markdown 表格行 \`| design-confirmation | verify |\`；只追加、不改写既有条目），并在**委派前校验该段与条目存在**：

- 写入失败或校验失败（工作区不可写 / 文件写入异常 / 段缺失）→ **停止并报告期望路径与原因，MUST NOT 委派**（禁止出现「既无参数也无账本」的静默跳过）
- 账本条目 MUST NOT 超出本阶段回执 \`confirmedGates\` 声明的已确认门；本阶段回执 SHALL 携带 \`confirmedGates: ['design-confirmation']\`
- 条目取值 MUST 收敛到 \`GATE_SKIP_IDS\`（门承载语义）—— MUST NOT 写入父级阶段门 id（\`implementation-bridge\` 不在域内，写入即触发 \`invalid-receipt\`）
- 账本路径由 change-name 确定性派生（\`.openspec-tmp/pipeline-<change-name>/handoff-pack.md\`），MUST NOT 作为委派参数键传入

**由主 agent 内联执行 \`iagent_spec_apply\` 技能**实现（MUST NOT 派发 \`Agent\` / \`Task\`；兼容窗内旧 subagent 回执记 deprecation WARN）：
- 传入 change-name + Stage Envelope（handoff 包路径 / 门账本 / \`resume\`）+ \`${renderGateSkipOption(GATE_SKIP_IDS)}\`（门承载参数：跳过 apply 内部的设计确认门——确认已由 Phase 3.7 交付桥承载，避免重复确认；\`${LEGACY_AUTO_MODE_PARAM}=true\` 为兼容等价写法）
- \`gate-skip\` 是**主通道**（权威），门账本是参数丢失时的**兜底**；两者皆缺时被委派 apply 的设计确认门照常触发，MUST NOT 静默跳过
- 该参数**仅**跳过设计确认门；测试执行门、范围蔓延确认与共享资源协议照常生效
- apply 内部完成：分层代码生成（Entity/DTO → Mapper/DAO → Service → Controller）、tasks.md 勾选更新、编译检查
- 后端架构规则由 apply 按 \`.iagent/rules/coding-rules.md\` 自行处理，workflow 不干预
- **回执续跑**：子代理回执 SHALL 含 \`tasksCompleted\` / \`compileResult\` / \`receipts\` / \`confirmedGates\` / \`skillsRead\` / \`skillsReadDimensions\` / \`skillsIncomplete\`；父级校验通过后**在同一用户回合内**进入条件测试 / 实现验证，MUST NOT 以回执结束回合；\`skillsRead\` 缺字段或未覆盖配置中 implement|both 技能时记 WARN 并回 Phase 4 补齐，MUST NOT 伪造读取

### 4.1 测试与一致性门（由 apply 承载，父级只读证据）

- apply 内部执行 Step 8.11 自动单测补齐（\`testGate.autoGenerate\` 默认 true；先消费 \`[测试]\` 任务，只补缺口）、Step 9 测试门与 Step 9.7 一致性门；父级 MUST NOT 另起测试生成、重跑命令或另立判定（计划已在 Phase 3.7 预告，不再设门）
- 只读 \`.openspec-tmp/pipeline-<change-name>/test-report.md\` 与 \`.openspec-tmp/pipeline-<change-name>/conformance-report.md\` 的 \`**summary**:\` 行：测试 \`pass\` / \`not-applicable\` / \`disabled\`、一致性 \`status=pass\` 放行；\`fail\` / 缺失 / 无法解析 → 回 Phase 4
- 不测判定、补测关闭与回执 \`rulesRead\` 覆盖 MUST 留痕；未覆盖规则源按 \`fail\` 处理

### 4.2 实现错误处理

- 编译失败（apply 自动修复 \`maxRetries\` 次后仍为 \`fail\`，证据 \`status=fail\`）：暂停等待用户，不进入归档
- 测试生成阶段拒绝：回退到 Phase 3.7 实现 + 测试桥重新确认实现范围
- 门账本写入 / 校验失败：停止并报告期望路径与原因，MUST NOT 委派
- 子代理失败：retry 一次，仍失败暂停报告（保留产物路径，\`resume=true\` 时跳过已完成任务）
- 子代理阻塞（\`blockedGate\` / \`blockedReason\`）：呈现门 / 决策并等待用户；确认后写账本或 \`userDecision\` 并以 \`resume=true\` 重委派

### 4.3 实现验证桥接（apply → archive 之间，强制）

- 实现与条件测试完成后，MUST 由**主 agent 内联**调用 \`iagent_spec_verify\` 技能验证实现与制品（specs/tasks/design）一致性（\`executionMode=inline\` / \`independence=self\`）；先读 handoff 包，结论含验证结果摘要与可选 \`reportPath\`；MUST NOT 为新的验证执行派生 Agent 子代理
- 通过 → 在同一用户回合内进入 Phase 5 归档桥；失败 → 回 Phase 4 修复，MUST NOT 进入归档
- **省略声明（fallback）**：若 \`iagent_spec_verify\` 不可用或项目约定不单独跑实现验证，MUST 在归档桥就绪检查中显式声明「实现验证由 apply 编译检查 + 归档一致性承担」并记录该决策；MUST NOT 静默省略

### 4.4 实现后 review 环节（主 agent 内联，强制）

实现验证桥（4.3）通过后、Phase 5 归档桥之前，MUST 由主 agent 内联调用 \`iagent_review\` skill 执行代码审查（\`executionMode=inline\`），检查功能实现完整度；结论写入 \`.openspec-tmp/pipeline-<change-name>/review-report.md\`（\`stage=code\`，文末 \`**summary**: status=pass|not-applicable|fail, stage=..., p0=<n>, p1=<n>, p2=<n>\`，status 为首值）并纳入归档桥前置——未收束（\`fail\`，P0/P1 未修复）MUST NOT 进入 5.1 归档确认门；**P0/P1** → 回 Phase 4 修复循环（与编译 / 测试共用既有 ≤3 预算）后重跑，3 次耗尽仍未收束 → 暂停并报告；**P2 问题** 记录不阻断；**无代码改动** → \`not-applicable\` 留痕直通；**\`iagent_review\` 不可用**（未经显式 degraded 协商）→ **strict 阻断并报告**，记录「本阶段未发生内联技能调用」，MUST NOT 静默跳过、MUST NOT 伪装为「已审查」，仅显式协商 degraded 时降级为本地深度复查 + WARN（分级与降级细则见 \`references/review-protocol.md\`，执行本步前 MUST 先 \`Read\`）。

---
## Phase 5: 归档（委派 iagent_spec_archive）

**⚠️ 实现验证通过后本阶段立即开始 —— 不停顿、不宣告、不向用户提问**，直至 5.1 归档确认门（唯一的归档阻塞门）。

### 5.1 归档桥（强制检查点）

**⛔ GATE: 归档确认门（强制停止）**
- 就绪检查：tasks.md 全部 \`- [x]\`；**三类证据就绪**（唯一判据：分别读取 \`.openspec-tmp/pipeline-<change-name>/compile-report.md\`、\`.openspec-tmp/pipeline-<change-name>/test-report.md\` 与 \`.openspec-tmp/pipeline-<change-name>/conformance-report.md\` 的 \`**summary**:\` 行；handoff 包 \`## 阶段结论\` 仅作辅助，不一致时以证据文件为准并记 WARN）：编译与测试 \`status ∈ {pass, not-applicable, disabled}\` 放行，其中 \`not-applicable\` / \`disabled\` 记 WARN 并说明「未执行编译检查」，MUST NOT 表述为「编译检查通过」；一致性 \`status=pass\` 放行；证据缺失、\`status=fail\` 或无法解析出汇总状态 → **阻断归档并回到 Phase 4**（输出含期望路径与失败原因）。自动单测补齐与测试门完成；实现验证（\`iagent_spec_verify\`）通过或已显式声明省略
- 呈现：实现摘要 + 编译终态与证据路径 + 测试通过率 + 条件子阶段产物
- **父流程 MUST NOT 自行执行编译或测试命令**（编译与测试由被委派的 \`iagent_spec_apply\` 单点负责），MUST NOT 以「tasks.md 全部勾选」「实现已验证」替代证据，MUST NOT 因证据缺失而询问用户是否跳过
- 出口：确认（进入归档）／拒绝（返回 Phase 4 继续实现，不归档）

### 5.2 内联执行 \`iagent_spec_archive\`（主 agent，内联技能调用）

- **执行方式（强制）**：单变更归档 SHALL 由**主 agent 内联**执行 \`iagent_spec_archive\` 的归档协议（\`executionMode=inline\`），MUST NOT 派生归档子代理；兼容窗内旧的 \`subagent\` 回执记 deprecation WARN 并允许推进（下个 major 收紧为仅 \`inline\`）
- 传入 change-name（跳过选择提示）+ Stage Envelope（handoff 包路径 / \`compile-report.md\` 路径 / \`resume\`）；MUST NOT 传已移除的需求文档状态字段
- archive 内部完成：delta spec 合并主规格、CONTEXT.md 同步、探索记忆同步到 \`specs/<cap>/explorations.md\`、目录迁移 \`archive/\`、归档索引维护（根入口 \`ARCHIVE-INDEX.md\` 的月份导航 + 全局模块统计；当月月度索引 \`ARCHIVE-INDEX-YYYY-MM.md\` 的纯追加）、归档只读校验、流程级工作区清理
- **回执续跑**：内联执行结果 SHALL 含 \`archivePath\` / \`specsSynced\`；父级校验通过后完成流程
- sync 检查点非阻断（失败 WARN 不阻断）

### 5.3 记忆闭环

- archive 写 \`specs/<cap>/explorations.md\`，供下一轮提案读取
- 输出全流程总结

---
## Output

完成时展示：变更名 / 制品清单 / 验证分数与证据摘要 / 实现桥结论；检查点日志按 Phase 3/4 的任务跟踪记录即可。

---
## 跨平台注意事项

- 文件路径一律用 \`path.join()\`
- 不要硬编码正斜杠 / 反斜杠
- 在 Windows、macOS、Linux 上验证路径操作
- 需要绝对路径时用 \`path.resolve()\`

## Guardrails

- **无需求文档桥**：MUST NOT 展示需求文档桥、MUST NOT 生成需求文档、MUST NOT 委派需求文档技能；需要时请按需单独调用 iagent-requirement-doc。
- **不要跳过追问** - 一直问到真正清晰为止
- **冲突时不要自动推进** - 1.6 一致性检查通过（一致性直通）时阶段自动推进；仅在检测到硬冲突时才询问用户
- **只读操作直接执行** - 文件读取、CodeGraph 查询与分析步骤（Semgrep、影响面分析）无需征得用户确认即可运行
- **只读直通不覆盖澄清门** - grill L1-L5 需求澄清门仍须等待用户确认
- **自动验证** - 提案完成后自动验证，不询问用户
- **不要丢失探索成果** - 即使用户放弃，探索文件依然保留（除非被删除）
- **不要强制修复** - 验证失败时给出选项，由用户决定
- **MUST 先建文件再追问** - Phase 1 检查点为强制项
- **探索门的语义以 spec_explore 为唯一源** - 提示词校验门 / 功能流程图门 / 流程最终确认门 / 纸迹校验的细则与四条出口由被委派的 \`iagent_spec_explore\` 承载，本技能不复制其正文；编排器只负责：清晰输入直通、不明确时等待确认、流程未确认不得作为提案锚点、遗漏节点回探索重新确认（MUST NOT 在 tasks 中静默补节点）
- **MUST 先校验文件再迁移** - Phase 2 检查点为强制项
- **MUST 在迁移失败时保留源文件** - 绝不丢失用户数据
- **MUST NOT 提供生成方式选择** - Phase 2 直接进入委派的 spec_propose 生成（复杂度评估与方式选择已移除）
- **MUST 委派制品生成** - Phase 2.3 委派 \`iagent_spec_propose\`（\`${renderDelegationModeOption('delegated')}\` + exploration-file）生成制品；MUST NOT 内联生成提案制品
- **先探索代码库** - 提问前先确认代码库是否已能回答该问题
- **必须给出建议** - 每个问题都附带 AI 的建议
- **实时更新文件** - 每轮交流后写入探索文件
- **使用结构化格式** - Background、Questions、Decisions、Pending 小节
- **展示量化评分** - 验证结果包含覆盖率百分比
- **自动执行内联验证** - Phase 3 由主 agent 单轮内联完成（D1-D10 + B1-B7 合并清单），每条结论带 \`文件:行\` 或章节锚点证据、无证据不计分、报告落盘；MUST NOT 派生 iagent_spec_verify_proposal / iagent_proposal_review 子代理（兼容窗旧 subagent 回执记 deprecation WARN）
- **记录检查点状态** - 告知用户文件创建、校验与迁移状态
- **注入能力记忆** - Phase 1 在 specs/<capability>/explorations.md 存在时读取它
- **用 CodeGraph 扫描其他项目** - 探索上下文含其他项目路径时，由探索阶段主 agent 用 CodeGraph 的 projectPath 参数串行扫描；失败时降级为 Glob/Grep
- **验证收束后进入实现 + 测试桥** - 全量通过（D1-D10 + B1-B7）后进入**实现 + 测试桥**（Phase 3.7：一次呈现「提案摘要 + 验证评分与证据摘要 + 深度复查清单结论 + 实现方案 + 测试计划预告」，一次确认）；本桥 MUST NOT 提供需求文档选项
- **FAIL 不进入实现** - 验证失败或重验循环中 MUST NOT 呈现实现桥、MUST NOT 进入 Phase 4
- **回执续跑** - 每个委派阶段返回有效回执后 MUST 在同一用户回合内继续下一阶段；MUST NOT 以回执结束回合；回执 MUST NOT 作为面向用户的最终消息（用户可见至多一行进度），停点前 MUST 引用门白名单的类别 id 或锚点 id
- **子代理数据共享** - 只传 Stage Envelope（路径 + 结构化字段），MUST NOT 内联制品正文或完整 SKILL.md；子代理先读 handoff 包，回执只含 Stage Receipt（≤40 行 / ≤2KB）
- **委派前写门账本** - 交付桥确认后立即把 \`design-confirmation\` 写入 handoff 包 \`## 已确认门\` 并在委派前校验存在；写入 / 校验失败 → 停止并报告期望路径与原因，MUST NOT 委派；阶段回执携带 \`confirmedGates: ['design-confirmation']\`；\`gate-skip\` 仍是主通道（权威），账本仅为参数丢失时的兜底
- **对委派执行退出守卫** - 委派的阶段子技能（spec_apply / spec_archive / test）完成后 MUST NOT 自行进入 plan 模式 / 设计模式或推进阶段；workflow 是唯一有权判定阶段完成并推进下一阶段（桥梁）的角色
- **向 apply 传门承载参数** - Phase 4 向 spec_apply 传 \`${renderGateSkipOption(GATE_SKIP_IDS)}\`（兼容写法 \`${LEGACY_AUTO_MODE_PARAM}=true\`），由 Phase 3.7 实现桥承载确认；仅跳过设计确认门，其余门与停点照常生效
- **向 archive 传 change-name** - Phase 5 向 spec_archive 传 change-name 跳过选择
- **条件委派测试** - tasks.md 含 \`[测试]\` 任务时委派 iagent_test；测试计划已在 Phase 3.7 实现 + 测试桥一次确认，MUST NOT 再设独立门
`,
        allowedTools: `Read, Write, Edit, Glob, Grep, Bash(iagent:*), Bash(git:*), Bash(ls:*), ${CODEGRAPH_MCP}, ${skillDelegation(['spec_explore', 'spec_propose', 'spec_verify_proposal', 'proposal_review', 'spec_apply', 'spec_verify', 'review', 'test', 'spec_archive'])}`,
        type: 'impl',
        license: 'MIT',
        compatibility: '依赖 iagent CLI（spec 命令组）与阶段技能（iagent_spec_apply / iagent_spec_archive，条件 iagent_test）；CLI 缺失时探索/提案降级为 AI 内联生成（CLI-degraded generation）。',
        metadata: { author: 'mi-agent-tools' },
        references: [
            { path: 'references/verification-protocol.md', content: VERIFICATION_PROTOCOL_FULL },
            { path: 'references/paper-trail-handoff.md', content: PAPER_TRAIL_HANDOFF_FULL },
            { path: 'references/review-protocol.md', content: REVIEW_PROTOCOL_FULL },
            { path: 'references/codegraph-release.md', content: renderCodegraphReleaseProtocol({ withCli: true }) },
        ],
    };
}

export function getWorkflowCommandTemplate(): CommandTemplate {
    return {
        name: 'iAgent: 引导工作流',
        description: '一站式引导工作流：结构化探索（grill 追问 L1-L5）→ 提案委派生成 → 主 agent 内联验证（证据清单）→ 委派实现（spec_apply）→ 内联归档（spec_archive）',
        category: 'iAgent / 实现',
        tags: ['iagent', 'impl', 'workflow', 'exploration', 'verification', 'orchestrator'],
        content: deriveCommandContent(getWorkflowSkillTemplate().instructions),
    };
}
