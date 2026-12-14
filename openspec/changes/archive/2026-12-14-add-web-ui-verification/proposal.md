## Why

`iagent_test` 目前只有**单元测试（Unit）**与**功能级测试（Functional）**两个测试层级（`src/core/templates/workflows/test.ts:769`），两者的断言点都止于代码调用边界：单元层 Mock 全部外部依赖，功能层走接口入口与可观测结果。**没有任何一层能验证「页面在真实浏览器里点下去会发生什么」**——表单能否提交、按钮点击后是否出现预期元素、路由跳转是否落到正确页面，这些只有把应用真跑起来、在浏览器里操作才能判定的行为，当前完全落在测试体系之外。

同时，项目初始化（`iagent_project_init`）的前置环境检查只覆盖 Git（`src/core/templates/workflows/project-init.ts:208`），没有为「浏览器自动化」准备任何环境。即便补上 UI 层，缺了运行时（浏览器 + 驱动）也只能判定为不可用。

ego lite（`citrolabs/ego-lite`）是面向 AI Agent 的 Chromium 浏览器，Agent 经其 `ego-browser` 运行时以 `ego-browser nodejs` 执行内联 JS 完成 snapshot / fill / click / wait / navigate / capture。它的定位正好是「agent 面的浏览器运行时」，比引入 Playwright 一类测试框架更贴合本工具「技能由 agent 驱动」的形态。

**为什么是现在**：测试技能的三层结构（语言 schema × 测试层级）刚在上一轮变更中稳定下来，测试层级枚举是新增层的低成本落点；越晚加，测试证据、白名单与一致性门的耦合面越大。而 ego lite 尚无任何接入，检测内核（`src/core/dependencies.ts`）已有成熟的「检测 + 报告」骨架可扩展。

## What Changes

- **`iagent_test` 新增第三个测试层级「UI 自动操作层」**：与 Unit / Functional 并列，在真实浏览器中执行导航、填表、点击与可见结果断言，产出逐条「步骤 / 操作 / 预期 / 实际 / 证据」记录。MUST NOT 与单元层混在同一目录与运行命令（FIRST 原则冲突：单元用例毫秒级、不依赖网络与浏览器）。
- **新增配置项 `testGate.uiVerification`**（`.iagent/config.yaml`，缺省 `false`）：仅当 `tasks.md` 含 `[UI测试]` 任务或项目显式开启时执行；web 前端项目（`frontend-app` / `web-fullstack` / `legacy-web`）在初始化与测试技能中提示可启用。
- **UI 层经 ego lite 的 `ego-browser` 执行**：技能只调用 `ego-browser skill` 读取与安装版本匹配的使用指南并按其操作，MUST NOT 在本仓库复制指南正文（避免与上游版本漂移）。
- **`iagent init` 的依赖报告新增 ego lite 行**：只做检测与报告（`已就绪` / `未安装（由 project-init 引导）`），MUST NOT 新增交互式提问、MUST NOT 静默安装。
- **`iagent_project_init` 新增 Step 0.5「ego lite 环境检查」**：检测 → 缺失且平台受支持（macOS / Windows）→ 呈现 ⛔ 安装确认门（`destructive-change`，展示官方下载 / 安装步骤）→ 确认后引导安装并复检 → 拒绝 / 不支持 / 失败记 WARN 并继续。Linux 无官方构建，判为不支持并记 WARN。
- **白名单新增共享常量 `EGO_BROWSER_CLI`（`Bash(ego-browser:*)`）**，落 `src/core/templates/tool-whitelist.ts`，`iagent_test` 与 `iagent_project_init` 插值引用。
- **测试证据契约扩展**：`test-report.md` 允许追加「UI 自动操作层」小节（步骤级证据），汇总行 `**summary**:` 口径不变。

破坏性变更：**无**。`testGate.uiVerification` 缺省 `false`，既有项目行为完全不变；UI 层为新增层级，不改变 Unit / Functional 的判定与语义；依赖报告与 project-init 新增步骤均为非阻断扩展。

## Capabilities

### New Capabilities

- `web-ui-verification`: UI 自动操作层的触发条件、执行协议（经 `ego-browser`）、证据形态（agent 驱动 + 逐条记录）与失败二分（环境不可用不阻断 / 范围内断言失败阻断）。
- `ego-lite-bootstrap`: ego lite 的检测与安装引导——CLI 依赖报告只读呈现、`project-init` Step 0.5 的安装确认门、平台判定、拒绝与失败的非阻断处置。

### Modified Capabilities

- `test-generate`: 测试层级路由的取值由「单元 / 功能级」扩展为三层，新增 UI 层的判定与执行指导。
- `test-evidence-gate`: 测试证据文件契约接受 UI 层的步骤级证据小节，汇总行口径不变。
- `tool-call-whitelist`: 新增 `Bash(ego-browser:*)` 共享常量与两条消费技能的白名单条目。

## Impact

### Impact Analysis

| 符号 | 位置 | 直接上游影响 | 波及的测试面 | 改动要求 |
| :--- | :--- | :--- | :--- | :--- |
| `TestGateConfig` / `DEFAULT_TEST_GATE` / `parseTestGate` / `resolveTestGate` | `src/core/project-config.ts:302-357` | `resolveProjectConfig`、`config show`、`spec-apply` §8.11 | `test/project-config.test.ts`、`test/test-evidence-gate.test.ts` | 新增 `uiVerification: boolean` 字段与解析（缺省 false，非法回退 + WARN） |
| `resolveProjectConfig` 渲染 | `src/commands/config.ts:115` | `iagent config show` 文本输出 | `test/config-command.test.ts` | 输出行补 `uiVerification=` |
| `DependencyReport` / `ensureDependencies` / `renderDependencyReport` | `src/core/dependencies.ts:50-206` | `src/cli/index.ts:240`、`iagent init` 输出 | `test/dependencies.test.ts` | 新增 `egoBrowser` 子项（`ok` / `missing` / `skipped`）与报告行，只检测不安装 |
| `getProjectInitSkillTemplate` Step 0 | `src/core/templates/workflows/project-init.ts:208-229` | 生成技能正文 | `test/templates.test.ts`、`test/allowed-tools.test.ts` | 新增 Step 0.5（ego lite 检查 + `destructive-change` 门 + 平台判定 + 复检）；`allowedTools` 增 `EGO_BROWSER_CLI` |
| `getTestSkillTemplate` 1.3 测试层级路由 | `src/core/templates/workflows/test.ts:769-786` | 生成技能正文、command 派生版 | `test/skill-size-budget.test.ts`、`test/template-consistency.test.ts` | 层级取值扩为三层 + UI 层执行协议段；`allowedTools` 增 `EGO_BROWSER_CLI` |
| `EGO_BROWSER_CLI` | `src/core/templates/tool-whitelist.ts`（新增） | 两个模板插值 | `test/allowed-tools.test.ts` | 新增共享常量，MUST NOT 逐模板手写 `Bash(ego-browser:*)` |
| `getSpecApplyChangeSkillTemplate` §9 测试执行门 | `src/core/templates/workflows/spec-apply.ts:506-512` | 生成技能正文 | `test/templates.test.ts` | 测试门放行口径补 UI 层二分（环境不可用 WARN 放行 / 范围内失败阻断） |
| `TASKS_TEMPLATE` 任务标签说明 | `src/core/spec/templates/index.ts:124-135` | 全部 propose 生成 | `test/templates.test.ts` | 任务标签说明补 `[UI测试]` 子标注 |

### 直接影响的文件

- `src/core/project-config.ts`: `TestGateConfig` 增 `uiVerification` 与解析 / 默认值 / 非法回退
- `src/commands/config.ts`: `config show` 输出行
- `src/core/dependencies.ts`: ego lite 检测子项与报告渲染
- `src/core/templates/tool-whitelist.ts`: 新增 `EGO_BROWSER_CLI`
- `src/core/templates/workflows/project-init.ts`: Step 0.5 环境检查段
- `src/core/templates/workflows/test.ts`: 测试层级路由扩为三层 + UI 执行协议
- `src/core/templates/workflows/spec-apply.ts`: §9 测试门 UI 层放行口径
- `src/core/spec/templates/index.ts`: tasks 标签说明补 `[UI测试]`
- `test/project-config.test.ts` / `test/dependencies.test.ts` / `test/allowed-tools.test.ts` / `test/templates.test.ts`: 覆盖新字段、新子项、新常量与新增正文

### 向后兼容

无破坏性变更。`testGate.uiVerification` 缺省 `false`，存量项目行为不变；既有 `testGate.autoGenerate` 解析与语义不动。依赖报告为追加行，既有 `codegraph` 两行不变。`project-init` 的 Step 0.5 全程非阻断，Git 检查与后续扫描步骤顺序不变。UI 层为新增层级，Unit / Functional 的判定规则、语义与证据口径完全保留。
