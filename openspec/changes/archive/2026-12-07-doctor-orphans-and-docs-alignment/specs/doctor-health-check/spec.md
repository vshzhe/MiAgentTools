## ADDED Requirements

### Requirement: 孤儿判定以生效 workflow 集为唯一判据

`iagent doctor` 的孤儿检查 SHALL 与 `iagent init` / `iagent update` 使用**同一判据**：以 `resolveWorkflows(config?.workflows).workflows` 得到的生效 workflow 集（用户配置或默认集 + 依赖注入补全，D1）作为 `scanReconcileOrphans` 的第二参。

判据 MUST NOT 使用工具 id 列表（`resolveActiveTools(...).map(t => t.value)`）；工具 id 与 workflow id 分属两个命名空间，混用会把全部已装产物判为孤儿。

`config.yaml` 缺失时 SHALL 回退**默认集**（`resolveWorkflows(undefined)`），MUST NOT 回退空集（D2）—— 空集会让全部产物被误判为孤儿。

诊断出口保持不变：诊断码 `orphan-artifacts`、严重级别 `info`、`fix: 'iagent update'`，消息中给出总数与前三个样例路径。

#### Scenario: 已装且属于生效集的产物不判孤儿

- **WHEN** 项目 config 的 `workflows` 含 `spec-apply`，且 `.claude/skills/iagent-spec-apply/` 存在
- **THEN** `iagent doctor` MUST NOT 为该产物产出 `orphan-artifacts`

#### Scenario: 非生效集产物判为孤儿

- **WHEN** 项目 config 的 `workflows` 不含 `migration`，而 `.claude/skills/iagent-migration/` 存在
- **THEN** `iagent doctor` SHALL 把它计入 `orphan-artifacts` 并以 info 级报告

#### Scenario: config 缺失时回退默认集

- **WHEN** 项目无 `.iagent/config.yaml`，且存在属于默认集的已装技能（如 `project-init`）
- **THEN** 该技能 MUST NOT 被判孤儿；仅默认集之外的产物计入孤儿

#### Scenario: 与 init 及 update 口径一致

- **WHEN** 同一项目上分别运行 `iagent doctor` 与 `iagent init`
- **THEN** 两者报告的不在生效集产物集合 SHALL 一致（doctor 为 `info`，init 为提示列表），MUST NOT 出现 doctor 单方面多报

### Requirement: 文档事实与实测一致

`docs/project/` 五类文档与 `AGENTS.md` / `README.md` 中可机械核对的数字与清单（命令数、子命令清单、测试文件数与用例数、模块清单）SHALL 与本轮实测一致（D4）。对齐 MUST 采取**增量更新**：只改已实证过期的条目，保留既有章节结构、证据锚点（`文件:行`）风格与人工域说明（D3），MUST NOT 整体重写。无法实证的条目 SHALL 标「未确认」，MUST NOT 臆测。

#### Scenario: 命令数与帮助输出一致

- **WHEN** 文档声明 CLI 命令数量
- **THEN** 该数字 SHALL 等于 `iagent --help` 的顶层命令数（当前 15，不含 `help` 自身）

#### Scenario: 测试规模与仓库一致

- **WHEN** 文档声明测试文件数或用例数
- **THEN** 该数字 SHALL 来自本轮实测（`ls test/*.test.ts` 与 vitest 运行输出）

#### Scenario: 保留既有结构与人工域

- **WHEN** 对已存在的 `docs/project/*.md` 执行增量对齐
- **THEN** 未过期章节 SHALL 逐字保留，MUST NOT 因对齐而删除既有证据锚点或重排章节
