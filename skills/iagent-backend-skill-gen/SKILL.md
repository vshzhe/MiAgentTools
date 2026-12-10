---
name: iagent-backend-skill-gen
description: "生成服务端维度技能（service）。当用户要在目标项目单独生成服务端设计与实现技能，或由 project-init 委派执行 service 维度蒸馏时使用；触发词\"后端技能蒸馏 / backend skill gen / 生成后端技能\"；NOT for 前端维度（改用 iagent-frontend-skill-gen）、其余跨切维度与整库初始化（改用 iagent-project-init）。"
allowed-tools: Read, Write, Glob, Grep, mcp__codegraph, mcp__codegraph__codegraph_status, mcp__codegraph__codegraph_files, mcp__codegraph__codegraph_search, mcp__codegraph__codegraph_context, mcp__codegraph__codegraph_node, mcp__codegraph__codegraph_callers, mcp__codegraph__codegraph_callees, mcp__codegraph__codegraph_impact, mcp__codegraph__codegraph_explore
license: MIT
compatibility: 无特殊依赖，通用环境可用。CodeGraph 索引为可选增强，缺失时自动降级为 Glob / Grep / Read。
metadata:
  author: mi-agent-tools
  type: init
  generatedBy: "snapshot"
  generatedFingerprint: "sha256:ad1da4ec66fcb648b10238f05b95fb7d61b31b6a31422dbdc914918e394ed139"
---

生成服务端维度技能（dimension: service）—— 读取证据 → 维度关注点逐条采集 → 生成维度技能 → C1-C6 自检 → 双态注册。

**维度归属**：本技能只负责 `service` 维度（服务端实现；请求处理、事务、校验、鉴权落点、错误处理）。其余 7 个维度不属于本技能：`frontend` 由 `iagent-frontend-skill-gen` 承担，`domain` / `architecture` / `data-contracts` / `integration` / `testing` / `build-release` 由 `iagent-project-init` 第 11 步内联承担。**每个维度恰好一个执行者**，MUST NOT 越界写其他维度文件。

**调用形态双态**：本技能可被**独立调用**（用户直接发起），也可被 `iagent-project-init` **委派**。两种形态共用同一蒸馏协议；差异仅在注册归属（见第 6 步）。

**输入**：`/iagent:backend-skill-gen`（独立调用，目标项目为当前项目根）；被委派时委派输入含 `integration-mode: project-init` 标记与 Stage Envelope 式最小输入（扫描基线路径 / 五类文档路径 / config 路径 / 输出路径 / 覆盖矩阵结论），MUST NOT 依赖内联制品正文。

> 全程**非阻断**：任一步失败记 WARN 并继续，MUST NOT 使流程以失败收场。

## 执行步骤

### 1. 读取证据

- 优先读 `.iagent/scan-baseline.json` 的 `signals` / `candidates` / `signals.languages` / `projectType`（`skipped` / `failures` 计数 MUST 呈现，跳过所致 ≠ 项目无该内容）；缺失或无法解析时记 WARN 降级为机械探测（Glob / Grep / Read），MUST NOT 终止
- 复用五类 `docs/project/` 文档、`AGENTS.md` 与 `.iagent/config.yaml` 的 `context` 段；CodeGraph 索引可用时用 `codegraph_explore` 获取分层与调用链结构，不可用时改用 Glob / Grep / Read，MUST NOT 阻断

### 2. 证据判定

- **证据判定**：依据扫描基线 `signals` / `candidates`、五类 `docs/project/` 文档与源码实际使用证据判定该维度是否适用；依赖或 jar 的存在只作候选，MUST NOT 据此断言使用；证据不足按零猜测补扫，仍不足则该维度**不生成**并标 `not-applicable` + 探测依据（MUST NOT 造占位空壳）。

- **证据采集深度（强制）**：每个维度的关注点 MUST 按下列深度采集，禁止只罗列文件名：
  - **分层扫描**：入口（路由 / 命令 / 页面 / 定时任务）→ 业务处理 → 数据访问 → 存储，逐层给出 `文件:行` 或 `类.方法`；
  - **字段级契约**：请求 / 参数 / 响应 / 存储字段逐字段列出名称、类型、必填性与默认值，无法确证标 `[待确认]`；
  - **全覆盖**：被采集的类 MUST 覆盖全部方法（含 private），分支 MUST 对应真实 if/else/switch；禁止「等 / 大致 / 相关 / 一些」类概括写法；
  - **反幻觉**：每条结论必须有代码证据；调用外部依赖或无法完全理解的逻辑标 `[待确认：原因]`，MUST NOT 猜测算法、库或表结构。

### 3. `service` 维度关注点（逐条采集，全部回答）

清单是**采集维度**而非内容模板：生成内容 MUST 受 C1-C6 证据约束，无证据关注点标「不适用 + 探测依据」，MUST NOT 编造：

- 请求入口分层（控制器 / 命令 / 路由 → 业务 → 数据访问，逐层给锚点）
- 参数接收与校验落点（校验位置 / 方式 / 失败响应形态）
- 业务处理与事务边界（事务开启位置 / 回滚条件）
- 鉴权与权限判定落点（认证方式 / 判定位置 / 越权防护）
- 错误处理与错误码约定（异常类型 / 统一响应 / 日志落点）
- 外部依赖调用方式（超时 / 重试 / 降级）

### 4. 生成维度技能

- **产物形态（维度化）**：默认每个适用维度一份 `.iagent/skills/<dimension>.md`（frontmatter `phases: both`、`scope`、`dimension`、`source: distilled`）。满足任一条件时按阶段拆分：该阶段内容超约 150 行 / 设计与实现约定确有差异 → `<dimension>-design.md`（`phases: design`）+ `<dimension>-implement.md`（`phases: implement`）；单文件 MUST NOT 超过 300 行。多 app 仓库在同侧文档内按 app 分节（`## <app-dir>`），`frameworks` 逐项列出。拆分判据与结论写入报告。MUST NOT 再按「每侧一份 `<side>-design.md`」产出（该形态已退役）。

产物落点：`.iagent/skills/service.md`（或 `service-design.md` + `service-implement.md`），frontmatter `dimension: service`、`scope: backend`。

本维度**无设计模板产出**（设计模板仅 `frontend` 维度承担）。

### 5. 写入前完整性自检 C1-C6

- **写入前完整性自检 C1-C6**（全部通过才可写入）：
  - C1 frontmatter 必填：`name` / `description` / `phases` / `scope` / `dimension` / `frameworks` / `source`；`name` 必须等于文件名主干；`dimension` 必须是 8 维度 id 之一且与文件名主干前缀一致；`frameworks` 为检测到的框架逐项列出（能进入该维度即已有框架证据，MUST NOT 留空）；
  - C2 必需章节齐全：`## 框架与版本` / `## 目录与分层` / `## 维度关注点` / `## 设计规范` / `## 实现规范` / `## 约定与禁止项` / `## 证据索引` / `## 不适用项`；`## 维度关注点` 须逐条回答该维度 `focusPoints`；无内容须写「不适用 + 探测依据」，不得删章节或留空（拆分文件按 `phases` 计算：design 可把实现规范标不适用，implement 可把设计规范标不适用）；
  - C3 每条规则行必须带证据锚点（`文件:行` / 类.方法 / `docs/project/` 章节），无证据不写入；
  - C4 禁止占位符：`[待补充]` / `TODO` / `TBD` / `<...>`（`[待确认]` 为合法标注，不属占位符）；
  - C5 与 `.iagent/rules/*.md` 冲突时以代码事实为准并记 WARN，冲突项在 `## 证据索引` 标注；
  - C6 单文件超约 300 行时按关注点下沉或再拆分，禁止超长无结构文件；
  - 自检不通过先补齐；无法补齐时 MUST NOT 写入该维度，报告列出缺失章节 / 证据 / 不适用依据。

### 6. 注册双态

- **独立调用**：写入成功后把条目幂等追加到 `.iagent/config.yaml` 的 `skills:` backend 角色组（逐行段替换、保留注释与未知段，MUST NOT 重新序列化整个 YAML）；注册失败记 WARN，不回滚已生成文件
- **被 project-init 委派**（委派输入含 `integration-mode: project-init`）：MUST NOT 写 `.iagent/config.yaml` —— 注册由父级在全部维度完成后单点串行承担，只产出技能文件并返回回执

### 7. 委派回执

- **委派回执**：完成或终止时输出四列最小回执：`<任务 id> | <状态> | <产出文件> | <公开签名>`；不粘贴文件正文，MUST NOT 把本地降级执行表述为已并发委派完成。

### 8. 已存在处理

- **已存在处理**：复用逐份确认（确认重新生成 / 修改 / 跳过）与人工域标记（`<!-- 人工域:开始 -->` 与 `<!-- 人工域:结束 -->` 区间**逐字保留**，破损取保留侧——未闭合由开始标记至文末整体保留，嵌套或乱序取最外层最大连续区间）；全部跳过时正常结束。存量侧别技能（如 `frontend-design.md` / `backend-design.md`）MUST NOT 删除或改写，由覆盖复核归入 `legacy`。

### 9. 安全边界

- **安全边界**：MUST NOT 写入凭据值（口令、密钥、令牌、连接串中的口令段，只写键名与位置），MUST NOT 写入可利用的绕过细节。

### 10. 单维度报告

- **报告**：逐维度给出状态（`generated` / `not-applicable` / `skipped` / `failed` / `legacy`）、生成文件、C1-C6 结论、不适用项依据、冲突项；未生成维度写明原因（证据不足）；并给出覆盖复核摘要（`expected` / `missing` / `notApplicable` / `legacy` 计数）。

## 约束

- 只生成 `service` 维度：MUST NOT 越界生成其他 7 个维度或注册到 frontend / project 组
- 不引入用户未要求的功能与依赖（最小可用原则）
- 关注点 ≠ 内容模板：关注点约束采集范围，证据约束写入内容，二者正交
