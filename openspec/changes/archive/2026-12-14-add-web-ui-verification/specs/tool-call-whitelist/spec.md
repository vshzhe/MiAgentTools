## ADDED Requirements

### Requirement: ego-browser 白名单条目

白名单共享常量模块 SHALL 提供 `EGO_BROWSER_CLI`，取值为 `Bash(ego-browser:*)`，与既有 `CODEGRAPH_CLI` / `GIT_CLI` 同级同形态。

正文确有 `ego-browser` 调用的技能 MUST 经该常量插值引用，MUST NOT 手写字面量。授权面 MUST 仅限 `ego-browser` 子命令，MUST NOT 扩大为 `Bash(*)`。

#### Scenario: 共享常量存在且形态正确

- **WHEN** 读取 `src/core/templates/tool-whitelist.ts`
- **THEN** `EGO_BROWSER_CLI` 的取值 SHALL 恰为 `Bash(ego-browser:*)`

#### Scenario: 消费技能经常量插值

- **WHEN** 审阅 `iagent_test` 与 `iagent_project_init` 的模板源码
- **THEN** 两者 SHALL 以 `${EGO_BROWSER_CLI}` 形式引用，MUST NOT 出现该字符串字面量

#### Scenario: 不扩大授权面

- **WHEN** 任一技能声明 ego-browser 白名单
- **THEN** 取值 MUST NOT 为 `Bash(*)` 或含通配扩展的等价形态
