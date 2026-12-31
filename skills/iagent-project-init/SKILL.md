---
name: iagent-project-init
description: "初始化项目。当用户要创建新项目、搭建目录结构、生成配置文件、初始化知识文档或准备开发环境时使用；触发词\"初始化项目 / project init / 搭建项目 / 生成配置\"；NOT for 扫描源项目功能模块（改用 iagent-feature-doc）。"
allowed-tools: Bash(ls:*), Bash(pwd:*), Read, Write, Glob, Grep, Bash(git:*), Bash(ego-browser:*), Bash(codegraph:*), mcp__codegraph, mcp__codegraph__codegraph_status, mcp__codegraph__codegraph_files, mcp__codegraph__codegraph_search, mcp__codegraph__codegraph_context, mcp__codegraph__codegraph_node, mcp__codegraph__codegraph_callers, mcp__codegraph__codegraph_callees, mcp__codegraph__codegraph_impact, mcp__codegraph__codegraph_explore, Skill(iagent-feature-doc), Skill(iagent-project-skill-gen)
license: MIT
compatibility: 无特殊依赖，通用环境可用。CodeGraph 索引与文档能力技能均为可选增强，缺失时自动降级。
metadata:
  author: mi-agent-tools
  type: init
  generatedBy: "snapshot"
  generatedFingerprint: "sha256:a86200037fc244bc97f9c2cddd10e77939d6a8009a61af5fd65536e4da9fb6b9"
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

### 11. 项目维度技能蒸馏（统一入口委派）

第 10.5 步**完成之后**执行（固定顺序：五类文档 → `AGENTS.md` → `context` → 规则蒸馏 → config rules 对齐 → 技能蒸馏）。全程**非阻断**：任一步失败记 WARN 并继续，MUST NOT 中断初始化。

本步骤只做编排，**不得内联生成维度技能**：所有维度由唯一入口 `iagent-project-skill-gen` 生成。

1. 运行 `iagent skills --plan --json`，把计划作为唯一维度输入（`action` / `applicability` / `focusPoints` / `targetPath`）；MUST NOT 自行推导覆盖矩阵。`not-applicable` 跳过并记依据，`generated` 不重复生成，`needs-evidence` 由生成入口按证据判定，`generate` 处理。
2. 委派 `iagent-project-skill-gen`（`mode=delegated`、`integration-mode: project-init`，以 Stage Envelope 最小输入传计划路径与基线路径，MUST NOT 内联制品正文）。一次调用处理计划中全部待生成维度，每个维度恰好一个写入者；MUST NOT 再按维度拆给多个生成技能。入口不可用时记 WARN 并跳过技能蒸馏，其余初始化继续。
3. **单点串行注册**：全部维度完成后，用 `iagent skills --register <names> --json` 统一登记生成入口返回的技能文件（frontend → frontend 组、service → backend 组、其余 → project 组；裸名）。CLI 负责逐条追加、逐行段替换并保留注释、空行与其他段，MUST NOT 重新序列化 YAML；注册失败记 WARN，不回滚已生成文件。
4. **声明对账**：读取 `iagent skills --json` 的 `declarationAudit`，区分 `missing` / `undeclared`；`missing` 逐份确认「移除声明」/「保留」（移除走 `iagent skills --prune <name>`，保留记 WARN 并写明理由），`undeclared` 仅报告、MUST NOT 自动写入。读取 `declarationAudit` 失败记 WARN 并继续。本步骤只约束技能文件，不约束「存量侧别技能 MUST NOT 删除或改写」的声明条目。
5. **覆盖清单**：运行 `iagent skills --sync-coverage --json`，由扫描基线与磁盘产物对账落盘 `.iagent/skill-coverage.json`；失败记 WARN 继续，不手工编造证据状态。
6. **登记后自校验**：运行 `iagent skills --score --json`，覆盖刚登记的新维度；低于阈值时逐条列出缺陷与位置并报告，不在本步骤静默通过。
7. **汇总报告**：项目类型、逐维度状态与产出文件、C1-C6 与自校验结论、设计模板清单（frontend）、不适用依据、覆盖复核摘要（expected / missing / notApplicable / legacy）、降级与失败原因。存量侧别技能只报告，MUST NOT 删除或改写。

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
