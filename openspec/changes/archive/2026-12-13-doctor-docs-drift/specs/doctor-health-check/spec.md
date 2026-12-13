## ADDED Requirements

### Requirement: doctor 的 docs 机械事实漂移检查

`iagent doctor` SHALL 新增 `docs` 检查面，对 `docs/project/README.md`、`docs/project/architecture/技术框架.md`、`docs/project/modules/模块与功能点.md` 与 `AGENTS.md` 中的机械事实声明做只读比对，不一致时输出 `docs-fact-drift` warning。

可核对的机械事实 SHALL 限于**可确定性复算**的三项：

- `commandCount`：CLI 顶层命令数
- `testFileCount`：`test/**/*.test.ts` 文件数
- `templateCount`：内置技能模板数

`iagent doctor` MUST NOT 核对测试**用例数** —— 该值需实际运行 vitest，且 `it.each` 使静态计数不准；健康检查 MUST NOT 为核对一项数字而启动测试进程。

命令数 SHALL 由命令层注入（`src/core/` MUST NOT 依赖 `src/cli/` 或 `src/commands/`）。未注入时该检查 SHALL 记 `docs-check-skipped`（info）并跳过，MUST NOT 猜测命令数。

该检查 MUST NOT 修改任何文件；`docs-fact-drift` 为 warning 级，MUST NOT 改变 `DoctorReport.ok` 语义。

#### Scenario: 检出测试文件数漂移

- **WHEN** 文档声明 113 个测试文件而实测为 114
- **THEN** doctor SHALL 输出 `docs-fact-drift` warning，消息含声明值与实测值
- **AND** `fix` SHALL 指向归档 docs 对账

#### Scenario: 数值一致时不报

- **WHEN** 全部机械事实声明与实测一致
- **THEN** doctor MUST NOT 输出 `docs-fact-drift`

#### Scenario: 只报不改

- **WHEN** doctor 检出 docs 漂移
- **THEN** 体检前后文档内容 MUST 完全一致

#### Scenario: 未注入命令数时跳过

- **WHEN** 调用方未提供 `commandCount`
- **THEN** SHALL 输出 `docs-check-skipped`（info）
- **AND** MUST NOT 据猜测值判定漂移

#### Scenario: 文档缺失时降级

- **WHEN** `docs/project/` 不存在（项目未运行过 project-init）
- **THEN** SHALL 输出 `no-docs-claims`（info）
- **AND** MUST NOT 视为缺陷

#### Scenario: warning 不阻断体检

- **WHEN** 存在 docs 漂移
- **THEN** `DoctorReport.ok` SHALL 保持为 `true`（无 error）
- **AND** 退出码 SHALL 为 0

### Requirement: 命令数清单单一来源

`doctor` 的 docs 检查所用命令数 SHALL 与 CLI 顶层命令注册同源，MUST NOT 另立第二份命令清单。

该同源关系 SHALL 由测试断言守护（`listIagentCommandNames()` 与 `buildProgram()` 的顶层命令集合逐一相等）。

#### Scenario: 命令清单与 CLI 注册一致

- **WHEN** 测试比对 `listIagentCommandNames()` 与 `buildProgram().commands`
- **THEN** 两者（排除 `help`）SHALL 完全相等

#### Scenario: 不硬编码命令数

- **WHEN** 审阅 `doctor` 的 docs 检查实现
- **THEN** 命令数 SHALL 由命令清单长度派生
- **AND** MUST NOT 出现硬编码的数字字面量
