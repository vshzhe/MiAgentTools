## ADDED Requirements

### Requirement: UI 自动操作层可执行与不可执行的条件

`iagent_test` SHALL 在测试层级路由中提供「UI 自动操作层」，与单元测试、功能级测试并列。该层在**真实浏览器**中对 web 应用执行页面级操作（导航、填表、点击、等待、可见结果断言），并产出可逐条核对的步骤级证据。

UI 层 MUST 同时满足以下条件才执行；任一不满足时 MUST 记录不执行结论与依据，MUST NOT 静默跳过：

1. 项目形态为 web 前端（`frontend-app` / `web-fullstack` / `legacy-web`，取自扫描基线 `projectType`）；
2. `.iagent/config.yaml` 的 `testGate.uiVerification` 为 `true`，或 `tasks.md` 中存在 `[UI测试]` 任务；
3. `ego-browser` 运行时可用；
4. 被测应用可访问（dev server 已启动或可启动）。

判定依据 MUST 写入测试报告的 UI 小节，使「未执行」与「执行后通过」可区分。

#### Scenario: 条件齐备时执行 UI 层

- **WHEN** 项目为 web-fullstack、`testGate.uiVerification=true`、`ego-browser` 可用且 dev server 可访问
- **THEN** 技能 SHALL 执行 UI 自动操作层，逐条记录「步骤 / 操作 / 预期 / 实际 / 证据」

#### Scenario: 非 web 项目不执行

- **WHEN** 项目 `projectType` 为 `cli-tool` / `library` / `backend-service`
- **THEN** 技能 MUST 记录 UI 层 `not-applicable` 与形态依据，MUST NOT 要求 ego lite，MUST NOT 生成浏览器操作步骤

#### Scenario: 开关关闭且无显式任务时不执行

- **WHEN** 项目为 web 前端但 `testGate.uiVerification=false` 且 `tasks.md` 不含 `[UI测试]` 任务
- **THEN** 技能 MUST 记录「UI 层未启用」并提示可开启，MUST NOT 执行浏览器操作

#### Scenario: 运行时缺失时不执行

- **WHEN** 条件 1、2 满足但 `ego-browser` 不可用
- **THEN** 技能 MUST 记录 `blocked` 与缺失原因（含 project-init 安装引导指向），MUST NOT 伪造成通过

#### Scenario: 应用不可访问时不执行

- **WHEN** `ego-browser` 可用但 dev server 未启动且项目未声明启动方式
- **THEN** 技能 MUST 记录 `blocked` 与「应用不可访问」原因，MUST NOT 把未执行表述为通过

### Requirement: UI 层开关配置

`.iagent/config.yaml` 的 `testGate` 段 SHALL 支持 `uiVerification` 布尔字段，解析规则与既有 `autoGenerate` 同构：

- 段缺失或字段缺失 → 取默认值 `false`；
- 值为 `true` / `false` → 采用该值；
- 其它取值 → 回退默认值 `false` 并记 WARN（含原值），MUST NOT 静默接受、MUST NOT 令整段解析失败。

`iagent config show` SHALL 在 `testGate` 输出行同时展示 `autoGenerate` 与 `uiVerification` 的生效值。

#### Scenario: 缺省关闭

- **WHEN** `.iagent/config.yaml` 无 `testGate` 段或无 `uiVerification` 字段
- **THEN** 生效值 SHALL 为 `false`，且不产生 WARN

#### Scenario: 显式开启

- **WHEN** `testGate.uiVerification` 写为 `true`
- **THEN** 生效值 SHALL 为 `true`

#### Scenario: 非法值回退并告警

- **WHEN** `testGate.uiVerification` 写为 `yes` / `1` / 空值等非法取值
- **THEN** 生效值 SHALL 回退 `false` 并记 WARN（含原值），MUST NOT 令该段其它字段解析失败

### Requirement: UI 层执行协议

UI 层 SHALL 经 ego lite 的 `ego-browser` 运行时执行：

1. 先运行 `ego-browser skill` 获取与安装版本匹配的使用指南；
2. 按其输出执行页面导航、元素定位、输入、点击与等待；
3. 以页面可见结果（元素存在、文本内容、URL、可见状态）作为断言依据，MUST NOT 以「命令退出码为 0」替代断言；
4. 每个步骤记录「操作 / 预期 / 实际 / 证据（快照或截图引用）」。

技能正文 MUST NOT 内联 ego-browser 的工具签名或参数细节——版本相关内容一律由 `ego-browser skill` 的输出承担。`ego-browser skill` 报未知命令（安装版本过旧）时 MUST 记录 WARN 并按官方指引询问用户是否升级，MUST NOT 静默继续。

#### Scenario: 读取版本匹配指南

- **WHEN** UI 层开始执行
- **THEN** 技能 SHALL 先运行 `ego-browser skill` 并按输出操作，MUST NOT 使用正文中硬编码的工具调用形态

#### Scenario: 安装版本过旧

- **WHEN** `ego-browser skill` 返回未知命令
- **THEN** 技能 MUST 记录 WARN，询问用户后按官方指引升级，失败时记 `blocked` 并结束该层

#### Scenario: 断言之依据为可见结果

- **WHEN** 完成一次填表并提交
- **THEN** 断言 MUST 检查提交后的可见结果（如成功提示元素、目标 URL、列表新增行），MUST NOT 仅以操作命令无错误作为通过依据

### Requirement: UI 层证据形态与边界

UI 层证据 SHALL 写入既有测试证据通道 `test-report.md` 的独立小节，逐行给出「步骤 / 操作 / 预期 / 实际 / 证据」。汇总行 `**summary**:` 的口径 MUST 保持不变。

UI 层 MUST NOT：

- 与单元 / 功能级测试混在同一目录或同一运行命令（FIRST 原则：单元用例毫秒级、不依赖网络与浏览器）；
- 自动清除浏览器 Cookie / 缓存 / 站点存储（部分清除会波及整个浏览器 profile）；
- 把凭据、Token、用户数据写入制品或证据文件；需要登录态时只使用用户已在 ego lite 中建立的会话；
- 生成独立可复跑测试脚本（该层形态为 agent 驱动 + 证据）。

#### Scenario: 证据小节写入测试报告

- **WHEN** UI 层执行完成（无论通过或失败）
- **THEN** `test-report.md` MUST 含 UI 小节与逐条步骤记录，且 `**summary**:` 行格式不变

#### Scenario: 需要登录时不写凭据

- **WHEN** 被测页面需要登录
- **THEN** 技能 MUST 使用 ego lite 中已有的会话或记录 `blocked` 交由用户处理，MUST NOT 把账号口令写入证据文件

#### Scenario: 不清除浏览器状态

- **WHEN** UI 操作因缓存或 Cookie 导致断言失败
- **THEN** 技能 MUST 记录失败与原因并交由用户决定，MUST NOT 自动执行清除缓存 / Cookie 的命令
