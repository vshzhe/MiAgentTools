## ADDED Requirements

### Requirement: 声明集与磁盘集确定性对账

系统 SHALL 提供纯函数对账，输入声明分组与磁盘文件集合，输出双向差集：

- `missing`：已声明但解析不到文件（`exists=false`），条目含 `role` 与 `name`
- `undeclared`：`.iagent/skills/` 顶层存在但未声明，条目含 `name` 与 `path`

对账实现 MUST 只有一处（`auditSkillDeclarations`），`iagent skills` 与 `iagent doctor` MUST 复用同一实现，MUST NOT 各自实现一套。对账 MUST 不改动任何文件。

#### Scenario: 声明缺失文件
- **WHEN** config 声明 `backend: [backend-design]` 且 `.iagent/skills/backend-design.md` 不存在
- **THEN** `declarationAudit.missing` SHALL 含 `{ role: 'backend', name: 'backend-design' }`
- **AND** `declarationAudit.undeclared` SHALL 为空

#### Scenario: 文件未声明
- **WHEN** `.iagent/skills/foo.md` 存在但 config 未声明 `foo`
- **THEN** `declarationAudit.undeclared` SHALL 含 `{ name: 'foo', path: '.iagent/skills/foo.md' }`
- **AND** `declarationAudit.missing` 中 SHALL NOT 出现 `foo`

#### Scenario: 两侧一致
- **WHEN** 每条声明都能解析到文件，且磁盘文件均已声明
- **THEN** `missing` 与 `undeclared` SHALL 均为空数组

#### Scenario: 无 skills 配置与空目录
- **WHEN** config 不含 `skills:` 段且 `.iagent/skills/` 不存在
- **THEN** 对账 SHALL 返回两个空数组，且 `iagent skills` 退出码为 0，不报错

#### Scenario: 排除 README 等非技能文件
- **WHEN** `.iagent/skills/` 含 `README.md`
- **THEN** 该文件 SHALL NOT 进入 `undeclared`

#### Scenario: 宿主目录命中不算缺失
- **WHEN** `.iagent/skills/x.md` 不存在但 `.claude/skills/x/SKILL.md` 存在
- **THEN** `x` SHALL NOT 出现在 `missing`（按既有路径解析优先级判定存在性）

### Requirement: 受守护的声明移除命令

`iagent skills --prune <names>` SHALL 只允许移除**解析为不存在**的声明条目：

- 名称解析到文件（`exists=true`）→ 拒绝整批、非零退出、不写盘
- 名称未在 `skills:` 段声明 → 拒绝整批、非零退出、不写盘
- 名称全部解析为不存在 → 移除并写回，退出码 0

写回 MUST 走逐行段替换：只删除目标条目行，`skills:` 段外的注释、未知段与其它角色组 MUST 逐字保留；某组因移除而变空时 SHALL 保留组头（不删除组）。

#### Scenario: 移除残留声明
- **WHEN** 声明 `backend-design` 且其文件不存在，执行 `iagent skills --prune backend-design`
- **THEN** 该条目 SHALL 从 `skills:` 段移除
- **AND** 其余条目、注释与其它段 SHALL 逐字保留
- **AND** 退出码 SHALL 为 0

#### Scenario: 拒绝移除有效声明
- **WHEN** 声明 `domain` 且 `.iagent/skills/domain.md` 存在，执行 `iagent skills --prune domain`
- **THEN** 命令 SHALL 拒绝执行，退出码非零
- **AND** `skills:` 段 SHALL 保持不变

#### Scenario: 拒绝移除未声明名称
- **WHEN** 执行 `iagent skills --prune not-declared`
- **THEN** 命令 SHALL 拒绝执行，退出码非零
- **AND** `skills:` 段 SHALL 保持不变

#### Scenario: 混合批次整体拒绝
- **WHEN** 执行 `iagent skills --prune backend-design,domain`（前者缺失、后者有效）
- **THEN** 命令 SHALL 拒绝整批，不写盘
- **AND** 报告 SHALL 指明被拒绝的名称与原因

#### Scenario: 幂等
- **WHEN** 对同一缺失声明连续执行两次 `--prune`
- **THEN** 第二次 SHALL 因「未声明」而拒绝（非零退出）
- **AND** 配置文件 MUST NOT 被再次改写

### Requirement: 声明漂移的非阻断处置约束

对账结论的消费方（`iagent skills` / `iagent doctor` / `project-init`）SHALL 遵守统一处置约束：

- 对账本身 MUST NOT 改动任何文件
- `undeclared` MUST NOT 被自动登记到 `skills:` 段
- `missing` 的移除 MUST 经 `--prune`（受守护）或 `project-init` 第 11 步的逐份确认，MUST NOT 自动执行
- 对账读取失败 SHALL 记 WARN 并继续，MUST NOT 中断调用方主流程

#### Scenario: 对账只读

- **WHEN** 任一消费方执行对账
- **THEN** `.iagent/config.yaml` 与 `.iagent/skills/**` SHALL 内容不变

#### Scenario: 未声明不自动登记

- **WHEN** 对账发现 `undeclared` 非空
- **THEN** 系统 MUST NOT 自动向 `skills:` 段写入条目

#### Scenario: 缺失不自动移除

- **WHEN** 对账发现 `missing` 非空且用户未显式确认
- **THEN** 声明 SHALL 保持原样
