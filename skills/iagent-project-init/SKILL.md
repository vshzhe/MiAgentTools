---
name: iagent-project-init
description: "初始化项目。当用户要创建新项目、搭建目录结构、生成配置文件、初始化知识文档或准备开发环境时使用；触发词\"初始化项目 / project init / 搭建项目 / 生成配置\"；NOT for 扫描源项目功能模块（改用 iagent-feature-doc）。"
allowed-tools: Bash(ls:*), Bash(pwd:*), Read, Write, Glob, Grep, Bash(git:*), Bash(ego-browser:*), Bash(codegraph:*), mcp__codegraph, mcp__codegraph__codegraph_status, mcp__codegraph__codegraph_files, mcp__codegraph__codegraph_search, mcp__codegraph__codegraph_context, mcp__codegraph__codegraph_node, mcp__codegraph__codegraph_callers, mcp__codegraph__codegraph_callees, mcp__codegraph__codegraph_impact, mcp__codegraph__codegraph_explore, Skill(iagent-feature-doc), Skill(iagent-frontend-skill-gen), Skill(iagent-backend-skill-gen), Agent, Task
license: MIT
compatibility: 无特殊依赖，通用环境可用。CodeGraph 索引与文档能力技能均为可选增强，缺失时自动降级。
metadata:
  author: mi-agent-tools
  type: init
  generatedBy: "snapshot"
  generatedFingerprint: "sha256:a83146c94b281f4902b39b61af8f09f64bbccd4d297544ec2755d42275813981"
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

### 0.5 前置环境检查（ego lite，非阻断）

**⚠️ 强制：本节在 Step 0 之后、Step 1 之前执行；全程非阻断** —— 任一步失败 MUST 记 WARN 并继续初始化，MUST NOT 中断主流程。

ego lite 是 web 前端项目 UI 自动操作验证（`iagent-test` 的 UI 层）的运行时。本步骤只负责**检测 + 经用户确认的安装引导**，MUST NOT 静默安装。

1. **检测**：运行 `ego-browser --version`（退出码 0 视为可用）
2. **已安装** → 运行运行时探针 `ego-browser nodejs` 执行一行 `console.log` 并检查输出：
   - 输出符合预期 → 记录「ego lite 已就绪」
   - 探针失败 → 记 WARN（含排查建议）并跳过 ego 能力
3. **未安装** → 判定平台：
   - **macOS / Windows** → 呈现 **⛔ 安装确认门**（门白名单第 5 类 `destructive-change`，不可豁免）：
     逐条列出**官方**下载地址与**将执行的确切步骤**，等待用户确认或拒绝
     - **确认** → 引导用户完成官方安装：
       - Windows：从 `https://lite.ego.app/` 下载 `egoliteSetup-*.exe` 并运行，在 GUI 完成 onboarding（onboarding 才把 `ego-browser` 注册到 PATH）；在**新终端**中复检
       - macOS：从 `https://lite.ego.app/` 下载 dmg 并安装，在 GUI 完成 onboarding；在**新终端**中复检
       - 复检：`ego-browser --version` + 运行时探针；通过记「ego lite 已就绪」，仍不可用记 WARN 并跳过
     - **拒绝** → 跳过 ego 能力，记 WARN（含官方手动安装指引 `https://lite.ego.app/`），继续第 1 步
   - **其他平台（含 Linux）** → 记 WARN「ego lite 无该平台官方构建（仅 macOS / Windows）」，跳过，MUST NOT 呈现安装确认门
4. **报告口径**：在第 12 步摘要中呈现 ego lite 检查结果（已就绪 / 未安装已引导 / 用户拒绝 / 平台不支持 / 探针失败）

**边界**：
- 未获确认时 MUST NOT 执行任何安装动作（运行安装器、修改 PATH、写入配置）
- 安装引导 MUST NOT 引用 `lite.ego.app` / `cdn.ego.app` 以外的下载来源
- ego lite 不可用 MUST NOT 影响后续扫描、文档落盘与维度蒸馏
- 本步骤 MUST NOT 写入 `.iagent` 配置；可用性由运行时探测得出，MUST NOT 缓存为配置项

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

**锁阶梯**（四类锁产物 + 日志时间戳）：执行本段 CodeGraph 调用前 MUST 先按 `Read references/codegraph-lock.md` 采集并判定 `lockState` —— `healthy-writer` / `stale-suspect` 只读复用（后者查询失败降级 Glob/Grep + WARN，禁止 unlock / 删文件）；`stale-recoverable` unlock 恰一次；`stale-cleanable` 执行 `iagent codegraph cleanup --json` 恰一次；`rebuild-in-progress` 等待重试一次；`no-lock` 可按需 sync 恰一次。MUST NOT 凭记忆推理判定。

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
5. **锁冲突 MUST NOT 判为 busy**：失败文案含 `CodeGraph database is locked by another process` 或 `CodeGraph index rebuild is in progress` 时，按**锁阶梯**重新判定并分流（见 `CODEGRAPH_LOCK_CONFLICT_PATTERNS`），MUST NOT 走本阶梯的「重试 2 次后静默降级」路径。

**CodeGraph CLI 边界（子命令白名单）**：
1. CLI 仅允许 `codegraph status --json` / `codegraph unlock` / `codegraph sync`（后两者受锁阶梯约束）；锁状态查询与陈旧锁产物清理 MAY 经 `iagent codegraph status --json` / `iagent codegraph cleanup --json` 执行（需 `Bash(iagent:*)` 权限，无权限技能 MUST NOT 调用）；
2. MUST NOT 把 MCP 工具名当 CLI 子命令：`codegraph search` / `codegraph files` / `codegraph context` / `codegraph impact` 均**不存在**；
3. 遇 `unknown command` → 立即改用 MCP 主通道完成该次检索，MUST NOT 重试同类 CLI 子命令。
4. **`unlock` 触发条件与效果**：仅当 `codegraph.lock` 的裸 PID 已死且无任何存活写者（`lockState=stale-recoverable`）时执行**恰一次**；它删除 `codegraph.lock` 并清理陈旧 daemon 产物，**不删除 `writer.pid`**（死 PID 由 CodeGraph 下次 acquire 自愈）。MUST NOT 把「`writer.pid` 不存活」当作 unlock 的触发条件。
5. **`sync` 触发条件**：仅当 `lockState=no-lock`（确认无 daemon 且无写锁）时按需执行**恰一次**；`healthy-writer` / `stale-suspect` / `rebuild-in-progress` 时 MUST NOT 显式 sync。
6. **`cleanup` 触发条件与效果**：`lockState=stale-cleanable` 或任务操作收尾时执行 `iagent codegraph cleanup --json` **恰一次**；仅删除可证明已死 PID 的锁产物，存活与不可解析产物一律保留；不发送终止信号、不停止存活 daemon。

**CodeGraph 任务后状态归还（强制；任务操作完成后执行）**：
- 读取 / 更新 / 同步 / 状态更新等 CodeGraph 任务操作结束后，执行一次 `iagent codegraph cleanup --json` 并记录结果（`removed` / `preserved` / `skipped`）；
- 仅清理可证明已死 PID 的陈旧锁产物（`writer.pid` / `daemon.pid` / `rebuild.pid` / `codegraph.lock`）；存活写者与不可解析产物一律保留，不发送终止信号、不主动停止存活 daemon；
- 清理失败 / 竞态 / 不可判定只记 WARN，MUST NOT 阻断主流程，也 MUST NOT 表述为「状态已归还」；无陈旧产物时为 no-op（`removed: []`）。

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
- **审查规则（review）**：追加到 `.iagent/rules/review.md` 的人工域区间内 —— 按扫描基线（`signals.languages` / `build[].facts`，缺失时以 `context` 关键词回退）与 `review-stacks` 同一技术栈映射确定命中的技术栈，把该栈的通用审查规则行写入人工域（如 Java：`MyBatis` 参数化与 `${}` 注入、MVC 分层、反序列化与依赖漏洞；Node：异步错误处理、原型污染与依赖审计）。无技术栈信号时 MUST NOT 编造栈规则，仅保留通用常量行；人工域逐字保留、常量域不可触碰、目标文件缺失时按 init 同源模板补建、失败记 WARN 非阻断；配置回写沿用逐行段替换，MUST NOT 重新序列化 YAML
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

### 11. 项目维度技能蒸馏（编排）

第 10.5 步**完成之后**执行（固定顺序：五类文档 → `AGENTS.md` → `context` → 规则蒸馏 → config rules 对齐 → 技能蒸馏）。全程**非阻断**：任一步失败记 WARN 并继续，MUST NOT 中断初始化。

本步骤为**编排者**：分域单位是**维度**（8 个，定义单一源 `src/core/skill-coverage.ts` 的 `SKILL_DIMENSION_DEFS`），不是「前端 / 后端」。两个生成侧技能承担其中两个维度，其余 6 个跨切维度由本步骤内联承担；**每个维度恰好一个执行者**，MUST NOT 两个执行者写同一维度文件。

**固定执行顺序（MUST NOT 重排）**：

1. **读取扫描基线**（第 1 步已读，此处复用；须取 `projectType` 与 `signals.languages`）
2. **项目类型判定**：基线含 `projectType` 时直接复用；缺失（旧基线 / 不可解析）时按 `src/core/project-type.ts` 的判定规则用已读信号判定一次并记 WARN。项目类型 MUST 来自确定性判定，AI MUST NOT 自行编造
3. **取覆盖矩阵**：`resolveCoverage(projectType, apps?)` → 逐维度 `{ status, owner, focusPoints }`；类型为 `unknown` 时回退**通用维度集**（全部 `conditional`）并记 WARN，MUST NOT 阻断。`projectType=monorepo-multi-app` 时 MUST 逐个 app 判定后按 `apps` 传入取**并集**（任一 app 适用即适用；冲突取较强判定并记 WARN）；未传 `apps` 会退化为静态矩阵并记 WARN，MUST NOT 当作已按 app 判定
4. **按执行者分派**：
   - `frontend` 维度（`owner=frontend-skill-gen`）→ 委派 `iagent-frontend-skill-gen`
   - `service` 维度（`owner=backend-skill-gen`）→ 委派 `iagent-backend-skill-gen`
   - 其余 6 个维度（`owner=project-init`：`domain` / `architecture` / `data-contracts` / `integration` / `testing` / `build-release`）→ 本步骤**内联**执行
   - `status=not-applicable` 的维度 MUST NOT 被派发，只记报告（含矩阵给出的依据）
5. **逐维度处理**（每个维度独立走完）：证据采集 → 生成候选 → C1-C6 自检 → 已存在处理（逐份确认 + 人工域逐字保留）→ 写入
6. **单点串行注册**：全部维度完成后由本步骤统一写 `.iagent/config.yaml` 的 `skills:` 段 —— `frontend` 维度 → frontend 组、`service` 维度 → backend 组、其余维度 → **project 组**；条目 MUST 写**裸名**（文件名主干，如 `frontend-design`，对应 `.iagent/skills/<name>.md`），MUST NOT 写路径形态（`.iagent/skills/<name>.md` 会被当成裸名拼成重复路径而读不到文件）。
   - **写回语义**：注册 = 逐条追加、移除 = 逐条删除；均走逐行段替换，只改目标条目行，段外注释、空行与未知配置段 MUST 逐字保留；MUST NOT 重新序列化 YAML，MUST NOT 用整段替换丢弃未参与本次操作的既有条目。
   - 注册失败记 WARN，不回滚已生成文件。
7. **声明对账与逐份确认**（注册之后、覆盖清单之前）：
   - 读取 `iagent skills --json` 的 `declarationAudit`：`missing` = 声明了但解析不到文件，`undeclared` = 文件存在但未声明。
   - `missing` 非空时**逐份**呈现（角色 + 名称 + 「文件不存在」），取得选择：「移除声明」/「保留」。
   - 「移除声明」→ 调用 `iagent skills --prune <name>`（只接受缺失声明，其余整批拒绝）；失败记 WARN 继续。
   - 「保留」→ 声明不动，记 WARN 并写明理由。
   - `undeclared` 非空时**仅报告**，MUST NOT 自动写入 `skills:` 段。
   - 本子步骤 MUST NOT 删除或改写任何技能文件；「存量侧别技能 MUST NOT 删除或改写」只约束文件，不约束声明条目。
   - 读取 `declarationAudit` 失败记 WARN 并继续，MUST NOT 中断初始化。
8. **落盘覆盖清单**：写 `.iagent/skill-coverage.json`（结构见 `src/core/skill-coverage.ts` 的 `writeCoverage`）；写失败记 WARN 并继续
9. **汇总报告**（见下）

- **委派输入（Stage Envelope 最小输入）**：只传路径与结构化字段 —— `integration-mode: project-init` 标记、扫描基线路径、五类文档路径、`.iagent/config.yaml` 路径、输出路径、该维度的 `focusPoints`；MUST NOT 内联制品正文或蒸馏协议全文（被委派技能自带同源协议）。被委派的生成侧 MUST NOT 写 `.iagent/config.yaml`（注册归第 6 步单点承担）。
- **并发派发**：宿主具备子代理派发能力时，两个生成侧维度同回合并发派发（MUST NOT 串行等待）；派发失败自动重试一次，仍失败 → 该维度降级内联（见下）。
- **降级路径（非并发）**：宿主无子代理派发能力，或某维度派发重试仍失败 → 主 agent 按下方共享蒸馏协议**串行内联**执行该维度，并在报告标注「降级路径（非并发）」；降级 MUST NOT 被表述为已并发委派完成。
- **共享蒸馏协议（全部维度适用：委派时由生成侧自带同源协议，内联时逐步执行）**：

- **证据判定**：依据扫描基线 `signals` / `candidates`、五类 `docs/project/` 文档与源码实际使用证据判定该维度是否适用；依赖或 jar 的存在只作候选，MUST NOT 据此断言使用；证据不足按零猜测补扫，仍不足则该维度**不生成**并标 `not-applicable` + 探测依据（MUST NOT 造占位空壳）。

- **证据采集深度（强制）**：每个维度的关注点 MUST 按下列深度采集，禁止只罗列文件名：
  - **分层扫描**：入口（路由 / 命令 / 页面 / 定时任务）→ 业务处理 → 数据访问 → 存储，逐层给出 `文件:行` 或 `类.方法`；
  - **字段级契约**：请求 / 参数 / 响应 / 存储字段逐字段列出名称、类型、必填性与默认值，无法确证标 `[待确认]`；
  - **全覆盖**：被采集的类 MUST 覆盖全部方法（含 private），分支 MUST 对应真实 if/else/switch；禁止「等 / 大致 / 相关 / 一些」类概括写法；
  - **反幻觉**：每条结论必须有代码证据；调用外部依赖或无法完全理解的逻辑标 `[待确认：原因]`，MUST NOT 猜测算法、库或表结构。

- **产物形态（维度化）**：默认每个适用维度一份 `.iagent/skills/<dimension>.md`（frontmatter `phases: both`、`scope`、`dimension`、`source: distilled`）。满足任一条件时按阶段拆分：该阶段内容超约 150 行 / 设计与实现约定确有差异 → `<dimension>-design.md`（`phases: design`）+ `<dimension>-implement.md`（`phases: implement`）；单文件 MUST NOT 超过 300 行。多 app 仓库在同侧文档内按 app 分节（`## <app-dir>`），`frameworks` 逐项列出。拆分判据与结论写入报告。MUST NOT 再按「每侧一份 `<side>-design.md`」产出（该形态已退役）。

- **写入前完整性自检 C1-C6**（全部通过才可写入）：
  - C1 frontmatter 必填：`name` / `description` / `phases` / `scope` / `dimension` / `frameworks` / `source`；`name` 必须等于文件名主干；`dimension` 必须是 8 维度 id 之一且与文件名主干前缀一致；`frameworks` 为检测到的框架逐项列出（能进入该维度即已有框架证据，MUST NOT 留空）；
  - C2 必需章节齐全：`## 框架与版本` / `## 目录与分层` / `## 维度关注点` / `## 设计规范` / `## 实现规范` / `## 约定与禁止项` / `## 证据索引` / `## 不适用项`；`## 维度关注点` 须逐条回答该维度 `focusPoints`；无内容须写「不适用 + 探测依据」，不得删章节或留空（拆分文件按 `phases` 计算：design 可把实现规范标不适用，implement 可把设计规范标不适用）；
  - C3 每条规则行必须带证据锚点（`文件:行` / 类.方法 / `docs/project/` 章节），无证据不写入；
  - C4 禁止占位符：`[待补充]` / `TODO` / `TBD` / `<...>`（`[待确认]` 为合法标注，不属占位符）；
  - C5 与 `.iagent/rules/*.md` 冲突时以代码事实为准并记 WARN，冲突项在 `## 证据索引` 标注；
  - C6 单文件超约 300 行时按关注点下沉或再拆分，禁止超长无结构文件；
  - 自检不通过先补齐；无法补齐时 MUST NOT 写入该维度，报告列出缺失章节 / 证据 / 不适用依据。

- **已存在处理**：复用逐份确认（确认重新生成 / 修改 / 跳过）与人工域标记（`<!-- 人工域:开始 -->` 与 `<!-- 人工域:结束 -->` 区间**逐字保留**，破损取保留侧——未闭合由开始标记至文末整体保留，嵌套或乱序取最外层最大连续区间）；全部跳过时正常结束。存量侧别技能（如 `frontend-design.md` / `backend-design.md`）MUST NOT 删除或改写，由覆盖复核归入 `legacy`。该禁令**只约束技能文件**；`.iagent/config.yaml` 的 `skills:` 声明条目按第 11 步声明对账逐份确认处置（缺失声明可经 `iagent skills --prune` 移除），MUST NOT 被解读为「声明永不可移除」。

- **安全边界**：MUST NOT 写入凭据值（口令、密钥、令牌、连接串中的口令段，只写键名与位置），MUST NOT 写入可利用的绕过细节。

- **覆盖清单**：全部维度处理完毕后 MUST 落盘 `.iagent/skill-coverage.json`（`{ version, projectType, confidence, generatedAt, dimensions: [{ id, status, path?, reason? }] }`；写法与结构见 `src/core/skill-coverage.ts` 的 `writeCoverage`）；写失败记 WARN 并继续，MUST NOT 回滚已生成文件。该文件为本机产物（随 `.iagent/` 不入库）。

- **生成后自校验（写入后强制，区别于 C1-C6）**：全部维度写入完成后 MUST 运行 `iagent skills --score`（程序化时为 `iagent skills --json` 读 `validation.score`），对每份维度技能做四项**内容**核验并评分：
  - **计数声明核对**：正文「N 个/张/条 + 文件类名词」按同行反引号内的路径或 glob 定位作用域后实算比对（多作用域取并集；定位不到作用域或名词非文件类 → 记 `skipped`）；
  - **锚点内容核对**：取规则行内的代码标识符（含下划线 / 全大写 / 驼峰 / 数字）与锚点**范围内**的实际内容比对（中文不参与；多跳链路行任一跳命中即可）；
  - **覆盖矩阵一致性**：维度技能集合与覆盖复核的 `expected` 集比对，检出「适用但缺文件」；
  - **负向断言反向核实**：`MUST NOT 假定 X` 类断言，在**排除依赖目录**（`.venv` / `site-packages` / `__pycache__` / `node_modules`）后检索 X。
  - **评分口径**：等权 `通过项 / 参与项 × 100`，`skipped` 不进分母；阈值 **90**（与 `VERIFY_THRESHOLD` 同值，MUST NOT 另立第二个数字）；全部项 `skipped` 时评分为「无法评估」，MUST NOT 报 100 分。
  - **自校验 MUST NOT 修改产物**：它只读产物与源码给出评分与缺陷清单。

- **缺陷驱动的修复循环**（评分低于阈值时）：
  - **只重蒸馏失败维度**：MUST 只对评分 < 90 的维度重新采集证据并重写，MUST NOT 触碰得分已达标的维度（与「单维度失败隔离」同语义；全量重蒸馏会重写已正确的产物并引入新错误）；
  - **缺陷清单即修复输入**：每份失败维度 MUST 按 `defects[]` 逐条修正（`count-mismatch` 改数字或改作用域、`anchor-content` 换锚点或改结论、`coverage-missing` 补该维度文件、`negative-assertion` 核实断言方向），修正后重跑 `iagent skills --score`；
  - **轮次上限 3**：同一维度连续 3 轮仍 < 90 → MUST 停止循环，保留三轮中**得分最高**的一轮产物，并在报告中标注该维度未达标及残留缺陷；
  - **全部达标即直通**：全部维度 ≥ 90 时 MUST 直接进入落盘覆盖清单与汇总报告，MUST NOT 进入循环；
  - 修复 MUST NOT 通过放宽检查项、删除证据锚点或缩小结论范围来「凑分」。

- **自校验报告（汇总报告必备）**：逐维度给出 `评分 / 100`、是否达标、参与项数、缺陷数；未达标维度 MUST 逐条列出缺陷（检查类型 / 正文行号 / 声称值 / 实际值 / 证据位置）。MUST NOT 只报「C1-C6 通过」而不报自校验结论 —— 结构齐全不等于内容正确。多轮修复后收敛的维度 MUST 记录修复轮次与最终评分。

- **维度关注点（逐条采集，全部回答；无证据标「不适用 + 探测依据」）**：

- **domain**（领域模型与业务规则；执行者 `project-init`；术语、核心实体、业务规则与不变量、关键状态机）
  - 核心术语表（逐条给定义与源码锚点；无则写「无新术语」）
  - 核心实体与聚合边界（字段级：名称 / 类型 / 必填 / 约束）
  - 业务规则与不变量（触发条件 / 校验位置 / 违反后果）
  - 关键状态机（状态集合 / 允许迁移 / 禁止迁移）
  - 不可逆决策（满足三条件时提议 ADR）
- **architecture**（架构与模块边界；执行者 `project-init`；分层、模块职责、依赖方向、接口深度与接缝）
  - 分层结构（层名 / 目录 / 职责，逐层给目录锚点）
  - 模块边界与依赖方向（禁止的反向依赖逐条列出）
  - 删除测试结论：只写「删除后复杂度回升」的模块，禁止目录树罗列
  - 接口深度与接缝（对外接口 / 可替换点 / 单适配器不算真实接缝）
  - 高频变更模块（近期提交热点，优先写入）
- **data-contracts**（数据与接口契约；执行者 `project-init`；存储结构、API/RPC/CLI 的请求响应契约、迁移约定）
  - 存储结构（表/集合/文件的字段、类型、可空性、索引与约束）
  - 数据访问方式（SQL / ORM / 文件读写，逐条给调用点）
  - 对外契约清单（API / RPC / CLI 子命令与参数）
  - 字段级请求/响应契约（字段 / 类型 / 必填 / 默认值 / 校验）
  - 契约变更与迁移约定（版本策略 / 兼容规则 / 弃用流程）
- **frontend**（前端实现；执行者 `frontend-skill-gen`；页面骨架、组件、交互、设计令牌、文案与 i18n、表格分页弹窗）
  - 页面骨架与布局分区（页面 / 路由 / 导航方式，逐条给文件锚点）
  - 常用组件与控件库用法（选择框 / 下拉 / 复选框 / tree / 单选框，不适用须给依据）
  - 表格与列表（列定义 / 数据绑定 / 空态与错误态）
  - 分页（页大小常量 / 参数形态 / 翻页重置语义）
  - 弹窗（遮罩 / 关闭方式 / 主页面与弹窗间数据交换）
  - 设计令牌与主题（颜色 / 间距 / 圆角，禁止硬编码）
  - 文案与 i18n（文案真源 / 新增文案流程）
  - 前后端交互（请求封装 / 数据获取与提交 / 错误处理）
- **service**（服务端实现；执行者 `backend-skill-gen`；请求处理、事务、校验、鉴权落点、错误处理）
  - 请求入口分层（控制器 / 命令 / 路由 → 业务 → 数据访问，逐层给锚点）
  - 参数接收与校验落点（校验位置 / 方式 / 失败响应形态）
  - 业务处理与事务边界（事务开启位置 / 回滚条件）
  - 鉴权与权限判定落点（认证方式 / 判定位置 / 越权防护）
  - 错误处理与错误码约定（异常类型 / 统一响应 / 日志落点）
  - 外部依赖调用方式（超时 / 重试 / 降级）
- **integration**（外部集成；执行者 `project-init`；三方库、HTTP/RPC/MQ/缓存/定时任务、重试与超时）
  - 三方库清单（名称 / 版本 / 用途，只写源码确有 import 的）
  - HTTP / RPC 出站调用（地址来源 / 超时 / 重试 / 失败处理）
  - 消息队列 / 事件（生产与消费位置 / 幂等策略）
  - 缓存（键设计 / 失效策略 / 一致性处理）
  - 定时任务与批处理（触发方式 / 幂等 / 失败恢复）
- **testing**（测试策略；执行者 `project-init`；框架、层级、fixture、mock、断言与命名约定）
  - 测试框架与运行命令（框架 / 版本 / 收集路径）
  - 测试层级划分（单元 / 集成 / 端到端，各自目录与命名）
  - fixture 与测试数据（构造方式 / 隔离策略）
  - mock 与打桩方式（框架 / 边界 / 禁止破坏真实性的做法）
  - 断言风格与命名约定（断言库 / 用例命名）
  - 不测清单（不可测或明确不测的区域与理由）
- **build-release**（构建与发布；执行者 `project-init`；构建命令、环境变量类别、打包、版本与发布流程）
  - 构建命令与产物形态（命令 / 输出目录 / 清理规则）
  - 环境变量与配置类别（只看键名，MUST NOT 记录取值）
  - 打包与分发（打包工具 / 产物格式 / 需要排除的内容）
  - 版本策略（版本号来源 / 递增规则 / 变更日志）
  - 发布流程与门禁（CI 步骤 / 必需检查 / 回滚方式）

- **单维度失败隔离**：某维度失败或证据不足 → 该维度标 `not-applicable` / `failed` 并写明原因，其余维度继续完成；注册只登记成功维度。
- **证据判定泛化**：原「单侧缺失」语义泛化为「单维度缺失」—— 单维度证据不足 MUST NOT 影响其他维度生成。
- **汇总报告**：项目类型与置信度、逐维度状态（`generated` / `not-applicable` / `skipped` / `failed` / `legacy`）与产出文件、C1-C6 结论、设计模板清单（`frontend` 维度）、不适用项依据、覆盖复核摘要（`expected` / `missing` / `notApplicable` / `legacy` 计数）、降级与失败原因、冲突项。
- **覆盖复核**：报告须给出 `iagent skills --json` 复核要点 —— `missing` 非空时列出缺失维度与期望路径；`legacy` 列出存量侧别技能（如 `frontend-design.md` / `backend-design.md`），MUST NOT 删除或改写它们。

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
