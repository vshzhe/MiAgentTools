/**
 * init 类型技能模板：初始化。
 *
 * 主 SKILL 承载「读扫描基线 → 五类语义扫描 → 逐份确认 → 落盘 → 回写 context」流程；
 * 五类项目知识文档的骨架模板（章节结构、表格形态、证据要求）拆分为 references/doc-*.md，
 * 正文以文字引用、AI 按需 Read 加载，避免单文件上下文膨胀。
 *
 * 调用类白名单条目（CodeGraph MCP、技能委派）取自 tool-whitelist.ts 共享真源，
 * MUST NOT 在模板中手写字符串。
 *
 * 模板单一源：command 版正文由 deriveCommandContent() 从 skill 版 instructions 派生，
 * MUST NOT 手工双写两份 markdown 字符串（全部功能名模板与 spec-*.ts 均走同一单一源，
 * 由 test/template-consistency.test.ts『指令正文派生覆盖度可观测』锁定）。
 */
import type { SkillTemplate, CommandTemplate } from '../types.js';
import { GIT_CLI, CODEGRAPH_CLI, CODEGRAPH_MCP, EGO_BROWSER_CLI, skillDelegation, SUBAGENT_DISPATCH } from '../tool-whitelist.js';
import {
    SKILL_DISTILL_EVIDENCE_RULE,
    SKILL_DISTILL_EVIDENCE_DEPTH,
    SKILL_DISTILL_PRODUCT_SHAPE,
    SKILL_DISTILL_CHECKLIST_C1_C6,
    SKILL_DISTILL_EXISTING_HANDLING,
    SKILL_DISTILL_SECURITY_BAN,
    SKILL_DISTILL_COVERAGE_RULE,
    SKILL_DISTILL_SELFCHECK_RULE,
    SKILL_DISTILL_SELFCHECK_LOOP,
    SKILL_DISTILL_SCORE_REPORT,
    renderDimensionFocusPoints,
} from '../skill-distill.js';
import {
    CODEGRAPH_BUSY_LADDER,
    CODEGRAPH_CALL_DISCIPLINE,
    CODEGRAPH_CLI_BOUNDARY,
    renderCodegraphLockLadder,
    renderCodegraphProbeOrder,
    renderCodegraphReleaseProtocol,
} from '../codegraph-protocol.js';
import { deriveCommandContent } from '../derive-command.js';
import { MANUAL_DOMAIN_MARKS } from '../../project-config.js';

/** `references/codegraph-lock.md`：项目初始化扫描的 CodeGraph 锁阶梯全文（主文件只留摘要） */
const PROJECT_INIT_CODEGRAPH_LOCK_REFERENCE: string = [
    '# 项目初始化 CodeGraph 锁阶梯',
    '',
    '五类语义扫描使用 CodeGraph 前按本文件采集并判定锁状态。',
    '',
    renderCodegraphLockLadder({ withCli: true }),
    '',
    CODEGRAPH_CALL_DISCIPLINE,
    '',
    CODEGRAPH_BUSY_LADDER,
    '',
    CODEGRAPH_CLI_BOUNDARY,
    '',
    renderCodegraphReleaseProtocol({ withCli: true }),
].join('\n');

/** references/doc-architecture.md：技术框架文档骨架 */
const DOC_ARCHITECTURE = `## 技术框架文档骨架（docs/project/architecture/技术框架.md）

> 骨架模板：给出章节结构、表格形态与证据要求，具体内容按项目扫描结果填充。

### 章节结构

1. **技术栈总览** —— 一张表覆盖全部维度
2. **语言与运行时** —— 语言、目标版本、运行时版本
3. **框架** —— 框架名、版本、使用证据
4. **构建工具与包管理器** —— 构建工具、构建脚本、依赖声明文件、包管理器
5. **版本判定记录** —— 每个版本结论命中的回退级别
6. **未确认项** —— 无法确证的一律标「未知」，并列出为确认它应查看的文件

### 表格形态

| 维度 | 取值 | 版本 | 证据（文件:行） | 判定级别 |
|---|---|---|---|---|
| 语言 | Java | 1.8 | build.xml:12 | 3 构建脚本编译参数 |
| 框架 | Spring MVC | 未知 | src/main/java/.../LoginAction.java:3 | 源码使用（import） |

### 证据要求

- 每条结论 MUST 附证据（\`文件路径:行号\` 或命令输出片段），无证据的结论 MUST NOT 写入
- 版本判定 MUST 记录命中的回退级别：1 构建文件声明 → 2 工具链配置 → 3 构建脚本编译参数 → 4 项目文档文本 → 5 未知
- 依赖目录中的 jar 仅可作为**候选**列出，MUST NOT 作为「项目使用某框架」的证据
- 已结构化的技术栈声明（\`.iagent/config.yaml\` 的 \`context\`、\`openspec/config.yaml\`）优先采信，其判定级别高于任何推测
`;

/** references/doc-modules.md：模块与功能点文档骨架 */
const DOC_MODULES = `## 模块与功能点文档骨架（docs/project/modules/模块与功能点.md）

### 章节结构

1. **模块地图** —— 模块 → 目录 → 职责
2. **功能点清单** —— 按模块分组的可识别功能单元
3. **入口与调用链** —— 功能入口 → 关键处理节点
4. **模块间交互** —— 跨模块依赖与数据流
5. **未确认项**

### 表格形态

| 模块 | 目录 | 功能点 | 入口（文件:行） | 证据 |
|---|---|---|---|---|
| 用户 | src/main/java/.../user | 登录 | LoginAction.java:88 | 方法体 |

### 证据要求

- 模块边界 MUST 以真实目录/包结构为依据，MUST NOT 凭命名猜测
- 功能点 MUST 能定位到具体入口（方法、路由、页面），无入口的条目 MUST NOT 写入
- 信息基础优先委派技能 \`iagent_feature_doc\` 获取（宿主原生技能委派）；不可得时自行扫描并在文档中标注来源
`;

/** references/doc-database.md：数据库文档骨架 */
const DOC_DATABASE = `## 数据库文档骨架（docs/project/database/数据库.md）

### 章节结构

1. **数据源与配置** —— 配置文件名与**键名**（MUST NOT 写取值）
2. **表清单** —— 表名、用途、来源
3. **字段结构** —— 关键表的字段、类型、可空性
4. **索引与约束**
5. **未确认项**

### 表格形态

| 表名 | 用途 | 证据（文件:行） |
|---|---|---|
| t_user | 用户主数据 | sql/user.sql:1 |

### 证据要求

- 字段结构 MUST 以 DDL / 建表脚本 / ORM 映射为准，MUST NOT 凭字段名猜语义
- 数据源配置**只记录键名**，MUST NOT 记录口令等取值
- 无 DDL 且无 ORM 映射时，索引中标注为「不适用」并写明探测依据
`;

/** references/doc-api.md：API 规范文档骨架 */
const DOC_API = `## API 规范文档骨架（docs/project/api/API规范.md）

### 章节结构

1. **接口清单** —— 路径、方法、用途
2. **请求契约** —— 参数、类型、必填、校验规则
3. **响应契约** —— 字段、类型、错误码
4. **通用约定** —— 统一返回结构、分页、错误码规范
5. **未确认项**

### 表格形态

| 接口 | 方法 | 用途 | 处理器（文件:行） |
|---|---|---|---|
| /user/login | POST | 用户登录 | LoginAction.java:88 |

### 证据要求

- 接口 MUST 以路由 / 控制器 / 前端调用点为依据，MUST NOT 凭命名推测
- 请求/响应字段 MUST 与实现一致；无法确证的字段 MUST 标「未知」，MUST NOT 编造
- 项目无对外接口时，索引中标注为「不适用」并写明探测依据
`;

/** references/doc-security.md：安全规范文档骨架 */
const DOC_SECURITY = `## 安全规范文档骨架（docs/project/security/安全规范.md）

> 定位：机制与约定说明，不是攻击面图。

### 章节结构

1. **认证机制** —— 会话 / 令牌 / 单点登录等登录态方案
2. **鉴权机制** —— 角色、权限判定的落点
3. **输入校验策略** —— 校验位置、校验方式、校验范围
4. **配置约定** —— 配置项类别与**键名**（MUST NOT 写取值）
5. **未确认项**

### 表格形态

| 维度 | 做法 | 落点（文件:行） |
|---|---|---|
| 输入校验 | 控制器层参数校验 | LoginAction.java:90 |

### 证据要求（两条显式禁令）

- MUST NOT 记录任何**凭据值**（口令、密钥、令牌、连接串中的口令段），只写键名与存放位置
- MUST NOT 记录任何**可利用的绕过细节**（绕过校验的具体构造步骤、可复现的越权路径）
- 机制描述 MUST 定位到实现落点；未实现的机制 MUST NOT 写入
`;

export function getProjectInitSkillTemplate(): SkillTemplate {
    return {
        name: 'iagent_project_init',
        description: '初始化项目。当用户要创建新项目、搭建目录结构、生成配置文件、初始化知识文档或准备开发环境时使用；触发词"初始化项目 / project init / 搭建项目 / 生成配置"；NOT for 扫描源项目功能模块（改用 iagent_feature_doc）。',
        allowedTools:
            'Bash(ls:*), Bash(pwd:*), Read, Write, Glob, Grep, ' +
            GIT_CLI +
            ', ' +
            EGO_BROWSER_CLI +
            ', ' +
            CODEGRAPH_CLI +
            ', ' +
            CODEGRAPH_MCP +
            ', ' +
            skillDelegation(['feature_doc', 'frontend_skill_gen', 'backend_skill_gen']) +
            ', ' +
            SUBAGENT_DISPATCH,
        type: 'init',
        instructions: `初始化项目 —— 读扫描基线 → 五类语义扫描 → 逐份确认 → 落盘 → 回写 context → 蒸馏规则。

**核心原则**：初始化是"结构决定"，不是"随手生成"。所有目录与配置在创建前必须向用户说明用途并获得确认。

**输入**：\`/iagent:project-init\`（可跟项目类型或技术栈描述；省略时逐步询问）。

> 扫描全程**非阻断**：任一步骤失败 MUST 记 WARN 并继续，MUST NOT 中断流程，MUST NOT 使流程以失败收场。

## 执行步骤

### 0. 前置环境检查（Git，非阻断）

**⚠️ 强制：本节在全部扫描之前执行；全程非阻断** —— 任一步失败 MUST 记 WARN 并继续初始化，MUST NOT 中断主流程。

1. **检测**：运行 \`iagent git status --json\`
2. **未安装**（\`installed=false\`）：
   - 若 \`installers\` 非空 → 呈现 **⛔ 安装确认门**（门白名单第 5 类 \`destructive-change\`，不可豁免）：
     逐条列出可用安装器与**将执行的确切命令**（如 \`winget install --id Git.Git -e --source winget\`），等待用户选择或拒绝
     - **确认** → 执行该命令 → 复检 \`iagent git status --json\`
     - **拒绝** → 跳过 Git 能力，记 WARN（含手动安装建议），继续第 1 步
   - 若 \`installers\` 为空 → 只给建议（官方下载地址或手动安装命令），记 WARN，继续第 1 步
3. **已安装**（\`installed=true\`）→ 运行 \`iagent git init --json\`：
   - \`action=created\` → 记录「Git 仓库已初始化」
   - \`action=skipped\` → 记录原因（已是仓库 / 位于上级仓库内），**零改动**
   - \`action=failed\` → 记 WARN 并继续
4. **报告口径**：在第 12 步摘要中呈现 Git 检查结果（已安装 / 已初始化 / 跳过原因 / 警告）

**边界**：
- 未获确认时 MUST NOT 执行任何安装命令
- 已有仓库 MUST NOT 覆盖或重置（幂等）
- 检测到上级仓库时 MUST NOT 创建嵌套仓库
- Git 不可用 MUST NOT 影响后续扫描与文档落盘

### 0.5 前置环境检查（ego lite，非阻断）

**⚠️ 强制：本节在 Step 0 之后、Step 1 之前执行；全程非阻断** —— 任一步失败 MUST 记 WARN 并继续初始化，MUST NOT 中断主流程。

ego lite 是 web 前端项目 UI 自动操作验证（\`iagent_test\` 的 UI 层）的运行时。本步骤只负责**检测 + 经用户确认的安装引导**，MUST NOT 静默安装。

1. **检测**：运行 \`ego-browser --version\`（退出码 0 视为可用）
2. **已安装** → 运行运行时探针 \`ego-browser nodejs\` 执行一行 \`console.log\` 并检查输出：
   - 输出符合预期 → 记录「ego lite 已就绪」
   - 探针失败 → 记 WARN（含排查建议）并跳过 ego 能力
3. **未安装** → 判定平台：
   - **macOS / Windows** → 呈现 **⛔ 安装确认门**（门白名单第 5 类 \`destructive-change\`，不可豁免）：
     逐条列出**官方**下载地址与**将执行的确切步骤**，等待用户确认或拒绝
     - **确认** → 引导用户完成官方安装：
       - Windows：从 \`https://lite.ego.app/\` 下载 \`egoliteSetup-*.exe\` 并运行，在 GUI 完成 onboarding（onboarding 才把 \`ego-browser\` 注册到 PATH）；在**新终端**中复检
       - macOS：从 \`https://lite.ego.app/\` 下载 dmg 并安装，在 GUI 完成 onboarding；在**新终端**中复检
       - 复检：\`ego-browser --version\` + 运行时探针；通过记「ego lite 已就绪」，仍不可用记 WARN 并跳过
     - **拒绝** → 跳过 ego 能力，记 WARN（含官方手动安装指引 \`https://lite.ego.app/\`），继续第 1 步
   - **其他平台（含 Linux）** → 记 WARN「ego lite 无该平台官方构建（仅 macOS / Windows）」，跳过，MUST NOT 呈现安装确认门
4. **报告口径**：在第 12 步摘要中呈现 ego lite 检查结果（已就绪 / 未安装已引导 / 用户拒绝 / 平台不支持 / 探针失败）

**边界**：
- 未获确认时 MUST NOT 执行任何安装动作（运行安装器、修改 PATH、写入配置）
- 安装引导 MUST NOT 引用 \`lite.ego.app\` / \`cdn.ego.app\` 以外的下载来源
- ego lite 不可用 MUST NOT 影响后续扫描、文档落盘与维度蒸馏
- 本步骤 MUST NOT 写入 \`.iagent\` 配置；可用性由运行时探测得出，MUST NOT 缓存为配置项

### 1. 读取扫描基线

先读 \`.iagent/scan-baseline.json\` —— 由 \`iagent init\` 的确定性预扫描产出，内含机械探测得到的 \`signals\`（构建文件 / 骨架 / 配置键名 / 路由 / 文档 / 测试探针（tests））、\`candidates\` 与完整性信息（\`limits\` / \`failures\`）。

- **存在且可解析**：直接复用其中的 \`signals\` 与 \`candidates\`，免去重复机械探测；仅对基线未覆盖的维度补扫
- **必须呈现跳过与失败**（硬要求）：读取 \`limits.skipped\` 的三类计数（\`ignored\` / \`timeout\` / \`unreadable\`）与 \`limits.softTimeout.exceeded\`、\`failures[]\`；\`skipped\` 任一非 0 时 MUST 在报告中按类别呈现数量，并显式声明「**跳过所致 ≠ 项目无该内容**」；\`failures\` MUST 逐条呈现（目标 + 原因）。\`skipped\` 三项全为 0 且 \`failures\` 为空时可省略该段。MUST NOT 只消费 \`signals\` / \`candidates\` 而静默丢弃跳过信息
- **历史基线（v1）仍可读**：\`version\` 为 \`1\` 或缺失时按历史结构只读 \`limits.hit\` / \`limits.detail\` 与既有事实字段，MUST NOT 因缺少 \`skipped\` 而报错
- **缺失或无法解析**：记 WARN（写明缺失原因），自行用 Glob / Grep / Read 机械探测，MUST NOT 因此终止，并在报告中**标注**该降级路径（「基线缺失 → 已降级为机械探测」）

### 2. 技术框架语义扫描

识别**语言 / 框架 / 版本 / 构建工具 / 包管理器**，逐维度给出结论与证据。

- **版本判定走四级回退链**（命中即止，逐级记录）：
  1. 构建文件声明（如 \`pom.xml\` / \`build.gradle\` / \`package.json\`）
  2. 工具链配置文件（如 toolchains 声明、\`.nvmrc\` 等运行时声明）
  3. 构建脚本编译参数（如 \`build.xml\` 中 \`javac\` 的 \`source\` / \`target\`）
  4. 既有项目文档文本
  5. 以上均无 → **标「未知」**；MUST NOT 编造版本
- **优先采信已结构化的技术栈声明**：\`.iagent/config.yaml\` 的 \`context\` 段、\`openspec/config.yaml\` 的声明，其可信度高于从依赖文件推测
- **框架判定 MUST 结合源码实际使用情况**（如 import 频次、注解出现次数）；MUST NOT 仅凭 jar / 依赖存在就断言「项目使用某框架」——依赖目录中的 jar 只作为候选列出

### 3. 委派 \`iagent_feature_doc\`（模块与功能点 / 数据库 / API 规范）

五类中「模块与功能点 / 数据库 / API 规范」的信息基础，MUST 优先委派技能 \`iagent_feature_doc\` 获取（宿主原生技能委派），复用其框架档案能力。

- **降级路径一（委派不可得）**：该技能不可调用或执行失败 → 记 WARN，改为自行扫描（Glob / Grep / Read），MUST NOT 因此终止
- **降级路径二（无 CodeGraph 索引）**：目标项目未初始化 CodeGraph 索引时，改用 Glob / Grep / Read 完成扫描
- 探测 CodeGraph 可用性时按能力探测顺序（任一通道成功即视为可用）：

${renderCodegraphProbeOrder({ withCli: true })}

**锁阶梯**（四类锁产物 + 日志时间戳）：执行本段 CodeGraph 调用前 MUST 先按 \`Read references/codegraph-lock.md\` 采集并判定 \`lockState\` —— \`healthy-writer\` / \`stale-suspect\` 只读复用（后者查询失败降级 Glob/Grep + WARN，禁止 unlock / 删文件）；\`stale-recoverable\` unlock 恰一次；\`stale-cleanable\` 执行 \`iagent codegraph cleanup --json\` 恰一次；\`rebuild-in-progress\` 等待重试一次；\`no-lock\` 可按需 sync 恰一次。MUST NOT 凭记忆推理判定。

${CODEGRAPH_CALL_DISCIPLINE}

${CODEGRAPH_BUSY_LADDER}

${CODEGRAPH_CLI_BOUNDARY}

${renderCodegraphReleaseProtocol({ withCli: true })}

- 可用时用主通道 \`codegraph_explore\` 获取模块与符号结构；\`codegraph_files\` / \`codegraph_search\` / \`codegraph_context\` 为宿主暴露时可选
- 该技能是信息基础的可选来源，MUST NOT 写成必须依赖；无索引亦 MUST NOT 阻断流程

### 4. 安全规范扫描

扫描并归纳：

- **认证机制** —— 会话 / 令牌 / 单点登录等登录态方案
- **鉴权机制** —— 角色、权限判定的落点
- **输入校验策略** —— 校验位置（前端 / 控制器 / 服务）、校验方式与范围
- **配置约定** —— 配置项类别与**键名**

两条显式禁令：

- MUST NOT 在文档中写入任何**凭据值**（口令、密钥、令牌、连接串中的口令段），只写键名与存放位置
- MUST NOT 写入任何**可利用的绕过细节**（绕过校验的具体构造、可复现的越权路径）——本文件定位为机制与约定说明，不是攻击面图

### 5. 已存在文档逐份确认

写入任何项目知识文档或 \`AGENTS.md\` **之前**，先检测目标是否存在：

- 目标**不存在** → 直接生成
- 目标**已存在** → **逐份**呈现（一次一份，MUST NOT 合并为一次性总确认），并取得选择：「确认重新生成」/「修改」/「跳过」
- 选「跳过」→ 该文档**逐字保持**，MUST NOT 改动其中任何字符
- **全部跳过** → 流程**正常结束**（仍完成扫描基线与 \`context\` 回写），MUST NOT 视为失败

### 6. 增量对齐与人工域标记

用户选「确认重新生成」时执行**增量对齐**，MUST NOT 整体重写：

- \`${MANUAL_DOMAIN_MARKS.start}\` 与 \`${MANUAL_DOMAIN_MARKS.end}\` 区间内的内容 **逐字保留**
- 区间**外**的内容按本次扫描结果重新派生
- 文档不含任何标记 → 退化为整体重派生，MUST NOT 报错

**破损情形一律取保留侧**：

| 破损类型 | 处理 |
|---|---|
| 未闭合（有开始标记、无结束标记） | 由开始标记**至文末整体保留**并记 WARN；MUST NOT 猜测闭合位置 |
| 嵌套或乱序 | 保留**最外层最大连续区间**并记 WARN |

### 7. 五类文档与索引落盘

按下列路径落盘（某类**无对应内容时不生成该类文档**，MUST NOT 生成仅含「无内容」占位的空壳文档）：

| 类型 | 路径 |
|---|---|
| 技术框架 | \`docs/project/architecture/技术框架.md\` |
| 模块与功能点 | \`docs/project/modules/模块与功能点.md\` |
| 数据库 | \`docs/project/database/数据库.md\` |
| API 规范 | \`docs/project/api/API规范.md\` |
| 安全规范 | \`docs/project/security/安全规范.md\` |
| 索引 | \`docs/project/README.md\` |

索引 \`docs/project/README.md\` MUST 列出**全部五类**：未生成的类标**「不适用」并附探测依据**（如「未发现 DDL 与 ORM 映射」），使「项目中确实没有」与「扫描未曾评估」可区分；MUST NOT 静默省略。

### 8. \`AGENTS.md\` 生成 / 对齐

依扫描结果生成项目根 \`AGENTS.md\`（面向 AI 编码代理的仓库导航）：

- **项目是什么** —— 一句话定位 + 技术栈
- **仓库地图** —— 主要目录与职责
- **常用命令** —— 构建 / 测试 / 运行
- **修改守则** —— 本项目特有的约定与禁区

已存在 \`AGENTS.md\` 时，MUST 走第 5 步 / 第 6 步**同一分支**（逐份确认 + 增量对齐），MUST NOT 为其另立覆盖策略。

### 9. \`context\` 回写

把扫描得到的技术栈与项目约定写入 \`.iagent/config.yaml\` 的 \`context\` 段（该段原为「待补充」占位）。

- 写入 MUST 沿用**逐行保留 + 段替换**：只替换 \`context\` 段，其余行原样保留
- MUST NOT 重新序列化整个 YAML —— 注释与未知段（如 \`auto_package\`）MUST 保留
- 写入**失败记 WARN 并继续**，MUST NOT 中断流程

### 10. 实现与测试规则蒸馏

第 9 步 \`context\` 回写**完成之后**执行（固定触发顺序：五类文档 → \`AGENTS.md\` → \`context\` → rules → **config rules 对齐（第 10.5 步）** → 技能蒸馏）。

- **输入**：第 1 步基线的 \`signals\`（**含 \`signals.tests\` 测试探针**）/ \`candidates\`、五类 \`docs/project/\` 文档、\`AGENTS.md\`、\`.iagent/config.yaml\`
- **证据不足按零猜测补扫**：用 Glob / Grep / Read 补扫实现与测试代码；MUST NOT 编造框架名、版本或不存在的约定。依赖 / jar 的存在只作候选线索，MUST NOT 写出「项目使用该框架」类规则
- **产出去向**：实现类约定写入 \`.iagent/rules/coding-rules.md\`、测试类约定写入 \`.iagent/rules/testing-rules.md\` 的**人工域标记区间内**。文件名以语义名书写；命名与读取以 project-config 的**类型→语义名映射为真源**，改映射时同步本正文
- **常量域不可触碰**：常量域（头注释 + 蒸馏基线规则行）由 \`iagent init\` / \`iagent update\` 确定性维护，本步骤 MUST NOT 改写常量块
- **目标文件缺失**：按 init 同源模板常量补建（含人工域标记骨架）后再写入，并记 WARN 说明为运行中补建
- **文件存在但无人工域区间**：在常量块之后**追加**一对空人工域骨架区间（标记对 + \`#\` 指引行）并记 WARN，再把蒸馏行写入该区间 —— 不改写常量块，也 MUST NOT 要求用户先跑 \`iagent update\`
- **区间内既有内容**：整合而非覆盖 —— 用户先前手写的规则行逐字保留，新增条目在其后追加或与其合并同义项
- **测试规则**：有测试代码时蒸馏框架、命名与目录约定（如 \`*Test.java\` / \`test/\`）；无任何测试代码或测试目录时保留占位兜底行「（待补充）测试框架与既有用例保持一致」，并在汇报中注明「未发现测试代码，规则为占位」
- **审查规则（review）**：追加到 \`.iagent/rules/review.md\` 的人工域区间内 —— 按扫描基线（\`signals.languages\` / \`build[].facts\`，缺失时以 \`context\` 关键词回退）与 \`review-stacks\` 同一技术栈映射确定命中的技术栈，把该栈的通用审查规则行写入人工域（如 Java：\`MyBatis\` 参数化与 \`\${}\` 注入、MVC 分层、反序列化与依赖漏洞；Node：异步错误处理、原型污染与依赖审计）。无技术栈信号时 MUST NOT 编造栈规则，仅保留通用常量行；人工域逐字保留、常量域不可触碰、目标文件缺失时按 init 同源模板补建、失败记 WARN 非阻断；配置回写沿用逐行段替换，MUST NOT 重新序列化 YAML
- **非阻断**：扫描或写入失败一律记 WARN 继续，MUST NOT 中断流程、MUST NOT 使流程以失败收场
- **不新增委派与工具授权**：本步骤只用 Read / Glob / Grep / Write

### 10.5 \`config\` rules 对齐

第 10 步**完成之后**、第 11 步**之前**执行（固定顺序：五类文档 → \`AGENTS.md\` → \`context\` → 规则蒸馏 → **config rules 对齐** → 技能蒸馏）。

核对 \`.iagent/config.yaml\` 的 \`rules:\` 声明与 \`.iagent/rules/\` 下实际文件是否一致：

- **核对口径**：读 \`rules:\` 列表原文，逐条目归一化 —— 类型 id（\`impl\` / \`test\` / \`spec\`）与语义名（\`coding-rules\` / \`testing-rules\`，带 \`.md\` 亦可）**等价**；据此判定管理型三类型是否均被覆盖
- **对齐动作**：未覆盖的管理型类型追加到列表末尾；MUST NOT 删除用户条目、MUST NOT 改变既有顺序、MUST NOT 重新序列化 YAML（逐行段替换，保留注释、未知条目与其它段）。改写语义与 \`iagent init\` / \`iagent update\` 的 \`writeRulesToConfig\` **同源**，MUST NOT 另立一套追加规则
- **空操作**：三类型已全部覆盖时**不改写文件**（幂等），仅在报告中写「rules 已对齐」
- **缺失文件**：声明了但文件缺失的类型**保留声明**并在报告中注明（与 \`missingRuleFiles\` / \`iagent doctor\` 口径一致），MUST NOT 因文件缺失删除声明
- **优先走 CLI**：\`iagent rules --json\` 可取 \`sources\` 中 config 源的 \`rules\` 原文，\`iagent update\` 已内置对齐；CLI 不可用时按上述规则自行改写
- **非阻断**：读取失败 / 写入失败记 WARN 并继续第 11 步，MUST NOT 中断初始化
- **不新增委派与工具授权**：本步骤只用 Read / Grep / Write（及既有 Bash 白名单）

### 11. 项目维度技能蒸馏（编排）

第 10.5 步**完成之后**执行（固定顺序：五类文档 → \`AGENTS.md\` → \`context\` → 规则蒸馏 → config rules 对齐 → 技能蒸馏）。全程**非阻断**：任一步失败记 WARN 并继续，MUST NOT 中断初始化。

本步骤为**编排者**：分域单位是**维度**（8 个，定义单一源 \`src/core/skill-coverage.ts\` 的 \`SKILL_DIMENSION_DEFS\`），不是「前端 / 后端」。两个生成侧技能承担其中两个维度，其余 6 个跨切维度由本步骤内联承担；**每个维度恰好一个执行者**，MUST NOT 两个执行者写同一维度文件。

**固定执行顺序（MUST NOT 重排）**：

1. **读取扫描基线**（第 1 步已读，此处复用；须取 \`projectType\` 与 \`signals.languages\`）
2. **项目类型判定**：基线含 \`projectType\` 时直接复用；缺失（旧基线 / 不可解析）时按 \`src/core/project-type.ts\` 的判定规则用已读信号判定一次并记 WARN。项目类型 MUST 来自确定性判定，AI MUST NOT 自行编造
3. **取覆盖矩阵**：\`resolveCoverage(projectType, apps?)\` → 逐维度 \`{ status, owner, focusPoints }\`；类型为 \`unknown\` 时回退**通用维度集**（全部 \`conditional\`）并记 WARN，MUST NOT 阻断。\`projectType=monorepo-multi-app\` 时 MUST 逐个 app 判定后按 \`apps\` 传入取**并集**（任一 app 适用即适用；冲突取较强判定并记 WARN）；未传 \`apps\` 会退化为静态矩阵并记 WARN，MUST NOT 当作已按 app 判定
4. **按执行者分派**：
   - \`frontend\` 维度（\`owner=frontend-skill-gen\`）→ 委派 \`iagent_frontend_skill_gen\`
   - \`service\` 维度（\`owner=backend-skill-gen\`）→ 委派 \`iagent_backend_skill_gen\`
   - 其余 6 个维度（\`owner=project-init\`：\`domain\` / \`architecture\` / \`data-contracts\` / \`integration\` / \`testing\` / \`build-release\`）→ 本步骤**内联**执行
   - \`status=not-applicable\` 的维度 MUST NOT 被派发，只记报告（含矩阵给出的依据）
5. **逐维度处理**（每个维度独立走完）：证据采集 → 生成候选 → C1-C6 自检 → 已存在处理（逐份确认 + 人工域逐字保留）→ 写入
6. **单点串行注册**：全部维度完成后由本步骤统一写 \`.iagent/config.yaml\` 的 \`skills:\` 段 —— \`frontend\` 维度 → frontend 组、\`service\` 维度 → backend 组、其余维度 → **project 组**；条目 MUST 写**裸名**（文件名主干，如 \`frontend-design\`，对应 \`.iagent/skills/<name>.md\`），MUST NOT 写路径形态（\`.iagent/skills/<name>.md\` 会被当成裸名拼成重复路径而读不到文件）。
   - **写回语义**：注册 = 逐条追加、移除 = 逐条删除；均走逐行段替换，只改目标条目行，段外注释、空行与未知配置段 MUST 逐字保留；MUST NOT 重新序列化 YAML，MUST NOT 用整段替换丢弃未参与本次操作的既有条目。
   - 注册失败记 WARN，不回滚已生成文件。
7. **声明对账与逐份确认**（注册之后、覆盖清单之前）：
   - 读取 \`iagent skills --json\` 的 \`declarationAudit\`：\`missing\` = 声明了但解析不到文件，\`undeclared\` = 文件存在但未声明。
   - \`missing\` 非空时**逐份**呈现（角色 + 名称 + 「文件不存在」），取得选择：「移除声明」/「保留」。
   - 「移除声明」→ 调用 \`iagent skills --prune <name>\`（只接受缺失声明，其余整批拒绝）；失败记 WARN 继续。
   - 「保留」→ 声明不动，记 WARN 并写明理由。
   - \`undeclared\` 非空时**仅报告**，MUST NOT 自动写入 \`skills:\` 段。
   - 本子步骤 MUST NOT 删除或改写任何技能文件；「存量侧别技能 MUST NOT 删除或改写」只约束文件，不约束声明条目。
   - 读取 \`declarationAudit\` 失败记 WARN 并继续，MUST NOT 中断初始化。
8. **落盘覆盖清单**：写 \`.iagent/skill-coverage.json\`（结构见 \`src/core/skill-coverage.ts\` 的 \`writeCoverage\`）；写失败记 WARN 并继续
9. **汇总报告**（见下）

- **委派输入（Stage Envelope 最小输入）**：只传路径与结构化字段 —— \`integration-mode: project-init\` 标记、扫描基线路径、五类文档路径、\`.iagent/config.yaml\` 路径、输出路径、该维度的 \`focusPoints\`；MUST NOT 内联制品正文或蒸馏协议全文（被委派技能自带同源协议）。被委派的生成侧 MUST NOT 写 \`.iagent/config.yaml\`（注册归第 6 步单点承担）。
- **并发派发**：宿主具备子代理派发能力时，两个生成侧维度同回合并发派发（MUST NOT 串行等待）；派发失败自动重试一次，仍失败 → 该维度降级内联（见下）。
- **降级路径（非并发）**：宿主无子代理派发能力，或某维度派发重试仍失败 → 主 agent 按下方共享蒸馏协议**串行内联**执行该维度，并在报告标注「降级路径（非并发）」；降级 MUST NOT 被表述为已并发委派完成。
- **共享蒸馏协议（全部维度适用：委派时由生成侧自带同源协议，内联时逐步执行）**：

${SKILL_DISTILL_EVIDENCE_RULE}

${SKILL_DISTILL_EVIDENCE_DEPTH}

${SKILL_DISTILL_PRODUCT_SHAPE}

${SKILL_DISTILL_CHECKLIST_C1_C6}

${SKILL_DISTILL_EXISTING_HANDLING}

${SKILL_DISTILL_SECURITY_BAN}

${SKILL_DISTILL_COVERAGE_RULE}

${SKILL_DISTILL_SELFCHECK_RULE}

${SKILL_DISTILL_SELFCHECK_LOOP}

${SKILL_DISTILL_SCORE_REPORT}

- **维度关注点（逐条采集，全部回答；无证据标「不适用 + 探测依据」）**：

${renderDimensionFocusPoints()}

- **单维度失败隔离**：某维度失败或证据不足 → 该维度标 \`not-applicable\` / \`failed\` 并写明原因，其余维度继续完成；注册只登记成功维度。
- **证据判定泛化**：原「单侧缺失」语义泛化为「单维度缺失」—— 单维度证据不足 MUST NOT 影响其他维度生成。
- **汇总报告**：项目类型与置信度、逐维度状态（\`generated\` / \`not-applicable\` / \`skipped\` / \`failed\` / \`legacy\`）与产出文件、C1-C6 结论、设计模板清单（\`frontend\` 维度）、不适用项依据、覆盖复核摘要（\`expected\` / \`missing\` / \`notApplicable\` / \`legacy\` 计数）、降级与失败原因、冲突项。
- **覆盖复核**：报告须给出 \`iagent skills --json\` 复核要点 —— \`missing\` 非空时列出缺失维度与期望路径；\`legacy\` 列出存量侧别技能（如 \`frontend-design.md\` / \`backend-design.md\`），MUST NOT 删除或改写它们。

## 参考文件（references/）

五类文档的骨架模板（章节结构、表格形态、证据要求）拆分为下列子文件，写该类文档前按需 Read：

| 子文件 | 对应文档 |
|---|---|
| \`references/doc-architecture.md\` | 技术框架 |
| \`references/doc-modules.md\` | 模块与功能点 |
| \`references/doc-database.md\` | 数据库 |
| \`references/doc-api.md\` | API 规范 |
| \`references/doc-security.md\` | 安全规范 |

> 子文件路径相对技能目录（如 \`references/doc-api.md\`）。

## 约束

- 不引入用户未要求的功能与依赖（最小可用原则）
- 目录结构遵循用户技术栈的社区惯例（如 Maven 的 src/main/java 分层）
- 每一步可验证：创建完成后用户应能直接构建或运行
- 生成的文档只记录配置**键名**，MUST NOT 记录任何取值`,
        license: 'MIT',
        compatibility: '无特殊依赖，通用环境可用。CodeGraph 索引与文档能力技能均为可选增强，缺失时自动降级。',
        metadata: { author: 'mi-agent-tools' },
        references: [
            { path: 'references/doc-architecture.md', content: DOC_ARCHITECTURE },
            { path: 'references/doc-modules.md', content: DOC_MODULES },
            { path: 'references/doc-database.md', content: DOC_DATABASE },
            { path: 'references/doc-api.md', content: DOC_API },
            { path: 'references/doc-security.md', content: DOC_SECURITY },
            { path: 'references/codegraph-lock.md', content: PROJECT_INIT_CODEGRAPH_LOCK_REFERENCE },
        ],
    };
}

export function getProjectInitCommandTemplate(): CommandTemplate {
    // command 版由 skill 唯一源派生（单一源：见文件头「模板单一源」说明）。
    //
    // 本模板**刻意不标记任何 `<!-- CMD:SKIP -->` 段落**：project-init 不存在「仅技能版职责」的
    // 交互段落（对比 spec-explore 的交互式文件选择），其全部防护语句在指令版同样必需。
    // 按派生规则的 fail-safe 约定，未标记段落默认进入 command 版 —— 漏标只会让 command
    // 更长，不会缺失防护语句，故「不标记」是安全侧的默认取值。
    return {
        name: 'iAgent: 初始化项目',
        description: '初始化项目 —— 搭建目录结构、生成配置文件、准备开发环境',
        category: 'iAgent / 初始化',
        tags: ['iagent', 'init', 'init', 'scaffold'],
        content: deriveCommandContent(getProjectInitSkillTemplate().instructions),
    };
}
