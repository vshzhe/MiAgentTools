# Tasks: add-web-ui-verification

> 追溯说明：每个 `[测试]` 任务只持一条 `Spec Ref`，其 `Scenario Ref` 一律写全路径
> （`<capability> / <Requirement> / <Scenario>`），避免多 Spec Ref 下的叶子名歧义。
> 纯约束性 / 依赖真实浏览器的 Scenario 进「不测清单」，不以模板断言冒充运行时验证。

## 1. 配置载体：testGate.uiVerification

- [x] 1.1 [代码] `TestGateConfig` 增 `uiVerification: boolean`，`DEFAULT_TEST_GATE` 置 `false`，`parseTestGate` 识别 `uiVerification` 并按同构规则回退 + WARN [N12]
  - 文件：`src/core/project-config.ts`
  - 验证：`test/project-config.test.ts` 覆盖缺省 false / 显式 true / 非法值回退告警 / 与 autoGenerate 共存
  - Spec Ref：web-ui-verification / UI 层开关配置
  - Scenario Ref：缺省关闭

- [x] 1.2 [代码] `config show` 的 `testGate` 输出行同时展示 `autoGenerate` 与 `uiVerification` [N12]
  - 文件：`src/commands/config.ts`
  - 验证：`test/config-command.test.ts` 断言输出含两字段
  - Spec Ref：web-ui-verification / UI 层开关配置
  - Scenario Ref：显式开启

- [x] 1.3 [测试][单元][P1] 覆盖 `uiVerification` 的三条解析场景与 `config show` 展示 [N12]
  - 文件：`test/project-config.test.ts`、`test/config-command.test.ts`
  - 验证：`pnpm test test/project-config.test.ts test/config-command.test.ts`
  - Spec Ref：web-ui-verification / UI 层开关配置
  - Scenario Ref：web-ui-verification / UI 层开关配置 / 缺省关闭
  - Scenario Ref：web-ui-verification / UI 层开关配置 / 显式开启
  - Scenario Ref：web-ui-verification / UI 层开关配置 / 非法值回退并告警

## 2. 依赖检测：ego lite 运行时

- [x] 2.1 [代码] [N1] `DependencyReport` 增 `egoBrowser` 子项（`ok` / `missing` / `skipped`），`ensureDependencies` 检测 `ego-browser --version`，`renderDependencyReport` 追加报告行 [N2] [N3]
  - 文件：`src/core/dependencies.ts`、`src/cli/index.ts`（`--no-deps` 描述同步）
  - 验证：`test/dependencies.test.ts` 覆盖三种取值与 `--no-deps` 跳过；注入 runner 不产生真实进程
  - Spec Ref：ego-lite-bootstrap / ego lite 运行时检测
  - Scenario Ref：未安装时报告未安装

- [x] 2.2 [测试][单元][P0] 覆盖 ego lite 检测的三条场景（就绪 / 未安装 / 跳过） [N2] [N3]
  - 文件：`test/dependencies.test.ts`
  - 验证：`pnpm test test/dependencies.test.ts`
  - Spec Ref：ego-lite-bootstrap / ego lite 运行时检测
  - Scenario Ref：ego-lite-bootstrap / ego lite 运行时检测 / 已安装时报告就绪
  - Scenario Ref：ego-lite-bootstrap / ego lite 运行时检测 / 未安装时报告未安装
  - Scenario Ref：ego-lite-bootstrap / ego lite 运行时检测 / `--no-deps` 跳过

## 3. 白名单共享常量

- [x] 3.1 [代码] 新增 `EGO_BROWSER_CLI = 'Bash(ego-browser:*)'` 常量与注释 [N16]
  - 文件：`src/core/templates/tool-whitelist.ts`
  - 验证：`test/allowed-tools.test.ts` 断言常量值与两技能引用
  - Spec Ref：tool-call-whitelist / ego-browser 白名单条目
  - Scenario Ref：共享常量存在且形态正确

- [x] 3.2 [测试][单元][P1] 断言 `EGO_BROWSER_CLI` 取值与两技能白名单含该条目、无 `Bash(*)` [N16]
  - 文件：`test/allowed-tools.test.ts`
  - 验证：`pnpm test test/allowed-tools.test.ts`
  - Spec Ref：tool-call-whitelist / ego-browser 白名单条目
  - Scenario Ref：tool-call-whitelist / ego-browser 白名单条目 / 共享常量存在且形态正确
  - Scenario Ref：tool-call-whitelist / ego-browser 白名单条目 / 消费技能经常量插值
  - Scenario Ref：tool-call-whitelist / ego-browser 白名单条目 / 不扩大授权面

## 4. UI 自动操作层：测试技能

- [x] 4.1 [代码] `iagent_test` 1.3 测试层级路由扩为三层，新增 UI 层判定条件与 `references/ui-automation.md` 指引（主文件只留骨架） [N12] [N13] [N14] [N15]
  - 文件：`src/core/templates/workflows/test.ts`
  - 验证：`test/template-consistency.test.ts`、`test/skill-size-budget.test.ts` 通过；`iagent_test` 字符数不超 24000，冻结基线更新需在本任务登记依据
  - Spec Ref：test-generate / 测试层级路由
  - Scenario Ref：判定为 UI 自动操作层

- [x] 4.2 [代码] `iagent_test` 执行协议：先 `ego-browser skill` 取指南、按可见结果断言、逐条记录证据；`allowedTools` 增 `${EGO_BROWSER_CLI}` [N16] [N18]
  - 文件：`src/core/templates/workflows/test.ts`
  - 验证：`test/allowed-tools.test.ts`、`test/template-derivation.test.ts`（command 版派生一致）
  - Spec Ref：web-ui-verification / UI 层执行协议
  - Scenario Ref：读取版本匹配指南

- [x] 4.3 [代码] UI 层边界段：禁止自动清 Cookie / 缓存、禁止写凭据、禁止生成可复跑脚本、不与单元层同目录 [N18]
  - 文件：`src/core/templates/workflows/test.ts`
  - 验证：`test/template-consistency.test.ts` 断言边界语句存在
  - Spec Ref：web-ui-verification / UI 层证据形态与边界
  - Scenario Ref：不清除浏览器状态

- [x] 4.4 [测试][单元][P1] 覆盖测试层级路由的既有两条判定与新增 UI 层判定的模板断言 [N12] [N13] [N14] [N15]
  - 文件：`test/template-consistency.test.ts`
  - 验证：`pnpm test test/template-consistency.test.ts`
  - Spec Ref：test-generate / 测试层级路由
  - Scenario Ref：test-generate / 测试层级路由 / 判定为单元测试
  - Scenario Ref：test-generate / 测试层级路由 / 判定为功能级测试
  - Scenario Ref：test-generate / 测试层级路由 / 项目缺少功能级测试工具链
  - Scenario Ref：test-generate / 测试层级路由 / 判定为 UI 自动操作层
  - Scenario Ref：test-generate / 测试层级路由 / UI 层条件不满足时回落

- [x] 4.5 [测试][单元][P1] 覆盖 UI 层四条判定条件的模板断言（形态 / 开关 / 运行时 / 可访问） [N12] [N13] [N14] [N15] [N17]
  - 文件：`test/template-consistency.test.ts`
  - 验证：`pnpm test test/template-consistency.test.ts`
  - Spec Ref：web-ui-verification / UI 自动操作层可执行与不可执行的条件
  - Scenario Ref：web-ui-verification / UI 自动操作层可执行与不可执行的条件 / 条件齐备时执行 UI 层
  - Scenario Ref：web-ui-verification / UI 自动操作层可执行与不可执行的条件 / 非 web 项目不执行
  - Scenario Ref：web-ui-verification / UI 自动操作层可执行与不可执行的条件 / 开关关闭且无显式任务时不执行
  - Scenario Ref：web-ui-verification / UI 自动操作层可执行与不可执行的条件 / 运行时缺失时不执行
  - Scenario Ref：web-ui-verification / UI 自动操作层可执行与不可执行的条件 / 应用不可访问时不执行

- [x] 4.6 [代码] `TASKS_TEMPLATE` 任务标签说明补 `[UI测试]` 子标注 [N14]
  - 文件：`src/core/spec/templates/index.ts`
  - 验证：`test/templates.test.ts`、`test/doc-anchors.test.ts`
  - Spec Ref：web-ui-verification / UI 自动操作层可执行与不可执行的条件
  - Scenario Ref：开关关闭且无显式任务时不执行

## 5. project-init：ego lite 环境检查

- [x] 5.1 [代码] 新增 Step 0.5「ego lite 环境检查」（检测 → 平台判定 → ⛔ 安装确认门 → 引导 → 复检 → WARN 跳过），`allowedTools` 增 `${EGO_BROWSER_CLI}` [N4] [N5] [N6] [N7] [N8] [N9] [N10] [N11]
  - 文件：`src/core/templates/workflows/project-init.ts`
  - 验证：`test/templates.test.ts` 断言 Step 0.5 存在、门为 `destructive-change`、非阻断语义；`test/allowed-tools.test.ts`
  - Spec Ref：ego-lite-bootstrap / project-init 的 ego lite 环境检查与安装确认门
  - Scenario Ref：未安装且用户确认（Windows）

- [x] 5.2 [代码] Step 0.5 报告口径并入第 12 步摘要；`AGENTS.md` 相关表述同步（如需）
  - 文件：`src/core/templates/workflows/project-init.ts`、`AGENTS.md`
  - 验证：`test/doc-anchors.test.ts`
  - Spec Ref：ego-lite-bootstrap / project-init 的 ego lite 环境检查与安装确认门
  - Scenario Ref：已安装且探针通过

- [x] 5.3 [测试][单元][P1] 覆盖 Step 0.5 的六条场景断言（就绪 / 确认 / 拒绝 / 平台不支持 / 复检失败 / 非阻断） [N4] [N7] [N9]
  - 文件：`test/templates.test.ts`、`test/allowed-tools.test.ts`
  - 验证：`pnpm test test/templates.test.ts test/allowed-tools.test.ts`
  - Spec Ref：ego-lite-bootstrap / project-init 的 ego lite 环境检查与安装确认门
  - Scenario Ref：ego-lite-bootstrap / project-init 的 ego lite 环境检查与安装确认门 / 已安装且探针通过
  - Scenario Ref：ego-lite-bootstrap / project-init 的 ego lite 环境检查与安装确认门 / 未安装且用户确认（Windows）
  - Scenario Ref：ego-lite-bootstrap / project-init 的 ego lite 环境检查与安装确认门 / 未安装且用户拒绝
  - Scenario Ref：ego-lite-bootstrap / project-init 的 ego lite 环境检查与安装确认门 / 平台不支持
  - Scenario Ref：ego-lite-bootstrap / project-init 的 ego lite 环境检查与安装确认门 / 复检失败

## 6. 证据契约与测试门消费

- [x] 6.1 [代码] `test-report.md` 证据契约接受 UI 小节（汇总行口径不变）；`spec-apply` §9 测试门补 UI 层二分口径 [N19] [N20] [N21] [N22]
  - 文件：`src/core/templates/workflows/spec-apply.ts`、`AGENTS.md`（如涉证据口径表述）
  - 验证：`test/templates.test.ts` 断言二分语句；`test/test-evidence-gate.test.ts`
  - Spec Ref：test-evidence-gate / 测试证据文件契约
  - Scenario Ref：UI 层证据追加且汇总行不变

- [x] 6.2 [测试][单元][P1] 覆盖测试证据契约的既有两条场景与新增 UI 三条场景 [N19] [N20] [N21] [N22]
  - 文件：`test/test-evidence-gate.test.ts`
  - 验证：`pnpm test test/test-evidence-gate.test.ts`
  - Spec Ref：test-evidence-gate / 测试证据文件契约
  - Scenario Ref：test-evidence-gate / 测试证据文件契约 / 测试证据产出
  - Scenario Ref：test-evidence-gate / 测试证据文件契约 / 无框架记不适用
  - Scenario Ref：test-evidence-gate / 测试证据文件契约 / UI 层证据追加且汇总行不变
  - Scenario Ref：test-evidence-gate / 测试证据文件契约 / UI 层被阻断时如实记录
  - Scenario Ref：test-evidence-gate / 测试证据文件契约 / UI 层断言失败阻断

## 7. 构建与快照

- [x] 7.1 [代码] `pnpm build && pnpm generate:skills` 重新生成 `skills/` 静态快照并校验 parity
  - 文件：`skills/*`（生成物）、`dist/*`
  - 验证：`test/skills-parity.test.ts`、`test/skill-size-budget.test.ts` 通过
  - Spec Ref：test-generate / 测试层级路由
  - Scenario Ref：判定为 UI 自动操作层

## 8. 版本与文档

- [x] 8.1 [代码] `node bin/iagent.js version bump` 递增版本并写回 `package.json` / `CHANGELOG.md` / `README.md`
  - 文件：`package.json`、`CHANGELOG.md`、`README.md`
  - 验证：`node bin/iagent.js version` 只读复核
  - Spec Ref：ego-lite-bootstrap / ego lite 运行时检测
  - Scenario Ref：已安装时报告就绪

## Caller Updates

| 影响模块 | 承接任务 |
| :--- | :--- |
| `src/core/project-config.ts` | 1.1 |
| `src/commands/config.ts` | 1.2 |
| `src/core/dependencies.ts` | 2.1 |
| `src/core/templates/tool-whitelist.ts` | 3.1 |
| `src/core/templates/workflows/test.ts` | 4.1, 4.2, 4.3 |
| `src/core/templates/workflows/project-init.ts` | 5.1, 5.2 |
| `src/core/templates/workflows/spec-apply.ts` | 6.1 |
| `src/core/spec/templates/index.ts` | 4.6 |

## 不测清单

- web-ui-verification / UI 层执行协议 / 读取版本匹配指南 — 依赖真实 `ego-browser` 与外部浏览器，CI 不可复现；以 4.2 模板断言 + 人工验证承担
- web-ui-verification / UI 层执行协议 / 安装版本过旧 — 需真实旧版运行时，CI 不可复现；以 4.2 模板断言承担
- web-ui-verification / UI 层执行协议 / 断言之依据为可见结果 — 纯约束性语句，由 4.2 模板断言覆盖，无独立可执行行为
- web-ui-verification / UI 层证据形态与边界 / 证据小节写入测试报告 — 由 6.1/6.2 的证据契约断言与 UI 小节结构断言共同承担
- web-ui-verification / UI 层证据形态与边界 / 需要登录时不写凭据 — 纯约束性语句，由 4.3 模板断言覆盖
- web-ui-verification / UI 层证据形态与边界 / 不清除浏览器状态 — 纯约束性语句，由 4.3 模板断言覆盖
