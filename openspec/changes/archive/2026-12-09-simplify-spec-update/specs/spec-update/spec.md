## MODIFIED Requirements

### Requirement: spec-update 技能注册与形态

`iagent_spec_update` 的注册形态不变：canonical workflowId / 指令 id 为 `spec-update`，宿主技能 ID 为 `iagent-spec-update`，生命周期类型为 `spec`，以「技能模板 + 指令模板」成对注册进 `WORKFLOW_PAIRS`（`src/core/templates/registry.ts`）；skill 版正文为**唯一源**，command 版正文 MUST 由 `deriveCommandContent()`（`src/core/templates/derive-command.ts`）派生。该技能 MUST NOT 进入 `DEFAULT_WORKFLOWS`，也 MUST NOT 进入 `WORKFLOW_PROTOCOLS`。

技能 `description` SHALL 保留三向 `NOT for` 排歧（新建提案 → `iagent_spec_propose`；实现未完成的变更 → `iagent_spec_apply`；孤立缺陷的根因排查 → `iagent_debug`），并反映新的定位「既有提案的增量修订通道」。`iagent_debug` description 的反向排歧句保持不变。

`allowedTools` SHALL **不再包含任何 `Skill(...)` 委派条目**；只保留只读检索（`Read` / `Glob` / `Grep`）、`Write` / `Edit`、CLI（`Bash(iagent:*)` / `Bash(node:*)` / `Bash(git:*)`）、编译与测试命令（`Bash(pnpm:*)` / `Bash(npm:*)` / `Bash(tsc:*)` 等，与 `iagent_spec_apply` 同一集合）、`${CODEGRAPH_CLI}` 与 `${CODEGRAPH_MCP}` 双写。MUST NOT 手写 `Skill(...)` 字面量，MUST NOT 使用 `Skill(*)`。

主 SKILL.md 文件行数 SHALL ≤ 84 行（含 frontmatter；原 160 行）；参考性明细（回写清单模板 / `revision.md` 条目模板 / 分支隔离全文）下沉 `references/*.md`，由主文件以 `Read references/...` 引导按需加载。

#### Scenario: 新技能同步旧标识映射表

- **WHEN** 核对 `LEGACY_WORKFLOW_ID_MAP` 的目标 id 集合
- **THEN** 表中仍登记 `'spec-update': 'spec-update'` 同名透传条目，映射目标集合与注册表指令 id 集完全一致

#### Scenario: 指令 id 派生为 spec-update

- **WHEN** 注册表按 `deriveCommandId()` 从技能名 `iagent_spec_update` 派生指令 id
- **THEN** 派生出 `spec-update`，与既有 `spec-apply` / `spec-verify` 的派生规则一致

#### Scenario: 技能与指令成对注册

- **WHEN** 新技能对登记进 `WORKFLOW_PAIRS`
- **THEN** 技能模板与指令模板同时存在，指令正文由 skill 版正文经 `deriveCommandContent()` 派生，源码中不存在第二份手工维护的同名正文字符串

#### Scenario: 不进入默认集与阶段协议表

- **WHEN** 核对 `DEFAULT_WORKFLOWS` 与 `WORKFLOW_PROTOCOLS` 两张表
- **THEN** 两表中均无 `spec-update` 项，默认安装集规模不变

#### Scenario: description 排歧区分相邻技能

- **WHEN** 检查 `spec-update` 的技能 description
- **THEN** 其中含指向 `iagent_spec_propose` / `iagent_spec_apply` / `iagent_debug` 的三向 `NOT for` 排歧句，并描述「读取既有提案与实现」的新定位

#### Scenario: 技能 ID 与指令保持向后兼容

- **WHEN** 改造后核对技能名、宿主技能 ID 与指令 id
- **THEN** 三者仍分别为 `iagent_spec_update` / `iagent-spec-update` / `spec-update`

#### Scenario: 白名单不再含委派条目

- **WHEN** 解析 `spec-update` 的 `allowedTools`
- **THEN** 条目中不含任何 `Skill(...)` 形式，且不含 `Skill(*)`；CodeGraph 的 MCP 双写条目仍齐备，编译与测试命令条目存在

#### Scenario: 主文件行数收窄

- **WHEN** 生成 `iagent-spec-update/SKILL.md` 并计数
- **THEN** 行数 ≤ 84，且正文引用的每个 `references/*.md` 均在 `SkillTemplate.references` 中定义

### Requirement: update 前置校验与实现未完成阻断

技能启动后 SHALL 先做前置校验：(a) 目标变更 MUST 存在于 `openspec/changes/<名>/`（**不含** `archive/` 子目录）；(b) 目标变更的 `tasks.md` MUST 全部勾选（判据 `iagent spec status --change "<name>" --json` 的 `progress.remaining === 0`；`progress` 为 `null` 视为未完成）。

任一条件不满足时 MUST 阻断并给出可执行的下一步，MUST NOT 进入修订环节，MUST NOT 写入或修改任何制品，MUST NOT 提供「继续修订 / 跳过检查」一类出口：

- 变更不存在 → 报告「变更不存在」并提示 `iagent spec new <name>` 或改用 `iagent_spec_propose`
- 实现未完成 → 提示先走 `iagent_spec_apply`
- **目标位于 `openspec/changes/archive/` 下** → 报告「目标变更已归档，归档目录只读」，提示新建变更提案；MUST NOT 复制归档变更、MUST NOT 改写归档目录内任何文件

#### Scenario: 实现未完成时阻断

- **WHEN** 目标变更的 `progress.remaining !== 0`（或 `progress` 为 `null`）
- **THEN** 技能阻断并提示先走 `spec-apply`，不写任何制品，不提供跳过出口

#### Scenario: 目标变更不存在时阻断

- **WHEN** 用户给出的变更名在 `openspec/changes/` 下不存在
- **THEN** 技能阻断并报告变更不存在，MUST NOT 自建变更目录后继续

#### Scenario: 任务全部勾选时放行

- **WHEN** 目标变更存在于活动区且 `progress.remaining === 0`
- **THEN** 技能进入读取既有提案环节，不触发前置阻断

#### Scenario: 已归档变更阻断而非复制

- **WHEN** 目标变更仅存在于 `openspec/changes/archive/` 下
- **THEN** 技能阻断并提示新建变更提案；MUST NOT 执行任何复制，MUST NOT 产生 `update-<原名>-<YYYYMMDD>` 目录，归档目录内容与修改时间不变

### Requirement: 破坏性改动确认门

在回写既有制品**之前**，技能 MUST 生成回写清单（改哪些制品的哪些章节 / Requirement / 任务组）并呈现给用户，经**破坏性改动确认门**确认后才可回写。该门 MUST 归入门白名单第 5 类 `destructive-change`（动作级、不可豁免），MUST NOT 自造第 6 类门。

用户拒绝时 MUST 记录拒绝并停在方案阶段，MUST NOT 改写任何制品，MUST NOT 提供「跳过门继续」一类出口。

#### Scenario: 呈现修订清单并确认后改写

- **WHEN** 回写清单已呈现且用户在破坏性改动确认门确认
- **THEN** 技能进入增量回写，实际改写的章节 MUST 与清单一致（不多写、不少写）

#### Scenario: 用户拒绝时不改任何制品

- **WHEN** 用户在破坏性改动确认门拒绝
- **THEN** 技能记录拒绝并停在方案阶段，MUST NOT 改写任何制品，MUST NOT 提供跳过出口

#### Scenario: 确认门不新增门类别

- **WHEN** 核对门白名单 `GATE_WHITELIST` 与 `GateWhitelistId`
- **THEN** 两者仍为既有 5 类，本门归入 `destructive-change`，MUST NOT 出现第 6 类

### Requirement: 原地改写与修订记录追加

通过确认门后，技能 MUST 在**同一变更身份**内**只改写回写清单命中的章节**；改写顺序按 `proposal.md` → `specs/**` → `design.md` → `tasks.md` 中命中者依次执行，未命中的制品 MUST NOT 打开写入。MUST NOT 整体重写四份制品，MUST NOT 引入 `change.json` / `tasks.json`。

回写成功且验证 PASS 后 MUST 在变更目录内**追加** `revision.md` 一条记录，字段固定为：问题现象 / 根因 / 修订点 / 影响制品 / **回归证据**（编译结果 + 受影响测试结果，形如 `<命令> → <PASS|FAIL>`）/ 来源。`revision.md` MUST 追加写入，MUST NOT 覆盖历史条目。

#### Scenario: 原地改写既有制品并追加修订记录

- **WHEN** 用户确认回写清单且改写全部成功、验证 PASS
- **THEN** 既有制品在同一变更目录内被改写，`revision.md` 追加一条含问题现象 / 根因 / 修订点 / 影响制品 / 回归证据 / 来源的条目

#### Scenario: 连续多次 update 追加而非覆盖

- **WHEN** 同一变更已存在历史 `revision.md` 条目且再次执行 update
- **THEN** 新条目追加在既有条目之后，历史修订记录保持原样

#### Scenario: 不引入 JSON 制品

- **WHEN** 修订流程写入制品
- **THEN** 只写 Markdown 制品，MUST NOT 创建或更新 `change.json` / `tasks.json`

#### Scenario: 只改命中章节

- **WHEN** 回写清单只命中 `tasks.md` 的任务组（提案本身正确、纯实现偏差）
- **THEN** 技能只编辑 `tasks.md`，`proposal.md` / `specs/**` / `design.md` 字节不变

### Requirement: 改写失败回滚

回写 MUST 采用「写前内存快照 + 逐章节写入 + 失败整体回滚」：回写前把每个待改写制品的原文读入内存；任一写入失败时 MUST 用快照还原全部已改写制品、报 WARN、停在回写阶段，MUST NOT 留下半改写状态。

修复后的编译 / 测试失败时：**代码改动 MUST 保留**（不自动回滚，供用户裁决），**制品 MUST 按写前快照回滚**，技能暂停并报告失败证据与位置；MUST NOT 自动执行 `git checkout` / `git reset --hard` / `git stash`。

#### Scenario: 改写部分失败时回滚

- **WHEN** 改写过程中某个制品写入失败
- **THEN** 技能用改写前的内存快照还原全部已改写制品并报 WARN

#### Scenario: 回滚后停在更新提案阶段

- **WHEN** 制品回滚完成
- **THEN** 技能停在回写阶段，MUST NOT 进入修复环节

#### Scenario: 编译或测试失败时制品回滚、代码保留

- **WHEN** 修复完成后编译检查或受影响测试失败
- **THEN** 代码改动保留在工作区，制品回滚到写前快照，技能暂停并报告失败命令与失败位置

#### Scenario: 不自动回滚代码

- **WHEN** 上述失败分支被触发
- **THEN** 技能 MUST NOT 执行 `git checkout` / `git reset --hard` / `git stash` 一类自动回滚动作

### Requirement: 新增变更级制品的归档边界

`revision.md` 是变更过程留痕，MUST NOT 登记进 `SPEC_DRIVEN_SCHEMA.artifacts`（`src/core/spec/schema.ts`），因此 MUST NOT 被 `iagent spec status` / `instructions` / `archive` 的主 spec 合并范围收录；它 MUST 随变更目录整体移动进入归档目录（`executeArchive` 的整目录移动语义天然满足）。

#### Scenario: 新增制品不进入主 spec 合并范围

- **WHEN** 核对 `SPEC_DRIVEN_SCHEMA.artifacts` 与归档技能的 delta spec 合并范围
- **THEN** 两表中均无 `revision.md`（`capability-comparison.md` 已随能力移除，同样不在两表中）

#### Scenario: 归档时随变更目录整体移动

- **WHEN** 变更归档执行
- **THEN** `revision.md` 随变更目录整体移动到 `openspec/changes/archive/` 下，内容不变


## ADDED Requirements

### Requirement: 读取既有提案与实现作为修订基线

前置校验通过后，技能 SHALL **读取**既有变更的提案制品与现有实现作为修订基线，MUST NOT 整体复制、MUST NOT 新建变更、MUST NOT 生成新提案。

读取面 SHALL 至少覆盖：`proposal.md`、`specs/**/spec.md`、`design.md`（存在时）、`tasks.md`、变更目录 `exploration.md`（存在时）；实现面通过 CodeGraph 主通道与 `Read` / `Grep` 定位变更涉及的符号。读取结果 SHALL 以「制品声明 vs 实现事实」两栏形式落入偏差定位结论，逐条带 `文件:行` 证据。

#### Scenario: 读取既有制品而非复制

- **WHEN** 前置校验通过
- **THEN** 技能读取活动区变更目录内的既有制品与实现，变更目录树不发生任何结构性变化（无新目录、无副本）

#### Scenario: 读取结论带证据

- **WHEN** 技能产出偏差定位结论
- **THEN** 每条结论带 `文件:行` 或制品章节锚点；无证据的条目 MUST NOT 计入结论

### Requirement: 偏差定位与三出口

技能 SHALL 以「既有提案 ↔ 实际实现 ↔ 用户现象」三方比对完成偏差定位（原「双轨根因定位」的轻量路径），MUST NOT 委派 `iagent_debug`。

定位**无结论**时 SHALL 暂停并给出三出口：① 用户补充证据后继续；② 改用 `iagent-debug` 独立排查；③ 返回不改动。MUST NOT 改写任何制品，MUST NOT 生成回写清单。技能 MUST NOT 把「建议改用 debug」表述为「已委派 debug」。

#### Scenario: 定位成功直接进入方案

- **WHEN** 三方比对得到单一高置信偏差项
- **THEN** 技能产出偏差结论并进入回写清单生成，不额外请求委派任何技能

#### Scenario: 无结论时三出口且不改制品

- **WHEN** 三方比对无法得出高置信结论
- **THEN** 技能暂停并呈现三出口，不写任何制品，不生成回写清单，且不表述为已委派 `iagent_debug`

### Requirement: 内联修复、验证与回归测试补齐

回写成功且分支准入完成后，技能 SHALL **内联**执行实现修复（MUST NOT 委派 `iagent_spec_apply`），并自行执行验证：跑项目编译命令（探测口径与 `iagent_spec_apply` 一致：`compileCheck.command` 显式值优先，否则按构建描述符探测）+ 受影响测试（`[测试]` 任务产出 + 变更涉及文件的既有测试）。

修复涉及**行为变更**时 MUST 补回归测试（`tasks.md` 新增 `[测试]` 任务 + 测试代码）；纯文档 / 注释类改动免补，MUST 在 `revision.md` 条目中说明理由。技能 MUST NOT 产出 `capability-comparison.md` 或任何独立验证报告文件。

#### Scenario: 内联修复与验证

- **WHEN** 回写与分支准入完成
- **THEN** 技能自行改码、跑编译与受影响测试，并把结果写入 `revision.md` 的回归证据行，不委派实现或验证技能

#### Scenario: 行为变更补回归测试

- **WHEN** 修复改变了可观察行为（如输出、命令参数、状态转换）
- **THEN** 修复同时包含回归测试（`tasks.md` `[测试]` 任务 + 测试代码），测试文件出现在受影响的测试面中

#### Scenario: 不产出能力对比制品

- **WHEN** 一次 update 完成
- **THEN** 变更目录内不新增 `capability-comparison.md`

### Requirement: 分支隔离与验证后自动合并

内联实现前 MUST 自查分支准入：运行 `git status --porcelain`，脏工作区 → **⛔ 暂停**（归 `destructive-change`）并呈现三出口（提交已有改动 / stash 后继续 / 取消），MUST NOT 自动 `git stash`、MUST NOT 带脏切换；干净则创建 `iagent/update-<change-name>`（幂等）。无 Git / 非仓库 / detached HEAD → `branchMode=none` + WARN，实现照常。

验证 PASS 且 `branchMode=work-branch` 时 SHALL 自动合并（复用 `src/core/templates/branch-isolation.ts` 的准入与自动合并渲染器），回执携带 `mergeAuthorized` / `mergeResult`；MUST NOT 写入 `## 已确认门`。冲突 → 暂停并列出清单，MUST NOT `git merge --abort`、MUST NOT 声明验证失败。

#### Scenario: 脏工作区不切换

- **WHEN** 分支准入时 `git status --porcelain` 非空
- **THEN** 技能暂停并呈现三出口，MUST NOT 自动 stash、MUST NOT 创建或切换分支

#### Scenario: 验证 PASS 后自动合并

- **WHEN** 验证 PASS 且 `branchMode=work-branch`
- **THEN** 技能自动合并到 `baseBranch`，回执含 `mergeAuthorized: true` 与 `mergeResult`，且不写 `## 已确认门`

#### Scenario: 合并冲突不 abort

- **WHEN** 自动合并产生冲突
- **THEN** 技能暂停并列出冲突文件，不 abort、不 reset，且不声明验证失败

### Requirement: 六步内联编排与结构化回执

技能 SHALL 以**单技能内联编排**承载六个固定步骤，顺序为：① 前置校验 → ② 读取既有提案与实现 → ③ 偏差定位（含三出口）→ ④ 回写清单 + 破坏性改动确认门 + 增量回写 → ⑤ 分支准入 + 内联修复 + 编译与受影响测试 → ⑥ 追加 `revision.md` + 自动合并 + 结构化回执。MUST NOT 重排、跳过或颠倒，MUST NOT 出现任何技能委派。

流程收束时 SHALL 输出结构化阶段回执（`phase` / `status` / `artifact` / `nextAllowed`，来源 `src/core/host-orchestration/protocol.ts` 的 `DEFAULT_RECEIPT_FIELDS`），MUST NOT 以面向用户的会话小结替代回执。

#### Scenario: 六步顺序固定

- **WHEN** 检查技能正文的步骤段序
- **THEN** 依次为六步，无重排、无跳过出口

#### Scenario: 输出结构化回执

- **WHEN** 流程收束
- **THEN** 技能输出含 `phase` / `status` / `artifact` / `nextAllowed` 的结构化回执

#### Scenario: 全程无技能委派

- **WHEN** 检查技能正文与 `allowedTools`
- **THEN** 正文不出现委派 `spec-apply` / `spec-verify` / `test` / `debug` 的动作，白名单不含 `Skill(...)`

### Requirement: 零依赖与零委派面

`DEPS['spec-update']` 与 `CONDITIONAL_DELEGATIONS['spec-update']` MUST 均不存在 —— 改造后 `spec-update` 正文不委派任何技能（实现、验证、测试均内联），因此 MUST NOT 注入 `spec-apply` / `spec-verify` / `test` / `debug` 任一项；宿主编排的委派派生（`deriveOrchestrationDelegations`）与 Pi 的 `allowed_subagents` 生成 MUST NOT 为 `spec-update` 产出任何条目，`spec-update` 退出编排技能面。

#### Scenario: spec-update 不触发任何注入

- **WHEN** 用户 `workflows` 仅含 `spec-update` 且不含 `spec-apply` / `spec-verify` / `test` / `debug`
- **THEN** `resolveWorkflows(['spec-update'])` 的 `injected` 为空数组，生效集只有 `spec-update`

#### Scenario: 委派面与依赖面同时为空

- **WHEN** 比对 `DEPS` / `CONDITIONAL_DELEGATIONS` / 派生委派表与 `spec-update` 正文
- **THEN** 三张表均无 `spec-update` 键，正文委派集合为空，二者一致（无死引用、无冗余项）

## REMOVED Requirements

### Requirement: 已归档变更的复活复制

**Reason**: 「整体复制已有提案再修订」正是本次要移除的重路径；归档目录只读是项目硬约束，复制出的平行变更还会产生「同一功能的两个提案身份」。改为阻断并提示新建变更提案。

**Migration**: 需要继续演进已归档变更时，用 `/iagent:spec-propose` 新建变更；确需在原件上修订时，由用户手工把目录移回 `openspec/changes/`（技能 MUST NOT 自动执行该动作）。既有 `update-<原名>-<YYYYMMDD>` 目录不受影响，可继续作为普通活动变更使用。

#### Scenario: 原复活复制路径不再存在

- **WHEN** 对已归档变更执行 update
- **THEN** 技能阻断并提示新建提案，不产生任何副本目录

#### Scenario: 既有 update-* 目录不受影响

- **WHEN** 历史上已生成 `update-<原名>-<YYYYMMDD>` 目录
- **THEN** 改造后的技能把它们视为普通活动变更，可正常读取与修订

### Requirement: 双轨根因定位与降级委派

**Reason**: 改造后不再委派 `iagent_debug`（技能零委派）。原「轻量定位 → 无结论降级委派 debug」改为「三方差异定位 → 无结论时呈现三出口（补充证据 / 用户自行改用 debug / 返回）」。能力语义由 ADDED「偏差定位与三出口」承接。

**Migration**: 需要 `iagent-debug` 的深度根因分析时，用户可直接调用 `/iagent:debug`；`spec-update` 只负责提案修订通道，不承担根因排查。

#### Scenario: 不再降级委派 debug

- **WHEN** 三方差异定位无结论
- **THEN** 技能呈现三出口，不委派 `iagent-debug`，不改任何制品

### Requirement: 再实现优化与能力测试对比

**Reason**: 原 Requirement 同时绑定「委派 `spec-apply` 做再实现」与「产出 `capability-comparison.md` + 委派 `spec-verify` 做三维度验证」两件事，二者本次都被移除：实现与验证改为内联（见 ADDED「内联修复、验证与回归测试补齐」），修复前后证据由 `revision.md` 的回归证据行承载。

**Migration**: 需要「修复前后能力表现对比」时，直接在 PR 描述或 `revision.md` 条目中记录；既有变更目录中的 `capability-comparison.md` 保留不动，归档时随目录整体移动。

#### Scenario: 不再产出能力对比制品

- **WHEN** 改造后的 update 完成一次修订
- **THEN** 变更目录不新增 `capability-comparison.md`

#### Scenario: 不再委派实现与验证技能

- **WHEN** 检查改造后的 update 正文与白名单
- **THEN** 不含委派 `iagent_spec_apply` / `iagent_spec_verify` 的动作与条目

### Requirement: 四环节编排形态与结构化回执

**Reason**: 四环节（探索分析 → 更新提案 → 再实现优化 → 能力测试对比）绑定的是委派式修复闭环；改造后为六步内联编排。能力语义由 ADDED「六步内联编排与结构化回执」承接，回执字段不变。

**Migration**: 步骤编号与名称在技能正文中已更新；结构化回执的四个字段（`phase` / `status` / `artifact` / `nextAllowed`）保持兼容。

#### Scenario: 四环节形态不再存在

- **WHEN** 检查改造后的技能正文
- **THEN** 不出现「四环节」编排段，步骤为六步内联

### Requirement: 依赖注入与随装补全

**Reason**: `spec-update` 正文已零委派，`spec-apply` / `spec-verify` / `test` / `debug` 不再是其依赖；继续注入会形成指向未使用技能的多余安装并改变默认安装集语义。

**Migration**: 依赖关系的当前形态见 ADDED「零依赖与零委派面」；用户若仍需 apply / verify / test / debug，可显式在 `workflows` 中选择或在 `iagent init` 时勾选。

#### Scenario: spec-update 不再注入任何技能

- **WHEN** 用户 `workflows` 仅含 `spec-update`
- **THEN** 生效集只有 `spec-update`，无注入项
