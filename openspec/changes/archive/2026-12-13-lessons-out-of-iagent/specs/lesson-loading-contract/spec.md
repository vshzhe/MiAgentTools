## ADDED Requirements

### Requirement: 教训库落点与入库性

教训库 SHALL 落在 `docs/lessons/<topic>.md`，使教训条目可随仓库分发与团队共享。

`docs/` 已被仓库纳管，该落点 MUST NOT 依赖修改 `.gitignore`（MUST NOT 新增 `.iagent/lessons/` 的放行规则）。

教训库与规则三层（`always` / `phase` / `onDemand`）是两套体系：`iagent rules --json` 的输出形状 MUST NOT 因本次落点变更而改变，教训 MUST NOT 并入规则三层。

#### Scenario: 新增教训写入新落点

- **WHEN** 执行 `iagent lessons add --topic <t> ...`
- **THEN** 条目 SHALL 写入 `docs/lessons/<t>.md`
- **AND** 返回的 `path` 字段 SHALL 为 `docs/lessons/<t>.md`

#### Scenario: 落点可入库

- **WHEN** 用 `git check-ignore` 检查 `docs/lessons/<topic>.md`
- **THEN** SHALL 不被任何忽略规则命中（`docs/` 已纳管）

#### Scenario: 规则三层不受影响

- **WHEN** 执行 `iagent rules --json`
- **THEN** 输出 SHALL 仍只含 `always` / `phase` / `onDemand` 三类规则源
- **AND** MUST NOT 出现教训库路径

### Requirement: 教训库一次性迁移

系统 SHALL 提供 `migrateLessonsToDocs(projectRoot)`，把 `.iagent/lessons/*.md` 逐 topic 迁移到 `docs/lessons/`。

迁移 MUST 内置于 `iagent init` 与 `iagent update`，并位于**配置读取之前**（与既有旧装机迁移同一前置纪律），以免旧路径产物被 reconcile 判为孤立。

迁移 SHALL 幂等：源目录不存在时直接返回；目标文件已存在时 MUST NOT 覆盖。

迁移 MUST NOT 重新序列化条目内容 —— 整文件搬运，逐字保持。

迁移失败（读取 / 写入 / 删除失败）SHALL 记 WARN 并保留源文件，MUST NOT 阻断 `init` / `update`。

#### Scenario: 逐 topic 迁移

- **WHEN** `.iagent/lessons/` 下有 3 个 topic 文件且 `docs/lessons/` 为空
- **THEN** 3 个文件 SHALL 逐个搬移到 `docs/lessons/`
- **AND** 内容 SHALL 逐字不变
- **AND** 源文件 SHALL 被删除

#### Scenario: 目标已存在不覆盖

- **WHEN** `docs/lessons/a.md` 已存在且 `.iagent/lessons/a.md` 也有内容
- **THEN** `docs/lessons/a.md` MUST NOT 被覆盖
- **AND** SHALL 记 WARN 并保留两侧（列出 topic 与路径）

#### Scenario: 幂等

- **WHEN** 对同一项目重复执行迁移
- **THEN** 源目录已不存在时 SHALL 直接返回，不产生任何写入

#### Scenario: 迁移失败不阻断

- **WHEN** 迁移过程中读取或写入失败
- **THEN** SHALL 记 WARN 并保留源文件
- **AND** `iagent init` / `iagent update` SHALL 继续执行

### Requirement: 过渡期读取回退

`readLessonStore` SHALL 在 `docs/lessons/` 中缺失某 topic 时，回退读取 `.iagent/lessons/` 的同名文件（若存在），并记 WARN 提示迁移。

回退 MUST NOT 影响 `docs/lessons/` 中已存在 topic 的读取结果（新位置优先）。

#### Scenario: 未迁移的旧教训仍可读

- **WHEN** 某 topic 只存在于 `.iagent/lessons/` 而 `docs/lessons/` 无同名文件
- **THEN** `readLessonStore` SHALL 返回该 topic 的条目
- **AND** SHALL 记 WARN 提示运行 `iagent update` 迁移

#### Scenario: 新位置优先

- **WHEN** 同一 topic 在 `docs/lessons/` 与 `.iagent/lessons/` 同时存在
- **THEN** SHALL 只读取 `docs/lessons/` 的版本
- **AND** MUST NOT 合并两侧条目
