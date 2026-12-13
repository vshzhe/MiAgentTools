## ADDED Requirements

### Requirement: 归档收尾的 docs 对账

`iagent_spec_archive` SHALL 在探索记忆同步（4.7）之后、变更目录移动之前执行一次 **docs 对账**（步骤 4.8），使 `docs/project/` 知识文档与 `AGENTS.md` 的机械可核项与当前代码保持一致。

对账范围 SHALL 只含四份文件：`docs/project/README.md`、`docs/project/architecture/技术框架.md`、`docs/project/modules/模块与功能点.md`、`AGENTS.md`。其余 `docs/project/**` 路径（`database/`、`api/`、`security/`）MUST NOT 进入对账范围。

对账深度 SHALL 限于可机械验证项：

- CLI 顶层命令数（`iagent --help` 实测）
- 测试文件数（`test/*.test.ts`）与 vitest 用例数
- 模块清单与命令清单的条目名集合
- 本次变更新增的公共能力条目（命令 / 模块 / 技能模板）

对账 MUST NOT 执行全量语义重扫，MUST NOT 重跑 `iagent_project_init` 的语义扫描步骤。

对账 SHALL 幂等：实测值与文档一致、且本次变更未引入文档未记录的新条目时，MUST NOT 改写文件内容（含时间戳与格式）。

对账失败或文件不可读时 SHALL 记 WARN 并继续归档，MUST NOT 阻断。

人工域标记区间（`<!-- 人工域:开始 -->` 与 `<!-- 人工域:结束 -->`）内的内容 MUST 逐字保留；文档不含该标记时按普通文本处理，MUST NOT 因此报错。

#### Scenario: 数字漂移被修正

- **WHEN** 归档时实测测试文件数为 112，而 `docs/project/README.md` 声明 109
- **THEN** 4.8 SHALL 把该数字更新为 112
- **AND** 其余章节 SHALL 逐字保留

#### Scenario: 新增能力条目被补录

- **WHEN** 本次变更新增了 CLI 命令或模块，而 `docs/project/modules/模块与功能点.md` 未记录
- **THEN** 4.8 SHALL 补齐对应条目
- **AND** 条目 SHALL 带 `文件:行` 证据锚点

#### Scenario: 无差异时零改动

- **WHEN** 归档时实测值与文档全部一致且无新增能力条目
- **THEN** 4.8 MUST NOT 改写任何文件
- **AND** MUST NOT 仅因「核对过」而更新时间戳

#### Scenario: docs/project 不存在

- **WHEN** 项目从未运行过 `project-init`，`docs/project/` 不存在
- **THEN** 4.8 SHALL 记 WARN 并跳过
- **AND** MUST NOT 创建 `docs/project/` 目录或文件

#### Scenario: 对账失败不阻断归档

- **WHEN** 文档文件不可读或实测命令失败
- **THEN** 4.8 SHALL 记 WARN
- **AND** 归档 SHALL 继续执行，MUST NOT 因此中止

#### Scenario: 人工域逐字保留

- **WHEN** 目标文档含人工域标记区间
- **THEN** 区间内内容 MUST 逐字保留
- **AND** 仅区间外的机械项可被更新

#### Scenario: AGENTS.md 只补不改

- **WHEN** 本次变更新增了模块，而 `AGENTS.md` 的仓库地图未列出
- **THEN** 4.8 SHALL 补充该模块条目
- **AND** MUST NOT 改写既有守则句子的措辞

### Requirement: 归档写入面白名单

`iagent_spec_archive` 的写入面 SHALL 逐条列举允许写入的路径，MUST NOT 使用目录通配：

- `openspec/specs/**`（既有）
- `openspec/CONTEXT.md`（既有）
- 归档根入口 `openspec/changes/archive/ARCHIVE-INDEX.md`（既有，仅月份链接与全局统计）
- 当月月度索引 `openspec/changes/archive/ARCHIVE-INDEX-YYYY-MM.md`（既有，纯追加）
- `docs/project/README.md`（新增）
- `docs/project/architecture/技术框架.md`（新增）
- `docs/project/modules/模块与功能点.md`（新增）
- `AGENTS.md`（新增）

`openspec/changes/**` 只允许整目录移动，MUST NOT 改写其中任何文件的既有内容。

#### Scenario: 白名单外路径不被写入

- **WHEN** 归档判定某 `docs/project/security/安全规范.md` 需要更新
- **THEN** 该路径不在写入面白名单内，MUST NOT 被写入
- **AND** 差异 SHALL 记 WARN 并留给人工处理

#### Scenario: 不使用目录通配

- **WHEN** 审阅归档技能的写入面约束
- **THEN** 该约束 SHALL 逐条列举文件路径
- **AND** MUST NOT 出现 `docs/project/**` 一类通配
