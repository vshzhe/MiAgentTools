/**
 * spec 类型技能模板：提案。
 */
import type { SkillTemplate, CommandTemplate } from '../types.js';
import { deriveCommandContent } from '../derive-command.js';
import { renderGateWhitelistSection } from '../prompt-gate.js';
import { GIT_CLI, skillDelegation } from '../tool-whitelist.js';
import { renderVerifyChecklist } from '../verify-checklist.js';
import { REVIEW_DIMENSIONS_REFERENCE, REVIEW_DIMENSIONS_REFERENCE_FULL } from '../review-dimensions.js';
import { BRANCH_ISOLATION_FULL } from '../branch-isolation.js';
import { PROJECT_GROUNDING_FULL } from '../project-grounding.js';

import {
    GATE_SKIP_IDS,
    LEGACY_AUTO_MODE_PARAM,
    renderDelegationModeOption,
    renderDelegationModeContract,
    renderGateSkipOption,
} from '../../host-orchestration/delegation-contract.js';

export function getSpecProposeSkillTemplate(): SkillTemplate {
    return {
        name: 'iagent_spec_propose',
        description: '创建变更提案。当用户要快速描述想构建的内容并一步生成包含设计、规格和任务的完整提案时使用；触发词"提案 / propose / 创建变更 / 生成规格"；NOT for 直接实现变更（改用 iagent_spec_apply）或一站式引导全流程（改用 iagent_workflow）。',
        allowedTools: `Read, Write, Edit, Glob, Grep, Bash(iagent:*), ${GIT_CLI}, ${skillDelegation(['spec_verify_proposal'])}`,
        type: 'spec',
        instructions: `提出新变更 —— 一步创建变更并生成全部制品。

**规划边界（Planning Boundary）**: 触发此工作流的用户请求授权的是规划——即使请求要求"实现它"或"开始编码"，也只完成规划制品（不编辑项目代码）；全部制品生成且 Phase 3 验证通过后停止，等待用户发起新请求（/iagent:spec-apply）才进入实现；本工作流不启动代码实现。

我将以 OpenSpec Markdown 制品创建一个变更：
- proposal.md / design.md / specs/<capability>/spec.md
- tasks.md（实现步骤与 checkbox 状态）

准备好实现时，告知我即可开始执行任务。

---

**适用项目护栏（impl 域蒸馏，见 .iagent/rules/coding-rules.md）。** 未定义项标 **[待确认]**，禁止猜测。

---

**Input**: 用户请求应包含变更名（kebab-case）或对想构建内容的描述。编排器可传 \`${renderDelegationModeOption('delegated')}\`（委派执行模式）与 \`exploration-file=<path>\`：delegated 模式下**跳过 Step 0 的用户选择提示**（直接迁移 \`exploration-file\`）、**抑制结尾规划边界停点**、**抑制自身 Phase 3 验证**（由编排器的验证超集承担），并输出**结构化回执**。默认 \`${renderDelegationModeOption('interactive')}\` 行为与既有完全一致（保留 Step 0 提示、自身 Phase 3、结尾停点）。\`iagent_spec_apply\` 的 \`${LEGACY_AUTO_MODE_PARAM}=true\` **仅**等价于门承载轴的 \`${renderGateSkipOption(GATE_SKIP_IDS)}\`，**不是** \`${renderDelegationModeOption('delegated')}\` 的等价别名（两轴不可互换）。

${renderDelegationModeContract()}

${renderGateWhitelistSection({ variant: 'no-gate' })}

**Steps**
**Step 0: 探索文件检测**

> **delegated 模式分支**：若以 \`${renderDelegationModeOption('delegated')}\` + \`exploration-file=<path>\` 被编排器委派，**跳过下面的用户选择提示**，直接对该文件执行迁移语义（移入变更目录为 \`exploration.md\`，成功后删除源文件），并在回执中报告迁移结果；\`interactive\` 模式保留下面的提示流程。
>
> **过桥载体校验（强制）**：\`exploration-file\` 指向的文件 MUST 存在且可读；不存在 / 不可读时报 \`missing-exploration\` 并停止，MUST NOT 跳过迁移静默继续生成（\`exploration.md\` 是探索→提案的唯一语义载体，跳过即丢失提示词基线与流程基准）。

在创建变更前，MUST 扫描并关联探索文件：

0.1. **能力级探索记忆检测**：对涉及的能力（Glob \`openspec/specs/\` 匹配模块）检测
   \`openspec/specs/<capability>/explorations.md\`，存在则读取并把历史 Decisions / 术语 /
   边界场景注入上下文（标注「已过时」的分节仅作参考）；不存在则记「无能力级探索记忆 — 全新探索」。

0.2. **扫描探索文件目录**：Glob \`openspec/explorations/*.md\` 获取列表。

0.3. **判断探索文件状态**：无探索文件 → 记「无探索上下文」继续；有探索文件 → MUST 提示用户选择
   （**不允许静默跳过**）。

0.4. **提示用户（当存在探索文件时）**：列出探索文件与修改时间，询问「是否关联探索文件到此变更？」
   （关联 / 跳过）。

0.5. **CONTEXT.md 检查（强制检查点）**：关联时迁移前检查 \`openspec/CONTEXT.md\`；存在则写入前
   MUST 先读、同名术语定义不一致时 MUST 显式裁决（更新定义，或保留旧定义并标注
   「已过时（由 <change-name> 取代）」）、MUST NOT 静默追加同义条目；不存在则从探索
   术语表生成；无探索文件则跳过并记「无探索上下文，跳过 CONTEXT.md 检查」。

0.6. **用户选择处理**
   - **关联**：将探索文件**移动**到变更目录（不留原件）：\`openspec/explorations/{filename}\` →
     \`openspec/changes/{change-name}/exploration.md\`，使用 \`path.join()\` 确保跨平台兼容
   - **成功后删除源文件**：移动成功且目标文件校验通过后，MUST 删除源文件，使同一探索内容只保留一份
   - **失败时保留源文件**：移动失败或目标文件校验未通过时 MUST 保留源文件并报告原因
   - **只作用于本次**：MUST NOT 追溯搬迁或删除 \`openspec/explorations/\` 下的既有历史文件
   - **跳过**：继续正常流程，记「无探索上下文」

0.7. **探索内容传递给提案生成**：Decisions → proposal/design；Analysis → design；Questions →
   specs；Codebase Findings → tasks；\`## 项目现实基线\`（C 编号）→ proposal \`## 项目约束\` / design \`## 项目约束落实\` / tasks \`约定：C<n>\`。\`exploration.md\` 的 \`## 功能实现细节\` 段（若存在）作为只读证据来源供 specs / design / tasks 引用；缺失时记 WARN 并按「无」处理，MUST NOT 改写该段或新增确认门。同时只读读取 \`exploration.md\` 的 \`## Analysis > ### Exploration Depth\` 的 \`tier\`（\`light\` / \`standard\` / \`deep\`）作为提案规模与验证强度参考；该段或 \`tier\` 缺失时记 WARN 并按 \`standard\` 处理，MUST NOT 改写该段或新增确认门。
1. **若未提供清晰输入，询问用户想构建什么**

   使用 **{{ASK_USER}} tool**（开放式、不预设选项）提问：
   > "你想处理哪个变更？描述你想构建或修复的内容。"

   根据其描述，按下方命名规范派生 kebab-case 名称。

   **IMPORTANT**：未理解用户想构建什么之前，不得继续。

**命名规范**

派生变更名时应用以下命名规则：

**格式**：\`{prefix}-{module}-{feature}\`（模块未知时用 \`{prefix}-{feature}\`）

**前缀识别**（关键词 → 前缀）：
| 关键词 | 前缀 |
|----------|--------|
| 新增, 添加, 增加, add | \`add-\` |
| 修复, bug, 问题, fix | \`fix-\` |
| 优化, 改进, 提升, improve | \`improve-\` |
| 重构, 调整, refactor | \`refactor-\` |
| 删除, 移除, remove | \`remove-\` |
| 文档, README, docs | \`docs-\` |
| 安全, 漏洞, 权限, security | \`security-\` |
| 配置, 参数, config | \`config-\` |
| 性能, 加速, perf | \`perf-\` |
| 定制, 适配, sync + 客户名 | \`sync-{customer}-\` |

**前缀优先级**（多个关键词同时命中时）：security > fix > sync > add > remove > improve > refactor > perf > config > docs

**模块识别**：
- 使用 Glob 工具扫描 \`openspec/specs/\` 目录获取模块名
- 将用户描述中的关键词与模块名匹配
- 常见模块关键词：archive→cli-archive, artifact/workflow→cli-artifact-workflow, validate→cli-validate, workspace→workspace-foundation, change→change-creation
- 若无模块匹配，使用简化格式 \`{prefix}-{feature}\`

**示例转换**：
| 用户输入 | 生成的名称 |
|------------|----------------|
| "新增归档索引功能" | \`add-cli-archive-index\` |
| "修复 artifact graph 解析问题" | \`fix-artifact-graph-parsing\` |
| "优化 workspace 查询性能" | \`perf-workspace-foundation-query\` |
| "修复登录安全漏洞" | \`security-auth-login-vulnerability\` |

**用户提供的名称**：若用户提供了合法名称，直接使用。若其前缀正确但缺少模块，补上模块标识。

2. **创建变更目录**
   \`\`\`bash
   iagent spec new "<name>"
   \`\`\`
   这会在 CLI 依据 \`.openspec.yaml\` 解析出的 planning home 中创建脚手架化变更。

   **仓库根护栏（强制）**：创建前 MUST 先确认当前工作目录确实是目标项目的根（项目里存在
   \`.iagent/\`、\`openspec/\` 或用户明确指定了目标仓库）。
   - 若根目录不可确认（如用户只是询问概念、或在无关仓库里触发了本技能）→ **先询问用户**
     是否在此仓库初始化规格工作流（\`iagent init\` / 继续 / 取消），**MUST NOT 静默创建 \`openspec/\`**；
   - MUST NOT 把 \`openspec/\` 当作技能的副作用目录建出来（误初始化会污染业务仓库）。

   **按项目侧制品协议 \`.iagent/rules/spec.md\` 执行制品生成。** 该文件缺失时以本章内联要点为准并记 WARN，MUST NOT 阻断生成。**worktree 准入（制品生成开始时，强制；细则见 \`references/branch-isolation.md\`）**：运行 \`iagent git worktree --create <name> --branch iagent/<name> --json\`（幂等；主工作区未提交改动不阻断；失败/无 Git → \`branchMode=none\` + WARN 照常），成功写 handoff \`## 分支状态\`（含 \`worktreePath\`，\`branchMode=worktree\`）并以其为流程工作根；编排流程（workflow / auto-workflow）后续 Phase 3-5 复用同一 worktree（不重复创建）。

3. **获取起草期状态（初检：instructions apply）**
   \`\`\`bash
   iagent spec instructions apply --change "<name>" --json
   \`\`\`
   解析 JSON 以获取：
   - \`applyRequires\`：实现前所需的制品 ID 数组（例如 \`["tasks"]\`）
   - \`artifacts\`：全部制品及其状态（\`done\`/\`ready\`/\`blocked\`/\`invalid\`/\`optional\`/\`skipped\`/\`conflict\`）与 \`requires\` 声明（\`design?\` 后缀表示**可选依赖**）
   - \`isPlanningComplete\`：必需依赖闭包是否全部完成（可选依赖不计入）
   - \`planningHome\`、\`changeRoot\`、\`artifactPaths\`：路径与范围上下文。使用这些字段，不得臆断仓库本地路径。
   - **必需集**：按 \`requires\` 边构建 \`applyRequires\` 的**必需依赖传递闭包**（可选依赖 \`id?\` MUST NOT 计入闭包，防 tasks 已 done 而 specs 未写时早停）
   MUST NOT 在本阶段以独立的 \`iagent spec status --json\` 作为起草期状态来源（同一状态集已并入 \`instructions apply\`）。

4. **按依赖关系起草制品直至 apply-ready**
   **项目现实承接（强制，起草制品前）**：读 \`references/project-grounding.md\`，运行 \`iagent knowledge --json\`；消费并独立复核 \`exploration.md\` 的 \`## 项目现实基线\`（缺失 → 自行补做 + WARN；代码为准）。产出 proposal \`## 项目约束\`（C 表 + 已核对未采用）、design \`## 项目约束落实\` / \`## 实现设计细节\`、tasks \`约定：C<n>（<复用点>）\`；每条非 \`不适用\` 约束至少映射一个任务。无知识源记「无文档知识源」，不阻断。
   使用**宿主待办工具（可用时）**跟踪制品创建进度；无待办工具时以文字清单跟踪。制品顺序由 \`artifacts[].requires\` 决定（无待办必需依赖的制品优先）：
   a. **先生成 proposal**（\`status: ready\` 时）：
      - \`iagent spec instructions proposal --change "<name>" --json\` 取 \`template\` 与 \`resolvedOutputPath\`
      - **写入 Markdown 真源**：\`resolvedOutputPath\` 即可直接写入的目标（proposal → proposal.md；specs → specs 目录；design → design.md；tasks → tasks.md），MUST NOT 再做 glob 展开或路径猜测
      - 写入后运行 \`iagent spec validate --change "<name>" --partial\`，修复路径/行号诊断；MUST NOT 通过生成 JSON 副本绕过校验
      - **从磁盘重新读取依赖制品**：生成新制品需读取已完成的依赖制品时，从磁盘重新读取最新内容，不依赖会话缓存

   b. **proposal 完成后，\`specs\` / \`design\` / \`tasks\` 可并行起草**：
      - proposal 的 Capabilities 清单稳定后，三者之间再无必需依赖（\`tasks.requires = ["specs", "design?"]\`，design 为可选），可由主 agent 在同一回合按能力并行**读取**、按依赖序**生成** delta spec（MUST NOT 派发子代理）
      - 每个制品都用 \`iagent spec instructions <artifact-id> --change "<name>" --json\` 取模板与 \`resolvedOutputPath\`（MUST NOT 每制品重复调用 \`status --json\`）
      - **中断续写检查（强制）**：读取 \`partialArtifact\`：\`partial=true\` 表示该 glob 制品已有部分输出（如 \`specs/\` 下只写了部分 capability）—— MUST 先按 \`existing\` 清单补齐缺失 capability 的 delta spec，再继续其它制品；MUST NOT 假定「已有输出即完成」
      - **每次写入后**运行 \`iagent spec validate --change "<name>" --partial\`：\`incomplete\` 表示「还没写」，不是错误；已存在但 \`invalid\` 的制品 MUST 修复而非直接覆盖
      - 并行读取失败时：串行重试该制品的生成

   c. **design 触发判定（确定性，强制先判后写）**：design 可选（\`status: optional\` 不阻塞 \`tasks\` 与 apply-ready）；**需要**（任一命中）触及跨模块契约 / 数据迁移 / 性能并发 / 依赖变化 / **修改既有实现或数据访问（SQL / ORM / 事务 / 鉴权 / 错误码 / 请求封装）** / **存在带代码证据或 \`待建立\` 的项目约束（C 表）**，**不需要**纯配置、纯文档、单模块内部改动（且无上述约束），判据不可得按「需要」fail-safe；结论 MUST 在报告留痕（产 / 不产 + 依据），不产时不建文件且就绪门跳过 \`### 架构影响\` 判定。产出时 MUST 含 \`## 项目约束落实\`（C → 复用点 / 影响文件 / DD → 任务）与 \`## 实现设计细节\`（按功能点 / 流程图节点），不得只写架构影响与决策。**职责去重**：design 的 \`### 架构影响\` 只写模块职责 / 本变更影响 / 断裂风险并引用 proposal 的 \`### Impact Analysis\`，MUST NOT 复制其 \`## Why\` 背景或符号级影响表

   d. **若某制品需要用户输入**（上下文不清晰）：
      - 使用 **{{ASK_USER}} tool** 澄清
      - 然后继续创建

   e. **skipped 制品处理（skipped 联动）**：
      - 状态报告为 \`skipped\` 的制品（如变更声明 \`skip_specs\` 后的 specs）不创建文件
      - 其依赖视为满足，继续推进后续制品
      - 在任务跟踪中标记该制品为 skipped 而非 done

5. **展示最终状态（文本展示；非状态来源）**
   \`\`\`bash
   iagent spec status --change "<name>"
   \`\`\`

5.1 **终检（强制：四步固定顺序，MUST NOT 重排）**

   **顺序（D9）**：partial 逐制品校验 → **就绪门（\`--ready\`）** → strict 终检 → handoff 包。就绪门必须先于 handoff 包：包内 \`sourceFingerprint\` 覆盖制品内容，MUST 在全部修复完成后才产出，否则指纹与定稿内容不一致。

   **5.1.a 压缩自检清单（与验证清单同源的确定性可判子集，不构成用户停门）**

${renderVerifyChecklist({ variant: 'propose-selfcheck' })}
   **5.1.a.1 设计阶段审查自检（与压缩自检同轮，不构成用户停门）**：读取 \`.iagent/scan-baseline.json\` 的 \`projectType\` / \`signals.languages\` / \`build[].facts\`（缺失回退 \`.iagent/config.yaml\` 的 \`context\`），按 \`resolveReviewPlan()\` 同一规则解析适用性 + 技术栈审查档案，按 R1-R9（单一源 \`src/core/templates/review-dimensions.ts\`，细则 \`references/review-dimensions.md\`）对全部适用维度做设计面自检（数据库表 / 事务 / 索引、API 契约、MVC 分层、敏感字段与脱敏、安全设计、依赖选型、兼容性）；\`not-applicable\` 维度跳过；技术栈无法判定时回退通用 R1-R9 并记 WARN。P0 就地修正后重跑（≤3），P1/P2 记录不阻断；MUST NOT 新增用户确认门。
   **5.1.b 就绪门（确定性组合校验）**
   \`\`\`bash
   iagent spec validate --change "<name>" --ready
   \`\`\`
   - 六类判定：结构完整 / 覆盖完整 / 锚点齐备 / 能力对齐 / 影响承接 / 项目约束承接；FAIL 时诊断逐条给出 \`filePath:line\` 与缺失项，按诊断就地修复后重跑（≤3 次）
   - 超限 → 走既有三出口（手动编辑 / 返回探索 / 查看差异），MUST NOT 新增确认门
   - 与 \`--partial\` 互斥：就绪门 MUST NOT 在起草期模式下调

   **5.1.c strict 终检 + apply 状态复核**
   \`\`\`bash
   iagent spec validate --change "<name>"
   iagent spec instructions apply --change "<name>" --json
   \`\`\`
   - \`validate\` 不带 \`--partial\` 即 **strict 终检**：\`missing-specs\` / \`missing-tasks\` 为 error，\`design\` 缺失不报错；结构错误与未匹配引用 MUST 在进入验证门前修复
   - \`instructions apply\` 复核 \`instruction.state\`：\`blocked\` 时按 \`missingDeps\` 继续生成（必需集未完成），MUST NOT 直接进入 Phase 3 验证；\`ready\` / \`all_done\` 才可继续

   **5.1.d handoff 包**：见 5.5，MUST 在就绪门与 strict 终检均通过后产出

5.5 **产出变更级 handoff 包（供 verify / apply / archive 只读复用）**

   - 在全部 \`applyRequires\` 制品定稿后，于 \`.openspec-tmp/pipeline-<change-name>/handoff-pack.md\`（用 \`path.join()\` 构造）产出**一次**六节 handoff 包：\`## 变更摘要\` / \`## 契约\` / \`## 规范要点\` / \`## 文件归属表\` / \`## Codebase 摘要\` / \`## 已产出（跨单元可见）\`；并在 \`## 契约\` 之后、\`## 规范要点\` 之前新增 \`## 制品清单\`（列：相对路径 / 字节 / sha256 前 12 / 章节锚点；与六节并列、**不计入六节**）；新增并列节 \`## 项目约束\`（原样承接 proposal 的 C 表与「已核对未采用」清单；**不计入六节**）与 \`## 硬约束\` 并列；头部固定元信息 \`change:\` / \`producedBy: propose\` / \`producedAt:\` / \`sourceFingerprint:\`（覆盖 proposal / design / specs / tasks 的内容指纹）
   - **\`## 规范要点\` 按相关性分层蒸馏（强制）**：先用 \`iagent rules --json --type <变更主类型>\` 分层——\`always\` 层（\`.iagent/config.yaml\` 的 context、\`CLAUDE.md\`、\`AGENTS.md\`）与 \`phase\` 层（命中的 \`.iagent/rules/<type>.md\`）**蒸馏要点**并逐条标注来源路径；其余存在的源（\`onDemand\` 层）以**「指针 + 一行摘要」**保留（\`<path>\` — <该规则的适用域>，需要时回读全文）。**MUST NOT 静默丢弃任一存在源** —— 指针即保留，MUST NOT 只蒸馏 \`coding-rules.md\`。规则源枚举走 \`iagent rules --json\`；源缺失记「不存在」，不阻断包产出
   - **技能要点子节（强制）**：\`## 规范要点\` 内 MUST 追加「技能要点」子节，内容取自探索文件 \`## 项目技能基线\` 中 \`phases\` 含 \`design\` 或 \`both\` 的技能，**按维度分组**（维度名作分组标题，逐条标注来源路径；同一维度拆为 design/implement 时在组内标明适用阶段）；MUST NOT 重新枚举配置（基线缺失时 WARN 并执行一次 \`iagent skills --json\`）；无技能配置时写「无技能配置」，MUST NOT 留空或编造。技能要点与规则源要点并列，MUST NOT 互相替代
   - **项目知识要点子节 + \`## 项目约束\` 并列节（强制）**：按 \`references/project-grounding.md\` 在 \`## 规范要点\` 追加「项目知识要点」子节（README / docs/project / 项目技能含 \`phases: implement\` 的实现约定，逐条标来源；未采用源给指针 + 一行摘要；无源写「无文档知识源」），并将 proposal 的 C 表完整复制到并列节 \`## 项目约束\`（apply 只读 handoff）
   - **\`## 硬约束\` 并列节（强制）**：在 \`## 制品清单\` 之外新增并列节 \`## 硬约束\` —— 与六节并列、**不计入六节**、MUST NOT 改变六节与 \`## 制品清单\` 的既有语义：
     - **一行一条**：每行只承载一条不可被散文稀释的硬约束（顺序保证 / 否定式需求 / 数值型默认值等）；**逐字保留**精确片段，MUST NOT 整段复制制品或探索文件
     - **来源锚点**：每行 MUST 带 \`source: D<n>\`，指向 \`exploration.md\` 的决策 id；唯一来源是探索文件的 \`## 硬约束\` 段
     - **节预算**：该节同样受 handoff 包「每节 ≤ 120 行」预算约束
     - **缺失处置**：该节缺失、为空且探索文件无硬约束来源、或无法从探索文件确定时，propose MUST 返回 \`status=incomplete\` + \`failure\`，MUST NOT 猜测补写；**例外**：探索文件显式声明固定字面量 \`无硬约束\`（合法终态）时该节为空是允许的，MUST NOT 因此返回 status=incomplete
     - **包写入失败区分**：handoff 包写入失败（磁盘 / 权限）按既有 WARN 继续策略处理（WARN 继续），与「缺硬约束内容」的 \`incomplete\` 是两类不同失败，MUST NOT 混用
     - **边界规则**：B3 存量 handoff 包无该节时，消费方记 WARN 并按「无硬约束」处理，MUST NOT 判定整包无效；B4 用户回答模糊（如「越快越好」）时标 \`[待确认]\` 或在流程最终确认门提出，MUST NOT 伪造硬约束；B5 硬约束与代码交叉验证矛盾时以**代码事实优先**，矛盾 MUST 在流程最终确认门呈现，MUST NOT 静默选择任一方
   - **\`sourceFingerprint\` 派生规则（唯一算法，MUST 写入包内 \`## 契约\` 或头部注释，供消费方复算）**：
     1. 制品集合 = \`proposal.md\`、\`design.md\`（存在时）、\`specs/**/*.md\`（相对变更目录的路径按字典序）、\`tasks.md\`
     2. 对每个文件计算 \`sha256(字节内容)\`，得到一行 \`<相对路径>:<sha256 十六进制>\`，路径统一用正斜杠
     3. 按相对路径字典序排序，用单个换行连接为串 \`S\`
     4. \`sourceFingerprint = "sha256:" + sha256(S) 十六进制的前 16 字符\`
     参考实现：\`src/core/spec/fingerprint.ts\`（\`iagent spec fingerprint\` 的单一实现）。MUST 优先执行：
     \`\`\`bash
     iagent spec fingerprint --change "<name>"
     \`\`\`
     CLI 不可用时按上述 4 步复算 —— \`S\` 的相邻行之间用单个换行连接，**末尾 MUST NOT 追加换行**（旧参考脚本对每行追加 \`\\n\` 的写法已废弃）。
     5. 消费方（verify / apply / archive）读到指纹后按同一算法复算：一致即复用；不一致 MUST 重建该包一次并记 WARN；算法缺失或无法复算时以磁盘制品为准并记 WARN（MUST NOT 静默判定一致）
   - 下游 \`iagent_spec_verify\` / \`iagent_spec_apply\` / \`iagent_spec_archive\` **只读复用**该包并只追加 \`## 阶段结论\`，MUST NOT 重产整包；指纹不一致时由消费方重建并记 WARN
   - \`## 阶段结论\` 使用 5 列表头 \`phase | status | artifact | nextAllowed | tokens\`；可用时填 \`tokens=<数值>\`，宿主不暴露时填 \`—\`（MUST NOT 编造），且只追加行、不改写既有行
   - Phase 3 自动修复若改动制品，MUST 在验证通过后按新指纹**重建该包一次**，保持 \`sourceFingerprint\` 与制品一致
   - **产出失败只记 WARN 并继续**（不阻断提案）：下游包缺失时按同一六节协议自行产出一次，或降级为内联注入

6. **Phase 3 验证（自动 —— 强制，不可跳过）**
   > **delegated 模式分支**：若 \`${renderDelegationModeOption('delegated')}\`，**抑制本节**——不调用 \`iagent_spec_verify_proposal\`、不生成需求文档（编排器的 Phase 3 为其超集，含 \`proposal_review\` 深度复查），直接输出结构化回执交回编排器；回执是中间状态，父编排在同一用户回合内继续。\`interactive\` 模式照常执行本节。
   全部 \`applyRequires\` 制品完成后，自动进入 Phase 3 验证（不得在验证前以 "准备就绪，可进入实现" 结束工作流）：
   - 调用 \`iagent_spec_verify_proposal\` **skill** 执行 D1-D5 评分。（\`iagent_spec_verify_proposal\` 是技能名，而非合法的 \`iagent spec instructions\` 制品 ID —— 不得把它当作 CLI 指令运行。）
   - **验证复查（主 agent 内联）**：由主 agent 内联执行 D1-D5 评分与固定清单检查（\`executionMode=inline\` / \`independence=self\`），MUST NOT 派发子代理；每条结论 MUST 带 \`文件:行\` 或章节锚点证据。失败时记录 WARN 并在同一上下文重跑（绝不静默跳过验证）。
   - **PASS (≥90%)**：验证通过后可对提案做一次内联深度复查（由主工作流在通过后直接执行一次只读复查，不依赖专门技能名）。深度复查收束后**停止** —— 输出验证与复查结论即完成规划边界：MUST NOT 生成需求文档、MUST NOT 呈现“生成 / 跳过”桥；需求文档只由独立 \`iagent-requirement-doc\` 技能按需生成，用户 MAY 之后手工调用。
   - **FAIL (<90%)**：自动生成修复、应用、重跑；若仍 FAIL，提供 [手动编辑] / [返回探索 (/iagent:spec-explore)] / [查看差异]（无跳过直接实现的通道）。
   - 技能不可用时降级（回退）：AI 内联 D1-D5 评分 + WARN 日志；绝不静默跳过。
   - 验证使用 90% 通过阈值。

**Output**

> **delegated 模式分支**：若 \`${renderDelegationModeOption('delegated')}\`，输出**结构化回执**（change-name、生成制品清单、apply-ready 状态、\`explorationFile\` / \`handoffPackPath\` / \`sourceFingerprint\` / \`readiness\`（\`{ status: 'pass'|'fail', checks, diagnostics }\`，来自 5.1.b 就绪门）、探索文件迁移结果），MUST NOT 输出"等待用户确认"停点——回执是中间状态，父编排在同一用户回合内继续验证；回执 MUST NOT 作为面向用户的最终消息（用户可见至多一行进度）；阶段推进主权归编排器。下述 interactive 输出仅适用于默认模式。

全部制品完成且 Phase 3 验证通过后（规划边界：到此停止，等待用户发起新请求）：
- 变更名与位置
- 已创建制品的清单与简要说明
- 验证结果："Phase 3 验证通过（≥90%）。内联深度复查已完成。"
- 需求文档：本技能独立调用**不生成**、不提供生成 / 跳过桥（需要时请手工调用 iagent_requirement_doc）
- **降级说明（如适用）**：流程基准缺失或未获用户确认时标注 "流程基准不可用：已降级为仅凭 exploration.md 生成（未确认的流程图未被当作既定前提）"
- 就绪状态："全部制品已创建并验证！准备就绪，可进入实现。"
- 提示语："告知我即可开始执行任务。"

**制品创建指南**

- 对每种制品类型，遵循 \`iagent spec instructions\` 的 \`instruction\` 字段
- schema 定义了每个制品应包含的内容 —— 遵循它
- 创建新制品前先读取依赖制品作为上下文
- **Markdown-first**：直接写 proposal.md、design.md、specs/**/*.md 和 tasks.md；使用 \`iagent spec validate\` 校验，不创建 JSON 真源或渲染副本
- **IMPORTANT**：\`context\` 与 \`rules\` 是对你的约束，而不是文件内容
  - 不得把 \`<context>\`、\`<rules>\`、\`<project_context>\` 块复制进制品
  - 它们指导你写什么，但绝不应出现在输出中

**任务类型标签（用于 tasks.md 生成）：**
- 每个任务 MUST 附带类型标签：\`- [ ] [代码] N.M ...\` / \`- [ ] [测试][单元][P0] N.M ...\` / \`- [ ] [DB脚本] N.M ...\` 等。
- 四类并列标签：\`[代码]\`（实现）/ \`[测试]\`（测试代码）/ \`[DB脚本]\`（数据库脚本）/ \`[使用说明]\`（补充文档）
- \`[测试]\` 任务 MUST 带子标注：**层级**（\`[单元]\` 单元 / \`[功能]\` 功能）+ **优先级**（\`[P0]\`/\`[P1]\`/\`[P2]\`）
- 补充类任务（非 \`[代码]\` **且** 非 \`[测试]\`）MUST 以缩进内容包含 \`产出:\` 字段 —— \`[测试]\` 任务 MUST NOT 使用 \`产出:\` → \`attachments/\` 路由，因为测试代码属于项目的测试源码树
- 默认输出路径：\`attachments/<filename>\`（相对于 changeRoot）
- 完整标签参考见 \`schemas/spec-driven/templates/tasks.md\` 模板

**测试规划判定（用于 tasks.md 生成）：**
- 逐个遍历 \`specs/**/*.md\` 的 Requirement/Scenario 块，判定每个是否可测（历史 JSON-only 变更仅只读降级）
- **可测场景** → MUST 生成一个带层级 + 优先级的 \`[测试]\` 任务
- **硬约束覆盖**：handoff \`## 硬约束\` 每行列出的约束 MUST 至少有一个 \`[测试]\` 任务覆盖（测试任务覆盖相关硬约束），其 Scenario Ref 或验证描述能与对应 Spec Requirement 对齐
- **不可测场景**（无可验证行为的纯文档 / 配置变更）→ MUST 汇总到 \`tasks.md\` 末尾的变更级 \`## 不测清单\` 段（「已评估、无需测试」的留痕），逐条写 \`- <capability> / <Requirement> / <Scenario> — <判定依据>\`；MUST NOT 为每个不可测 Scenario 单独产出 \`[测试]\` 占位任务
  - 理由：留痕的判定结论使"未编写测试"可与"从未评估"区分 —— 与 \`iagent_test\` 的不测闸门同一原则
  - 该清单是 \`scenario-without-test\` 的合法覆盖证据（三段式全路径精确匹配）；全部 Scenario 均可测时该段写固定字面量 \`无（全部 Scenario 均可测）\`
- 测试任务依赖其对应的实现任务 —— 当某测试任务覆盖由另一任务实现的行为时，在任务描述中标注依赖，使 apply 串行调度它们
- **可测场景任务配对（强制）**：每个可测 Scenario MUST 同时有实现类任务与 \`[测试]\` 任务以 \`Scenario Ref\` 覆盖；仅有实现任务时，提案自检 MUST 报 \`scenario-without-test\` 并补齐 \`[测试]\` 任务（或按不测清单留痕），MUST NOT 静默省略
- **规范要点来源**：handoff \`## 规范要点\` 的来源清单 MUST 与 \`iagent rules --json\` 的 \`exists=true\` 集合一致（缺失源除外）；\`always\` / \`phase\` 层为蒸馏要点、\`onDemand\` 层为指针 + 一行摘要，两者合计 MUST 覆盖全部存在源

**决策可追溯（探索 D<n> / 设计 DD<n> 分域）：**
- \`exploration.md\` 的 \`## Decisions\` 每条 MUST 带稳定 id \`D<n>\`；设计决策 MUST 用独立前缀 \`DD<n>\`；id 一经分配 MUST NOT 复用、重排或删除后重编号
- 本技能生成的 \`specs/**/spec.md\` 标注 \`(探索 D<n>)\`，\`design.md\` 标注 \`(DD<n>)\`；跨文档引用写全来源；未标注来源的硬约束 SHALL 被判为可追溯性缺失

**影响承接（强制，变更 \`skill-divergence-integrate\`）：**
- 本技能 MUST 在 proposal \`## Impact\` 下产出 \`### Impact Analysis\` 符号级表（符号 / 位置 / 直接上游影响 / 波及的测试面 / 改动要求）与 \`### 直接影响的文件\`；两者至少一个含非占位条目
- 承接即就绪门第 5 判定（label「影响承接」）与验证阶段 D2/D3 的证据源；MUST NOT 另建 \`### 需求发散承接\` 表或任何独立承接小节
- 影响面结论来自探索既有容器（\`## Decisions\` / \`## 边界场景\` / \`## Pending\`）；来源缺失时按 \`### Impact Analysis\` 自行补齐并标 \`[推断]\`，MUST NOT 臆造符号
- 存量变更的 proposal 仍含旧小节时视为普通小节忽略，MUST NOT 报错或告警

**流程基准消费规则**

当关联的 \`exploration.md\` 含**经用户确认**的 \`## 功能流程图\` 段时，该流程图即**流程基准**，本技能 MUST 以其为**生成锚点**：

- **design 引用而非重建**：design.md MUST 引用该流程图（Mermaid \`flowchart TD\`）与**关键操作节点清单**（节点 / 操作 / 触发条件 / 证据位置 / 异常路径）；
  MUST NOT 在 design 中**重新发明一套流程**——重写流程即偏差引入点
- **tasks 标注节点 id（节点 → 任务的可追溯映射）**：tasks.md 的**每个任务** MUST 标注其对应的节点标识（\`[N4]\` 形，节点标识与流程图 / 节点清单表保持一致），
  使每个流程节点在任务清单中可被逐一核对
  - 例：\`- [ ] [代码] 2.3 实现分批查询 [N4]\`
- **MUST NOT 静默补节点**：任务拆解中发现流程图遗漏的节点时，MUST 回到探索阶段更新流程图并**重新经用户确认**；
  MUST NOT 在本技能中静默补节点后继续——静默补全正是偏差的主要来源
- **缺失或未确认时降级**：\`exploration.md\` 不含 \`## 功能流程图\` 段，或该段存在但**未获用户确认**（用户在流程最终确认门上拒绝或未表态）时，
  本技能 SHALL 降级为**仅凭 exploration.md** 生成提案；MUST NOT 把未确认的流程图当作既定前提（不据此生成 design 的流程引用与 tasks 的节点标注），
  并 SHALL 在**生成报告**中标注该降级

**Guardrails**
- 创建实现所需的全部制品（由 schema 的 \`apply.requires\` 定义）
- 创建新制品前始终读取依赖制品
- 若上下文严重不清晰，标记为 **[待确认]** 并询问用户。绝不猜测！
- **实质性歧义划分**：影响范围/行为契约/向后兼容性/验收标准的歧义 MUST 表面化并向用户提问（标记 [待确认]）；细节性歧义可做合理假设并记录到规划制品
- 全部制品创建后，展示设计蓝图摘要并等待用户确认，之后才建议实现。（**delegated 模式例外**：抑制该停点，改输出结构化回执并交回主权）
- **规划边界：验证后停止** —— 独立调用在验证 PASS 后停止，MUST NOT 生成需求文档、MUST NOT 呈现生成 / 跳过桥；需求文档只由独立 \`iagent-requirement-doc\` 技能按需生成
- 若同名变更已存在，询问用户是要继续它还是新建一个
- 每次写入后确认制品文件存在，再继续下一个

## Markdown 制品生成（强制 —— Markdown-first）

严格遵循**项目规范** \`.iagent/rules/spec.md\` 的制品协议要点（G1-G7）：

- proposal / specs / design 直接写入 OpenSpec Markdown，tasks 直接写入 tasks.md。
- 使用 \`iagent spec instructions apply --change "<name>" --json\`（初检 / 终检）与 \`iagent spec instructions <artifact-id> --change "<name>" --json\` 获取状态、路径和模板摘要；MUST NOT 以独立 \`status --json\` 作为起草期状态来源。
- 不创建或更新 \`change.json\` / \`tasks.json\` 作为新变更真源；CLI JSON 仅为运行时响应。
- 每次写入后运行 \`iagent spec validate --change "<name>" --partial\`（起草期：缺失制品记 \`incomplete\`，非错误），定稿后用 strict \`iagent spec validate --change "<name>"\` 终检，按文件路径和行号修正 invalid。
- 每个可测 Scenario 必须在 tasks.md 有实现或测试任务，并标注 \`Spec Ref\` / \`Scenario Ref\`。

**追溯规范形态（与 spec-verify-proposal 的 D3 同一口径）**：\`Spec Ref = capability / Requirement\`、\`Scenario Ref = <Scenario>\`（场景叶子名，只写 \`#### Scenario:\` 的名称，由同一任务的 Spec Ref 补全 \`capability / Requirement / Scenario\` 全路径后参与覆盖校验）。只写 capability 不是有效 Spec Ref（缺少 Requirement，会被报 \`spec-ref-missing-requirement\`），MUST NOT 计为 Requirement 覆盖；任务无 Spec Ref 却写叶子名时报 \`scenario-ref-missing-context\`（缺少上下文），任务有 ≥2 条 Spec Ref 且场景为叶子名时报 \`ambiguous-scenario-ref\`（歧义），两者 MUST 写全路径，MUST NOT 猜测归属；HTML 注释式与一行双引用等价计分，但规范形态仍是两行。
- 依赖文件必须从磁盘重新读取；context/rules 只作为本技能约束，不复制进制品。

**流程基准**：若 exploration.md 含经确认的功能流程图，design.md 引用原流程，tasks.md 标注节点 id；未确认流程图不得作为既定前提并在报告中记录降级。`,
        license: 'MIT',
        compatibility: '依赖 iagent CLI（spec 命令组）与 CodeGraph MCP（可选）。',
        metadata: { author: 'mi-agent-tools' },
        references: [
            { path: REVIEW_DIMENSIONS_REFERENCE, content: REVIEW_DIMENSIONS_REFERENCE_FULL },
            { path: 'references/branch-isolation.md', content: BRANCH_ISOLATION_FULL },
            { path: 'references/project-grounding.md', content: PROJECT_GROUNDING_FULL },
        ],
    };
}

export function getSpecProposeCommandTemplate(): CommandTemplate {
    return {
        name: 'iAgent: 创建变更提案',
        description: '创建变更提案 —— 一步生成所有 artifact（proposal/design/specs/tasks）',
        category: 'iAgent / 规格',
        tags: ['iagent', 'spec', 'propose'],
        content: deriveCommandContent(getSpecProposeSkillTemplate().instructions),
    };
}
