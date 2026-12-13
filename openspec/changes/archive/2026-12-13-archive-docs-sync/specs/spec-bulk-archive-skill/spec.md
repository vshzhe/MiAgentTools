## ADDED Requirements

### Requirement: 批量归档的批后单点 docs 对账

`iagent_spec_bulk_archive` SHALL 在全部变更归档完成后，由主代理执行一次 **docs 对账**（与 `iagent_spec_archive` 的 4.8 同一口径）。

并行归档单元 MUST NOT 各自写入 `docs/project/**` 或 `AGENTS.md` —— 多单元并发写同一份文档会互相覆盖。

对账时机 SHALL 为：全部变更的目录移动完成后、归档索引维护完成前，或索引维护完成后紧接执行（与既有 a.5 CONTEXT 同步的串行化同构）。

对账失败 SHALL 记 WARN 并继续，MUST NOT 阻断批量归档。

docs 对账的写入面 SHALL 与 `iagent_spec_archive` 完全一致：`docs/project/README.md`、`docs/project/architecture/技术框架.md`、`docs/project/modules/模块与功能点.md`、`AGENTS.md` 四份可在批后单点写入，其余 `docs/project/**` 仍排除。

#### Scenario: 多个变更归档后统一对账

- **WHEN** 一次批量归档 3 个变更，其中 1 个新增了 CLI 命令
- **THEN** 全部变更归档完成后 SHALL 执行一次 docs 对账
- **AND** 新增命令 SHALL 被补录到 `docs/project/modules/模块与功能点.md`

#### Scenario: 并行单元不写文档

- **WHEN** 批量归档的并行单元完成各自的归档动作
- **THEN** 该单元 MUST NOT 写入 `docs/project/**` 或 `AGENTS.md`
- **AND** 文档写入 SHALL 全部发生在批后单点

#### Scenario: 对账失败不阻断整批

- **WHEN** 批后单点的 docs 对账失败
- **THEN** SHALL 记 WARN
- **AND** 批量归档 SHALL 照常完成，MUST NOT 因此回滚已归档的变更

#### Scenario: 批后单点在主代理执行

- **WHEN** 批量归档全部变更完成
- **THEN** docs 对账 SHALL 由主代理执行
- **AND** MUST NOT 委派给并行归档单元

#### Scenario: 写入面与单变更归档一致

- **WHEN** 审阅批量归档的写入面
- **THEN** 其允许写入的 docs 路径 SHALL 与 `iagent_spec_archive` 完全一致
- **AND** 其余 `docs/project/**` SHALL 仍被排除
