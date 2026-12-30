---
name: iagent-project-skill-gen
description: "生成项目维度技能（全部 8 个维度）。当 project-init 需要蒸馏项目技能，或用户要按维度批量/单独生成项目技能时使用；触发词\"项目技能蒸馏 / project skill gen / 维度技能生成\"；NOT for 整库初始化与配置生成（改用 iagent-project-init）。"
allowed-tools: Read, Write, Glob, Grep, mcp__codegraph, mcp__codegraph__codegraph_status, mcp__codegraph__codegraph_files, mcp__codegraph__codegraph_search, mcp__codegraph__codegraph_context, mcp__codegraph__codegraph_node, mcp__codegraph__codegraph_callers, mcp__codegraph__codegraph_callees, mcp__codegraph__codegraph_impact, mcp__codegraph__codegraph_explore
license: MIT
compatibility: 无特殊依赖，通用环境可用。CodeGraph 索引为可选增强，缺失时自动降级为 Glob / Grep / Read。
metadata:
  author: mi-agent-tools
  type: init
  generatedBy: "snapshot"
  generatedFingerprint: "sha256:08de8fda06bff20d198e72c4bd6ba57899db0ad2ba84051d2eb5c558f27f48fc"
---

生成项目维度技能（任意维度）—— 读取生成计划 → 逐维度采集证据 → 生成技能（frontend 含设计模板）→ C1-C6 自检 → 自校验 → 注册或回执。

**唯一入口**：本技能承担全部 8 个维度（domain / architecture / data-contracts / frontend / service / integration / testing / build-release）。维度差异只来自 `iagent skills --plan --json` 的计划条目与维度关注点，不得按维度另写一套流程。

**输入**：
- `dimension=<id>`：只处理该维度；计划中 action 不是 `generate` / `needs-evidence` 时只报告不生成。
- 无 `dimension`：读取计划后按计划顺序处理所有 `generate` / `needs-evidence` 且证据判定适用的维度。
- 被 `iagent-project-init` 委派时携带 `integration-mode: project-init` 与计划路径；不写 `.iagent/config.yaml`（父级单点注册）。

> 全程**非阻断**：单维度失败记 WARN 并继续其余维度，MUST NOT 使整个流程失败。

## 执行步骤

### 1. 读取生成计划

运行 `iagent skills --plan --json`（被委派且父级已给计划路径时直接读取该文件）。计划提供 `projectType`、逐维度的 `action` / `applicability` / `focusPoints` / `targetPath` / `owner`。MUST NOT 自行推导覆盖矩阵；计划缺失或不可解析时记 WARN 并停止（不猜测维度）。

### 2. 读取证据

- 优先读 `.iagent/scan-baseline.json` 的 `signals` / `candidates` / `signals.languages` / `projectType`（`skipped` / `failures` 计数 MUST 呈现；跳过所致 ≠ 项目无该内容）；缺失或不可解析时记 WARN 降级为机械探测（Glob / Grep / Read）
- 复用五类 `docs/project/` 文档、`AGENTS.md` 与 `.iagent/config.yaml` 的 `context` 段；CodeGraph 可用时取组件与调用链结构，不可用时降级 Glob / Grep / Read

**CodeGraph 任务后状态归还（本技能不执行清理命令：只读降级）**：
- 本技能无 `Bash(iagent:*)` 权限：任务收尾不调用清理命令，按只读判定继续；MUST NOT 为清理扩大白名单。
- 若任务中观察到锁状态异常，记录 WARN 并降级 Glob / Grep；MUST NOT 将未执行清理表述为「状态已归还」。

### 3. 证据判定与关注点

- **证据判定**：依据扫描基线 `signals` / `candidates`、五类 `docs/project/` 文档与源码实际使用证据判定该维度是否适用；依赖或 jar 的存在只作候选，MUST NOT 据此断言使用；证据不足按零猜测补扫，仍不足则该维度**不生成**并标 `not-applicable` + 探测依据（MUST NOT 造占位空壳）。

- **证据采集深度（强制）**：每个维度的关注点 MUST 按下列深度采集，禁止只罗列文件名：
  - **分层扫描**：入口（路由 / 命令 / 页面 / 定时任务）→ 业务处理 → 数据访问 → 存储，逐层给出 `文件:行` 或 `类.方法`；
  - **字段级契约**：请求 / 参数 / 响应 / 存储字段逐字段列出名称、类型、必填性与默认值，无法确证标 `[待确认]`；
  - **全覆盖**：被采集的类 MUST 覆盖全部方法（含 private），分支 MUST 对应真实 if/else/switch；禁止「等 / 大致 / 相关 / 一些」类概括写法；
  - **反幻觉**：每条结论必须有代码证据；调用外部依赖或无法完全理解的逻辑标 `[待确认：原因]`，MUST NOT 猜测算法、库或表结构。

对每个待处理维度，把计划中的 `focusPoints` 逐条回答：无证据关注点标「不适用 + 探测依据」，MUST NOT 编造。关注点是采集范围，不是内容模板。

### 4. 生成维度技能

- **产物形态（维度化）**：默认每个适用维度一份 `.iagent/skills/<dimension>.md`（frontmatter `phases: both`、`scope`、`dimension`、`source: distilled`）。满足任一条件时按阶段拆分：该阶段内容超约 150 行 / 设计与实现约定确有差异 → `<dimension>-design.md`（`phases: design`）+ `<dimension>-implement.md`（`phases: implement`）；单文件 MUST NOT 超过 300 行。多 app 仓库在同侧文档内按 app 分节（`## <app-dir>`），`frameworks` 逐项列出。拆分判据与结论写入报告。MUST NOT 再按「每侧一份 `<side>-design.md`」产出（该形态已退役）。

先写候选文件 `.openspec-tmp/skill-gen/<dimension>.md`（不直接改最终产物）；候选 frontmatter 必须带 `dimension: <id>`、`scope`，需要拆分时同目录写 `<id>-design.md` + `<id>-implement.md`。最终落点使用计划给出的 `targetPath`（默认 `.iagent/skills/<dimension>.md`），只有在候选校验通过后才发布到该路径。

**frontend 额外产物**（仅 `dimension=frontend` 且存在 UI 证据时）：
- 从页面骨架 / 组件 / 弹窗 / 数据传递证据蒸馏 `.iagent/templates/frontend/` 三类模板：页面骨架、弹窗骨架、数据交换约定，逐条带证据锚点
- 无 UI 证据时 MUST NOT 生成设计模板目录，报告写明「无 UI 证据，设计模板未生成」+ 探测依据
- 其余维度不生成设计模板

### 5. 写入前完整性自检 C1-C6

- **写入前完整性自检 C1-C6**（全部通过才可写入）：
  - C1 frontmatter 必填：`name` / `description` / `phases` / `scope` / `dimension` / `frameworks` / `source`；`name` 必须等于文件名主干；`dimension` 必须是 8 维度 id 之一且与文件名主干前缀一致；`frameworks` 为检测到的框架逐项列出（能进入该维度即已有框架证据，MUST NOT 留空）；
  - C2 必需章节齐全：`## 框架与版本` / `## 目录与分层` / `## 维度关注点` / `## 设计规范` / `## 实现规范` / `## 约定与禁止项` / `## 证据索引` / `## 不适用项`；`## 维度关注点` 须逐条回答该维度 `focusPoints`；无内容须写「不适用 + 探测依据」，不得删章节或留空（拆分文件按 `phases` 计算：design 可把实现规范标不适用，implement 可把设计规范标不适用）；
  - C3 每条规则行必须带证据锚点（`文件:行` / 类.方法 / `docs/project/` 章节），无证据不写入；
  - C4 禁止占位符：`[待补充]` / `TODO` / `TBD` / `<...>`（`[待确认]` 为合法标注，不属占位符）；
  - C5 与 `.iagent/rules/*.md` 冲突时以代码事实为准并记 WARN，冲突项在 `## 证据索引` 标注；
  - C6 单文件超约 300 行时按关注点下沉或再拆分，禁止超长无结构文件；
  - 自检不通过先补齐；无法补齐时 MUST NOT 写入该维度，报告列出缺失章节 / 证据 / 不适用依据。

### 6. 候选校验、发布与注册双态

1. 对每个候选运行 `iagent skills --validate-file <candidate> --json`；低于阈值或存在缺陷时只修候选，不上线、不改配置。
2. 校验通过后把候选发布到计划 `targetPath`。发布失败保留候选并报告，不写登记。
3. **独立调用**：发布成功后运行幂等的 `iagent skills --register <names> --json` 登记（frontend → frontend、service → backend、其余 → project）；CLI 负责保序逐行写入并保留注释与未知段，MUST NOT 手改 YAML。注册失败记 WARN，不回滚已发布文件。
4. **被 project-init 委派**：MUST NOT 写 `.iagent/config.yaml`，由父级在全部维度完成后单点串行登记；只返回技能文件与报告。
5. 已存在文件按下方「已存在处理」逐份确认；存量侧别技能只报告，MUST NOT 删除或改写。

### 7. 自校验与修复

- 独立调用：注册完成后运行 `iagent skills --score`，让评分覆盖刚登记的新维度。
- 被 project-init 委派：本步骤不评分（新文件尚未登记，评分看不到它们）；由父级在登记完成后统一运行评分，并在汇总报告中呈现。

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

### 8. 委派回执

- **委派回执**：完成或终止时输出四列最小回执：`<任务 id> | <状态> | <产出文件> | <公开签名>`；不粘贴文件正文，MUST NOT 把本地降级执行表述为已并发委派完成。

### 9. 已存在处理

- **已存在处理**：复用逐份确认（确认重新生成 / 修改 / 跳过）与人工域标记（`<!-- 人工域:开始 -->` 与 `<!-- 人工域:结束 -->` 区间**逐字保留**，破损取保留侧——未闭合由开始标记至文末整体保留，嵌套或乱序取最外层最大连续区间）；全部跳过时正常结束。存量侧别技能（如 `frontend-design.md` / `backend-design.md`）MUST NOT 删除或改写，由覆盖复核归入 `legacy`。该禁令**只约束技能文件**；`.iagent/config.yaml` 的 `skills:` 声明条目按第 11 步声明对账逐份确认处置（缺失声明可经 `iagent skills --prune` 移除），MUST NOT 被解读为「声明永不可移除」。

### 10. 安全边界

- **安全边界**：MUST NOT 写入凭据值（口令、密钥、令牌、连接串中的口令段，只写键名与位置），MUST NOT 写入可利用的绕过细节。

### 11. 维度报告

汇总报告须逐维度状态（generated / not-applicable / skipped / failed / legacy）与产出文件、C1-C6 与自校验结论、设计模板清单（frontend）、不适用依据与覆盖复核摘要。

- **报告**：逐维度给出状态（`generated` / `not-applicable` / `skipped` / `failed` / `legacy`）、生成文件、C1-C6 结论、不适用项依据、冲突项；未生成维度写明原因（证据不足）；并给出覆盖复核摘要（`expected` / `missing` / `notApplicable` / `legacy` 计数）。

## 约束

- 每个维度只有本入口一个写入者；MUST NOT 同时运行 frontend-skill-gen / backend-skill-gen 写同一维度
- 不引入用户未要求的功能与依赖（最小可用原则）
- 关注点约束采集范围，证据约束写入内容
