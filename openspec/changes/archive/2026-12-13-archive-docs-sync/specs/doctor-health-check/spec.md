## ADDED Requirements

### Requirement: 体检口径与归档对齐口径的边界

`iagent doctor` 的「文档事实与实测一致」与归档的「docs 对账」SHALL 共用同一机械项定义（CLI 命令数 / 测试文件数与用例数 / 模块与命令清单），但两者定位不同：

- **体检口径（doctor）**：只读检查，发现不一致时输出 finding，MUST NOT 修改任何文件。
- **归档对齐口径（archive / bulk-archive）**：在归档收尾主动对齐，可写入白名单内的文档。

归档的 docs 对账 MUST NOT 被实现为调用 `runDoctor` 并据其结果写文件；两者的机械项定义可各自维护，但 SHOULD 保持一致。

#### Scenario: doctor 只报不改

- **WHEN** `iagent doctor` 检出文档数字与实测不一致
- **THEN** SHALL 输出 finding
- **AND** MUST NOT 修改 `docs/project/**` 或 `AGENTS.md`

#### Scenario: 归档主动对齐

- **WHEN** 归档执行 docs 对账并检出数字不一致
- **THEN** SHALL 在白名单内改写该数字
- **AND** 该行为与 doctor 的只读定位不冲突（两者口径不同）
