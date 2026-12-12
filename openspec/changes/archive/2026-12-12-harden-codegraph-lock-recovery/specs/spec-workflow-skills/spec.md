## MODIFIED Requirements

### Requirement: spec-archive 归档技能

spec-archive 技能 SHALL 实现归档工作流：检查 CONTEXT.md 术语同步（不存在则创建）→ 从变更的 exploration.md 提取决策/术语/边界场景并追加到 `openspec/specs/<capability>/explorations.md`（冲突标记"已过时"但保留历史）→ AI 智能合并 delta spec 到主 spec（ADDED/MODIFIED/REMOVED/RENAMED）→ 调用 `iagent spec archive` 移动目录 → CodeGraph **按需**同步（失败仅 WARN、不阻断）→ 向**月度归档索引**追加条目并更新**根索引入口**。

**分片归档索引布局（强制）(D1/D2)**：归档索引 SHALL 由两部分组成 —— ① 根入口 `openspec/changes/archive/ARCHIVE-INDEX.md`（月份导航 + 全局模块统计）；② 月度索引 `openspec/changes/archive/ARCHIVE-INDEX-YYYY-MM.md`（当月归档条目 + 当月模块统计）。月度索引 MUST 采用同目录扁平命名，路径 MUST 为 `openspec/changes/archive/ARCHIVE-INDEX-YYYY-MM.md`。

**月份判定（强制）(D4)**：月份 MUST 取归档目录名 `YYYY-MM-DD-` 前缀前 7 位；MUST NOT 读取本地时间、MUST NOT 做时区换算。目录名无 `YYYY-MM-DD-` 前缀时 SHALL 回退为当前归档日期所在月并输出 WARN。

**月度索引维护（强制）(D5)**：月度索引不存在时 SHALL 按标准结构创建（标题 / 说明 / 当月归档变更列表 / 当月模块统计 / 页脚时间戳）。月度索引 MUST **纯追加**本批条目，MUST NOT 全量重建或整体覆盖；结构损坏时 SHALL 保留原文并仅追加最小条目，同时输出 WARN 提示人工修复，MUST NOT 丢弃既有历史条目。

**根入口维护（强制）(D1)**：根入口 SHALL 只承担月份导航与全局模块统计。归档时根入口 SHALL 仅允许：① 追加缺失的当月月份链接（已存在则跳过）；② 依据全部月度文件确定性重算全局模块统计。根入口 MUST NOT 改写既有月度条目；根入口缺失但存在月度文件时 SHALL 依据月度文件重建入口（月份导航 + 全局统计）并在摘要中报告该次重建；根入口损坏时 SHALL 保留原文并只补缺失月份链接 + WARN，MUST NOT 重建。

**归档写入面（强制）**：归档 SHALL 只能写入 `openspec/specs/**`、`openspec/CONTEXT.md`、`openspec/changes/archive/ARCHIVE-INDEX.md`（仅月份链接与全局统计更新）与 `openspec/changes/archive/ARCHIVE-INDEX-YYYY-MM.md`（纯追加）；`openspec/changes/**` 在归档流程中只允许**整目录移动**，MUST NOT 改写其中任何文件的既有内容。流程级临时工作区 `.openspec-tmp/` 的清理不属于归档写入面（临时产物、不进提交面），见下文「归档收尾清理」。

**归档只读（强制）**：MUST NOT 修改 `openspec/changes/archive/` 下的既有内容——已归档变更是历史事实。整目录移动（`openspec/changes/<name>/` → `openspec/changes/archive/YYYY-MM-DD-<name>/`）SHALL NOT 视为改写；根入口的月份链接/全局统计更新与月度索引的**追加**为该护栏的显式例外。

**失败与跳过不入索引（强制）(D8)**：失败或跳过的变更 MUST NOT 写入任何月度索引，也不得参与统计重算。

**需求文档不再读取或报告**：归档流程 MUST NOT 检查 `需求文档.md` 是否存在、MUST NOT 读取 `requirementDocStatus`、MUST NOT 在摘要中报告需求文档状态。变更目录内若存在 `需求文档.md`，它随目录一起留在 `openspec/changes/archive/` 内；归档 MUST NOT 生成、对齐、迁出或删除它。

**MUST NOT** 调用 `iagent spec reindex` 或任何索引重建（索引已退役，归档不含索引步骤）；任何索引文件 MUST NOT 全量重建。

**CodeGraph 段 SHALL 采用能力探测 + 锁产物判定**：先按「MCP 具名工具 → 可用通道 → CLI `status --json`」探测可用性；再用 `evaluateCodegraphLock`（`src/core/codegraph-state.ts` 单一源）判定四类锁产物与日志时间戳三元一致性，按 `lockState` 分流：

| lockState | 动作 |
| :--- | :--- |
| `healthy-writer` | 只读复用既有索引；MUST NOT `unlock`、MUST NOT 显式 `sync` |
| `stale-suspect` | 只读复用；查询失败降级 Glob/Grep + WARN；MUST NOT `unlock`、MUST NOT 删文件 |
| `stale-recoverable` | `codegraph unlock` 恰一次 + 重试读取一次；仍失败降级 + WARN |
| `rebuild-in-progress` | 等待后重试一次；仍失败 `skipped-lock` + WARN；MUST NOT `unlock` |
| `no-lock` | 可按需 `codegraph sync` 恰一次；失败仅 WARN |

三元一致性 = PID 存活 + `daemon.log` 同 PID 记录存在 + 时间戳差 ≤ 60 秒。全流程 MUST NOT 询问用户是否重试（沿用既有「任何错误不询问用户」口径）。

**归档收尾清理（流程级工作区）**：归档成功后技能 SHALL 清理该变更的 `.openspec-tmp/pipeline-<change-name>/`（含 `compile-report.md` 与 `handoff-pack.md`），同时识别旧 `apply-` 前缀；清理 MUST 发生在向 handoff 包追加 `phase=archive` 结论之后。清理失败 SHALL 记 WARN，MUST NOT 阻断归档、MUST NOT 改写已写入的阶段结论。清理 SHALL 经跨平台删除（`node -e "fs.rmSync(...)"`）执行，`allowedTools` 因此 SHALL 含 `Bash(node:*)`。

技能的 `allowedTools` SHALL 覆盖正文实际发起的调用：正文经 Bash 运行 `codegraph` CLI（`status` / `unlock` / 条件 `sync`）时 MUST 含共享常量 `CODEGRAPH_CLI`（`Bash(codegraph:*)`），MUST NOT 只写 MCP 条目。因正文不再委派需求文档技能，`allowedTools` MUST NOT 保留 `Skill(iagent-requirement-doc)` 条目（最小权限）；因 `需求文档.md` 迁移与存在性检查已删除，`Bash(ls:*)` 不再有正文调用，MUST NOT 保留该条目；清理步骤所需的 `Bash(node:*)` SHALL 保留（真实调用支撑），MUST NOT 以 `Bash(rm:*)` 等更宽条目替代。

#### Scenario: 需求文档随变更目录原样保留

- **WHEN** 变更目录内存在 `需求文档.md`
- **THEN** 文件随变更目录移动至 `archive/`，内容与修改时间不变
- **AND** 技能 MUST NOT 读取、报告、生成、对齐、迁出或删除它

#### Scenario: 需求文档缺失时不处理

- **WHEN** 变更目录内不存在 `需求文档.md`
- **THEN** 技能 MUST NOT 生成或报告需求文档，直接继续归档

#### Scenario: 已归档内容只读

- **WHEN** 归档流程任一环节需要访问 `openspec/changes/archive/**` 下既有变更
- **THEN** 只读访问；MUST NOT 改写其中任何文件的既有内容（整目录移动与 ARCHIVE-INDEX 追加除外）

#### Scenario: 按归档目录名分月写入月度索引

- **WHEN** 变更归档至 `openspec/changes/archive/2026-09-11-add-x/` 且归档成功
- **THEN** 技能向 `openspec/changes/archive/ARCHIVE-INDEX-2026-09.md` 追加该条条目
- **AND** 根入口 `ARCHIVE-INDEX.md` 的月份导航包含 `2026-09` 链接
- **AND** 月份 MUST 取自归档目录名前 7 位，MUST NOT 读取本地时间

#### Scenario: 月度索引首次创建标准结构

- **WHEN** 当月的 `ARCHIVE-INDEX-YYYY-MM.md` 不存在且存在成功归档的变更
- **THEN** 技能按标准结构创建（标题 / 说明 / 当月归档变更列表 / 当月模块统计 / 页脚时间戳）并写入本批条目

#### Scenario: 月度索引纯追加不重建

- **WHEN** 当月月度索引存在但表格结构部分损坏、无法完整解析
- **THEN** 技能保留原文并仅追加本批最小条目，输出 WARN 提示人工修复
- **AND** MUST NOT 重建或覆盖整个月度索引文件，MUST NOT 丢弃既有历史条目

#### Scenario: 根入口只更新月份链接与全局统计

- **WHEN** 根入口 `ARCHIVE-INDEX.md` 已存在且当月链接缺失
- **THEN** 技能追加当月月份链接，并从全部月度文件确定性重算全局模块统计
- **AND** MUST NOT 改写根入口中既有月度条目或既有条目文本

#### Scenario: 根入口缺失时依据月度文件重建

- **WHEN** 根入口 `ARCHIVE-INDEX.md` 不存在但存在 `ARCHIVE-INDEX-YYYY-MM.md` 月度文件
- **THEN** 技能依据现有月度文件重建入口（月份导航 + 全局统计），并在归档摘要中报告该次重建

#### Scenario: 失败或跳过变更不入索引

- **WHEN** 变更归档失败或被跳过
- **THEN** 技能 MUST NOT 向任何月度索引写入条目，MUST NOT 更新任何统计

#### Scenario: 归档收尾清理流程级工作区

- **WHEN** 归档成功完成并已追加 `phase=archive` 结论
- **THEN** 技能清理 `.openspec-tmp/pipeline-<change-name>/`（同时识别旧 `apply-` 前缀），清理失败记 WARN 且不阻断归档

#### Scenario: 探索记忆同步

- **WHEN** 变更含 exploration.md 且其 Decisions 与能力级 explorations.md 的既有决策冲突
- **THEN** 旧决策标记为"已过时（由 <change-name> 取代）"保留，新决策追加，历史不被删除

#### Scenario: delta spec 智能合并

- **WHEN** 变更的 specs/<capability>/spec.md 含 ADDED 与 MODIFIED 需求
- **THEN** 技能将 ADDED 需求追加到主 spec、MODIFIED 需求更新对应条目，再执行 iagent spec archive 移动

#### Scenario: MODIFIED 目标在主 spec 缺失

- **WHEN** delta spec 的 `## MODIFIED Requirements` 条目在主 spec 中找不到对应的需求标识
- **THEN** 技能把该需求按新增需求追加到主 spec，并在归档摘要中列出「MODIFIED 目标缺失（已追加）」告警，继续归档；MUST NOT 中止归档、MUST NOT 丢弃该需求

#### Scenario: 归档不含索引重建

- **WHEN** archive 完成目录移动
- **THEN** 流程中 MUST NOT 调用 `iagent spec reindex`，也 MUST NOT 读写任何 `index.db`

#### Scenario: daemon 活跃时不同步也不解锁

- **WHEN** 锁判定为 `healthy-writer`（`writer.pid` PID 存活且三元一致性通过，daemon 仍活跃）
- **THEN** 技能只读复用既有索引，MUST NOT 执行 `codegraph sync`、MUST NOT 执行 `codegraph unlock`

#### Scenario: 三元不一致时只读降级

- **WHEN** 锁判定为 `stale-suspect`（PID 复用 / 日志时间戳不符 / 解析失败）
- **THEN** 技能只读复用索引，查询失败降级 Glob/Grep 并记 WARN
- **AND** MUST NOT 执行 `codegraph unlock`、MUST NOT 删除任何锁产物

#### Scenario: 死写锁解锁一次

- **WHEN** 锁判定为 `stale-recoverable`（`codegraph.lock` 的 PID 已死且无存活写者）
- **THEN** 技能经 CLI 执行 `codegraph unlock` 恰一次并重试读取一次
- **AND** 仍失败时降级为 Glob/Grep 并记录 WARN，继续完成归档

#### Scenario: 重建进行中不误判为可恢复

- **WHEN** 锁判定为 `rebuild-in-progress`
- **THEN** 技能等待后重试一次，仍失败记 `skipped-lock` 并继续归档，MUST NOT 执行 `codegraph unlock`


#### Scenario: 无 daemon 时按需同步一次

- **WHEN** 锁判定为 `no-lock`（四类锁产物全部缺失，确认无 daemon）且需要在归档后更新索引
- **THEN** 技能经 CLI 执行 `codegraph sync` 恰一次；失败仅 WARN，不阻断归档


#### Scenario: 锁阶梯失败降级 Grep

- **WHEN** `writer.pid` 不存在、`codegraph unlock` 后重试一次仍失败
- **THEN** 技能降级为 Glob/Grep 并记录 WARN，继续完成归档，MUST NOT 询问用户

#### Scenario: CodeGraph 同步失败非阻塞

- **WHEN** CodeGraph 任一步骤执行失败
- **THEN** 输出 WARN 日志继续完成归档流程，不回滚

#### Scenario: 归档目录名缺少日期前缀

- **WHEN** 归档目标目录名不含 `YYYY-MM-DD-` 前缀
- **THEN** 月份回退为当前归档日期所在月并输出 WARN
- **AND** 索引写入继续执行，MUST NOT 因无法解析目录名而中止归档

#### Scenario: 根入口损坏时只补链接不重建

- **WHEN** 根入口 `ARCHIVE-INDEX.md` 存在但结构损坏
- **THEN** 技能保留原文并只补缺失的月份链接，输出 WARN 提示人工修复
- **AND** MUST NOT 全量重建根入口、MUST NOT 改写既有条目

#### Scenario: 同月多次归档链接去重

- **WHEN** 同一月份的根入口月份链接已存在
- **THEN** 技能跳过链接追加，仅向当月月度索引纯追加新条目并重算统计
- **AND** 根入口 MUST NOT 出现重复月份行

#### Scenario: 月份不因时区换算偏移

- **WHEN** 本地时间与归档目录名日期在月末或月初跨月
- **THEN** 月份一律取自归档目录名，MUST NOT 按本地时区或 UTC 换算偏移

### Requirement: spec-explore 探索技能

spec-explore 技能 SHALL 实现探索立场工作流：CodeGraph **能力优先探测**（任一通道可用即视为可用：MCP 具名工具 → `codegraph_explore` 的时效横幅 → CLI `status --json`；「工具名缺失」≠「索引不可用」；三条通道均不可用时才回退 Glob/Grep）、**锁产物判定**（执行 CodeGraph 扫描前按 `evaluateCodegraphLock` 采集四类锁产物 + 日志时间戳三元一致性，按 `healthy-writer` / `stale-suspect` / `stale-recoverable` / `rebuild-in-progress` / `no-lock` 五态分流；锁判定失败 MUST NOT 阻断探索，记 WARN 并降级）、结构化探索文件持久化（`openspec/explorations/<keyword>-explore-<seq>.md`）、CONTEXT.md 术语表启动检查、只读不写代码；首次写操作前 MUST 以 yes/no 形式向用户单独确认（确认范围仅限命名的文件、回答设计问题≠同意写入）；用户可能已编辑的依赖文件 MUST 在使用前 re-read from disk；材料性歧义（影响范围/行为/兼容性/验收）MUST 必问，小细节可合理假设并记录。

技能 SHALL 在**历史探索记忆检索**时使用**唯一路径**：Glob `openspec/specs/<capability>/explorations.md`，读取能力级历史 Decisions / 术语 / 边界场景 / Codebase Findings。MUST NOT 查询任何 SQLite 索引或 `index.db`（跨变更索引已退役），MUST NOT 因该文件缺失而阻塞探索（记录「无能力级探索记忆」后继续）。

技能 SHALL 在 `Input` 段之后、进入思考伙伴立场（`The Stance`）之前接入**提示词校验门**，且 MUST 以**条件触发**方式接入——本门的加入 MUST NOT 把该技能改造为固定步骤流程，其"没有固定步骤、没有强制产出"的定位保持不变。触发条件与行为：输入清晰（目标、对象、范围均明确且无实质歧义）时，MUST NOT 输出校验表格、MUST NOT 要求确认，直接进入思考伙伴模式；输入含糊或多义（对象不可定位、存在多个候选对象、只有笼统动词、或存在影响范围/行为契约/验收的实质歧义）时，SHALL 执行提示词优化——遵守"不篡改用户原始意图"（只做结构化与约束补全，MUST NOT 擅自增加用户未提出的需求）、推断内容标 `[推断]`、无法推断内容标 `[待确认]`、输出 `【优化后提示词】` 与 `【优化说明】`，并**阻塞等待用户确认或修改**后才继续探索；用户拒绝优化时记录原始提示词按其原有理解继续；用户在门上明确授权按推断继续时，将全部推断项标 `[推断]` 并记入基线后继续探索，MUST NOT 反复要求确认或陷入等待确认的死循环。本门复用 `src/core/templates/prompt-gate.ts` 单一源（见 workflow-suite-skills 的「提示词校验门共享模块」需求），维度取需求六维（目标/对象/范围/约束/验收/歧义），软不明确（仅细节级歧义）沿用本技能既有的"合理假设并记录"处理，不进入优化分支。校验产出的提示词基线 SHALL 在探索产物中落盘为 `## 提示词基线` 段（含原始提示词与确认后的基线）；本技能不设强制产出文件，无探索文件时基线仅保留在会话中，并在创建/关联探索文件时写入。

门的入口适配 MUST 覆盖本技能的不同入口形态：**无输入**（仅进入探索模式，无可校验提示词）时 SHALL 跳过本门并直接进入探索立场，MUST NOT 因缺少输入而要求用户先提供提示词；**输入为变更名**（如 `/iagent:spec-explore <change-name>`）时 SHALL 以该变更的既有制品（proposal / design / specs / tasks）为校验对象，MUST NOT 把变更名本身当作需求提示词评估清晰度；**输入为比较型或问题型表述**时按需求六维正常判定。

技能 SHALL 以**条件触发**方式产出**功能流程图**，MUST NOT 因本制品的加入把该技能改造为固定步骤流程：探索中浮现**明确的业务功能流程**时，SHALL 将流程固化为探索产物的 `## 功能流程图` 段——Mermaid 流程图（`flowchart TD`）加关键操作节点清单表（节点 / 操作 / 触发条件 / 证据位置 / 异常路径），节点 id（`N<序号>`）在两处 MUST 稳定一致；节点 SHALL 为可独立验证的业务操作单元，每节点 MUST 含证据位置（既有代码标 `文件:行`，新建功能标 `[新建]` + 预期产物），MUST NOT 让无法追溯证据的节点进入清单。产出后 SHALL 执行**流程最终确认门**（四出口模型：确认 / 修改 / 拒绝后按原理解继续 / 显式授权按推断继续，MUST NOT 死锁），确认后成为 propose / verify 的**流程基准**。探索为**纯概念探讨或无业务功能流程**时，SHALL 在探索产物中记录「本次无功能流程」并**直接继续**，MUST NOT 因此阻塞探索。本制品复用 `src/core/templates/flowchart-gate.ts` 单一源（见 workflow-suite-skills 的「功能流程图共享模块」需求）。

本技能的**只读动作**（CodeGraph 探测与查询、历史记忆检索、Glob/Grep/Read 扫描、`iagent spec status` 查询）MUST NOT 请求用户确认，MUST NOT 以「是否继续探索」类询问打断流程；确认只发生在提示词门、流程图门与首次写操作三类点。

#### Scenario: CodeGraph 能力探测先于回退

- **WHEN** spec-explore 技能启动基础扫描
- **THEN** 技能按「MCP 具名工具 → `codegraph_explore` 时效横幅 → CLI `status --json`」顺序探测，任一通道可用即使用 CodeGraph，全部不可用才回退 Glob/Grep/Read 并记录降级说明

#### Scenario: 工具名缺失不判定索引不可用

- **WHEN** 宿主只挂载 `codegraph_explore` 而未提供 `codegraph_status`
- **THEN** 技能 MUST NOT 判定 CodeGraph 不可用，也 MUST NOT 因缺少某具名工具而中止探测；改用可用通道继续

#### Scenario: 历史记忆仅走能力文件

- **WHEN** 探索涉及既有能力且需要检索历史探索记忆
- **THEN** 技能 Glob `openspec/specs/<capability>/explorations.md` 读取历史要点，MUST NOT 查询 SQLite 索引或 `index.db`

#### Scenario: 能力记忆文件缺失不阻塞

- **WHEN** `openspec/specs/<capability>/explorations.md` 不存在
- **THEN** 技能记录「无能力级探索记忆」并继续探索，MUST NOT 因此中止或反复询问

#### Scenario: 探索文件持久化

- **WHEN** 探索过程产出结构化发现（背景/问题/决策/术语）
- **THEN** 写入 `openspec/explorations/<keyword>-explore-<sequence>.md`（sequence 从 001 递增），跨会话可被 spec-propose 关联迁移

#### Scenario: 写入确认守卫

- **WHEN** 探索过程需要执行任何写能力动作（含创建变更、修改 artifact、保存探索文件）
- **THEN** 技能先命名将修改的文件、以 yes/no 形式向用户确认并等待单独回复后才执行；确认范围仅限已命名的文件，不允许 "全部同意" 式笼统授权；用户回答设计问题（讨论方案、澄清需求、解释术语等）不构成对写入操作的同意，写入仍需独立的 yes/no 确认

#### Scenario: 只读动作不请求确认

- **WHEN** 技能执行 CodeGraph 查询、历史记忆检索或 `iagent spec status` 查询
- **THEN** MUST NOT 输出确认询问、MUST NOT 暂停等待用户回复

#### Scenario: 依赖文件 re-read from disk

- **WHEN** 探索过程需要读取用户可能在会话期间编辑过的文件（如 CONTEXT.md、exploration.md、变更 artifact）
- **THEN** 技能在每次使用前重新从磁盘读取最新内容，不依赖会话开始时缓存的版本，避免基于过时内容决策

#### Scenario: 材料性歧义划分

- **WHEN** 探索过程遇到歧义
- **THEN** 影响范围/行为契约/向后兼容性/验收标准的歧义 MUST 表面化并向用户提问（标记 `[待确认]`）；不影响上述方面的细节性歧义可做合理假设并记录假设，避免无限追问

#### Scenario: 条件触发保持探索立场

- **WHEN** 用户以清晰输入进入探索（如"帮我看看 OrderService 的导出逻辑能否支持大数据量"——对象与范围明确、无实质歧义）
- **THEN** 技能不输出六维校验表格、不要求确认、不生成 `【优化后提示词】`，直接以思考伙伴身份进入探索；技能既有的"无固定步骤、无强制产出"定位不变

#### Scenario: 入口形态适配

- **WHEN** 用户不携带任何参数直接进入探索模式（无提示词可校验），或携带变更名进入（如 `/iagent:spec-explore add-auth-system`）
- **THEN** 无参数时技能跳过本门直接进入探索立场，不要求用户先提供提示词；携带变更名时技能先读取该变更的既有制品作为校验与探讨对象，不把变更名当作需求提示词评估清晰度

#### Scenario: 含糊输入激活门并阻塞确认

- **WHEN** 用户以含糊输入进入探索（如"看看能不能优化一下"——目标与对象均不可定位）
- **THEN** 技能先执行提示词优化并输出 `【优化后提示词】`（含 `[推断]` / `[待确认]` 标注）与 `【优化说明】`，阻塞等待用户确认或修改后才开始探索；在用户确认前不进行代码库扫描与需求澄清追问

#### Scenario: 浮现业务功能流程时产出并确认

- **WHEN** 探索中浮现明确的业务功能流程（如探索导出功能时梳理出"选择范围 → 点击导出 → 数据量判定 → 分批查询 → 生成文件"的完整链路）
- **THEN** 技能产出 `## 功能流程图` 段（Mermaid 流程图 + 节点清单表，节点 id 稳定一致、每节点含证据位置），并执行流程最终确认门等待用户确认；确认后该流程图成为流程基准

#### Scenario: 无业务功能流程时直通不阻断

- **WHEN** 探索为纯概念探讨或未浮现明确的业务功能流程（如"帮我想想这个模块该怎么分层"）
- **THEN** 技能在探索产物中记录「本次无功能流程」并直接继续探索，MUST NOT 因此阻塞、MUST NOT 为凑制品而虚构流程节点

#### Scenario: 流程最终确认门不陷入死锁

- **WHEN** 用户在流程最终确认门上拒绝确认或明确不表态
- **THEN** 技能记录原始流程图与未确认状态后继续探索，MUST NOT 反复要求确认；该未确认状态随探索产物传递，propose 降级为仅凭 exploration.md、verify 节点覆盖度维度 SKIP

#### Scenario: 历史残留锁不阻塞探索

- **WHEN** `.codegraph/writer.pid` 指向已死进程且 `codegraph.lock` 的 PID 已死
- **THEN** 探索 SHALL 执行 `codegraph unlock` 一次并继续扫描
- **AND** 解锁失败时降级 Glob/Grep 并记 WARN，探索 MUST NOT 停止

#### Scenario: PID 复用不被误判为健康

- **WHEN** `writer.pid` 的 PID 存活但 `daemon.log` 无该 PID 记录，或时间戳差 > 60 秒
- **THEN** 探索 SHALL 按 `stale-suspect` 只读复用，MUST NOT 执行 `unlock` 或删除锁产物

#### Scenario: 锁判定不阻断探索

- **WHEN** 锁判定所需文件全部不可读
- **THEN** 探索 SHALL 记 WARN 并继续，MUST NOT 因此中止
