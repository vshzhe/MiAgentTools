---
name: iagent-project-init
description: "初始化项目。当用户要创建新项目、搭建目录结构、生成配置文件、初始化知识文档或准备开发环境时使用；触发词\"初始化项目 / project init / 搭建项目 / 生成配置\"；NOT for 扫描源项目功能模块（改用 iagent-feature-doc）。"
allowed-tools: Bash(ls:*), Bash(pwd:*), Read, Write, Glob, Grep, Bash(git:*), Bash(codegraph:*), mcp__codegraph, mcp__codegraph__codegraph_status, mcp__codegraph__codegraph_files, mcp__codegraph__codegraph_search, mcp__codegraph__codegraph_context, mcp__codegraph__codegraph_node, mcp__codegraph__codegraph_callers, mcp__codegraph__codegraph_callees, mcp__codegraph__codegraph_impact, mcp__codegraph__codegraph_explore, Skill(iagent-feature-doc), Skill(iagent-frontend-skill-gen), Skill(iagent-backend-skill-gen), Agent, Task
license: MIT
compatibility: 无特殊依赖，通用环境可用。CodeGraph 索引与文档能力技能均为可选增强，缺失时自动降级。
metadata:
  author: mi-agent-tools
  type: init
  generatedBy: "snapshot"
  generatedFingerprint: "sha256:786e691fcaaf9bbdb5d86a6611edb473154dc1ebd9ae6c67546845de734811f2"
---

初始化项目 —— 读扫描基线 → 五类语义扫描 → 逐份确认 → 落盘 → 回写 context → 蒸馏规则。

**核心原则**：初始化是"结构决定"，不是"随手生成"。所有目录与配置在创建前必须向用户说明用途并获得确认。

**输入**：`/iagent:project-init`（可跟项目类型或技术栈描述；省略时逐步询问）。

> 扫描全程**非阻断**：任一步骤失败 MUST 记 WARN 并继续，MUST NOT 中断流程，MUST NOT 使流程以失败收场。

## 执行步骤

### 0. 前置环境检查（Git，非阻断）

**⚠️ 强制：本节在全部扫描之前执行；全程非阻断** —— 任一步失败 MUST 记 WARN 并继续初始化，MUST NOT 中断主流程。

1. **检测**：运行 `iagent git status --json`
2. **未安装**（`installed=false`）：
   - 若 `installers` 非空 → 呈现 **⛔ 安装确认门**（门白名单第 5 类 `destructive-change`，不可豁免）：
     逐条列出可用安装器与**将执行的确切命令**（如 `winget install --id Git.Git -e --source winget`），等待用户选择或拒绝
     - **确认** → 执行该命令 → 复检 `iagent git status --json`
     - **拒绝** → 跳过 Git 能力，记 WARN（含手动安装建议），继续第 1 步
   - 若 `installers` 为空 → 只给建议（官方下载地址或手动安装命令），记 WARN，继续第 1 步
3. **已安装**（`installed=true`）→ 运行 `iagent git init --json`：
   - `action=created` → 记录「Git 仓库已初始化」
   - `action=skipped` → 记录原因（已是仓库 / 位于上级仓库内），**零改动**
   - `action=failed` → 记 WARN 并继续
4. **报告口径**：在第 12 步摘要中呈现 Git 检查结果（已安装 / 已初始化 / 跳过原因 / 警告）

**边界**：
- 未获确认时 MUST NOT 执行任何安装命令
- 已有仓库 MUST NOT 覆盖或重置（幂等）
- 检测到上级仓库时 MUST NOT 创建嵌套仓库
- Git 不可用 MUST NOT 影响后续扫描与文档落盘

### 1. 读取扫描基线

先读 `.iagent/scan-baseline.json` —— 由 `iagent init` 的确定性预扫描产出，内含机械探测得到的 `signals`（构建文件 / 骨架 / 配置键名 / 路由 / 文档 / 测试探针（tests））、`candidates` 与完整性信息（`limits` / `failures`）。

- **存在且可解析**：直接复用其中的 `signals` 与 `candidates`，免去重复机械探测；仅对基线未覆盖的维度补扫
- **必须呈现跳过与失败**（硬要求）：读取 `limits.skipped` 的三类计数（`ignored` / `timeout` / `unreadable`）与 `limits.softTimeout.exceeded`、`failures[]`；`skipped` 任一非 0 时 MUST 在报告中按类别呈现数量，并显式声明「**跳过所致 ≠ 项目无该内容**」；`failures` MUST 逐条呈现（目标 + 原因）。`skipped` 三项全为 0 且 `failures` 为空时可省略该段。MUST NOT 只消费 `signals` / `candidates` 而静默丢弃跳过信息
- **历史基线（v1）仍可读**：`version` 为 `1` 或缺失时按历史结构只读 `limits.hit` / `limits.detail` 与既有事实字段，MUST NOT 因缺少 `skipped` 而报错
- **缺失或无法解析**：记 WARN（写明缺失原因），自行用 Glob / Grep / Read 机械探测，MUST NOT 因此终止，并在报告中**标注**该降级路径（「基线缺失 → 已降级为机械探测」）

### 2. 技术框架语义扫描

识别**语言 / 框架 / 版本 / 构建工具 / 包管理器**，逐维度给出结论与证据。

- **版本判定走四级回退链**（命中即止，逐级记录）：
  1. 构建文件声明（如 `pom.xml` / `build.gradle` / `package.json`）
  2. 工具链配置文件（如 toolchains 声明、`.nvmrc` 等运行时声明）
  3. 构建脚本编译参数（如 `build.xml` 中 `javac` 的 `source` / `target`）
  4. 既有项目文档文本
  5. 以上均无 → **标「未知」**；MUST NOT 编造版本
- **优先采信已结构化的技术栈声明**：`.iagent/config.yaml` 的 `context` 段、`openspec/config.yaml` 的声明，其可信度高于从依赖文件推测
- **框架判定 MUST 结合源码实际使用情况**（如 import 频次、注解出现次数）；MUST NOT 仅凭 jar / 依赖存在就断言「项目使用某框架」——依赖目录中的 jar 只作为候选列出

### 3. 委派 `iagent-feature-doc`（模块与功能点 / 数据库 / API 规范）

五类中「模块与功能点 / 数据库 / API 规范」的信息基础，MUST 优先委派技能 `iagent-feature-doc` 获取（宿主原生技能委派），复用其框架档案能力。

- **降级路径一（委派不可得）**：该技能不可调用或执行失败 → 记 WARN，改为自行扫描（Glob / Grep / Read），MUST NOT 因此终止
- **降级路径二（无 CodeGraph 索引）**：目标项目未初始化 CodeGraph 索引时，改用 Glob / Grep / Read 完成扫描
- 探测 CodeGraph 可用性时按能力探测顺序（任一通道成功即视为可用）：

**CodeGraph 能力探测（按顺序尝试，三条通道任一成功即视为可用）**：
1. 先调用 MCP 具名工具（`codegraph_explore` / `codegraph_status` 等）——能返回结果即视为可用；
2. 若 MCP 具名工具未暴露，改看 `codegraph_explore` 返回的**时效横幅**（含索引构建/滞后提示）——横幅存在即视为可用；
3. 若前两条通道均不可得，再经 Bash 运行 `codegraph status --json`——命令成功并返回 JSON 即视为可用。
- **工具名缺失 ≠ 索引不可用**：某一通道在当前宿主不存在，只说明该通道不可用，MUST NOT 据此断言索引未初始化。
- MUST NOT 用「`.codegraph/` 目录是否存在」判定索引可用性（点号目录的 Glob 存在假阴性）；目录存在性不构成可用性判据。

**CodeGraph 调用纪律（主通道优先，串行执行）**：
1. **主通道**是 `codegraph_explore`（文件结构发现 / 符号定位 / 任务级上下文均可用一次自然语言查询完成）；`codegraph_impact` 为**可选增强**；
2. `codegraph_files` / `codegraph_search` / `codegraph_context` / `codegraph_node` / `codegraph_callers` / `codegraph_callees` 为「**宿主暴露时可选**」通道：缺失时改用主通道，MUST NOT 记为「索引不可用」，MUST NOT 反复调用缺失工具；
3. **一次广查询优先**：多符号或多主题合并为一次 `codegraph_explore`；单次查询 `maxFiles` 默认不超过 12；
4. **串行**：同一时刻只发一个 CodeGraph 调用；需要多次查询时串行执行，MUST NOT 并行发起多个调用（并发正是 busy 排队的来源）。

**CodeGraph busy 阶梯（排队不是错误，也不是索引不可用；耗尽即跳过，不阻塞流程）**：
1. 识别 `busy serving other concurrent requests` 一类排队文案时，**等待 5–10 秒**；
2. 重试**同一调用**（同一查询参数），至多 **2 次**（合计至多 3 次调用，MUST NOT 超出）；
3. 仍 busy → 该 CodeGraph **步骤**记为 `skipped-busy`，改用内置工具（Glob / Grep）补足该步骤所需信息并记 WARN，**随后继续流程**；Glob / Grep 也无法覆盖时，该步骤结论记「未覆盖（CodeGraph busy 跳过）」，MUST NOT 据此停止或反复重试；
4. MUST NOT 因 busy 判「索引不可用」，MUST NOT 执行 `codegraph unlock` 或显式 `codegraph sync`；同一会话内已记 `skipped-busy` 的同类调用 MUST NOT 再次发起（避免重复排队）。

**CodeGraph CLI 边界（子命令白名单）**：
1. CLI 仅允许 `codegraph status --json` / `codegraph unlock` / `codegraph sync`（后两者受锁阶梯约束）；
2. MUST NOT 把 MCP 工具名当 CLI 子命令：`codegraph search` / `codegraph files` / `codegraph context` / `codegraph impact` 均**不存在**；
3. 遇 `unknown command` → 立即改用 MCP 主通道完成该次检索，MUST NOT 重试同类 CLI 子命令。

- 可用时用主通道 `codegraph_explore` 获取模块与符号结构；`codegraph_files` / `codegraph_search` / `codegraph_context` 为宿主暴露时可选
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

写入任何项目知识文档或 `AGENTS.md` **之前**，先检测目标是否存在：

- 目标**不存在** → 直接生成
- 目标**已存在** → **逐份**呈现（一次一份，MUST NOT 合并为一次性总确认），并取得选择：「确认重新生成」/「修改」/「跳过」
- 选「跳过」→ 该文档**逐字保持**，MUST NOT 改动其中任何字符
- **全部跳过** → 流程**正常结束**（仍完成扫描基线与 `context` 回写），MUST NOT 视为失败

### 6. 增量对齐与人工域标记

用户选「确认重新生成」时执行**增量对齐**，MUST NOT 整体重写：

- `<!-- 人工域:开始 -->` 与 `<!-- 人工域:结束 -->` 区间内的内容 **逐字保留**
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
| 技术框架 | `docs/project/architecture/技术框架.md` |
| 模块与功能点 | `docs/project/modules/模块与功能点.md` |
| 数据库 | `docs/project/database/数据库.md` |
| API 规范 | `docs/project/api/API规范.md` |
| 安全规范 | `docs/project/security/安全规范.md` |
| 索引 | `docs/project/README.md` |

索引 `docs/project/README.md` MUST 列出**全部五类**：未生成的类标**「不适用」并附探测依据**（如「未发现 DDL 与 ORM 映射」），使「项目中确实没有」与「扫描未曾评估」可区分；MUST NOT 静默省略。

### 8. `AGENTS.md` 生成 / 对齐

依扫描结果生成项目根 `AGENTS.md`（面向 AI 编码代理的仓库导航）：

- **项目是什么** —— 一句话定位 + 技术栈
- **仓库地图** —— 主要目录与职责
- **常用命令** —— 构建 / 测试 / 运行
- **修改守则** —— 本项目特有的约定与禁区

已存在 `AGENTS.md` 时，MUST 走第 5 步 / 第 6 步**同一分支**（逐份确认 + 增量对齐），MUST NOT 为其另立覆盖策略。

### 9. `context` 回写

把扫描得到的技术栈与项目约定写入 `.iagent/config.yaml` 的 `context` 段（该段原为「待补充」占位）。

- 写入 MUST 沿用**逐行保留 + 段替换**：只替换 `context` 段，其余行原样保留
- MUST NOT 重新序列化整个 YAML —— 注释与未知段（如 `auto_package`）MUST 保留
- 写入**失败记 WARN 并继续**，MUST NOT 中断流程

### 10. 实现与测试规则蒸馏

第 9 步 `context` 回写**完成之后**执行（固定触发顺序：五类文档 → `AGENTS.md` → `context` → rules → **config rules 对齐（第 10.5 步）** → 技能蒸馏）。

- **输入**：第 1 步基线的 `signals`（**含 `signals.tests` 测试探针**）/ `candidates`、五类 `docs/project/` 文档、`AGENTS.md`、`.iagent/config.yaml`
- **证据不足按零猜测补扫**：用 Glob / Grep / Read 补扫实现与测试代码；MUST NOT 编造框架名、版本或不存在的约定。依赖 / jar 的存在只作候选线索，MUST NOT 写出「项目使用该框架」类规则
- **产出去向**：实现类约定写入 `.iagent/rules/coding-rules.md`、测试类约定写入 `.iagent/rules/testing-rules.md` 的**人工域标记区间内**。文件名以语义名书写；命名与读取以 project-config 的**类型→语义名映射为真源**，改映射时同步本正文
- **常量域不可触碰**：常量域（头注释 + 蒸馏基线规则行）由 `iagent init` / `iagent update` 确定性维护，本步骤 MUST NOT 改写常量块
- **目标文件缺失**：按 init 同源模板常量补建（含人工域标记骨架）后再写入，并记 WARN 说明为运行中补建
- **文件存在但无人工域区间**：在常量块之后**追加**一对空人工域骨架区间（标记对 + `#` 指引行）并记 WARN，再把蒸馏行写入该区间 —— 不改写常量块，也 MUST NOT 要求用户先跑 `iagent update`
- **区间内既有内容**：整合而非覆盖 —— 用户先前手写的规则行逐字保留，新增条目在其后追加或与其合并同义项
- **测试规则**：有测试代码时蒸馏框架、命名与目录约定（如 `*Test.java` / `test/`）；无任何测试代码或测试目录时保留占位兜底行「（待补充）测试框架与既有用例保持一致」，并在汇报中注明「未发现测试代码，规则为占位」
- **非阻断**：扫描或写入失败一律记 WARN 继续，MUST NOT 中断流程、MUST NOT 使流程以失败收场
- **不新增委派与工具授权**：本步骤只用 Read / Glob / Grep / Write

### 10.5 `config` rules 对齐

第 10 步**完成之后**、第 11 步**之前**执行（固定顺序：五类文档 → `AGENTS.md` → `context` → 规则蒸馏 → **config rules 对齐** → 技能蒸馏）。

核对 `.iagent/config.yaml` 的 `rules:` 声明与 `.iagent/rules/` 下实际文件是否一致：

- **核对口径**：读 `rules:` 列表原文，逐条目归一化 —— 类型 id（`impl` / `test` / `spec`）与语义名（`coding-rules` / `testing-rules`，带 `.md` 亦可）**等价**；据此判定管理型三类型是否均被覆盖
- **对齐动作**：未覆盖的管理型类型追加到列表末尾；MUST NOT 删除用户条目、MUST NOT 改变既有顺序、MUST NOT 重新序列化 YAML（逐行段替换，保留注释、未知条目与其它段）。改写语义与 `iagent init` / `iagent update` 的 `writeRulesToConfig` **同源**，MUST NOT 另立一套追加规则
- **空操作**：三类型已全部覆盖时**不改写文件**（幂等），仅在报告中写「rules 已对齐」
- **缺失文件**：声明了但文件缺失的类型**保留声明**并在报告中注明（与 `missingRuleFiles` / `iagent doctor` 口径一致），MUST NOT 因文件缺失删除声明
- **优先走 CLI**：`iagent rules --json` 可取 `sources` 中 config 源的 `rules` 原文，`iagent update` 已内置对齐；CLI 不可用时按上述规则自行改写
- **非阻断**：读取失败 / 写入失败记 WARN 并继续第 11 步，MUST NOT 中断初始化
- **不新增委派与工具授权**：本步骤只用 Read / Grep / Write（及既有 Bash 白名单）

### 11. 项目前后端技能蒸馏（编排）

第 10 步**完成之后**执行（固定顺序：五类文档 → `AGENTS.md` → `context` → 规则蒸馏 → 技能蒸馏）。全程**非阻断**：任一步失败记 WARN 并继续，MUST NOT 中断初始化。

本步骤为**编排者**：两侧蒸馏由生成侧技能承担 —— 前端侧 `iagent-frontend-skill-gen`、后端侧 `iagent-backend-skill-gen`，本技能负责派发、注册与汇总。

- **委派输入（Stage Envelope 最小输入）**：委派指令只传路径与结构化字段 —— `integration-mode: project-init` 标记、扫描基线路径、五类文档路径、`.iagent/config.yaml` 路径、输出路径；MUST NOT 内联制品正文或蒸馏协议全文（被委派技能自带同源协议）。
- **并发派发**：宿主具备子代理派发能力时，同回合并发派发前端、后端两个子代理（MUST NOT 串行等待）；派发失败自动重试一次，仍失败 → 该侧降级（见下）。
- **降级路径（非并发）**：宿主无子代理派发能力，或某侧派发重试仍失败 → 主 agent 按下方共享蒸馏协议**串行内联**执行该侧，并在报告标注「降级路径（非并发）」；降级 MUST NOT 被表述为已并发委派完成。
- **共享蒸馏协议（降级内联执行时逐侧适用）**：

- **证据判定**：依据扫描基线 `signals` / `candidates`、五类 `docs/project/` 文档与源码实际使用证据判定本侧框架；依赖或 jar 的存在只作候选，MUST NOT 据此断言使用；证据不足按零猜测补扫，仍不足则该侧**不生成**（MUST NOT 造占位空壳）。

- **产物形态**：默认本侧一份 `.iagent/skills/<side>-design.md`（含设计要点与实现规范，frontmatter `phases: both`、`scope`、`source: distilled`）。满足任一条件时按阶段拆分：同侧 ≥2 框架 / 后端 ≥3 个分层或模块族 / 设计或实现任一段超约 150 行 → `<side>-design.md`（`phases: design`）+ `<side>-implement.md`（`phases: implement`）。多框架未拆分时在同侧文档内按框架分节，`frameworks` 逐项列出。拆分判据与结论写入报告。

- **写入前完整性自检 C1-C6**（全部通过才可写入）：
  - C1 frontmatter 必填：`name` / `description` / `phases` / `scope` / `frameworks` / `source`；`name` 必须等于文件名主干；`frameworks` 为检测到的框架逐项列出（能进入生成本侧即已有框架证据，MUST NOT 留空）；
  - C2 必需章节齐全：`## 框架与版本` / `## 目录与分层` / `## 设计规范` / `## 实现规范` / `## 约定与禁止项` / `## 证据索引` / `## 不适用项`；无内容须写「不适用 + 探测依据」，不得删章节或留空；拆分文件按 `phases` 计算（design 可把实现规范标不适用，implement 可把设计规范标不适用）；
  - C3 每条规则行必须带证据锚点（`文件:行` / 类.方法 / `docs/project/` 章节），无证据不写入；
  - C4 禁止占位符：`[待补充]` / `TODO` / `TBD` / `<...>`；
  - C5 与 `.iagent/rules/*.md` 冲突时以代码事实为准并记 WARN，冲突项在 `## 证据索引` 标注；
  - C6 单文件超约 300 行时拆分或下沉，禁止超长无结构文件；
  - 自检不通过先补齐；无法补齐时 MUST NOT 写入该侧，报告列出缺失章节 / 证据 / 不适用依据。

- **已存在处理**：复用逐份确认（确认重新生成 / 修改 / 跳过）与人工域标记（`<!-- 人工域:开始 -->` 与 `<!-- 人工域:结束 -->` 区间**逐字保留**，破损取保留侧——未闭合由开始标记至文末整体保留，嵌套或乱序取最外层最大连续区间）；全部跳过时正常结束。

- **安全边界**：MUST NOT 写入凭据值（口令、密钥、令牌、连接串中的口令段，只写键名与位置），MUST NOT 写入可利用的绕过细节。

- **config 注册单点**：两侧子代理（及降级内联产物）MUST NOT 自行写 `.iagent/config.yaml`；两侧全部完成后由本技能**单点串行**注册：逐行段替换把成功侧条目幂等追加到 `skills:` 对应角色组（保留注释与未知段，MUST NOT 重新序列化整个 YAML）；注册失败记 WARN，不回滚已生成文件。
- **单侧失败隔离**：单侧失败或证据不足 → 该侧不生成并报告原因，另一侧继续完成；config 注册只登记成功侧。
- **汇总报告**：逐侧生成文件、C1-C6 结论、设计模板清单（前端侧）、不适用项依据、冲突项、降级与失败原因；未生成侧写明原因（证据不足）。

## 参考文件（references/）

五类文档的骨架模板（章节结构、表格形态、证据要求）拆分为下列子文件，写该类文档前按需 Read：

| 子文件 | 对应文档 |
|---|---|
| `references/doc-architecture.md` | 技术框架 |
| `references/doc-modules.md` | 模块与功能点 |
| `references/doc-database.md` | 数据库 |
| `references/doc-api.md` | API 规范 |
| `references/doc-security.md` | 安全规范 |

> 子文件路径相对技能目录（如 `references/doc-api.md`）。

## 约束

- 不引入用户未要求的功能与依赖（最小可用原则）
- 目录结构遵循用户技术栈的社区惯例（如 Maven 的 src/main/java 分层）
- 每一步可验证：创建完成后用户应能直接构建或运行
- 生成的文档只记录配置**键名**，MUST NOT 记录任何取值
