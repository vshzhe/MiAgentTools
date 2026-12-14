## Context

本工具是**本地 CLI**（`bin/iagent.js`，16 个命令），无服务端、无数据库、无 HTTP API；项目类型判定为 `cli-tool`（`.iagent/scan-baseline.json` 的 `projectType`）。因此本变更**自身的 UI 层永远不触发**——它是为**被初始化 / 被测试的 web 前端项目**准备的能力。

现状架构前提：

- 技能模板是唯一源（`src/core/templates/workflows/*.ts`），斜杠指令由 `derive-command.ts` 派生，改模板后必须 `pnpm build && pnpm generate:skills`（`test/skills-parity.test.ts` 守护）。
- 白名单条目必须走 `src/core/templates/tool-whitelist.ts` 的共享常量（`test/allowed-tools.test.ts` 守护 `Skill(...)` canonical 与星号通配）。
- 外部进程调用必须走 `src/core/child-process.ts`（`spawnCommand`），不得直接 `shell:true`。
- 项目配置的段解析是「极简 YAML 子集 + 非法回退 + WARN」模式（`parseCompileCheck` / `parseTestGate`），MUST NOT 重新序列化 YAML。
- 测试生成技能已有「语言 schema 路由 × 测试层级路由」二维结构，层级枚举是新增层的低成本落点。

### 架构影响

| 受影响模块 | 模块职责 | 本变更的影响 | 断裂风险 |
| :--- | :--- | :--- | :--- |
| `src/core/project-config.ts` | 项目配置段解析（`compileCheck` / `testGate` / `apply`） | `testGate` 增 `uiVerification` 字段，沿用既有解析模式 | 低：纯追加字段；风险在「非法值静默走默认」——按既有模式回退 + WARN |
| `src/core/dependencies.ts` | `iagent init` 的外部依赖检测与报告 | 新增 ego lite 检测子项（只检测不安装） | 中：`DependencyReport` 形状变化会波及 `test/dependencies.test.ts` 与任何按形状断言的调用方——保持既有 `codegraph` 字段不变，仅追加 |
| `src/core/templates/tool-whitelist.ts` | 白名单共享常量单一源 | 新增 `EGO_BROWSER_CLI` | 低：新增常量；风险在逐模板手写字面量——用常量插值 |
| `src/core/templates/workflows/project-init.ts` | 项目初始化技能（语义扫描 + 五类文档 + 维度蒸馏） | 新增 Step 0.5 环境检查段 | 中：技能已接近字符预算上限（`iagent_project_init: 19978`，上限 24000）——新增段必须精简，优先把细则放 `references/` |
| `src/core/templates/workflows/test.ts` | 测试生成技能（schema × 层级） | 层级取值扩为三层 + UI 执行协议段 | 高：字符预算 `iagent_test: 8938` 仍有余量，但该技能是 command 派生版的唯一源——新增段会同时进入 command 版；须把 UI 细则下沉 `references/` |
| `src/core/templates/workflows/spec-apply.ts` | 实现变更（含测试执行门） | §9 消费 UI 层证据的放行口径 | 中：`iagent_spec_apply: 19993` 紧贴上限——只加必要的二分口径，不复制 UI 协议 |
| `src/core/spec/templates/index.ts` | 变更制品模板 | tasks 标签说明补 `[UI测试]` | 低：仅模板注释行；但模板变更会波及 `test/templates.test.ts` 与 `test/doc-anchors.test.ts` |
| `src/commands/config.ts` | `config show` 文本输出 | 补 `uiVerification=` 展示 | 低：纯文本追加 |

依赖方向不变：模板层 → 生成层 → 命令层。`project-config.ts` 不反向依赖模板层；`dependencies.ts` 不依赖 `src/cli` / `src/commands`。

## Goals / Non-Goals

**Goals**:
- 为 web 前端项目提供「真实浏览器操作级」验证能力，并使证据可逐条核对（不是「跑了一下就说通过」）。
- 让 ego lite 成为**可选**运行时：缺失、拒绝安装、平台不支持时全部非阻断。
- 所有新增能力走既有单一源（白名单常量、配置段解析、技能模板、证据契约），不新增第二份真源。

**Non-Goals**:
- 不引入 Playwright / Puppeteer / Selenium 等测试框架依赖（ego lite 是 agent 运行时，不是测试框架）。
- 不生成可复跑测试脚本（探索 D5 已裁决：agent 驱动 + 证据）。
- 不在 `iagent init` 中自动安装 ego lite（`dependencies.ts` 只检测；安装引导归 project-init 的确认门）。
- 不改 `test-report.md` 的汇总行 `**summary**:` 口径（只追加 UI 证据小节）。
- 不把 UI 层做成默认开启（缺省 `false`）。

## Decisions

### DD1: UI 层落 `iagent_test` 的第三个测试层级

- **选择**: 在 1.3「测试层级路由」中把取值从 `Unit | Functional` 扩为 `Unit | Functional | UI`，UI 层复用该技能的框架检测、不测闸门、优先级分级与报告机制。
- **理由**: 用户诉求是「单元测试增加 web 前端自动操作验证能力」，层级扩展正是「测试技能内新增能力」的最小语义映射；新建独立技能会引入新类型、新命令、新模板、新白名单、新快照、新文档对账，成本数倍而收益仅为职责切分。
- **备选**: ① 新建 `iagent_web_verify` 独立技能（被否决：成本高、与 test-report 证据门多一层衔接）；② 只扩展 `iagent_spec_verify`（被否决：与「测试」语义偏离，证据链断开）。

### DD2: 执行协议只读 `ego-browser skill` 输出，不复制指南正文

- **选择**: 技能正文只写「运行 `ego-browser skill` 并按其输出操作」，不内联 snapshot / fill / click 等工具签名。
- **理由**: ego lite 的指南随安装版本变化（官方 SKILL.md 明确「升级后重跑 skill」）。把来自外部的版本相关内容内联进本仓库模板，等于引入一份必然漂移的第二真源，且违反项目「单一源」口径。
- **备选**: 内联一份 ego-browser 工具速查表（被否决：必然与上游版本失配）。

### DD3: 安装引导落 project-init Step 0.5，CLI 只检测

- **选择**: `iagent init` 的 `ensureDependencies` 增 ego 检测并输出报告行；安装确认门与引导落 `iagent_project_init` 的 Step 0.5（与既有 Step 0 Git 检查并列，编号独立）。
- **理由**: CLI `init` 目前无任何交互式提问（`src/cli/index.ts:240` 直接打印报告），加入确认门会改变其非交互契约并影响所有脚本化调用；而 project-init 技能已有成熟的「检测 → `destructive-change` 门 → 引导 → 复检 → 拒绝记 WARN」范式（`project-init.ts:208-229`），复用即可。Step 0.5 而非并入 Step 0：两者失败语义独立（Git 失败不阻断 ego，反之亦然），编号独立使报告更可读。
- **备选**: ① 两处都做（CLI 也加确认门，被否决：破坏 CLI 非交互契约）；② 并入 Step 0 作为子项（被否决：混淆两者失败语义与报告口径）。

### DD4: `testGate.uiVerification` 缺省 `false`

- **选择**: 新增配置项，默认关闭；`tasks.md` 含 `[UI测试]` 任务或项目显式开启时才执行。
- **理由**: UI 层依赖真实浏览器、登录态与 dev server，无条件执行会破坏可重复性（FIRST 原则的 Repeatable），并让每次 apply 都要求预先启动应用。默认关闭 + 显式触发让「想用的人打开、不用的人零成本」。
- **备选**: web 项目默认开启（被否决：破坏既有项目行为，且本工具自身永远不触发却要承担判定成本）。

### DD5: 失败二分 —— 环境不可用不阻断，范围内断言失败阻断

- **选择**: 未安装 / 无 GUI / Linux / dev server 未启动 / 用户拒绝 → `not-applicable` 或 `blocked` + WARN，不阻断；环境就绪但页面操作或断言失败 → 与既有测试门一致，范围内失败阻断并回实现（≤3 重试）。
- **理由**: 与既有测试门「未探测到框架 → not-applicable 放行」「范围内失败阻断」完全同构，不引入第二套判定语义。
- **备选**: 一律不阻断（被否决：断言失败也是失败，放过即失去验证价值）；一律阻断（被否决：缺运行时不应阻断与 UI 无关的实现）。

### DD6: 白名单走共享常量 `EGO_BROWSER_CLI`

- **选择**: `EGO_BROWSER_CLI = 'Bash(ego-browser:*)'` 落 `tool-whitelist.ts`，两个技能插值引用。
- **理由**: 项目规则显式要求（`AGENTS.md` 修改守则 2、`.iagent/rules/coding-rules.md:15`「禁止逐模板手写字面量」）。授权面仅限 `ego-browser` 子命令，不扩大为 `Bash(*)`。
- **备选**: 逐模板写字面量（被否决：违反规则且必然漂移）。

### DD7: 证据形态为 agent 驱动 + 逐条记录，不生成可复跑脚本

- **选择**: UI 层执行后向 `test-report.md` 追加「UI 自动操作层」小节，逐行「步骤 / 操作 / 预期 / 实际 / 证据」；汇总行口径不变。
- **理由**: 探索已裁决（探索 D5）；ego-browser 是 agent 面运行时，生成独立脚本等于绕开 ego lite 并引入第二套断言表达。
- **备选**: 生成 Playwright 脚本（被否决：偏离 ego lite 定位，且需要额外依赖）；两者都要（被否决：工作量与维护成本翻倍）。

### DD8: 平台判定与官方来源约束

- **选择**: 仅 macOS / Windows 视为受支持；安装引导只引用 `lite.ego.app` / `cdn.ego.app` 官方地址；MUST NOT 自动清除 Cookie / 缓存（官方 `clearing-state.md` 明确部分清除波及整个 profile）。
- **理由**: 官方明确 Linux 在 roadmap 未支持；第三方镜像与自动清状态均属安全面风险。
- **备选**: 允许第三方镜像加速下载（被否决：供应链风险）。

## Risks / Trade-offs

| 风险 | 缓解 |
|------|------|
| `project-init` / `spec-apply` 字符数贴近 24,000 上限，新增段可能触发 `test/skill-size-budget.test.ts` | 新增内容按「主文件只留骨架 + 细则下沉 `references/`」组织；UI 协议细则放 `test.ts` 的 `references/ui-automation.md`，project-init 的安装引导细则复用既有「Step 0 门范式 + 一段命令清单」，不展开成长文 |
| ego lite 的上游 CLI 命令 / 行为变化导致技能正文过时 | 正文只依赖两条稳定入口（`ego-browser skill` / `ego-browser nodejs`），版本相关内容全部由 `skill` 输出承担 |
| Windows 无法静默安装，「自动安装」体验落差 | 确认门内明确写出平台差异与需要用户操作的具体步骤，并在报告中标明「本平台需 GUI 完成 onboarding」 |
| 新增 `[UI测试]` 任务标签未被解析器识别为 `kind` | `task-parser.ts` 的 `KNOWN_KINDS` 不含 `UI测试`；本变更不改解析器（`[UI测试]` 作为描述性标签出现在任务行，覆盖判定仍走 `[测试]` 任务），在 design 与 tasks 中显式写明该边界 |
| UI 层证据被误当作「单元测试通过」 | 汇总行口径显式区分：UI 层产出 `status=not-applicable|blocked|fail` 时不得计入单元测试通过数；`test-report.md` 的 UI 小节独立成节 |
| 依赖报告形状变化波及既有测试 | 保持 `codegraph` 字段结构不变，仅追加 `egoBrowser` 字段；既有断言不受影响 |
