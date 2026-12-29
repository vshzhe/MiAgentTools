/**
 * spec 类型技能模板：归档变更。
 */
import type { SkillTemplate, CommandTemplate } from '../types.js';
import { deriveCommandContent } from '../derive-command.js';
import { GIT_CLI, CODEGRAPH_CLI, CODEGRAPH_MCP } from '../tool-whitelist.js';
import {
    CODEGRAPH_BUSY_LADDER,
    CODEGRAPH_CALL_DISCIPLINE,
    CODEGRAPH_CLI_BOUNDARY,
    CODEGRAPH_SKIP_POLICY,
    renderCodegraphLockLadder,
    renderCodegraphProbeOrder,
    renderCodegraphReleaseProtocol,
} from '../codegraph-protocol.js';
import { renderGateWhitelistSection } from '../prompt-gate.js';
import { BRANCH_MERGE_FULL, renderArchiveMergeSection } from '../branch-isolation.js';

/** `references/codegraph-lock.md`：归档 CodeGraph 锁阶梯全文（主文件只留摘要） */
const CODEGRAPH_LOCK_REFERENCE: string = [
    '# 归档 CodeGraph 锁阶梯',
    '',
    '归档前的能力探测与锁判定、归档后的同步与验证均按本文件执行。',
    '',
    renderCodegraphLockLadder({ withCli: true }),
    '',
    CODEGRAPH_CALL_DISCIPLINE,
    '',
    CODEGRAPH_BUSY_LADDER,
    '',
    CODEGRAPH_CLI_BOUNDARY,
    '',
    CODEGRAPH_SKIP_POLICY,
    '',
    renderCodegraphReleaseProtocol({ withCli: true }),
].join('\n');

/** sync 诊断逐码修复指引 + capability 退休细节（归档时按需加载的排障手册） */
const SPEC_SYNC_PLAYBOOK_FULL = `## 主规格同步排障手册（归档 Step 4 按需查阅）

### 诊断码 → 修复动作

| 诊断码 | 含义 | 修复动作 |
|---|---|---|
| \`modified-not-found\` | MODIFIED 的目标 requirement 不在主规格中 | 目标名写错或主规格确实没有该块。**MUST NOT 静默按 ADDED 追加** —— 要么修正为精确名，要么把该需求移到 \`## ADDED Requirements\` |
| \`modified-scenario-drift\` | MODIFIED 块丢了主规格已有场景（多重集比较） | 把主规格中缺失的场景补进 MODIFIED 块后重跑 |
| \`added-near-miss\` | ADDED 名与既有块仅大小写/空白不同 | 精确对齐头；若确为修改，改用 MODIFIED 并写精确名 |
| \`removed-missing-near-miss\` | REMOVED 名拼写与既有块近似但不精确 | 精确对齐头（不精确匹配不会执行删除） |
| \`rename-*-near-miss\` | RENAMED 的 FROM/TO 与既有块近似 | 精确对齐 FROM/TO |
| \`conflict-*\` | 跨段冲突（如同时 ADDED 与 MODIFIED 同名） | delta 自身矛盾，二选一后重写 |
| \`dup-*\` | 同一段内重复 requirement | 合并为一条 |
| \`unpaired-rename\` | FROM/TO 未成对 | 每条重命名写成紧邻的 \`FROM:\` + \`TO:\` 两行 |
| \`target-structurally-invalid\` | 主规格结构破损（混入 delta 头 / 头在段外 / 段内重名） | 先修主规格结构，再重跑 |
| \`no-operations\` | delta 未解析出任何操作 | 补 \`## ADDED/MODIFIED/REMOVED/RENAMED Requirements\` 段 |

### 通用原则

- **MUST NOT 手工编辑 \`openspec/specs/\`** 绕过内核（会绕过指纹复核与全量校验）；
- 修复的是 **delta**（变更目录内），不是主规格；
- 修复后重跑 \`--dry-run\` 预检，\`ok=true\` 再执行正式 sync；
- 超过 3 轮 → 走三出口（手动编辑 / 返回探索 / 查看差异），MUST NOT 跳过同步直接归档。

### capability 退休（\`retire_capabilities\`）

- 仅当 \`.openspec.yaml\` 写明 \`retire_capabilities: true\` 才允许删除**已清空**的主规格；
- 未声明时 \`iagent spec retire\` 只列候选、不删除（**MUST NOT 从 delta 形状推断授权**）；
- 主规格非空 → 内核拒绝（\`skipped\` 说明原因），MUST NOT 绕过内核手工 \`rm\`；
- 目标必须位于 \`openspec/specs/\` 内（含符号链接解析围栏），否则拒绝；
- 只删除 \`<capability>/spec.md\`，父目录保留。
`;

export function getSpecArchiveChangeSkillTemplate(): SkillTemplate {
    return {
        name: 'iagent_spec_archive',
        description: '归档变更。当用户要归档已实现完成的变更、结束变更工作流时使用；触发词"归档 / archive / 结束变更"；NOT for 一次归档多个变更（改用 iagent_spec_bulk_archive）。',
        allowedTools: `Read, Write, Edit, Glob, Grep, Bash(iagent:*), ${CODEGRAPH_CLI}, ${CODEGRAPH_MCP}, Bash(node:*), ${GIT_CLI}`,
        type: 'spec',
        instructions: `**适用项目护栏（impl 域蒸馏，见 .iagent/rules/coding-rules.md）。** 未定义项标 **[待确认]**，禁止猜测。

在变更工作流中归档一个已完成的变更。

**handoff 包（只读 + 追加）**：若 \`.openspec-tmp/pipeline-<change-name>/handoff-pack.md\` 存在，本技能**只读**该包并在收尾时只向 \`## 阶段结论\` 追加一行（\`phase=archive\` / \`status\` / \`artifact\` / \`nextAllowed\` / \`tokens\`，tokens 不可得填 \`—\`）；MUST NOT 重产整包。包内 \`## 已确认门\`（门账本）同样**只读** —— MUST NOT 改写、删除或回填父级已写入的条目（取值域 = \`GATE_SKIP_IDS\`，与六节并列且不计入六节）。包缺失时按需直接读取制品；\`sourceFingerprint\` 不一致时记 WARN 并以磁盘制品为准。包内 \`## 硬约束\` 为并列节，**只读复用**（MUST NOT 写入或改写）；\`## 阶段结论\` 的追加只由具备 \`Write\` 权限的 apply / archive 执行（verify 只读，不声称已追加）。

${renderGateWhitelistSection({ variant: 'standalone-archive' })}

**Input**: 可选指定变更名；省略时检查能否从对话上下文推断。若含糊或有歧义，MUST 提示可用变更供用户选择。工作流也可能为自动执行直接传入变更名。

   **执行方式与读取范围（强制）**：单变更归档由**主 agent 内联**执行（\`executionMode=inline\`）；MUST NOT 为归档启动子代理；兼容窗内旧 \`subagent\` 回执记 deprecation WARN 并允许推进（下个 major 收紧为仅 \`inline\`）。内联前 MUST FIRST 读 handoff 包「## 制品清单」并按锚点增量读取，回执写 \`readScope\`；「## 阶段结论」5 列（tokens 不可得填 —）；指纹优先 \`iagent spec fingerprint --change <name>\`。

**Steps**

1. **未提供变更名时提示选择**

   若已提供变更名（来自 workflow 自动归档上下文），跳过选择提示，直接进入 Step 2（制品完成度检查）。

   否则运行 \`iagent spec status --json\` 获取可用变更，用 **{{ASK_USER}} tool** 让用户选择。

   只展示活动变更（尚未归档的）。
   可用时附带每个变更使用的 schema。

   **IMPORTANT**：不得猜测或自动选择变更。仅当变更名由工作流上下文显式提供时才跳过选择。

2. **检查制品完成状态**

   运行 \`iagent spec status --change "<name>" --json\` 检查制品完成度。

   解析 JSON 以了解：
   - \`schemaName\`：正在使用的工作流
   - \`planningHome\`、\`changeRoot\`、\`artifactPaths\`：路径与范围上下文
   - \`artifacts\`：制品清单及其状态（\`done\` / \`optional\` 或其他）

   \`design\` 为可选制品：状态 \`optional\`（缺失）不构成未完成，MUST NOT 因其阻断归档。

   **若有制品状态不是 \`done\`：**
   - 展示告警并列出未完成的制品
   - 直接继续归档 —— 不提示确认（告警仅供参考）

3. **检查任务完成状态**

   读取任务文件（通常为 \`tasks.md\`）以检查未完成任务。

   统计标记为 \`- [ ]\`（未完成）与 \`- [x]\`（已完成）的任务数。

   **若发现未完成任务：**
   - 展示告警并给出未完成任务数
   - 直接继续归档 —— 不提示确认（告警仅供参考）

   **若不存在任务文件：** 继续，不做任务相关告警。

4. **delta → 主规格同步（确定性内核优先）**

   **Markdown 源**：\`<changeRoot>/specs/<capability>/spec.md\` 下的每个 delta spec 是唯一真源，不得读取 JSON 镜像。

   **Step 4.1 预检（MUST 先做）**
   \`\`\`bash
   iagent spec sync --change "<name>" --dry-run --json
   \`\`\`
   - \`ok=true\` → 进入 4.2
   - \`ok=false\` → **按 \`results[].diagnostics\` 的 \`code\` 逐条修正 delta spec 后重跑（≤3 次）**，
     MUST NOT 手工改 \`openspec/specs/\` 绕过内核；逐码修复指引见
     \`Read references/spec-sync-playbook.md\`
   - 超限 → 走三出口（手动编辑 / 返回探索 / 查看差异），MUST NOT 跳过同步直接归档

   **Step 4.2 执行合并**
   \`\`\`bash
   iagent spec sync --change "<name>" --json
   \`\`\`
   - 内核语义（单一源 \`src/core/spec/specs-apply.ts\`）：主匹配精确（大小写敏感）、MODIFIED 不新建块、场景多重集防漂移、early-sync 幂等；**全量构建 → 校验 → 指纹复核 → 才写**，任一 capability 失败则一个字节不写且 exit 1
   - \`totals\` 全 0（\`in-sync\`）→ 跳过写作，记日志「主规格已是最新」
   - 成功 → 记日志「delta specs 已合并 —— +A ~M -R →N」（取自 \`totals\`）
   - 写盘成功后再走 4.3 归档；**合并门仍归 \`destructive-change\`**（见归档合并协议），sync 自身不弹门、不提交

   **Step 4.3 收尾**：失败时 MUST NOT 回滚归档动作，仅记录 WARN 并继续归档（归档与合并解耦）。

   **Step 4.4 capability 退休（仅显式授权）**
   若 \`.openspec.yaml\` 声明 \`retire_capabilities: true\` 且本次变更使某 capability 主规格清空：
   先 \`iagent spec retire --change "<name>" --dry-run --json\` 核对，再 \`iagent spec retire --change "<name>" --json\`。
   - **MUST NOT 从 delta 形状推断授权** —— 未声明时该命令只列候选不删除，MUST 原样转述用户；
   - 主规格非空时内核拒绝（\`skipped\` 给出原因），MUST NOT 绕过内核手工 \`rm\`；
   - 结果写入归档摘要。细节见 \`Read references/spec-sync-playbook.md\`。

4.5 **归档前 CONTEXT.md 同步（强制检查点）**

   **⚠️ 强制：归档前 MUST 检查 CONTEXT.md**

   归档前，系统 MUST 校验 CONTEXT.md 已包含全部变更相关术语：

   1. **检查 \`openspec/CONTEXT.md\` 是否存在**（用 Glob 或 Read 工具）

   2. **若已存在**：写入前 MUST 先读 CONTEXT.md，并只同步变更 \`exploration.md\` 术语表中已确认的术语
      - 取词口径：**只同步** \`exploration.md\` 术语表；MUST NOT 从 \`proposal.md\` / \`design.md\` / \`specs/**\` 正文反向抽取术语
      - 同名术语已存在时 MUST 比对定义，不一致时 MUST 显式裁决（更新定义，或保留旧定义并标注「已过时（由 <change-name> 取代）」）；MUST NOT 静默追加第二条同义条目
      - 与 CONTEXT.md 交叉比对 —— 术语表中缺失的术语自动补全
      - 记录日志："CONTEXT.md 已同步 —— 新增 <N> 个术语"

   3. **若 \`openspec/CONTEXT.md\` 不存在**：仅用变更 \`exploration.md\` 术语表创建 \`openspec/CONTEXT.md\`
      - 格式：\`**<Term>**: <definition>\\n_Avoid_: <synonyms>\`
      - MUST NOT 从 proposal / design / specs 正文创建
      - 记录日志："CONTEXT.md 已创建 —— 来自 exploration.md 术语表的 <N> 个术语"

   4. **缺失处置**：\`exploration.md\` 或术语表缺失时，SHALL 记 WARN 并跳过（MUST NOT 猜测补词）；不得因检查失败而阻塞归档

   **强制检查点**：
   - 系统 MUST 在执行归档前完成 CONTEXT.md 检查
   - CONTEXT.md 缺失时，从变更制品自动创建
   - 不得因检查失败而阻塞归档 —— 记录日志并继续

4.6 **归档前 CodeGraph 能力探测（强制检查点）**

   **⚠️ 强制：归档前 MUST 探测 CodeGraph 是否可用**

   归档前按能力探测顺序判定可用性（任一通道成功即视为可用）：

   ${renderCodegraphProbeOrder({ withCli: true })}

   **锁阶梯（四类锁产物 + 日志时间戳三元一致性）**：执行本步骤前 MUST 先按 \`Read references/codegraph-lock.md\` 的协议采集并判定 \`lockState\`，再按五态分流处置；正文下方只保留摘要，MUST NOT 凭记忆推理判定。

   - \`healthy-writer\` / \`stale-suspect\` → 只读复用既有索引（后者查询失败降级 Glob/Grep + WARN）；MUST NOT \`unlock\`、MUST NOT 删文件
   - \`stale-recoverable\` → \`codegraph unlock\` 恰一次 + 重试读取一次
   - \`stale-cleanable\` → \`iagent codegraph cleanup --json\` 恰一次 + 重试判定一次
   - \`rebuild-in-progress\` → 等待后重试一次
   - \`no-lock\` → 可按需 \`codegraph sync\` 恰一次

   **调用纪律 / busy 阶梯 / CLI 边界 / 跳过出口**：一并见 \`Read references/codegraph-lock.md\`（正文不重复展开）。

   **强制检查点**：
   - 系统 MUST 在执行归档前完成能力探测（三条通道任一成功即视为可用）
   - 三条通道全部失败 → 自动跳过**全部** CodeGraph 步骤（本 4.6 检查 + 6.5 同步），记录 WARN 说明当前不可用且已跳过，继续归档 —— 不得询问用户是否重试或继续
   - MUST NOT 用「\`.codegraph/\` 目录是否存在」判定可用性（点号目录的 Glob 假阴性会把 CodeGraph 误判为未初始化）
   - 不得因探测失败而阻塞归档 —— 记录日志并继续
   - 与 4.5 的 CONTEXT.md 检查点理念保持一致

4.7 **归档前探索记忆同步（强制检查点）**

   **⚠️ 强制：归档前 MUST 把探索记忆同步到能力规格**

   在 delta spec 同步评估之后、把变更目录移入归档**之前**执行：

   1. **检查变更目录中的探索文件**（\`exploration.md\`）
      - 缺失时：记录日志"跳过探索记忆同步：无探索文件"，并跳过本检查点

   2. **确定能力归属**
      - 从 \`specs/<capability>/\` 子目录枚举能力（历史 JSON-only 降级时只读 change.json 的 specs 段）
      - 若变更没有 delta spec：无法确定能力归属 —— 记录日志"跳过探索记忆同步：无 delta spec"并跳过

   3. **对每个涉及的能力 \`<capability>\`**：
      - 目标文件：\`openspec/specs/<capability>/explorations.md\`（用 \`path.join()\`）
      - 文件不存在时：创建它，并写一句简短说明，指出该文件承载此能力的累积探索记忆
      - 从变更的 exploration.md 提取关键记忆：Decisions、术语表、边界场景、Codebase Findings 要点 —— 不得复制过程性内容（逐题问答、Decision Process）
      - 追加新章节 \`## <change-name>（归档日期 YYYY-MM-DD）\`，写入提取出的记忆
      - 若新决策与同一文件中先前变更的决策冲突：用 \`> 已过时（由 <change-name> 取代）\` 标记过时章节 —— 不得删除历史内容

   4. **失败处理（非阻塞）**：
      - 若记忆同步失败（如目标目录不可写）：记录告警，不阻塞归档

   **强制检查点**：
   - 系统 MUST 在移动变更目录前完成探索记忆同步
   - 变更的 exploration.md 仍随变更一起移入归档目录（提取是复制，不是移动）
   - 不得因同步失败而阻塞归档 —— 记录日志并继续

4.8 **（已移除）**

   需求文档桥与只读报告已随 \`skill-bridge-optimize\` 整体移除；归档不再读取、报告、生成或迁出需求文档。变更目录内若存在 \`需求文档.md\`，它随目录一起移动，本技能不读取、不处理。

4.9 **归档前 docs 对账（轻微、幂等；强制检查点）**

   **⚠️ 强制：归档前 MUST 对项目知识文档做一次可机械验证项的对账**

   在探索记忆同步（4.7）之后、把变更目录移入归档（5）**之前**执行。本步骤只核**可机械验证项**，MUST NOT 做全量语义重扫，MUST NOT 重跑 \`iagent_project_init\` 的语义扫描，MUST NOT 调用 \`iagent-feature-doc\`。

   **1. 对账范围（四份，逐条列举，MUST NOT 使用通配）**：
   - \`docs/project/README.md\`（索引）
   - \`docs/project/architecture/技术框架.md\`
   - \`docs/project/modules/模块与功能点.md\`
   - \`AGENTS.md\`

   其余 \`docs/project/**\`（\`database/\` / \`api/\` / \`security/\`）MUST NOT 进入对账范围。

   **2. 实测机械项**（逐项取当前事实）：
   - **命令数**：\`iagent --help\` 的顶层命令数（不含 \`help\` 自身）
   - **测试规模**：\`test/*.test.ts\` 文件数 + vitest 实测用例数
   - **清单条目**：模块清单 / 命令清单的条目名集合
   - **新增能力条目**：本次变更新增的公共能力面（命令 / 模块 / 技能模板）

   **3. 比对与改写**：
   - 只改实测值与文档不符的数字 / 清单条目，以及本次新增但文档未记录的能力条目
   - 新增条目 MUST 带 \`文件:行\` 证据锚点
   - 人工域标记区间（\`<!-- 人工域:开始 -->\` 与 \`<!-- 人工域:结束 -->\`）内 MUST 逐字保留；无该标记时按普通文本处理，MUST NOT 因此报错
   - \`AGENTS.md\` **只补不改**：仅补仓库地图的模块清单与守则覆盖面条目，MUST NOT 改写既有守则句子的措辞

   **4. 幂等（强制）**：实测值与文档全部一致、且本次变更未引入文档未记录的新条目时，MUST NOT 改写任何文件 —— 包括 MUST NOT 仅因「核对过」而更新时间戳或调整格式。

   **5. 跳过与失败（非阻断）**：
   - \`docs/project/\` 不存在（项目从未运行过 \`iagent_project_init\`）→ 记 WARN 并跳过，MUST NOT 创建该目录
   - 文档不可读 / 实测命令失败 → 该份记 WARN 并跳过，其余照常
   - 文档中的数字无法实测（如 CI 相关）→ 标「未确认」跳过，MUST NOT 臆测
   - 对账任一步失败 MUST NOT 阻断归档 —— 记录日志并继续

   **强制检查点**：
   - 系统 MUST 在移动变更目录前完成 docs 对账
   - 写入 MUST 限于本步骤第 1 条列出的四份文件（其余路径不在归档写入面白名单内）
   - 不得因对账失败而阻塞归档

5. **执行归档**

   运行 iagent CLI 归档命令 —— 它一步完成状态检查、目标名唯一化与目录移动：
   \`\`\`bash
   iagent spec archive "<name>" --yes
   \`\`\`

   若 \`openspec/changes/\` 下不存在 \`archive\` 目录则创建它，生成带日期的目标名 \`YYYY-MM-DD-<change-name>\`，并把 \`changeRoot\` 移动到 \`openspec/changes/archive/YYYY-MM-DD-<name>/\`。

   **目标名冲突（D1）**：候选目录已存在时 CLI 自动追加唯一化后缀 \`-2\`、\`-3\`…（自 2 起递增，上限 99 次），绝不覆盖既有归档。技能 MUST 以命令实际报告的归档目录为唯一事实来源（后续索引与摘要均使用它），MUST NOT 因同名冲突中止归档，MUST NOT 指引用户重命名或删除既有归档，MUST NOT 覆盖既有归档。唯一化超限时命令报错，按普通失败处理并报告错误。

   保留 \`.openspec.yaml\` 与 \`attachments/\` 子目录 —— 它们会随变更目录自动移动。

   变更目录内若存在 \`需求文档.md\`，它随目录一起移动（本技能不读取、不处理）。

6.5 **归档后 CodeGraph 同步 + 验证（条件执行，daemon 感知）**

   **仅当 Step 4.6 判定 CodeGraph 可用时才执行。** 若 Step 4.6 三通道全部失败，整体跳过本步骤。

   1. **按锁判定结论分流**（复用 Step 4.6 的锁阶梯与 \`evaluateCodegraphLock\`，MUST NOT 重新手工推理）：

      | lockState | 本步骤动作 |
      | :--- | :--- |
      | \`healthy-writer\` | MUST NOT 执行 \`codegraph sync\`、MUST NOT 执行 \`codegraph unlock\`；直接只读复用既有索引，进入第 2 步验证 |
      | \`stale-suspect\` | 同上只读复用；查询失败降级 Glob/Grep + WARN；MUST NOT \`unlock\`、MUST NOT 删除任何锁产物 |
      | \`stale-recoverable\` | 经 Bash 执行 \`codegraph unlock\` **恰一次** + 重试读取一次；仍失败记 \`skipped-lock\` 并继续第 2 步 |
      | \`stale-cleanable\` | 经 Bash 执行 \`iagent codegraph cleanup --json\` **恰一次** + 重试判定一次；仍失败记 \`skipped-lock\` 并继续第 2 步 |
      | \`rebuild-in-progress\` | 等待后重试一次；仍失败记 \`skipped-lock\`；MUST NOT \`unlock\` |
      | \`no-lock\` | 经 Bash 执行 \`codegraph sync\` **恰一次**，增量索引刚归档变更已实现的代码；运行前展示 "CodeGraph：正在同步已实现的代码..." |

   2. 同步（或只读复用）后**验证一致性**：
      - **仅发起一次** 主通道 \`codegraph_explore\` 广查询：把变更名与 \`tasks.md\` / \`design.md\` 中提到的关键符号合并为一个查询（MUST NOT 拆成多次串行查询；宿主暴露 \`codegraph_search\` 时 MAY 另用一次，但同样串行）；busy 阶梯耗尽即该步骤记 \`skipped-busy\` 并跳过本步骤剩余校验
      - 确认已实现的符号现已被索引
      - 展示 "CodeGraph：✓ 索引中已校验 N 个符号"，无匹配时告警
      - 若未找到符号（如仅配置或仅文档变更），记录告警 —— 不要视为失败

   3. **失败处理**（非阻塞；busy / 锁 / 不可用一律按统一出口记 \`skipped-*\` 并继续归档，MUST NOT 因此停止或重试）：
      - \`codegraph sync\` 失败（CLI 错误、超时或 CLI 不在 PATH）：记录告警，不阻塞归档
      - 锁冲突（\`CodeGraph database is locked by another process\` / \`CodeGraph index rebuild is in progress\`）按 Step 4.6 的锁阶梯重新判定：\`healthy-writer\` 只读复用；\`stale-recoverable\` \`unlock\` 一次 + 重试读取一次；\`stale-suspect\` / \`rebuild-in-progress\` 只读复用或等待重试；仍失败降级 Glob / Grep 并记 WARN
      - 验证查询失败或返回空：记录告警，不阻塞归档
      - CodeGraph 同步独立于 \`--skip-specs\` / \`--no-validate\` / 跳过校验的选择执行

   4. **任务后状态归还**（6.5 结束后执行一次）：

      ${renderCodegraphReleaseProtocol({ withCli: true })}

7. **更新分片归档索引（月度纯追加 + 根入口维护）**

   归档索引由两部分组成（强制）：**根入口** \`openspec/changes/archive/ARCHIVE-INDEX.md\` 承担月份导航与全局模块统计；**月度索引** \`openspec/changes/archive/ARCHIVE-INDEX-YYYY-MM.md\` 承担当月归档条目与当月模块统计。月度索引 MUST 与根入口同目录扁平命名。索引写入 MUST 由主代理单点执行。

   **月份判定（强制）**：月份 MUST 取自归档目录名 \`YYYY-MM-DD-\` 前缀的前 7 位（\`YYYY-MM\`）；MUST NOT 读取本地时间、MUST NOT 做时区换算。目录名不含该前缀时 SHALL 回退为本次归档日期所在月并输出 WARN，MUST NOT 因无法解析而中止归档。

   **月度索引维护（强制，纯追加）**：月度索引不存在时 SHALL 按标准结构创建（标题 / 说明 / 当月归档变更列表 / 当月模块统计 / 页脚时间戳）；存在时 MUST 仅向「归档变更列表」表末追加本批条目，并更新当月模块统计与页脚时间戳。任何索引文件 MUST NOT 被全量重建或整体覆盖。

   **月度索引损坏处置（强制，纯追加不重建）**：结构损坏、无法完整解析时 MUST 保留原文 + 仅追加本批最小条目（\`| {date} | {change-name} | {module} | {summary} |\`）+ 输出 WARN 提示人工修复（含损坏位置线索）；MUST NOT 丢弃既有历史条目，MUST NOT 阻断归档。

**根入口维护（强制，只更新链接与统计）**：根入口仅承担月份导航与全局模块统计，归档时只允许：① 追加缺失的当月月份链接（已存在则跳过，MUST NOT 重复月份行）；② 从全部 \`ARCHIVE-INDEX-*.md\` **确定性重算**全局统计（MUST NOT 使用增量累加；某月不可解析时跳过并 WARN）。MUST NOT 改写既有月度条目与既有条目文本。根入口缺失但存在月度文件时 SHALL 依据月度文件重建入口并在归档摘要中报告；；根入口损坏时 SHALL 保留原文 + 只补缺失月份链接 + WARN，MUST NOT 重建。

   **失败与跳过不入索引（强制）**：失败或跳过的变更 MUST NOT 写入任何月度索引，也不得参与统计重算。

   **归档写入面（强制）**：归档时本技能只允许写入下列**逐条列举**的路径（MUST NOT 使用目录通配）：

   | 路径 | 允许的写入 |
   | :--- | :--- |
   | \`openspec/specs/**\` | delta → 主规格合并（Step 4） |
   | \`openspec/CONTEXT.md\` | 术语同步（Step 4.5） |
   | \`openspec/specs/<capability>/explorations.md\` | 探索记忆同步（Step 4.7） |
   | \`openspec/changes/archive/ARCHIVE-INDEX.md\` | 仅月份链接与全局统计更新 |
   | \`openspec/changes/archive/ARCHIVE-INDEX-YYYY-MM.md\` | 纯追加 |
   | \`docs/project/README.md\` | docs 对账（Step 4.9） |
   | \`docs/project/architecture/技术框架.md\` | docs 对账（Step 4.9） |
   | \`docs/project/modules/模块与功能点.md\` | docs 对账（Step 4.9） |
   | \`AGENTS.md\` | docs 对账（Step 4.9，只补不改） |

   其余 \`docs/project/**\`（\`database/\` / \`api/\` / \`security/\`）仍**排除**在写入面之外；\`openspec/changes/**\` 只允许整目录移动，MUST NOT 改写其中任何文件的既有内容。

   **条目提取与文件模板（技能版细则）**：
<!-- CMD:SKIP -->

   a. 提取条目信息：
      - **归档日期**：取自实际归档目录名 \`YYYY-MM-DD-\` 前缀的前 10 位
      - **变更名称**：取自实际归档目录名中日期前缀 \`YYYY-MM-DD-\` 之后的全段（含唯一化后缀，如 \`name-2\`）
      - **模块**：先剥离变更名称尾部的 \`-<数字>\` 唯一化后缀，再从 \`{prefix}-{module}-{feature}\` 提取，无法判断时用 "general"
      - **摘要**：\`proposal.md\` Why 的首段（历史 JSON-only 降级时只读 change.json；最多 50 字符）

   b. 写入顺序（强制）：先向当月月度索引追加条目（步骤 c），再维护根入口（步骤 d）。

   c. 月度索引 \`openspec/changes/archive/ARCHIVE-INDEX-YYYY-MM.md\`：
      - 不存在时按标准结构创建：
      \`\`\`markdown
      # 归档变更索引 YYYY-MM

      > 本文件记录 YYYY-MM 的归档变更，由归档流程纯追加。

      ---

      ## 归档变更列表

      | 归档日期 | 变更名称 | 模块 | 摘要 |
      |---------|---------|------|------|

      ---

      ## 模块统计

      | 模块 | 归档数 | 变更列表 |
      |------|-------|---------|

      ---

      *更新时间: YYYY-MM-DD*
      \`\`\`
      - 已存在时：向「归档变更列表」表末追加一行 \`| {date} | {change-name} | {module} | {summary} |\`，更新「模块统计」（已有模块计数 +1 / 新模块新增一行）并把页脚时间戳更新为当前日期

   d. 根入口 \`openspec/changes/archive/ARCHIVE-INDEX.md\`：
      - 不存在但存在月度文件时按标准结构重建：
      \`\`\`markdown
      # 归档变更索引（ARCHIVE-INDEX.md）

      > 索引入口。月度条目见 ARCHIVE-INDEX-YYYY-MM.md；本文件仅维护月份导航与全局模块统计。

      ---

      ## 月份导航

      | 月份 | 月度索引 | 条目数 |
      |------|---------|-------|
      | YYYY-MM | [ARCHIVE-INDEX-YYYY-MM.md](ARCHIVE-INDEX-YYYY-MM.md) | N |

      ---

      ## 全局模块统计

      | 模块 | 归档数 | 变更列表 |
      |------|-------|---------|

      ---

      *更新时间: YYYY-MM-DD*
      \`\`\`
      - 已存在时：若「月份导航」缺少当月行则追加 \`| YYYY-MM | [ARCHIVE-INDEX-YYYY-MM.md](ARCHIVE-INDEX-YYYY-MM.md) | {条目数} |\`；再从全部月度文件确定性重算全局模块统计并更新页脚时间戳
<!-- /CMD:SKIP -->

   **补充标注的标签白名单（强制）**：读取 \`tasks.md\`（历史 JSON-only 降级时读 tasks.json），通过**匹配固定标签白名单**收集 \`[测试]\` / \`[DB脚本]\` / \`[使用说明]\`（排除 \`[代码]\`），把 \`[含<type1>/<type2>]\` 追加到摘要。只按白名单匹配，不得收集"所有方括号内容"—— \`[测试][单元][P0]\` 中的 \`[单元]\`/\`[P0]\` 不是任务类型。白名单外标签忽略（MAY 记 WARN）；无补充任务则跳过。

   **跨平台说明**：Windows 上用 \`path.join()\` 构建路径；注意大小写敏感差异。

7.5 **归档自动提交（非阻断，推送需确认）**

   在 Step 7 之后、Step 8 之前执行；**不改变归档结果** —— 失败或跳过 MUST NOT 回滚归档。

   1. 收集待提交路径：该变更的制品固定清单（\`proposal.md\` / \`design.md\` / \`tasks.md\` / \`exploration.md\` / \`.openspec.yaml\` / \`specs\` 下全部 \`.md\`，排除 \`attachments\` 与 \`需求文档.md\`）+ 本次变更相关代码改动。无路径 → 跳过并说明
   2. 精确 \`git add -- <具体路径>\` + \`git commit\`，提交信息沿用 \`iagent_commit\` §3 规范，尾行 \`提案: <change-name>\`；MUST NOT 使用 \`git add -A\` / \`git add .\` / \`git add openspec\` / 目录通配
   3. 失败一律 WARN + 建议并继续（钩子拒绝 / 权限 / 身份未配置 / detached HEAD / 冲突）；工作区无关改动 MUST NOT 被纳入
   4. **⛔ 推送确认门**（\`destructive-change\`，不可豁免、不可被 \`gate-skip\` 跳过）：展示分支与 remote 后询问；确认 → \`git push\`，拒绝 → 保留本地提交；未配置 remote → WARN 跳过（非失败）

7.6 **归档合并并移除 worktree（强制，见 \`references/branch-merge.md\`）**

   ${renderArchiveMergeSection()}

8. **展示摘要**

   展示归档完成摘要，包含：
   - 变更名称
   - 使用的 Schema
   - 归档位置
   - 规格是否已同步（如适用）
   - 归档索引更新状态（月度索引 \`ARCHIVE-INDEX-YYYY-MM.md\` 追加结果 / 根入口月份链接与全局统计维护结果 / 根入口重建或损坏 WARN）
   - CodeGraph 同步状态（已同步 / 跳过 —— 未初始化或出错）
   - Git 提交状态（已提交 <hash> / 无改动跳过 / 失败 WARN + 原因）与推送状态（已推送 / 未推送 —— 用户选择或未配置 remote）
   - worktree 合并与移除状态（已合并到 <baseBranch> 并移除 <worktreePath> / 合并冲突待处置 / 用户指令保留 / 非 worktree 模式跳过）
   - 探索记忆同步状态（已同步 / 跳过 —— 无探索文件或无 delta spec / 失败 —— 已记录告警）
   - 流程级工作区清理结果（已清理 / 清理失败 WARN + 路径）
   - 关于任何告警的说明（未完成的制品/任务）

9. **归档收尾清理（流程级工作区）**

   摘要展示后执行。**顺序强制**：MUST 发生在向 handoff 包 \`## 阶段结论\` 追加 \`phase=archive\` 行**之后**。

   - **清理目标**：该变更的 \`.openspec-tmp/pipeline-<change-name>/\`（含 \`compile-report.md\` 与 \`handoff-pack.md\`）；**迁移期同时识别旧前缀 \`apply-<change-name>/\`**
   - **执行方式**：跨平台删除 —— 经 Bash 运行 \`node -e "fs.rmSync(<path>, { recursive: true, force: true })"\`；MUST NOT 改用平台相关的递归删除命令（更宽的破坏面）
   - **清理失败**（文件被占用 / 权限不足）→ 记 WARN 并给出工作区路径，MUST NOT 阻断归档，MUST NOT 改写已写入的阶段结论
   - 工作区不存在 → 静默跳过（记一行日志）

10. **归档只读护栏自检**

   流程末尾确认：本次归档未改写 \`openspec/changes/archive/**\` 下的既有内容（本变更自身的整目录移动、当月月度索引的追加、根入口的月份链接与全局统计更新除外），也未向 \`openspec/devdocs/\` 写入或迁移任何文件。

   - 发现越界 → 输出含路径的 WARN 并说明需人工复核；MUST NOT 静默忽略、MUST NOT 回滚或重写已归档内容
   - 自检结果并入摘要（与 8 的工作区清理结果一起展示）

**Output（成功）**

\`\`\`
## Archive Complete

**Change:** <change-name>
**Schema:** <schema-name>
**Archived to:** openspec/changes/archive/YYYY-MM-DD-<name>[-N]/ (N = 2/3… 仅当目标名冲突时出现)
**Specs:** ✓ Synced to main specs (or "No delta specs" or "Sync failed — warning logged" or "主规格未同步（skip_specs 声明）")
**Archive Index:** ✓ Appended to ARCHIVE-INDEX-YYYY-MM.md (纯追加；结构损坏时仅追加 + WARN); root ARCHIVE-INDEX.md links and global statistics updated
**Exploration Memory:** ✓ Synced to specs/<capability>/explorations.md (or "Skipped — no exploration file" or "Skipped — no delta specs" or "Failed — warning logged")
**Pipeline Workspace:** ✓ Cleaned .openspec-tmp/pipeline-<name>/ (or "Cleanup failed — warning logged: <reason>"; 迁移期同时识别 apply-<name>/)
**CodeGraph:** ✓ Synced (or "Not initialized — skipped" or "Sync skipped due to error")

All artifacts complete. All tasks complete.
\`\`\`

<!-- CMD:SKIP -->
**Output（成功但含告警）**

\`\`\`
## Archive Complete (with warnings)

**Change:** <change-name>
**Schema:** <schema-name>
**Archived to:** openspec/changes/archive/YYYY-MM-DD-<name>[-N]/
**Specs:** ✓ Synced to main specs

**Warnings:**
- Archived with 2 incomplete artifacts
- Archived with 3 incomplete tasks

Review the archive if this was not intentional.
\`\`\`
<!-- /CMD:SKIP -->

**Guardrails**
- 未提供变更时始终提示选择（除非变更名由工作流上下文显式传入）
- 用制品图（iagent spec status --json）做完成度检查
- 不要因告警阻塞归档 —— 仅告知
- **同名冲突不中止（D1/D2）**：目标名已存在时由 CLI 唯一化（\`-2\`、\`-3\`…，上限 99 次），技能以实际归档目录为事实来源；MUST NOT 指引重命名/删除既有归档，MUST NOT 覆盖既有归档
- 移入归档时保留 .openspec.yaml（随目录移动）与 \`attachments/\` 子目录
- 为月度索引提取摘要时，按白名单扫描 \`tasks.md\` 的补充类型标签并追加 \`[含xxx]\` 标注
- 归档移动前，为每个涉及的能力把探索记忆同步到 specs/<capability>/explorations.md；exploration.md 或 delta spec 缺失时跳过（并记日志）；绝不因同步失败阻塞归档
- 需求文档桥与只读报告已移除：归档 MUST NOT 读取、报告、生成、对齐或迁出 \`需求文档.md\`；文件随变更目录原样保留
- **归档只读**：MUST NOT 修改 \`openspec/changes/archive/\` 下的既有内容 —— 已归档变更是历史事实；整目录移动（\`openspec/changes/<name>/\` → \`openspec/changes/archive/YYYY-MM-DD-<name>/\`）不属于改写；根入口 \`ARCHIVE-INDEX.md\` 的月份链接与全局统计更新、月度索引 \`ARCHIVE-INDEX-YYYY-MM.md\` 的**追加**是显式例外（Step 7.6 的分支合并改版本库状态，不属本约束面）；流程末尾保留一次护栏自检
- 月度索引 \`ARCHIVE-INDEX-YYYY-MM.md\` 为**纯追加**：结构损坏时保留原文 + 仅追加本批最小条目 + WARN 提示人工修复，MUST NOT 全量重建或整体覆盖，MUST NOT 丢弃既有历史条目
- 根入口 \`ARCHIVE-INDEX.md\` 只维护月份链接与全局模块统计（MUST NOT 改写既有条目；统计确定性重算）
- 归档收尾清理流程级工作区 \`.openspec-tmp/pipeline-<change-name>/\`（同时识别旧 \`apply-\` 前缀）必须在追加 \`phase=archive\` 结论之后；清理失败只 WARN，不阻断归档、不改写阶段结论
- 当变更声明 \`skip_specs\`（状态报告 specs 为 skipped）时，归档摘要 MUST 注明 "主规格未同步（skip_specs 声明）"，避免用户误以为规格同步被遗漏
- 清晰展示发生了什么
- 若存在 delta spec，执行同步评估、展示合并摘要，并直接执行内联 AI 合并（ADDED/MODIFIED/REMOVED/RENAMED → 主规格，遵循 v1.1.20 specs-apply 语义）；MODIFIED 目标在主 spec 缺失时按 ADDED 追加并记「MODIFIED 目标缺失（已追加）」告警，MUST NOT 中止归档或丢弃需求
- **任何索引文件 MUST NOT 全量重建**：月度索引为月度纯追加，根入口只更新月份链接与全局统计
- 归档流程不含任何索引重建：跨变更 SQLite 索引能力已退役，MUST NOT 出现索引重建类步骤`,
        license: 'MIT',
        compatibility: '依赖 iagent CLI（spec 命令组）与 CodeGraph CLI（可选）。',
        metadata: { author: 'mi-agent-tools' },
        references: [
            { path: 'references/branch-merge.md', content: BRANCH_MERGE_FULL },
            { path: 'references/spec-sync-playbook.md', content: SPEC_SYNC_PLAYBOOK_FULL },
            { path: 'references/codegraph-lock.md', content: CODEGRAPH_LOCK_REFERENCE },
        ],
    };
}

export function getSpecArchiveChangeCommandTemplate(): CommandTemplate {
    return {
        name: 'iAgent: 归档变更',
        description: '归档变更 —— 归档已实现完成的变更并同步主规格与知识图谱',
        category: 'iAgent / 规格',
        tags: ['iagent', 'spec', 'archive'],
        content: deriveCommandContent(getSpecArchiveChangeSkillTemplate().instructions),
    };
}
