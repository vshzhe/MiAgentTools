---
name: iagent-frontend-skill-gen
description: "生成前端维度技能（frontend）。当用户要在目标项目单独生成前端设计与实现技能，或作为 frontend 维度快捷入口（project-init 现委派统一入口 `iagent-project-skill-gen`）时使用；触发词\"前端技能蒸馏 / frontend skill gen / 生成前端技能\"；NOT for 服务端维度（改用 iagent-backend-skill-gen）、其余跨切维度与整库初始化（改用 iagent-project-init）。"
allowed-tools: Read, Write, Glob, Grep, mcp__codegraph, mcp__codegraph__codegraph_status, mcp__codegraph__codegraph_files, mcp__codegraph__codegraph_search, mcp__codegraph__codegraph_context, mcp__codegraph__codegraph_node, mcp__codegraph__codegraph_callers, mcp__codegraph__codegraph_callees, mcp__codegraph__codegraph_impact, mcp__codegraph__codegraph_explore
license: MIT
compatibility: 无特殊依赖，通用环境可用。CodeGraph 索引为可选增强，缺失时自动降级为 Glob / Grep / Read。
metadata:
  author: mi-agent-tools
  type: init
  generatedBy: "snapshot"
  generatedFingerprint: "sha256:3d76df052711642414aed130f140cb92f48596f80f92dae10eb92d69406e3a5a"
---

生成前端维度技能（dimension: frontend）—— 读取证据 → 维度关注点逐条采集 → 生成维度技能与设计模板 → C1-C6 自检 → 双态注册。

**维度归属**：本技能只负责 `frontend` 维度（前端实现；页面骨架、组件、交互、设计令牌、文案与 i18n、表格分页弹窗）。其余 7 个维度不属于本技能：`service` 与 `domain` / `architecture` / `data-contracts` / `integration` / `testing` / `build-release` 由统一入口 `iagent-project-skill-gen` 承担，本技能仅为 frontend 维度快捷入口。**每个维度恰好一个执行者**，MUST NOT 越界写其他维度文件。

**调用形态双态**：本技能可被**独立调用**（用户直接发起），也可被 `iagent-project-init` **委派**。两种形态共用同一蒸馏协议；差异仅在注册归属（见第 7 步）。

**输入**：`/iagent:frontend-skill-gen`（独立调用，目标项目为当前项目根）；被委派时委派输入含 `integration-mode: project-init` 标记与 Stage Envelope 式最小输入（扫描基线路径 / 五类文档路径 / config 路径 / 输出路径 / 生成计划中的该维度条目），MUST NOT 依赖内联制品正文。优先消费 `iagent skills --plan --json` 的维度条目，自行重算仅作降级。

> 全程**非阻断**：任一步失败记 WARN 并继续，MUST NOT 使流程以失败收场。

## 执行步骤

### 1. 读取证据

- 优先读 `.iagent/scan-baseline.json` 的 `signals` / `candidates` / `signals.languages` / `projectType`（`skipped` / `failures` 计数 MUST 呈现，跳过所致 ≠ 项目无该内容）；缺失或无法解析时记 WARN 降级为机械探测（Glob / Grep / Read），MUST NOT 终止
- 复用五类 `docs/project/` 文档、`AGENTS.md` 与 `.iagent/config.yaml` 的 `context` 段；CodeGraph 索引可用时用 `codegraph_explore` 获取组件与调用链结构，不可用时改用 Glob / Grep / Read，MUST NOT 阻断

**CodeGraph 任务后状态归还（本技能不执行清理命令：只读降级）**：
- 本技能无 `Bash(iagent:*)` 权限：任务收尾不调用清理命令，按只读判定继续；MUST NOT 为清理扩大白名单。
- 若任务中观察到锁状态异常，记录 WARN 并降级 Glob / Grep；MUST NOT 将未执行清理表述为「状态已归还」。

### 2. 证据判定

- **证据判定**：依据扫描基线 `signals` / `candidates`、五类 `docs/project/` 文档与源码实际使用证据判定该维度是否适用；依赖或 jar 的存在只作候选，MUST NOT 据此断言使用；证据不足按零猜测补扫，仍不足则该维度**不生成**并标 `not-applicable` + 探测依据（MUST NOT 造占位空壳）。

- **证据采集深度（强制）**：每个维度的关注点 MUST 按下列深度采集，禁止只罗列文件名：
  - **分层扫描**：入口（路由 / 命令 / 页面 / 定时任务）→ 业务处理 → 数据访问 → 存储，逐层给出 `文件:行` 或 `类.方法`；
  - **字段级契约**：请求 / 参数 / 响应 / 存储字段逐字段列出名称、类型、必填性与默认值，无法确证标 `[待确认]`；
  - **全覆盖**：被采集的类 MUST 覆盖全部方法（含 private），分支 MUST 对应真实 if/else/switch；禁止「等 / 大致 / 相关 / 一些」类概括写法；
  - **反幻觉**：每条结论必须有代码证据；调用外部依赖或无法完全理解的逻辑标 `[待确认：原因]`，MUST NOT 猜测算法、库或表结构。

### 3. `frontend` 维度关注点（逐条采集，全部回答）

清单是**采集维度**而非内容模板：生成内容 MUST 受 C1-C6 证据约束，无证据关注点标「不适用 + 探测依据」，MUST NOT 编造：

- 页面骨架与布局分区（页面 / 路由 / 导航方式，逐条给文件锚点）
- 常用组件与控件库用法（选择框 / 下拉 / 复选框 / tree / 单选框，不适用须给依据）
- 表格与列表（列定义 / 数据绑定 / 空态与错误态）
- 分页（页大小常量 / 参数形态 / 翻页重置语义）
- 弹窗（遮罩 / 关闭方式 / 主页面与弹窗间数据交换）
- 设计令牌与主题（颜色 / 间距 / 圆角，禁止硬编码）
- 文案与 i18n（文案真源 / 新增文案流程）
- 前后端交互（请求封装 / 数据获取与提交 / 错误处理）

### 4. 生成维度技能

- **产物形态（维度化）**：默认每个适用维度一份 `.iagent/skills/<dimension>.md`（frontmatter `phases: both`、`scope`、`dimension`、`source: distilled`）。满足任一条件时按阶段拆分：该阶段内容超约 150 行 / 设计与实现约定确有差异 → `<dimension>-design.md`（`phases: design`）+ `<dimension>-implement.md`（`phases: implement`）；单文件 MUST NOT 超过 300 行。多 app 仓库在同侧文档内按 app 分节（`## <app-dir>`），`frameworks` 逐项列出。拆分判据与结论写入报告。MUST NOT 再按「每侧一份 `<side>-design.md`」产出（该形态已退役）。

产物落点：`.iagent/skills/frontend.md`（或 `frontend-design.md` + `frontend-implement.md`），frontmatter `dimension: frontend`、`scope: frontend`。

### 前端设计模板生成

- 依据页面与弹窗相关 **UI 证据**（页面骨架、常用组件用法、弹窗组件用法、主页面与弹窗间数据传递方式）蒸馏设计模板，供后续页面生成 / 弹窗生成 / 主页面与弹窗页面数据交换等技能读取复用
- 落点 `.iagent/templates/frontend/`，三类产物：
  | 模板 | 内容 |
  |---|---|
  | 页面骨架 | 页面布局结构骨架（分区 / 导航 / 列表-表单区约定），逐条带证据锚点 |
  | 弹窗骨架 | 弹窗结构骨架（标题 / 内容区 / 操作区 / 关闭方式），逐条带证据锚点 |
  | 数据交换约定 | 主页面 ↔ 弹窗页面数据传递约定（传参方式 / 回写方式 / 刷新语义），逐条带证据锚点 |
- 模板内容同样受 C1-C6 证据约束（无证据不编造，标注置信度）；**无 UI 证据时 MUST NOT 生成设计模板目录**，报告写明「无 UI 证据，设计模板未生成」+ 探测依据

### 6. 写入前完整性自检 C1-C6

- **写入前完整性自检 C1-C6**（全部通过才可写入）：
  - C1 frontmatter 必填：`name` / `description` / `phases` / `scope` / `dimension` / `frameworks` / `source`；`name` 必须等于文件名主干；`dimension` 必须是 8 维度 id 之一且与文件名主干前缀一致；`frameworks` 为检测到的框架逐项列出（能进入该维度即已有框架证据，MUST NOT 留空）；
  - C2 必需章节齐全：`## 框架与版本` / `## 目录与分层` / `## 维度关注点` / `## 设计规范` / `## 实现规范` / `## 约定与禁止项` / `## 证据索引` / `## 不适用项`；`## 维度关注点` 须逐条回答该维度 `focusPoints`；无内容须写「不适用 + 探测依据」，不得删章节或留空（拆分文件按 `phases` 计算：design 可把实现规范标不适用，implement 可把设计规范标不适用）；
  - C3 每条规则行必须带证据锚点（`文件:行` / 类.方法 / `docs/project/` 章节），无证据不写入；
  - C4 禁止占位符：`[待补充]` / `TODO` / `TBD` / `<...>`（`[待确认]` 为合法标注，不属占位符）；
  - C5 与 `.iagent/rules/*.md` 冲突时以代码事实为准并记 WARN，冲突项在 `## 证据索引` 标注；
  - C6 单文件超约 300 行时按关注点下沉或再拆分，禁止超长无结构文件；
  - 自检不通过先补齐；无法补齐时 MUST NOT 写入该维度，报告列出缺失章节 / 证据 / 不适用依据。

### 7. 注册双态

- **独立调用**：写入成功后把条目幂等追加到 `.iagent/config.yaml` 的 `skills:` frontend 角色组（逐行段替换、保留注释与未知段，MUST NOT 重新序列化整个 YAML）；注册失败记 WARN，不回滚已生成文件
- **被 project-init 委派**（委派输入含 `integration-mode: project-init`）：MUST NOT 写 `.iagent/config.yaml` —— 注册由父级在全部维度完成后单点串行承担，只产出技能文件与设计模板并返回回执

### 8. 委派回执

- **委派回执**：完成或终止时输出四列最小回执：`<任务 id> | <状态> | <产出文件> | <公开签名>`；不粘贴文件正文，MUST NOT 把本地降级执行表述为已并发委派完成。

### 9. 已存在处理

- **已存在处理**：复用逐份确认（确认重新生成 / 修改 / 跳过）与人工域标记（`<!-- 人工域:开始 -->` 与 `<!-- 人工域:结束 -->` 区间**逐字保留**，破损取保留侧——未闭合由开始标记至文末整体保留，嵌套或乱序取最外层最大连续区间）；全部跳过时正常结束。存量侧别技能（如 `frontend-design.md` / `backend-design.md`）MUST NOT 删除或改写，由覆盖复核归入 `legacy`。该禁令**只约束技能文件**；`.iagent/config.yaml` 的 `skills:` 声明条目按第 11 步声明对账逐份确认处置（缺失声明可经 `iagent skills --prune` 移除），MUST NOT 被解读为「声明永不可移除」。

### 10. 安全边界

- **安全边界**：MUST NOT 写入凭据值（口令、密钥、令牌、连接串中的口令段，只写键名与位置），MUST NOT 写入可利用的绕过细节。

### 11. 单维度报告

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

- **报告**：逐维度给出状态（`generated` / `not-applicable` / `skipped` / `failed` / `legacy`）、生成文件、C1-C6 结论、不适用项依据、冲突项；未生成维度写明原因（证据不足）；并给出覆盖复核摘要（`expected` / `missing` / `notApplicable` / `legacy` 计数）。

## 约束

- 只生成 `frontend` 维度：MUST NOT 越界生成其他 7 个维度或注册到 backend / project 组
- 不引入用户未要求的功能与依赖（最小可用原则）
- 关注点 ≠ 内容模板：关注点约束采集范围，证据约束写入内容，二者正交
