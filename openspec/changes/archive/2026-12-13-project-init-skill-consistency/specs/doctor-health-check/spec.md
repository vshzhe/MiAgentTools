## ADDED Requirements

### Requirement: 只读体检报告双向声明漂移

`iagent doctor` SHALL 同时报告两个方向的声明漂移：

- `missing-project-skill`（既有）：声明存在但文件缺失
- `skill-declaration-drift`（新增）：`.iagent/skills/` 存在未声明的技能文件

两条 finding 的 severity SHALL 为 warning；`doctor` MUST NOT 修改任何文件。两类漂移的判定 MUST 复用 `declarationAudit`（`project-skill-declaration-audit` 的单一实现），MUST NOT 另立判定。

#### Scenario: 报告未声明文件
- **WHEN** `.iagent/skills/extra.md` 存在但未声明
- **THEN** doctor SHALL 输出 `skill-declaration-drift` warning，消息含文件名
- **AND** 退出汇总 SHALL 计入 warning 数

#### Scenario: 无漂移时不报告
- **WHEN** 声明集与磁盘集一致
- **THEN** doctor SHALL NOT 输出上述两类 finding

#### Scenario: 只报不修
- **WHEN** doctor 检出任一方向的漂移
- **THEN** 命令 MUST NOT 修改 `.iagent/config.yaml` 或任何技能文件

#### Scenario: 对账基础设施失败
- **WHEN** `declarationAudit` 因读取失败不可得
- **THEN** doctor SHALL 记 info 并跳过该检查，MUST NOT 使整体体检失败
