/**
 * spec 类型技能模板：实现变更。
 */
import type { SkillTemplate, CommandTemplate } from '../types.js';
import { deriveCommandContent } from '../derive-command.js';
import { skillDelegation, SUBAGENT_DISPATCH } from '../tool-whitelist.js';
import { renderGateWhitelistSection } from '../prompt-gate.js';
import { DYNAMIC_RULE_LOADING_FULL } from '../rule-loading-protocol.js';
import { PROJECT_GROUNDING_FULL } from '../project-grounding.js';
import { REVIEW_DIMENSIONS_REFERENCE, REVIEW_DIMENSIONS_REFERENCE_FULL } from '../review-dimensions.js';
import {
    LESSONS_PROTOCOL_FULL,
    LESSONS_PROTOCOL_REFERENCE,
    renderLessonProtocolPointer,
} from '../lessons-protocol.js';
import {
    BRANCH_ISOLATION_FULL,
    renderApplyBranchAdmission,
    renderBranchStateSection,
} from '../branch-isolation.js';
import {
    GATE_SKIP_IDS,
    LEGACY_AUTO_MODE_PARAM,
    renderDelegationModeContract,
    renderGateSkipOption,
} from '../../host-orchestration/delegation-contract.js';

const BATCH_SCHEDULING_FULL = `6. **实现任务（批调度循环，直至完成或被阻塞）**

   **变更级 handoff 包（流程级，一次产出、跨阶段复用）：**

   - **路径**：项目根下 \`.openspec-tmp/pipeline-<change-name>/handoff-pack.md\`（用 \`path.join()\` 构造；该目录已被 \`.gitignore\` 排除，**不进提交面**）
   - **跨阶段复用（优先）**：\`iagent_spec_propose\` 在提案定稿时已产出该包 → apply **只读复用**，MUST NOT 重产整包；收尾时仅向 \`## 阶段结论\` 追加一行。包内并列节 \`## 硬约束\` 与 \`## 项目约束\` 只读复用（MUST NOT 写入或改写）；本技能 MUST NOT 新增 grill 纸迹校验、术语写入或 ADR 判定逻辑
   - **独立调用时（包不存在）**：按同一六节协议**产出一次**（只在首次派发前产出，不按批重产、也不按单元重产）；仅在包不存在、首次产包的这一次读取 proposal 的 \`## 项目约束\` 与 \`### 已核对未采用\` 并复制为并列节 \`## 项目约束\`（缺失记 WARN 并按「无项目约束」继续；包存在时仍只读包），否则独立调用会丢失项目约束
   - **头部固定元信息**：\`change: <name>\` / \`producedBy: propose|apply\` / \`producedAt: <ISO>\` / \`sourceFingerprint: <hash>\`
   - **指纹校验**：阶段入口比对当前制品（proposal / design / specs / tasks）的内容指纹；与 \`sourceFingerprint\` 不一致 → 重建整包并记 WARN，MUST NOT 静默沿用陈旧包
   - handoff 包是实现的**只读输入面**：主 agent 只读该包（+ 任务清单），变更目录中的其他内容一律不读
   - 包内章节固定为六节 + 制品清单（位于契约节之后、规范要点节之前；**与六节并列、不计入六节**）+ \`## 已确认门\`（门账本，**与六节并列、不计入六节**）+ 并列节 \`## 硬约束\`（只读复用、**不计入六节**）+ 并列节 \`## 项目约束\`（只读复用、**不计入六节**）+ 可选 \`## 阶段结论\`（六节顺序如下）：
     - \`## 变更摘要\` — 从 proposal.md 蒸馏出的变更要点（why/whatChanges）：本变更做什么、为什么
     - \`## 契约\` — 从 specs + design 蒸馏出的接口签名 / 数据结构 / 表字段
     - \`## 规范要点\` — 主 agent 一次性蒸馏出的**全部存在规则源**（\`.iagent/rules/*.md\`、\`CLAUDE.md\`、\`AGENTS.md\`）关键护栏，逐条标注来源路径（绝不由各任务分别蒸馏）
     - \`## 文件归属表\` — 派发单元 → 该单元允许修改的文件
     - \`## Codebase 摘要\` — 预扫描 / 探查摘要结论（分层 / 依赖事实，否则主 agent 需重新推导）
     - \`## 已产出（跨单元可见）\` — 产出登记表：已产出文件 + 公开签名，每批结束后追加
     - \`## 已确认门\`（门账本；**不是第七个内容节**，不改变六节语义与相对顺序）— 每行一个已确认门：Markdown 表格行 \`| <门承载 id> | <确认阶段> |\`（表头 \`| 门 id | 确认阶段 |\` 与分隔行 \`| --- | --- |\` 由解析侧跳过）。门 id 值域收敛到 \`GATE_SKIP_IDS\`（当前仅 \`design-confirmation\`），条目只表达「该门已由父级承载」，MUST NOT 记录业务决策正文、MUST NOT 写入父级阶段门 id；父级在门确认后立即写、委派前校验存在，本技能（及 verify / archive）**只读**该段，MUST NOT 改写既有条目
     - \`## 硬约束\`（并列节，**不是第七个内容节**）— 由 propose 产出，本技能**只读复用**（MUST NOT 写入、改写或回填），也 MUST NOT 据此新增 grill 纸迹校验、术语写入或 ADR 判定逻辑；缺失时按「无硬约束」处理并记 WARN，MUST NOT 判定整包无效
     - \`## 项目约束\`（并列节，**不是第七个内容节**）— 由 propose 原样承接 proposal 的 C 表与「已核对未采用」清单，本技能**只读复用**（MUST NOT 写入、改写或回填）；缺失时记 WARN 并按「无项目约束」继续，MUST NOT 判定整包无效
     - \`## 阶段结论\`（可选，**只追加不改写**）— 每阶段一条，五列：\`phase\` / \`status\` / \`artifact\` / \`nextAllowed\` / \`tokens\`（可用时填 \`tokens=<数值>\`，不可得填 \`—\`）
   - 产出后编排器 MUST NOT 重产整包 —— 只允许向 \`## 已产出（跨单元可见）\`、\`## 已确认门\`（仅追加新条目，MUST NOT 改写父级既有条目）与 \`## 阶段结论\` **追加**内容（见批后步骤）

   **批前加载批调度配置（权威载体：\`.iagent/config.yaml\` 的 \`apply:\` 段）：**
   - \`apply.concurrency\`（正整数）：**每批单元数**软上限，缺省 3，非法值回退 3 并告警
   - \`apply.mergeAdjacent\`（布尔）：相邻简单任务是否合并为一个派发单元，缺省 true
   - \`apply.maxParallelSubagents\`（非负整数）：单批允许派发的子代理上限，缺省 1（= 不派发、纯内联；0 = 显式关闭）
   - **旧位置弃用**：\`openspec/config.yaml\` 的同名字段不再生效（只读一次 WARN 指向迁移目标，MUST NOT 采用其取值）；段或字段缺失时运行 \`iagent config show\` 取生效值
   - **确定性批计划优先**：\`iagent spec instructions apply --change "<name>" --json\` 返回的 \`batchPlan\`（单元 / 批次 / 串行约束）为本步批计划的**唯一权威来源**；缺失时回退按 \`group\` 串行并记 WARN，MUST NOT 由 AI 从 design 文本推断依赖

   **加载批后编译检查配置：**
   - 从 \`.iagent/config.yaml\` 读取 \`compileCheck.incremental\`（段或字段缺失时运行 \`iagent config show\` 取生效值）
   - 为 true（缺省）时：每批任务完成后执行**批后编译检查** —— 复用收尾全量所用的**同一条命令**（显式 \`command\` 或描述符探测结果），只把报告范围限定为本批改动的模块；失败进入与收尾全量相同的自动修复循环（同一重试预算），耗尽即写 \`fail\` 证据并暂停
   - 为 false 时：跳过批后检查并说明「仅做 Step 8 收尾全量检查」
   - 旧位置 \`openspec/config.yaml\` 的 \`apply.incrementalCheck\` 不再生效（仅一次 WARN，见 Step 8 的配置弃用段）
   - 命令判定 / monorepo 归组去重 / 证据口径见 \`references/compile-check.md\`（执行前 MUST 先 Read）

   **批前项目约束核对（强制，每批开始时；细则见 \`references/project-grounding.md\`）：**

   - 读取 handoff 包 \`## 项目约束\` 中与本批任务相关的条目（按任务 id 或 \`约定：C<n>\` 匹配）；逐条打开其中的代码锚点（\`file:line\` / 符号），核对真实签名与调用方式
   - 实现 MUST 通过约束指定的既有封装 / 入口（如 SQL 必须走既有查询封装，禁止直接拼接 SQL 或新建平行封装）；绕过或新建抽象 MUST 先返回提案修订并在设计决策 \`DD<n>\` 中写明理由，MUST NOT 在本批静默绕过
   - 代码锚点失效（文件 / 行号 / 符号已变化）→ 以当前代码为准重新核对并在 \`apply-progress.md\` 记 WARN；任务要求与约束冲突 → 停在当前批并报告，不得强行实现
   - 批后向 \`apply-progress.md\` 追加本批 \`C<n> → 实际调用点 file:line\`；无关联约束的任务记「无」

   **批调度循环**（按 \`batchPlan\` 的批次与串行约束逐批执行；默认主 agent 内联，条件满足时按单元派发子代理）：

   **批形态判定（每批开始时 强制）：**
   - 批含 **≥2** 个单元 → 产出或复用 handoff 包（若尚未存在则按同一六节协议产出一次），由主 agent 按单元顺序实现
   - 批含 **<2** 个单元 → 由主 agent 直接实现，且 MUST NOT **新产出**包（已有 handoff 包仍可只读复用）

   1. **单任务批**：由你直接实现该任务 —— 标明「单任务批（串行）」；展示当前任务，完成所需代码改动，保持最小且聚焦
   2. **多单元批 —— 批状态提示**：输出批位置（Batch N/M）、本批单元数与任务组；说明「批内独立只读可并行、写同一文件串行」
   3. **批前重叠检查**：跨单元检查本批任务的目标文件；不同单元中会修改同一文件的任务 MUST 串行执行
   4. **批内并行只读**：同一批内独立 Read / Grep / CodeGraph 查询 MAY 在同一回合并行发起；MUST NOT 声称这是独立上下文的并行实现
   5. **写入规则与条件派发（强制判定顺序）**：写不同文件的任务 MAY 在同一回合发起；写同一文件的任务 MUST 串行。**仅当同时满足三条件**才 MAY 按单元派发子代理：① 宿主协商声明 \`delegate\`；② 本批单元数 ≥ 3；③ 各单元目标文件集合两两不相交。任一不满足 / 任一子代理失败 / 宿主能力降级 → **立即回退内联**（MUST NOT 重试派发）；\`apply.maxParallelSubagents\` 缺省 1 时完全不派发。派发使用 Stage Envelope（路径 + 结构化字段）与四列回执 \`<task id> | <status> | <output file> | <public signature>\`，主 agent 串行合并回执并集中勾选。MUST NOT 把内联执行表述为委派完成，MUST NOT 把委派执行表述为独立上下文的并行代码生成
   6. **批后收束**：对照任务需求核验结果 → 由你集中更新 tasks.md（\`- [ ]\` → \`- [x]\`，仅限已确认完成的任务）→ 向 handoff 包 \`## 已产出（跨单元可见）\` 与 \`apply-progress.md\` 追加本批产出文件与公开签名
   6.5 **批后编译检查**（\`compileCheck.incremental=true\` 时）：复用收尾全量的同一条命令对**本批改动模块**执行检查 → 失败进入自动修复循环（与收尾全量同一重试预算）→ 耗尽即写 \`fail\` 证据并**暂停**（MUST NOT 继续后续批次、MUST NOT 进入 Step 9）；\`incremental=false\` 时跳过并说明「仅做收尾全量检查」→ 通过后进入下一批
   6.6 **批后增量审查（强制，顺序在 6.5 编译检查之后）**：按 R1-R9 审查**本批改动文件**（增量，MUST NOT 全量重扫、MUST NOT 重跑已通过批次），并应用命中的技术栈附加检查项；维度单一源 \`src/core/templates/review-dimensions.ts\`，细则 \`references/review-dimensions.md\`（含技术栈审查档案）。**P0 阻断本批**：同一主上下文按 fixDiff 修复 ≤3 次，耗尽 → 暂停并报告 \`文件:行\`，该批任务 MUST NOT 勾选为 \`[x]\`、MUST NOT 进入后续批次；P1/P2 记录不阻断。结论追加到 \`.openspec-tmp/pipeline-<change-name>/review-report.md\`（\`stage=implement\` 列）。编译失败时审查延后到编译通过后，MUST NOT 叠加双重阻断、MUST NOT 因编译失败跳过审查
   7. **失败任务**：由你串行重试该失败任务一次 → 若重试仍失败，暂停并向用户报告（该任务保持未勾选 \`- [ ]\`）

   **进度与读取纪律（主 agent 职责）：**

   - **进度登记表**：\`.openspec-tmp/pipeline-<change-name>/apply-progress.md\`，每任务一行 —— \`<任务 id> | <状态> | <产出文件> | <公开签名>\`；MUST NOT 粘贴代码正文；失败任务附失败原因摘要。
   - 「公开签名」定义：产出中可能被其他任务引用的符号签名 —— 函数 / 方法 / 类型 / 接口 / 导出常量 / CLI 命令（含参数与返回类型）；无可引用产出时记「无」。
   - **空值**：包 \`## 契约\` 无对应条目时，包与进度表的公开签名列均记「无」，MUST NOT 留空；MUST NOT 编造。
   - **读取纪律**：MUST NOT 重读 handoff 包已覆盖的 proposal / specs / design，MUST NOT 重跑包已覆盖的 CodeGraph 查询；包缺项时 MAY 补查，并在进度表记录「缺什么、补查了什么」。
   - **反幻觉**：包是蒸馏视图，不是制品替代品；包中缺少某项时 MUST 查阅制品本身，MUST NOT 猜测字段或契约。

   **fail-safe 降级：**

   - 临时工作区不可写时：先降级到系统临时目录（\`iagent-pipeline-<change-name>/\`）；若仍失败，按下方降级
   - handoff 包无法产出，或项目没有 \`.iagent/rules/coding-rules.md\` 时：降级为既有内联读取并记录 WARN —— MUST NOT 阻断实现
   - \`${renderGateSkipOption(GATE_SKIP_IDS)}\`（门承载参数；\`${LEGACY_AUTO_MODE_PARAM}=true\` 为兼容等价写法）只跳过 Step 5.5 设计确认门 —— 共享资源协议 MUST NOT 因该参数而豁免

   **执行方式（强制）：**
   - apply 阶段**默认由主 agent 内联**执行（\`executionMode=inline\`）；仅在上述三条件同时满足时 MAY 按单元派发子代理（\`executionMode\` 回执记实际形态）
   - \`apply.concurrency\` 只表示每批单元数；子代理并发上限由 \`apply.maxParallelSubagents\` 控制
   - 兼容窗内旧 \`subagent\` 回执记 deprecation WARN 并允许推进（下个 major 收紧）

   **串行降级（无 batchPlan）：**
   - 若 \`instructions apply --json\` 未返回 \`batchPlan\`：回退按 \`group\` 串行 —— 对每个待办任务展示当前任务、完成代码改动、把 tasks.md 勾选框置为 \`- [x]\`，继续下一个任务；记 WARN「batchPlan 缺失，已回退 group 串行」

   **任务产出处理规则：**

   实现任务时，按任务标签区分**三**类产出：

   **代码实现**（带 \`[代码]\` 标签或无标签的任务）：
   - 在合适的项目源码位置创建/修改文件
   - 遵循常规实现流程

   **测试代码**（带 \`[测试]\` 标签的任务）：
       - **MUST 委派 \`iagent_test\`**（传入测试层级与优先级）生成测试代码 —— MUST NOT 在 apply 内另立一套测试规则。\`iagent_test\` 不可用（degraded / 技能缺失）时记录 WARN 并按同一测试规则本地实现，MUST NOT 伪装为委派完成
       - **框架探测**：从构建文件（\`pom.xml\` → JUnit 4/5 + Mockito；\`build.gradle\` → JUnit 4/5 + Mockito；\`package.json\` → Vitest / Jest / Mocha）与结构线索（\`src/test/\` 或 \`test/\` 下的既有测试文件）探测项目测试框架；对齐**既有**测试风格（注解、断言、命名约定）—— 不得另造新风格
       - **覆盖范围**（最低要求）：① spec Scenario —— 为任务 \`Spec Ref\` 中引用的每个 \`#### Scenario:\` 写一个测试；② BCDE 边界 —— Boundary（最小/最大值、空集合）、Condition（null 入参、缺失字段）、Default（默认构造对象、未设置枚举）、Error（非法入参、抛出的异常）；③ 若某 Scenario 被判定为不可测，把结论以注释写入测试文件，使"未写"与"从未评估"可区分
       - **测试结构**：每个被测生产类一个测试类，命名为 \`<ClassName>Test\`（Java）或 \`<className>.test.<ext>\`（Node）；每个测试方法用 \`@Test\`（JUnit）/ \`it(...)\`（Vitest/Jest/Mocha）注解覆盖**一个**逻辑 Scenario；采用 Arrange-Act-Assert (AAA) 模式
       - **反模式防护**：MUST NOT 写永远通过的测试（无断言）、MUST NOT 用 \`Thread.sleep()\` 处理异步（用 \`await\` / \`CompletableFuture\`）、MUST NOT 依赖测试执行顺序（每个测试相互隔离）、MUST 用框架的 mock 库 mock 外部依赖（DB / HTTP / 文件 I/O）
       - 落盘位置遵循项目测试目录结构（如 \`src/test/java/...\`、\`test/...\`）—— \`[测试]\` 任务 MUST NOT 走 \`产出:\` → \`attachments/\` 规则，因为放在 \`attachments/\` 下的测试代码无法执行
       - \`[测试]\` 任务 MUST NOT 当作补充文档处理
       - 测试任务依赖其实现任务：当测试任务所测行为由另一任务实现时，把该测试任务排到更晚的批 —— MUST NOT 与其实现任务并发运行
   **补充文档**（带 \`[DB脚本]\`、\`[使用说明]\`、\`[API文档]\`、\`[配置示例]\`、\`[部署说明]\`、\`[测试数据]\` 标签的任务）：
   - 读取任务的 \`产出:\` 字段以确定输出路径
   - 默认路径：\`<changeRoot>/attachments/<filename>\`
   - 直接在默认 \`attachments/\` 位置创建文件，无需询问
   - 若 \`产出:\` 字段指定的路径在 \`attachments/\` 之外，或你判断其他位置更合适，MUST 暂停并询问用户确认后再放置文件
   - 用户批准其他位置后，更新 \`tasks.md\` 中的 \`产出:\` 字段以反映实际路径
   - 文件创建完成后标记该任务完成

   **计划外补充文档：**

   若实现过程中 AI 发现需要一份 \`tasks.md\` 中未列出的补充文档：
   - 暂停当前任务
   - 向用户说明所需文档及其原因
   - 等待用户确认
   - 用户确认：向 \`tasks.md\` 新增一个带相应类型标签与 \`产出:\` 路径的任务，执行它，然后继续剩余任务
   - 用户拒绝：记录该决定，不创建并继续

   **遇以下情况暂停：**
   - 任务含义不清 → 请求澄清
   - 实现暴露设计问题 → 建议更新制品
   - 遇到错误或阻塞 → 报告并等待指引
   - 用户中断 → 完成当前批、把剩余任务标为未完成，然后暂停
   - 实现揭示必须收窄、延后或简化某任务的 spec 行为才能通过 → 标 **[待确认]** 并说明差异，询问用户，确认后先更新 proposal/specs/design 再继续（见 Guardrails 中的范围蔓延护栏）

`;

/**
 * Step 8 细则（`references/compile-check.md`）：描述符探测矩阵、命令构造、
 * monorepo 归组去重、证据模板与终态判定表。
 *
 * 下沉只为预算与渐进披露，**不降低约束强度**：主文件保留门 / 判定 / 证据 / 失败处置
 * 骨架；本文件不可读时按主文件内联摘要继续，MUST NOT 跳过编译检查。
 */
const COMPILE_CHECK_DETAIL = `# 编译检查细则（spec-apply Step 8）

> 本文件是 Step 8 的细则展开。主 SKILL 的 8.1–8.10 是**唯一执行顺序**；此处只补充如何判定、如何构造命令、证据长什么样。二者冲突时以主文件为准。

## 1. 配置读取与默认值

- 权威载体：项目 \`.iagent/config.yaml\` 的顶层 \`compileCheck\` 段；\`openspec/config.yaml\` 的同名字段与 \`apply.incrementalCheck\` **不再生效**（只读一次并 WARN，指向迁移目标）。
- 段或字段缺失时：运行 \`iagent config show\` 读取生效值（**单一默认值真源**在 \`src/core/project-config.ts\` 的 \`DEFAULT_COMPILE_CHECK\`）；CLI 不可用时按下表兜底并记 WARN —— MUST NOT 定义第二套默认值。

| 字段 | 类型 | 默认 | 语义 |
| :--- | :--- | :--- | :--- |
| \`enabled\` | 布尔 | \`true\` | 是否执行；\`false\` = 项目级显式禁用（唯一合法的 \`disabled\` 来源） |
| \`command\` | 字符串 | 空 | 显式命令（优先级最高）；空 = 自动探测 |
| \`timeoutMs\` | 整数 | \`600000\` | 单条命令超时（毫秒），超时计为失败 |
| \`incremental\` | 布尔 | \`true\` | 每批结束后是否执行批后编译检查（复用同一命令） |
| \`autoFix\` | 布尔 | \`true\` | 失败后是否进入自动修复循环 |
| \`maxRetries\` | 整数 | \`3\` | 自动修复重试上限（仅 \`autoFix=true\` 生效） |

作用域：\`command\` / \`timeoutMs\` / \`maxRetries\` / \`autoFix\` / \`incremental\` **仅约束本技能**；\`iagent_debug\` 只共享 \`enabled\` 与「缺省启用」语义。

## 2. 构建描述符探测矩阵

以**变更文件最近的祖先目录**为起点向上查找（同一目录命中多个描述符时按表中顺序取第一个，命中即停止继续上升）：

| 描述符 | 构造的命令 | 说明 |
| :--- | :--- | :--- |
| \`package.json\` 且含 \`scripts.build\` | \`<pkg> run build\` | 包管理器由同目录 lockfile 决定（见 3.1）；无 lockfile 时按 \`npm run build\` |
| \`package.json\` 无 \`build\` 而存在 \`tsconfig.json\` | \`tsc --noEmit\` | 纯类型检查（不产出构建产物） |
| \`pom.xml\` | \`mvn compile -DskipTests\` | Maven；保持「不跑测试」语义 |
| \`build.gradle\` / \`build.gradle.kts\` | \`gradle compileJava\` | Gradle |
| \`build.xml\` | \`ant compile\` | Ant |
| \`go.mod\` | \`go build ./...\` | Go |
| \`Cargo.toml\` | \`cargo build\` | Rust |
| \`build.js\` | \`node build.js\` | 仓库自带的 Node 构建脚本（**仅当目标项目确有该文件时**命中） |

**禁止**：把本仓库（iagent 自身）的命令写成唯一命令；把 \`npm run build\` 当万能回退（无描述符即 \`not-applicable\`）。

## 3. 命令构造细则

### 3.1 包管理器判定（按 lockfile）

| 同目录 lockfile | 命令 |
| :--- | :--- |
| \`pnpm-lock.yaml\` | \`pnpm run build\` |
| \`package-lock.json\` | \`npm run build\` |
| \`yarn.lock\` | \`yarn build\` |
| 无 lockfile | \`npm run build\`（记录 WARN：未发现 lockfile） |

### 3.2 显式命令优先

\`compileCheck.command\` 非空 → **只**执行该命令：不追加探测命令、不因描述符命中而多跑一条。

### 3.3 monorepo 归组与去重

1. 取本批 / 本次变更涉及的文件列表（见 4）；
2. 对每个文件求**最近的祖先目录**（含自身目录）中的构建描述符；
3. 按「描述符绝对路径 + 构造出的命令字符串」归组；
4. **去重**：同一命令字符串只执行一次，\`scope\` 记该组覆盖的模块目录（多个用逗号分隔）；
5. **逐条执行**，每条命令独立记录 \`command\` / \`exitCode\` / \`scope\`；
6. 任一命令非零退出 → 文件级汇总 \`status=fail\`（其余命令仍执行完毕，便于一次看全错误）。

## 4. 变更范围降级链

1. \`tasks.md\` 中声明的 \`文件：\` / 产出路径与 \`Spec Ref\`；
2. \`git diff --name-only\` + \`git ls-files --others --exclude-standard\`（**含未跟踪文件**）；
3. 状态 JSON 的 \`contextFiles\` / \`changeRoot\`（\`iagent spec status --change <name> --json\`）；
4. 三源皆不可得 → 以**项目根**为范围执行，证据 \`scope\` 记 \`project-root\`，并记 WARN。

每次降级 MUST 记录 WARN（「范围来源降级为 X」）；MUST NOT 依赖 \`allowedEditRoots\`（该字段不存在）。

## 5. 证据文件模板

路径：\`.openspec-tmp/pipeline-<change-name>/compile-report.md\`（\`path.join()\` 构造）。

\`\`\`markdown
| change | command | exitCode | errorCount | fixedCount | status | scope | timestamp | reason |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| add-x | pnpm run build | 0 | 0 | 2 | pass | packages/a | 2026-11-01T10:00:00Z | - |
| add-x | mvn compile -DskipTests | 1 | 3 | 0 | fail | services/b | 2026-11-01T10:00:05Z | 3 个编译错误，重试耗尽 |

**summary**: status=fail, commands=2, totalErrors=3, totalFixed=2
\`\`\`

列名固定（九个字段，顺序不变）。非执行终态（\`not-applicable\` / \`disabled\`）使用固定占位：

\`\`\`markdown
| change | command | exitCode | errorCount | fixedCount | status | scope | timestamp | reason |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| add-x | - | - | 0 | 0 | not-applicable | - | 2026-11-01T10:00:00Z | 未探测到可编译产物 |

**summary**: status=not-applicable, commands=0, totalErrors=0, totalFixed=0
\`\`\`

\`reason\` 的两种非执行文案固定为「未探测到可编译产物」/「项目级显式禁用」；MUST NOT 留空、MUST NOT 使用 \`N/A\` 等变体（父流程按固定列解析）。

handoff 包 \`## 阶段结论\` 追加行（五列，status 用**编译四值**，tokens 不可得填 \`—\`）：

\`\`\`markdown
| compile | pass | .openspec-tmp/pipeline-add-x/compile-report.md | archive | — |
\`\`\`

## 6. 终态判定表

| 情形 | 终态 | 后续 |
| :--- | :--- | :--- |
| 全部命令 exitCode 0 | \`pass\` | 进入测试执行门 |
| \`enabled: false\`（项目级显式禁用） | \`disabled\` | 写证据后进入测试执行门（WARN，不表述为通过） |
| 无任何可编译产物 / 无描述符且未配置命令 | \`not-applicable\` | 写证据后进入测试执行门（WARN，不表述为通过） |
| 任一命令非零退出 / 超时 / 依赖未安装 | \`fail\` | 修复循环 \`maxRetries\` 次；仍失败 → 写证据并暂停 |
| \`autoFix=false\` 且首次失败 | \`fail\` | 直接写证据并暂停（不进入修复循环） |
| 批后检查修复耗尽 | \`fail\` | 立即写证据并暂停（不继续后续批次、不进入测试门） |

**汇总优先级**：任一命令行 \`fail\` → \`fail\`；否则全部 \`pass\` → \`pass\`；零命令时只能是 \`not-applicable\` 或 \`disabled\`（二者互斥）。

## 7. 失败分类

- **可自动修复**：类型标注缺失 / 未使用变量 / import 顺序 / 明显的拼写与引用路径错误 —— 只修改变更范围内文件后重跑同一命令。
- **需人工介入**：接口签名冲突、缺失依赖包、业务逻辑错误、环境缺失（\`command not found\`、缺 \`node_modules\`）—— 记录 \`file:line\` 后暂停。
- 超时与依赖未安装一律计为 \`fail\`（MUST NOT 记为 \`not-applicable\`）。

## 8. 辅助检查边界

lint（\`eslint\` / \`mvn checkstyle:check\`）与前端校验（JSP 标签闭合与 EL 表达式、Vue/React 组件引用）是 **Step 8 的辅助项**：

- 项目适用时照常执行；
- 失败只记 WARN 与摘要，**不参与四值终态**、**不计入证据 \`errorCount\`**；
- MUST NOT 因重写 Step 8 而移除这两步（属既有能力，静默移除即为能力收缩）。
`;

export function getSpecApplyChangeSkillTemplate(): SkillTemplate {
    return {
        name: 'iagent_spec_apply',
        description: '实现变更。当 openspec/changes/ 下已有变更制品（proposal/specs/design/tasks），需要基于规格驱动实现任务清单时使用；触发词"实现变更 / apply / 执行任务 / 按规格实现"；NOT for 无变更制品时直接描述需求（改用 iagent_workflow 引导生成制品后再实现）。',
        allowedTools: `Read, Write, Edit, Glob, Grep, Bash(iagent:*), Bash(npm:*), Bash(pnpm:*), Bash(yarn:*), Bash(node:*), Bash(git:*), Bash(tsc:*), Bash(mvn:*), Bash(ant:*), Bash(gradle:*), Bash(go:*), Bash(cargo:*), ${skillDelegation(['test'])}, ${SUBAGENT_DISPATCH}`,
        type: 'spec',
        instructions: `**实现前按三层读取规则与技能（MUST NOT 全量读取）：① \`iagent rules --json --type impl\` → \`always\` 层（config context / \`CLAUDE.md\` / \`AGENTS.md\`）恒读、\`phase\` 层（\`coding-rules.md\`）MUST 读、\`onDemand\` 层与本次实现相关时读；② \`iagent skills --json --phase implement\` → 读取筛选结果（design-only 不要求；可加 \`--scope\`/\`--dimension\`）。逐源记录未读声明（相关性 / 读取 / 理由）；源缺失显式记「不存在」，读取失败记 WARN 并计入未读；\`validation.status=incomplete\` 记 WARN 并列入回执 \`skillsIncomplete\`；回执携带 \`rulesRead\` / \`rulesSkipped\` / \`skillsRead\` / \`skillsReadDimensions\` / \`skillsSkipped\`。细则见 \`references/rule-loading.md\`。** 禁止猜测数据库字段、API 参数或业务规则 —— 标 **[待确认]** 并询问用户。

按 openspec/changes/ 下的变更制品（proposal/specs/design/tasks）实现任务。

${renderGateWhitelistSection()}

> 本技能的设计确认门（Step 5.5）是硬性停止点；只读扫描 / 状态查询 / 技能委派不是门。

**Input**: 可选指定变更名；省略时检查能否从对话上下文推断。若含糊或有歧义，MUST 提示可用变更供用户选择。工作流可传入 \`${renderGateSkipOption(GATE_SKIP_IDS)}\` 以跳过设计确认门，实现自动执行（\`${LEGACY_AUTO_MODE_PARAM}=true\` 为同语义的兼容写法；两者都**只**跳过设计确认门）。

${renderDelegationModeContract()}

**执行方式与增量复验（强制）**：

- 本阶段由主 agent 内联执行，回执声明 \`executionMode=inline\` / \`independence=self\` / \`readScope\` / \`skillsRead\` / \`skillsReadDimensions\` / \`skillsIncomplete\`；MUST NOT 派发 \`Agent\` / \`Task\` 子代理；兼容窗内旧 \`subagent\` 回执记 deprecation WARN。\`iagent_test\` 子阶段以内联技能调用执行。
- 子代理 MUST FIRST 读 handoff 包「## 制品清单」，按锚点增量读取；回执写 readScope。
- handoff 包内并列节 \`## 硬约束\` 与 \`## 项目约束\` 只读复用（MUST NOT 写入或改写）；本技能 MUST NOT 新增 grill 纸迹校验、术语写入或 ADR 判定逻辑。实现须遵循 \`## 项目约束\` 的既有封装与调用方式（细则 \`references/project-grounding.md\`）。
- 增量复验：验证 FAIL 修复后新开只读代理，传 fixDiff + 上轮 reportPath；只验证增量并对未覆盖范围输出 residual 清单；禁止 resume 充当复验（contextReplay=true 记 WARN）。
- 「## 阶段结论」使用 5 列（含 tokens），不可得填 —；指纹优先 iagent spec fingerprint --change <name>。

**Steps**

1. **选择变更**

   已提供名称则直接使用；否则：
   - 用户提到变更时，从对话上下文推断
   - 仅存在一个活动变更时自动选择
   - 若有歧义，运行 \`iagent spec status --json\` 获取可用变更，并用 **{{ASK_USER}} tool** 让用户选择

   始终声明"正在使用变更：<name>"，并说明如何覆盖（如 \`/iagent:spec-apply <other>\`）。

2. **检查状态以了解 schema**
   \`\`\`bash
   iagent spec status --change "<name>" --json
   \`\`\`
   解析 JSON 以了解：
   - \`schemaName\`：正在使用的工作流（如 "spec-driven"）
   - \`planningHome\`、\`changeRoot\` 与 \`artifactPaths\`：规划范围与编辑约束（编辑范围即 \`changeRoot\`；路径 MUST 取自 CLI 字段，不得自行拼接）
   - \`progress\`：任务总数、已完成数、剩余数
   - 哪个制品承载任务（spec-driven 通常为 "tasks"，其他类型以状态输出为准）

   **跳过制品（skipped）处理：** 若状态报告某制品为 \`skipped\`（变更声明了 \`skip_specs\`），不要把它当作缺失 —— 其依赖视为已满足，其余制品照常实现。此类制品不会在 Step 3 返回的 \`instruction\` 状态中被标为未完成。

   **范围字段非必需：** \`allowedEditRoots\` 等范围扩展字段**均非必需字段**（\`getChangeStatus\` 不返回它们）：字段缺失时按 \`changeRoot\` / \`contextFiles\` 继续并记 WARN，MUST NOT 因此把变更判为不可实现。

   **可选制品（optional）处理：** \`design\` 状态为 \`optional\` 表示未创建且不阻塞实现，MUST NOT 因其缺失把调度判为 blocked，也 MUST NOT 为补足状态而临时创建 design.md。

3. **获取任务清单与上下文文件**

   **主路径 —— iagent CLI \`instructions apply\`（优先）：**
   \`\`\`bash
   iagent spec instructions apply --change "<name>" --json
   \`\`\`
   解析 JSON 以获得结构化任务上下文：
   - \`contextFiles\`：制品 → 文件路径映射（proposal/specs/design/tasks → 各自的绝对路径或变更内相对路径）；以此作为权威文件清单，不要假设标准文件名
   - \`progress\`：任务总数、已完成数、剩余数（用于 Step 5 的进度展示）
   - \`taskList\`：带勾选状态与分组标签的结构化任务条目（用于 Step 5.5 的批规划）
   - \`instruction\`：动态三态指令：
     - \`"blocked"\`：制品缺失或不完整 → 建议先运行 \`iagent_spec_verify\` 补全制品；实现前 STOP
     - \`"ready"\`：制品完整且存在待办任务 → 进入 Step 4（读取上下文文件）
     - \`"all_done"\`：全部任务已完成 → 祝贺并建议归档；STOP

   **Markdown 制品上下文（所有新变更的主源）：**

   直接读取 CLI 返回的 contextFiles 中的 proposal.md、design.md、specs/**/*.md 与 tasks.md。Markdown 是唯一可编辑的真源。历史 JSON-only 变更只作只读兼容输入且 MUST 输出 WARN；apply 期间不得更新它们。

   **任务状态：** 以 tasks.md 的勾选框为唯一权威。完成任务并验证所声明的行为后，只把该任务的勾选框从 \`- [ ]\` 改为 \`- [x]\`。不要创建或更新 tasks.json，也不要运行 render 命令。

   **降级路径（不支持 \`instructions apply\` 的旧 CLI）：**
   - 直接读取 proposal.md、specs/**/*.md、design.md 与 tasks.md。
   - 记录 WARN 说明降级原因。
   - 保持相同的 Markdown 优先语义与任务勾选规则。
   **状态处理（两条路径相同）：**
   - 制品缺失（proposal/specs/design/tasks）：给出提示，建议先用 \`iagent_spec_verify\` 补全制品
   - 全部任务已完成：祝贺并建议归档
   - 其他情况：进入实现

4. **读取上下文文件**

   遵循 Step 3 的 Markdown 优先规则 —— 直接读取结构化章节：
   - **proposal.md**：Why 与 What Changes
   - **design.md**：Decisions、架构与模块依赖
   - **specs/**/*.md**：delta 需求与 Scenario
   - **tasks.md**：带勾选状态的任务清单

   后续步骤中的 proposal/design/specs/tasks 均指这些 Markdown 制品。

5. **展示当前进度**

   展示：
   - 正在使用的 Schema
   - 进度："N/M tasks complete"
   - 剩余任务概览

**⛔ GATE: 5.5 设计确认门（强制停止）**

   读完上下文文件后、实现任何任务前，先构建统一并发批计划、展示设计方案摘要，并等待用户确认：

   **门承载参数检查（三级降级链，顺序强制 —— 主通道 → 兜底 → 门照常执行）**：

   1. **主通道 \`${renderGateSkipOption(GATE_SKIP_IDS)}\`（权威）**：若 apply 以 \`${renderGateSkipOption(GATE_SKIP_IDS)}\` 调用（兼容写法 \`${LEGACY_AUTO_MODE_PARAM}=true\`；来自 workflow / auto-workflow 自动 apply 上下文），跳过整个 Step 5.5 确认门 —— 直接进入 Step 6（批调度）。批计划仍在内部构建用于执行，但不向用户展示。该参数**仅**作用于本门，其余门与停点照常生效。主通道存在时 MUST NOT 读取账本作覆盖（\`gate-skip\` 是唯一权威）。
   2. **兜底通道 —— 门账本**：未传 \`gate-skip\` 时，只读变更级 handoff 包（\`.openspec-tmp/pipeline-<change-name>/handoff-pack.md\`，路径用 \`path.join()\` 构造，MUST NOT 作为委派参数传入）的 \`## 已确认门\` 段。段内声明 \`design-confirmation\` 且与父级阶段回执的 \`confirmedGates\` 一致 → 跳过 Step 5.5 并记 WARN「使用了门账本兜底通道」（否则无法区分「参数生效」与「账本兜底」）。账本条目 MUST NOT 超出回执声明的已确认门：**不一致 / 条目过期（伪造、人工改写）→ 记 WARN 并视为未确认**，回到第 3 级。
   3. **两者皆缺 —— 门照常执行（fail-safe）**：既无 \`gate-skip\` 也无账本条目（段缺失 / 段内无该门）时，Step 5.5 MUST 照常执行并等待用户显式确认；MUST NOT 静默跳过、MUST NOT 以「父流程不会重复确认」推断为已确认。

   **门账本只表达门承载语义**：条目取值域收敛到 \`GATE_SKIP_IDS\`（当前仅 \`design-confirmation\`），MUST NOT 写入父级阶段门 id（\`implementation-bridge\` 不在域内，写入即触发 \`invalid-receipt\`）；解析跳过表头行与分隔行、剥离首尾 \`|\`，未知门 id 忽略 + WARN；账本段缺失**不产生 WARN**（无账本属合法 fail-safe 状态）。本技能只读账本，MUST NOT 改写父级已写入的条目，只允许向 \`## 阶段结论\` 追加行。

   **先构建批计划（消费确定性 batchPlan）：**
   - 从 \`iagent spec instructions apply --json\` 读取 \`batchPlan\`：单元 / 批次 / 串行约束均为 CLI 确定性派生（按 group 聚合、按 \`依赖:\` 与文件集合冲突划批），MUST NOT 由 AI 从 design 文本另行推断
   - \`batchPlan\` 缺失时回退按 \`group\` 串行，并在蓝图中注明 "(batchPlan 缺失 - 按 group 串行)"
   - 批内串行约束（\`serial: true\`）来自 batchPlan 的文件交集判定；主 agent 按批次与串行约束执行
   - 条件派发判定（三条件同 \`delegate\` / 单元 ≥3 / 文件不交叉）在批调度步骤执行，蓝图只展示批计划不展示派发决策

   \`\`\`
   📋 **设计方案确认**

   **变更**: <change-name> | **Schema**: <schema-name>

   ### 变更概要
   <from proposal Why section>

   ### 关键设计决策
   <from design Decisions section>

   ### 涉及的数据结构 / API
   <from design or specs>

   ### [待确认] 项目
   <list pending items, or "(无 - 已全部解决)">

   ### 任务数: N (0/N 完成)

   ### 批计划（来自 batchPlan）
   <batchPlan 缺失时写 "(batchPlan 缺失 - 按 group 串行)">，否则：
   | 批号 | 单元 / 任务 | 派生依据 | 串行约束 |
   |-----|------------|---------|----------|
   | 1 | <unit id / task ids> | <group / dependencies / fileConflict> | <是 / 否> |
   <派生依据 MUST 照抄 batchPlan 的 reason 字段，MUST NOT 标注为 AI 推断>

   ### 补充文档
   <list supplement tasks with their type labels and output paths, or "(无)">

   WAIT for user to explicitly reply "确认" before implementing.
   [确认 ✓] [修改设计] [取消]
   \`\`\`

   - 若用户回复 **"确认"**：一次确认覆盖**全部**批 —— 进入 Step 6 开始批调度
   - 若用户回复 **"修改设计"** 或 **"取消"**：STOP 并等待设计更新（不实现任何任务）
   - **门承载参数覆盖**：\`${renderGateSkipOption(GATE_SKIP_IDS)}\`（兼容写法 \`${LEGACY_AUTO_MODE_PARAM}=true\`）时整道门被跳过 —— 不展示蓝图，直接进入 Step 6。未设置该参数或其为 false 时**不能**跳过本门（唯一例外：Step 5.5 第 2 级的账本兜底通道命中 —— 段内声明 \`design-confirmation\` 且与回执 \`confirmedGates\` 一致 → 跳过并记 WARN「使用了门账本兜底通道」；不一致 / 过期 → 视为未确认，本门照常执行）。
   - 本门**不能**跳过 —— 未经显式确认不得继续（除非主通道参数或账本兜底通道生效）

   **worktree 准入（强制；细则见 \`references/branch-isolation.md\`）**

   ${renderBranchStateSection()}

   ${renderApplyBranchAdmission()}

   **临时工作区协议（流程级，由主代理管理）：**
   - 用户确认设计后（或门承载参数生效时）、派发任何批**之前**，创建流程级临时工作区 —— **优先项目内**：项目根下的 \`.openspec-tmp/pipeline-<change-name>/\`（路径用 path.join 构建以保证跨平台）。若项目 \`.gitignore\` 中尚无 \`.openspec-tmp/\` 条目则补上，使该工作区不会污染 git status；清理后保留该条目供后续运行使用。若项目根不可写，降级到系统临时目录 \`iagent-pipeline-<change-name>/\` 并记录 WARN 说明降级位置
   - 流程内产生的所有临时文件（handoff 包、编译校验脚本、临时配置、草稿输出）MUST 放在该工作区内 —— 不得把临时文件散落到项目目录各处
   - 工作区是**流程级**（不是 apply 级）：流程开始时创建一次、流程结束时清理一次 —— 不得按任务或按批创建/删除临时目录

> **批调度细则下沉**：Step 6 并发批调度协议（批形态判定、内联执行单元、共享资源协议、失败处理）见 \`references/batch-scheduling.md\`；执行 Step 6 前 MUST 先 \`Read\` 该文件。

7. **完成或暂停时展示状态**

   展示：
   - 本次会话完成的任务
   - 总体进度："N/M tasks complete"
   - 若全部完成：进入 Step 8（编译检查）
   - 若暂停：说明原因并等待指引

8. **编译检查阶段（硬门）** ⚠️ 强制

   全部任务完成后执行。**执行前 MUST 先 \`Read\` \`references/compile-check.md\`**（描述符探测矩阵、命令构造细则、monorepo 归组去重算法、证据模板、终态判定表）；该文件不可读时记录 WARN 并按本步内联摘要继续，MUST NOT 因此跳过编译检查或记为 \`not-applicable\`。

   **8.1 读取配置（唯一真源）**
   - 读 \`.iagent/config.yaml\` 的 \`compileCheck\`（\`enabled\` / \`command\` / \`timeoutMs\` / \`incremental\` / \`autoFix\` / \`maxRetries\`）；段或字段缺失时运行 \`iagent config show\` 取生效默认值；CLI 不可用时按 \`enabled=true\` / \`command=""\` / \`timeoutMs=600000\` / \`incremental=true\` / \`autoFix=true\` / \`maxRetries=3\` 执行并记 WARN
   - 旧位置弃用：\`openspec/config.yaml\` 若存在 \`compileCheck\` / \`apply.incrementalCheck\` 一类字段，只读一次并 WARN（指明迁移到 \`.iagent/config.yaml\` 的新字段），MUST NOT 采用其取值、MUST NOT 在两文件间合并或回退

   **8.2 启用判定**
   - \`enabled=false\` → 终态 \`disabled\`（项目级显式禁用）→ **仍须写 disabled 证据**（8.8）后再进入 Step 9，MUST NOT 跳过证据
   - \`enabled=true\` → 继续 8.3

   **8.3 变更范围（降级链，每次降级记 WARN）**
   1) \`tasks.md\` 声明的产出与 \`Spec Ref\`；2) \`git diff\`（含未跟踪文件）；3) 状态 JSON 的 \`contextFiles\` / \`changeRoot\`；三源皆不可得 → 以项目根为范围并在证据 \`scope\` 记 \`project-root\`。MUST NOT 依赖 \`allowedEditRoots\`（状态 JSON 不返回该字段）

   **8.4 命令判定（三级，运行时按目标项目确定）**
   1) \`compileCheck.command\` 非空 → 直接使用，不追加任何探测命令；2) 否则以**变更文件最近的祖先目录**向上查找构建描述符（\`package.json\` 的 \`scripts.build\` + lockfile、\`tsconfig.json\`、\`pom.xml\`、\`build.gradle(.kts)\`、\`build.xml\`、\`go.mod\`、\`Cargo.toml\`、\`build.js\`），按命中项构造命令（monorepo 按描述符归组、去重后逐条执行）；3) 均未命中 → \`not-applicable\`（\`reason\` 写「未探测到可编译产物」，MUST NOT 记为 \`pass\`）。MUST NOT 把本项目命令固化为唯一命令，也 MUST NOT 用 \`npm run build\` 当万能回退

   **8.5 执行与捕获**
   - 逐条执行命令（单条超时取 \`timeoutMs\`），记录 \`command\` / \`exitCode\` / \`scope\` 与错误数；命令超时、依赖未安装（\`command not found\` / 缺 \`node_modules\`）一律计为失败并进入 8.7，MUST NOT 归类为 \`not-applicable\`

   **8.6 失败判定**
   - 退出码非零或超时 → 失败；\`autoFix=false\` 时**首次失败即**写 \`fail\` 证据（8.8）并进入 8.9，MUST NOT 进入修复循环（\`maxRetries\` 仅在 \`autoFix=true\` 时生效）

   **8.7 自动修复循环（\`autoFix=true\`）**
   - 按可修复性分类问题（类型标注 / 未使用变量 / import 顺序），只修改变更范围内文件，重跑同一条命令；最多 \`maxRetries\` 次（默认 3）

   **8.8 写入编译证据（四终态均须产出，无终态可免写）**
   - 证据文件：\`.openspec-tmp/pipeline-<change-name>/compile-report.md\`（\`path.join()\` 构造），九列固定 \`change\` / \`command\` / \`exitCode\` / \`errorCount\` / \`fixedCount\` / \`status\` / \`scope\` / \`timestamp\` / \`reason\`，每次执行一行；文末汇总行 \`**summary**: status=<...>, commands=<n>, totalErrors=<n>, totalFixed=<n>\`（任一命令行 \`fail\` → \`fail\`；否则全部 \`pass\` → \`pass\`；零命令时只能是 \`not-applicable\` 或 \`disabled\`）
   - 非执行终态（\`not-applicable\` / \`disabled\`）的 \`command\` / \`exitCode\` / \`scope\` 记 \`-\`，\`errorCount\` / \`fixedCount\` 记 \`0\`，\`reason\` 分别写「未探测到可编译产物」/「项目级显式禁用」；MUST NOT 留空，MUST NOT 用 \`N/A\` 等自由文本变体
   - 向 handoff 包 \`## 阶段结论\` 追加一行 \`| compile | <编译四值> | <证据路径> | <nextAllowed> | — |\`（包缺失时先按六节协议产出一次）；该行 status 使用编译四值（\`pass\` / \`fail\` / \`not-applicable\` / \`disabled\`），MUST NOT 写成回执状态

   **8.9 终态判定（硬门，无会话级跳过出口）**
   - \`pass\` → 进入 Step 9
   - \`not-applicable\` / \`disabled\` → 记 WARN，摘要写「未执行编译检查（无可编译产物 / 项目级显式禁用）」，MUST NOT 表述为「通过」；随后进入 Step 9
   - \`fail\`（含重试耗尽、\`autoFix=false\`）→ **暂停并报告剩余错误（含 \`file:line\`）**：MUST NOT 进入 Step 9、MUST NOT 把任务勾为完成、MUST NOT 给出归档建议；用户要求「跳过检查继续」时保持 \`fail\`，MUST NOT 伪造 \`disabled\` / \`not-applicable\`

   **8.10 辅助检查（保留，仅 WARN）**
   - lint（TypeScript \`eslint\` / Java \`mvn checkstyle:check\`）与前端校验（JSP 标签闭合与 EL 表达式、Vue/React 组件引用）在项目适用时照常执行
   - 结果只记 WARN 与摘要，SHALL NOT 参与四值终态、SHALL NOT 计入证据 \`errorCount\`（避免「编译通过但有告警」被误判为 fail）

   **8.11 自动单测补齐（\`testGate.autoGenerate\`，默认 true）** ⚠️ 强制（受配置）
   - **位置**：§8 编译检查放行后、§9 测试门前
   - **范围**：变更范围内「有行为」的生产改动文件；先消费 tasks.md 已规划的 \`[测试]\` 任务，只对未被覆盖的目标补齐
   - **该不该测判定**：沿用 \`iagent_test\` 的「该不该测闸门 / 不测清单」——纯数据类、无分支转发方法、私有方法、框架生命周期回调与自动生成代码 MUST NOT 生成测试，且 MUST 在测试证据或报告中留痕「已评估、判定不生成」及依据
   - **执行**：主 agent 内联调用 \`iagent_test\`（传改动文件清单、已覆盖 Scenario、变更名与测试层级）；自动管线中其测试计划门自动采用推荐计划并记 WARN「计划未经用户逐项确认」
   - **禁止**：MUST NOT 静默增删 tasks.md 任务；缺口测试只登记到 handoff 包 \`## 已产出（跨单元可见）\` 与 \`test-report.md\`
   - **降级二分（strict / 显式 degraded）**：\`testGate.autoGenerate=false\`（项目配置显式关闭）→ 显式 degraded：跳过并在证据记「自动补测已由项目配置关闭」+ WARN，不阻断，MUST NOT 表述为「已测试」；项目无测试框架 → WARN 跳过并记 \`not-applicable\`（不测判定留痕）；\`iagent_test\` 不可用（宿主不支持内联调用且未经显式 degraded 协商）→ **strict 阻断并报告**，记录「本阶段未发生内联技能调用」，MUST NOT 继续测试门、MUST NOT 静默跳过、MUST NOT 表述为「已测试」；仅宿主显式协商 degraded 时才降级为跳过 + WARN 透明记录

9. **测试执行门** ⚠️ 强制（仅限变更范围内）
   - 在编译检查（§8）之后运行；§8 保持 \`-DskipTests\`/\`compile\` 语义，MUST NOT 合并两道门。
   - **探测**：按 §8.4 命中的构建描述符选择 \`mvn test\` / \`gradle test\` / \`ant test\` / \`pnpm test\` / \`npm test\` / \`go test ./...\` / \`cargo test\`；未探测到测试框架 → WARN 跳过并记 \`not-applicable\`（跳过本门并继续（非阻塞））。
   - **范围**：本变更 \`[测试]\` 任务产出的测试 + 覆盖被改文件的既有测试；变更范围外的存量失败仅 WARN，MUST NOT 计为本变更的失败。
   - **范围内失败处理**：范围内失败自动修复并重跑，至多 3 次；仍失败 → 暂停并报告，MUST NOT 把对应任务标为 \`[x]\`、MUST NOT 进入归档。
   - **证据**：写 \`.openspec-tmp/pipeline-<change-name>/test-report.md\`（九列 + \`**summary**: status=<pass|fail|not-applicable|disabled>, commands=<n>, totalPass=<n>, totalFail=<n>\`），向 handoff 包追加 \`test\` 行。
   - **UI 自动操作层（条件，见 \`iagent_test\` 1.4）**：\`testGate.uiVerification=true\` 或 tasks.md 含 \`[UI测试]\` 任务时，\`test-report.md\` 追加「UI 自动操作层」小节；其结论按同一二分处置——**环境不可用**（未安装 / 无 GUI / 平台不支持 / 应用不可访问）记 \`blocked\` 或 \`not-applicable\` + WARN 放行，MUST NOT 阻断；**环境就绪但页面操作或断言失败**视为范围内失败，修复重跑预算与本门一致（≤3），耗尽即暂停。UI 结果 MUST NOT 计入 \`**summary**:\` 的 \`totalPass\` / \`totalFail\`，MUST NOT 改变汇总行字段与取值域。
   - **实现一致性门**：运行 \`iagent spec conformance --change "<name>" --strict --rules-read "<...>" --json\` 并写 \`conformance-report.md\`；三层覆盖 + \`rulesRead\` / \`skillsRead\` 完整性（\`skills-not-read\` fail / \`skills-incomplete\` WARN）；\`fail\` / 证据缺失 → 暂停，MUST NOT 进入 Step 10。

9.9 **收尾自评（非阻断）** ${renderLessonProtocolPointer('§8 或 §9 曾失败并经修复通过')}

10. **统一临时工作区清理（保留编译 / 测试 / 一致性证据与 handoff 包）** ⚠️ 强制
   - 编译检查（§8）与测试执行门（§9）都结束后执行**一次**清理；清理对象**只限临时脚本与草稿**（编译校验脚本、临时配置、草稿输出等）
   - **MUST 保留** \`.openspec-tmp/pipeline-<change-name>/compile-report.md\`、\`test-report.md\`、\`conformance-report.md\` 与 \`handoff-pack.md\` 至**父流程归档收尾** —— 它们是父流程就绪检查的唯一判据，MUST NOT 在此删除；**迁移期同时识别旧前缀 \`apply-<change-name>/\`**
   - **独立调用（无父流程）**：保留证据并在完成摘要中报告证据文件路径，清理责任移交用户
   - **父流程调用**：由 \`spec-archive\` / \`spec-bulk-archive\` 在归档成功后清理该工作区（apply 内不删除）
   - 清理失败（文件被占用、权限不足）：记录 WARN 并给出工作区路径，MUST NOT 阻断流程

10.5 **提案制品精确暂存（收尾提示，不提交）** ⚠️ 强制
   - **worktree 模式分叉**：\`branchMode=worktree\` 时本步升级为「精确提交到 worktree 内工作分支」（见 Step 5.5 后的「worktree 准入」与「实现期提交」段及 \`references/branch-isolation.md\`，cwd=\`worktreePath\`）；\`branchMode=none\` 时保持下述只暂存语义
   - 目标变更名：本次执行的 \`<change-name>\`（无父流程时取唯一活跃变更；多活跃变更时以本次 change-name 为准）
   - 固定清单（逐条精确暂存，逐条校验前缀 \`openspec/changes/<change-name>/\`）：\`proposal.md\` / \`design.md\` / \`tasks.md\` / \`exploration.md\` / \`.openspec.yaml\` / \`specs/**/*.md\`
   - **排除**：\`attachments/**\` 与 \`需求文档.md\`
   - 逐条执行 \`git add <精确路径>\`（不存在的条目跳过），并展示拟暂存清单；**MUST NOT 使用 \`git add -A\` / \`git add openspec\` / 目录级添加**
   - **MUST NOT 执行 \`git commit\`** —— 仅暂存并提示「提案制品已暂存」；建议的提交信息尾行为 \`提案: <change-name>\`，提交请走 \`/iagent:commit\`（人工闸）
   - 暂存失败（未纳管 / 权限不足 / 路径不存在）→ 只记 WARN 并提示手动处理，MUST NOT 阻断收尾

11. **最终状态与归档建议**

   展示：
   - 编译检查终态（\`pass\` / \`not-applicable\` / \`disabled\`）与证据文件路径 —— 后两者显式标注「未执行编译检查」
   - 测试执行门结果汇总（含 \`test-report.md\` 路径与汇总状态）
   - 实现一致性门结果（含 \`conformance-report.md\` 路径与缺失项）
   - 全部任务完成状态
   - 仅在编译终态放行、测试门通过且一致性门 \`pass\` 时，建议通过 iagent spec archive "<name>" --yes（或 iagent_spec_archive 技能）归档变更


**Guardrails**
- 持续推进任务直至完成或被阻塞
- 开始前始终先阅读制品文件（proposal/specs/design/tasks）
- 任务含义不明时暂停，先询问再实现
- 实现暴露问题时暂停，并建议更新制品
- 保持代码改动最小且限定在单个任务范围内
- 集中更新 tasks.md：仅当任务的 spec 行为**完整实现**后才把已确认完成的任务标为 \`- [ ]\` → \`- [x]\` —— 部分实现或延后实现 SHALL NOT 勾选；直接实现的任务（串行降级或单任务批）在任务完全做完后立即标记完成
- ⚠️ **范围蔓延护栏**：若实现揭示必须收窄、延后或简化某任务的 spec 行为才能通过，MUST 显式提出该发现 —— 标 **[待确认]**，清楚说明 spec 与实际实现的差异，并询问用户。绝不为让任务勾选通过而静默缩小、延后或简化 spec 行为。用户确认后，MUST 先更新 proposal/specs/design 以反映调整后的范围，再继续实现。
- 遇错误、阻塞或需求不清时暂停 —— 不要猜测
- 绝不编造数据库字段名、类型或 API 端点 —— 对照既有代码核实
- 遵循分层生成顺序：Entity/DTO → Mapper/DAO → Service → Controller → Frontend
- 每个前端数据展示组件都要处理 Loading/Empty/Error/Data 状态
- 实现与既有代码或共享工具签名冲突时立即暂停
- 编译检查前做交付前自检：无猜测字段、API 契约对齐、参数已校验、UI 状态已覆盖
- 直接从变更目录读取制品文件 —— 除标准集合外不要假设具体文件名
- ⚠️ **强制**：全部任务完成后执行 Step 8 编译检查（硬门：终态只有 \`pass\` / \`fail\` / \`not-applicable\` / \`disabled\` 四值，配置载体为 \`.iagent/config.yaml\` 的 \`compileCheck\`）
- ⚠️ **强制**：编译检查后执行 Step 9 测试执行门 —— 范围限定为本次变更（范围内失败阻塞；范围外存量失败仅 WARN 且 MUST NOT 阻塞）
- ⚠️ **强制**：测试门前执行 Step 8.11 自动单测补齐（\`testGate.autoGenerate\` 默认 true）—— 先消费已规划 \`[测试]\` 任务，只补缺口；不测清单判定 MUST 留痕；MUST NOT 静默增删 tasks.md 任务
- ⚠️ **强制**：测试门后执行 Step 9.7 实现一致性门 —— 运行 \`iagent spec conformance --strict\`，校验三层覆盖与 \`rulesRead\` 完整性；\`fail\` 或证据缺失 MUST 暂停，MUST NOT 进入归档
- ⚠️ **强制**：三类证据文件（\`compile-report.md\` / \`test-report.md\` / \`conformance-report.md\`）与 handoff 包 MUST 保留至归档收尾
- ⚠️ **强制**：\`[测试]\` 任务 MUST 经**内联技能调用**委派 \`iagent_test\`（传测试层级与优先级）生成测试代码，MUST NOT 在 apply 内另立一套测试规则；该技能不可用时记录 WARN 并按同一规则本地实现（MUST NOT 伪装为委派完成）；MUST NOT 走补充文档的 \`产出:\` → \`attachments/\` 规则（放在 attachments/ 下的测试代码无法运行）。技能返回后 MUST 继续批次调度，MUST NOT 停在子技能回执

- ⚠️ **强制**：子代理派发指令 MUST 携带 EXIT GUARD（子代理退出守卫）—— 完成分配任务后立即停止并返回回执，MUST NOT 进入 plan 模式 / 设计模式，也不得提出后续步骤；编排器是唯一有权判停和推进阶段的角色
- ⚠️ **强制**：子代理 MUST 先读取 handoff 包（\`.openspec-tmp/pipeline-<change-name>/handoff-pack.md\`），再执行其它任何动作 —— 不得先做其他动作；MUST NOT 重读 proposal/specs/design，MUST NOT 重跑包已覆盖的 CodeGraph 查询；仅做增量查询
- ⚠️ **强制**：收尾按固定清单精确暂存提案制品（逐条 \`git add\`，MUST NOT 全量添加），**MUST NOT 自动 commit**；暂存失败只 WARN、不阻断收尾
- ⚠️ **强制**：编译检查为硬门 —— \`fail\` 时 MUST 暂停并报告剩余错误（含 \`file:line\`），MUST NOT 提供「跳过检查」选项、MUST NOT 进入测试执行门、MUST NOT 给出归档建议；用户要求跳过时保持 \`fail\`
- ⚠️ **强制**：MUST NOT 伪造 \`not-applicable\` / \`disabled\` —— \`disabled\` 仅来自 \`.iagent/config.yaml\` 的 \`compileCheck.enabled: false\`，\`not-applicable\` 仅当运行时未探测到任何可编译产物；\`autoFix=false\` 时首次失败即 \`fail\`
- ⚠️ **强制**：编译证据 \`compile-report.md\` 与 handoff 包 MUST 保留至归档收尾 —— Step 10 只清理临时脚本与草稿，MUST NOT 删除证据文件

<!-- CMD:SKIP -->
**实现过程输出**：进度展示以 tasks.md 勾选与批次状态为准；此处不重复示例。
<!-- /CMD:SKIP -->

**流畅工作流集成**

本技能支持"对变更的动作"模型：

- **可随时调用**：全部制品完成前（只要有任务存在）、部分实现后、与其他动作交错进行时均可调用
- **允许更新制品**：实现暴露设计问题时，建议更新制品 —— 不受阶段锁定，流畅推进`,
        license: 'MIT',
        compatibility: '依赖 iagent CLI（spec 命令组）。',
        metadata: { author: 'mi-agent-tools' },
        references: [
            { path: LESSONS_PROTOCOL_REFERENCE, content: LESSONS_PROTOCOL_FULL },
            { path: 'references/rule-loading.md', content: DYNAMIC_RULE_LOADING_FULL },
            { path: 'references/project-grounding.md', content: PROJECT_GROUNDING_FULL },
            { path: 'references/batch-scheduling.md', content: BATCH_SCHEDULING_FULL },
            { path: 'references/compile-check.md', content: COMPILE_CHECK_DETAIL },
            { path: 'references/branch-isolation.md', content: BRANCH_ISOLATION_FULL },
            { path: REVIEW_DIMENSIONS_REFERENCE, content: REVIEW_DIMENSIONS_REFERENCE_FULL },
        ],
    };
}

export function getSpecApplyChangeCommandTemplate(): CommandTemplate {
    return {
        name: 'iAgent: 实现变更',
        description: '实现变更 —— 按变更制品的任务清单实现代码，设计确认后执行并勾选推进',
        category: 'iAgent / 规格',
        tags: ['iagent', 'spec', 'apply', 'tasks'],
        content: deriveCommandContent(getSpecApplyChangeSkillTemplate().instructions),
    };
}
