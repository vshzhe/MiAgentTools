## ADDED Requirements

### Requirement: skills 段声明条目的受守护移除

`skills:` 段 SHALL 支持逐条移除（`removeSkillFromConfig`），与既有逐条追加（`registerSkillInConfig`）对称：

- 只删除目标条目行，MUST NOT 删除角色组头（组可因移除而变空）
- 写回 MUST 走逐行段替换，`skills:` 段外的注释、空行与未知配置段 MUST 逐字保留
- MUST NOT 重新序列化 YAML
- 目标名称未声明时 SHALL 返回未变更（幂等，不报错）

#### Scenario: 移除单条声明
- **WHEN** 对 `backend: [backend-design, backend-implement]` 移除 `backend-design`
- **THEN** 结果 SHALL 为 `backend: [backend-implement]`
- **AND** 其它角色组、注释与未知段 SHALL 逐字保留

#### Scenario: 移除后组为空时保留组头
- **WHEN** 对 `backend: [backend-design]` 移除 `backend-design`
- **THEN** `backend:` 组头 SHALL 保留，条目列表为空
- **AND** MUST NOT 删除该组

#### Scenario: 移除未声明名称幂等
- **WHEN** 移除一个不在 `skills:` 段的名称
- **THEN** 配置文件内容 SHALL 保持不变

### Requirement: 声明对账输出与受守护移除命令

`iagent skills` SHALL 在既有 `--json` / `--phase` / `--scope` / `--dimension` / `--sync-coverage` / `--score` 之外新增 `--prune <names>` 选项（受守护语义见 `project-skill-declaration-audit` 的「受守护的声明移除命令」）。

`--json` 输出 SHALL 在既有 `groups` 与 `coverage` 之外新增顶层 `declarationAudit` 对象（`{ missing: [{role,name}], undeclared: [{name,path}] }`）。既有 `groups[].entries[]` 字段 MUST NOT 删除或改变语义。筛选态（`--phase` / `--scope` / `--dimension`）下 `declarationAudit` 的**计算**按全量进行；输出口径与 `coverage` 一致（筛选态不输出整体判定）。

#### Scenario: 输出声明对账
- **WHEN** 执行 `iagent skills --json` 且存在 1 条缺失声明
- **THEN** 输出 SHALL 含 `declarationAudit.missing`，长度 1
- **AND** 既有 `groups` / `coverage` 结构 MUST NOT 改变

#### Scenario: 文本模式呈现对账段
- **WHEN** 执行 `iagent skills`（非 JSON）且存在漂移
- **THEN** 输出 SHALL 含「声明对账」段，逐条列出缺失声明与未声明文件

#### Scenario: 按维度筛选仍保持全量对账
- **WHEN** 执行 `iagent skills --json --dimension testing`
- **THEN** `groups` SHALL 只含匹配条目
- **AND** `declarationAudit` SHALL 不输出（与 `coverage` 同口径：筛选态是子集视图）
