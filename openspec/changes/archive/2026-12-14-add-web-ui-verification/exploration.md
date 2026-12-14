# Web 前端自动操作验证 + ego lite 接入探索

## Background

用户原始需求（`/iagent:auto-workflow` 参数）：

> 单元测试增加 web 前端自动操作验证能力，接入 ego lite 浏览器，进行自动化处理，同时把 ego lite 加入初始化 project-init 自动安装，安装时需用户确认

拆解：
1. `iagent_test`（测试生成技能）增加 **Web 前端自动操作验证**能力。
2. 该能力接入 **ego lite** 浏览器（`ego-browser` 运行时）。
3. `iagent_project_init`（项目初始化技能）把 **ego lite** 纳入环境检查 / 安装引导。
4. 安装动作 **必须经用户确认**（不静默安装）。

## 项目规则基线

> 三层范式：always / phase（`--type spec`）/ onDemand；逐源标注相关性。

| 源 | 相关性 | 存在 | 读取 | 关键约束摘要 / 不需要读的理由 |
| :--- | :--- | :--- | :--- | :--- |
| `.iagent/config.yaml` | always | 是 | 已读 | TS 5.9 + Node ≥20.19 ESM + Commander 14 + Vitest 3；本地 CLI（16 命令），无服务端 / 无数据库 / 无 HTTP API；模板 → 生成 → 命令三层；技能模板改动须 `pnpm build && pnpm generate:skills` |
| `AGENTS.md` | always | 是 | 已读 | 修改守则 1（模板后重建快照）、守则 2（白名单三层与共享常量）、守则 3（新增 CLI 命令同步 completion 表）、守则 15（CodeGraph 锁判定单一源）；`allowedTools` 走 `tool-whitelist.ts`，MUST NOT 手写字面量 |
| `CLAUDE.md`（项目根） | always | 否 | 不存在 | 本项目以 `AGENTS.md` 承载项目级约束 |
| `.iagent/rules/spec.md` | phase（`--type spec`） | 是 | 已读 | 变更真源为 Markdown；就绪门 `iagent spec validate --ready`；handoff 包跨阶段只读复用；锚点（`### Impact Analysis` / `### 架构影响` / `### Caller Updates`）必须存在 |
| `.iagent/rules/coding-rules.md` | on-demand | 是 | 已读 | 零猜测；技能 ID 派生走 `skill-id.ts`；模板单一源（command 版派生）；指令引用规范形 `/iagent:<id>`；产物落点走 `command-artifacts.ts`；白名单共享常量；外部进程走 `child-process.ts`；改模板后重建 |
| `.iagent/rules/testing-rules.md` | on-demand | 是 | 已读 | Vitest 3.2.6；全局 setup 沙箱化主目录；单测 20s 超时；外部 CLI 用例注入 runner、不产生真实进程副作用；纯函数内核优先单测 |

**硬约束摘录**（来自上述规则，非探索决策）：
- 技能模板是唯一源，指令版由 `derive-command.ts` 派生，禁止手改派生产物。
- 模板改动后必须 `pnpm build && pnpm generate:skills`。
- 白名单条目必须走 `src/core/templates/tool-whitelist.ts` 共享常量。
- 外部进程调用必须走 `src/core/child-process.ts`，不直接 `shell:true`。
- 测试不得触碰真实主目录；涉及外部 CLI 的用例注入 runner。

## 项目技能基线

`node bin/iagent.js skills --json --phase design` 结果（6 个 project 组维度技能，全部 `exists=true` / `validation.status=ok`）：

| 源 | 维度 | 存在 | 读取 | 完整性 | 关键约束摘要 |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `.iagent/skills/domain.md` | domain | 是 | 已读（摘要） | ok（score 82，2 条 anchor-content 缺陷告警） | 9 类技能类型与 CLI 命令语义；`SKILL_TYPES` 单一源；命令组与模板注册关系 |
| `.iagent/skills/architecture.md` | architecture | 是 | 已读（摘要） | ok | 三层架构：模板层 → 生成层 → 命令层；宿主编排协议与能力协商分离 |
| `.iagent/skills/data-contracts.md` | data-contracts | 是 | 已读（摘要） | ok | Markdown-first；JSON sidecar 只读兼容；指纹（`sourceFingerprint` / `generatedFingerprint`） |
| `.iagent/skills/integration.md` | integration | 是 | 已读（摘要） | ok | 宿主适配器（claude / pi / opencode）；子进程与能力探测边界 |
| `.iagent/skills/testing.md` | testing | 是 | 已读（摘要） | ok | Vitest 用例组织与注入式 runner；模板一致性测试（parity / size budget / allowed-tools） |
| `.iagent/skills/build-release.md` | build-release | 是 | 已读（摘要） | ok | tsc 构建；`generate:skills` 快照；版本判定走 `version-bump.ts` |

覆盖缺口：`coverage` 字段未在 `--json --phase design` 输出中返回（技能枚举与覆盖矩阵分离，`--sync-coverage` 才落盘）。**非阻断**。

## 提示词基线 (Prompt Baseline)

**原始提示词**（未经改写）：

> 单元测试增加web前端自动操作验证能力，接入ego lite浏览器，进行自动化处理，同时把ego lite加入初始化project-init自动安装，安装时需用户确认

**确认后的提示词基线**（1.1.2 门已确认，经批量 1 逐项裁决）：

> 1. 在 `iagent_test` 的**测试层级路由**中新增「**UI 自动操作层**」，与既有「单元 / 功能级」并列：项目为 web 前端形态且被显式触发时，以真实浏览器完成导航、填表、点击与可见结果断言，逐条产出「步骤 / 操作 / 预期 / 实际 / 证据」。
> 2. 该层经 **ego lite** 的 `ego-browser` 运行时执行；技能只读取 `ego-browser skill` 输出的**版本匹配指南**，不复制其正文。
> 3. `iagent_project_init` Step 0 增加 **ego lite 环境检查**：检测 → 缺失呈现 ⛔ 安装确认门（`destructive-change`，展示官方下载 / 安装步骤，**不静默安装**）→ 确认后引导并复检 → 拒绝或失败记 WARN 继续。CLI `iagent init` 只检测并在依赖报告中呈现，不新增交互式提问。
> 4. 非 web 项目 / 无 GUI / 未安装 → UI 层 `not-applicable` 或 `blocked` 并留痕，不阻断实现与归档。
> 5. 触发开关：`testGate.uiVerification` 缺省 `false`，仅 `tasks.md` 含 `[UI测试]` 任务或显式开启时执行；web 项目中提示可启用。

| 维度 | 判定 | 说明 |
| :--- | :--- | :--- |
| 目标 Goal | ⚠️ | 「单元测试增加」与「Web 自动操作验证」是不同测试层级，需确认是扩展 `iagent_test` 的层级路由还是新增独立技能 |
| 对象 Object | ✅ | `iagent_test` 技能 + `iagent_project_init` 技能 / `iagent init` 依赖检测 |
| 范围 Scope | ⚠️ | 是否含浏览器测试代码生成、执行、证据落盘；是否覆盖非 web 项目 |
| 约束 Constraints | ⚠️ | ego lite 无 winget / npm 包，只有 GUI 安装器 + onboarding 注册 PATH，自动化程度需确认 |
| 验收 Acceptance | ⚠️ | 未给出可验证的完成标准（生成什么、跑什么、留什么证据） |
| 歧义 Ambiguity | ⚠️ | 「自动安装」在 GUI 安装器约束下只能做到「检测 + 确认门 + 引导」，需用户裁决 |

## 功能流程图

```mermaid
flowchart TD
    subgraph A[CLI 入口：iagent init 依赖检测（只报告，不安装）]
        N1[N1 进入依赖检测] --> N2{N2 ego-browser 可用?}
        N2 -- 是 --> N3[N3 报告已就绪]
        N2 -- 否 --> N3[N3 报告未安装 / 由 project-init 引导]
    end

    subgraph B[project-init Step 0.5：ego lite 环境与安装引导]
        N4[N4 检测 ego-browser] --> N5{N5 已安装?}
        N5 -- 是 --> N8[N8 复检运行时探针]
        N5 -- 否 --> N6{N6 平台受支持?}
        N6 -- mac / win --> N7[N7 ⛔ 安装确认门 destructive-change]
        N6 -- linux / 其他 --> N9[N9 记 WARN 跳过 ego 能力]
        N7 -- 拒绝 --> N9
        N7 -- 确认 --> N10[N10 引导官方安装器 + GUI onboarding]
        N10 --> N8
        N8 -- 通过 --> N11[N11 记录已就绪]
        N8 -- 失败 --> N9
    end

    subgraph C[iagent_test：UI 自动操作层判定]
        N12[N12 读 testGate.uiVerification] --> N13{N13 项目为 web 前端形态?}
        N13 -- 否 --> N17[N17 UI 层 not-applicable]
        N13 -- 是 --> N14{N14 开关开启或含 UI测试 任务?}
        N14 -- 否 --> N17
        N14 -- 是 --> N15{N15 ego-browser 可用 + dev server 可达?}
        N15 -- 否 --> N17
        N15 -- 是 --> N16[N16 读 ego-browser skill 指南]
        N16 --> N18[N18 执行页面操作并逐条记证据]
        N18 --> N19[N19 写 test-report.md 的 UI 小节]
    end

    subgraph D[spec-apply：测试门消费]
        N20[N20 读 test-report.md 的 summary 行] --> N21{N21 UI 层结论}
        N21 -- 环境不可用 --> N22[N22 WARN 放行]
        N21 -- 范围内断言失败 --> N22[N22 阻断并回实现]
        N21 -- 全部通过 --> N22[N22 放行]
    end
```

| 节点 | 操作 | 触发条件 | 证据位置 | 异常路径 |
| :--- | :--- | :--- | :--- | :--- |
| N1 | CLI init 进入依赖检测 | 执行 `iagent init` 且未传 `--no-deps` | `src/cli/index.ts:240` | — |
| N2 | 检测 `ego-browser` 可用性 | N1 完成 | `src/core/dependencies.ts:73`（复用 `isCommandAvailable`） | 探测异常 → `failed` + WARN → N3 |
| N3 | 渲染依赖报告（新增 ego lite 行） | N2 任一结果 | `src/core/dependencies.ts:193` | — |
| N4 | 技能内检测 `ego-browser` | project-init Step 0.5 | `[新建]` project-init.ts Step 0.5，复用 `src/core/dependencies.ts` 检测内核 | 检测失败 → WARN → N9 |
| N5 | 判定已安装 | N4 完成 | `[新建]` | — |
| N6 | 判定平台是否受支持 | N5 为否 | 官方 `references/install.md`（仅 macOS / Windows） | 平台未知 → N9 |
| N7 | 呈现 ⛔ 安装确认门（`destructive-change`） | N6 为 mac / win | 范式 `src/core/templates/workflows/project-init.ts:214` | 用户拒绝 → N9 |
| N8 | 复检运行时探针 | N5 是或 N10 完成 | 官方 `install-windows.md`（`ego-browser nodejs -e ...`） | 探针失败 → 记 WARN → N9 |
| N9 | 记 WARN 并跳过 ego 能力 | 拒绝 / 不支持 / 失败 | `[新建]` | — |
| N10 | 引导官方安装器 + onboarding | N7 确认 | 官方 `install.md` / `install-windows.md`（仅 `lite.ego.app` / `cdn.ego.app`） | 安装中断 → N9 |
| N11 | 记录 ego lite 已就绪 | N8 通过 | `[新建]` | — |
| N12 | 读 `testGate.uiVerification` | `iagent_test` 进入层级路由 | `src/core/project-config.ts:319`（新增字段） | 字段非法 → WARN + 回退 false |
| N13 | 项目形态判定（web 前端） | N12 完成 | `src/core/project-type.ts`（`frontend-app` / `web-fullstack` / `legacy-web`） | 判定失败 → 视作非 web → N17 |
| N14 | 判定是否触发 UI 层 | N13 为是 | `[新建]`（tasks.md `[UI测试]` 任务或开关） | — |
| N15 | 环境可用性判定 | N14 为是 | `[新建]`（`ego-browser` + dev server 探测） | 不可用 → N17 |
| N16 | 读取 `ego-browser skill` 指南 | N15 为是 | 官方 `skills/ego-browser/SKILL.md`（只读输出，不复制正文） | 版本过旧（unknown command）→ 记 WARN + 按官方指引询问升级 |
| N17 | 记录 not-applicable / 未启用 / blocked | N13 / N14 / N15 否 | `[新建]`，口径对齐 `src/core/templates/workflows/spec-apply.ts:506` | — |
| N18 | 执行页面操作并逐条记证据 | N16 完成 | `[新建]`（步骤 / 操作 / 预期 / 实际 / 证据） | 断言失败 → N19 记 fail |
| N19 | 写 `test-report.md` 的 UI 小节 | N18 完成 | 证据口径 `src/core/templates/workflows/spec-apply.ts:506` | 写盘失败 → WARN，MUST NOT 伪造成通过 |
| N20 | 测试门读 `**summary**:` 行 | apply 测试门 | `src/core/templates/workflows/spec-apply.ts:506` | 缺失 / 不可解析 → 阻断 |
| N21 | 判定 UI 层结论 | N20 完成 | `[新建]` | — |
| N22 | 放行 / 阻断 | N21 分支 | `src/core/templates/workflows/spec-apply.ts:506` 的既有语义 | 范围内失败 → 回实现（≤3 重试） |

> N2 与 N4 共用 `src/core/dependencies.ts` 的检测内核（D8 单一源）；N7 门形态与既有 Git 安装门逐条对齐，不新增门类型。

**纸迹三项校验**：`## Decisions` 非空（D1-D8）✅；`## 术语表` 非空（4 条）✅；`## 架构决策` 写「无 ADR」并已复核三条件 —— 本组决策均为可逆的配置 / 流程选择（开关缺省值、检测落点、证据形态），脱离上下文不令人意外，不满足「难以逆转 + 令人意外 + 真实权衡」三者同时成立 ✅

**流程最终确认门**：以上流程图与节点清单即流程基准，待你确认后作为 propose / verify 的节点覆盖锚点。

## Codebase Findings

### Discovered Files

- `src/core/dependencies.ts`: `ensureDependencies` 依赖自检与自动安装（当前仅 codegraph CLI + 用户级 MCP 注册），`--no-deps` 跳过，runner 注入便于测试。是 ego lite 检测最自然的落点。
- `src/commands/init.ts`: 初始化命令；依赖报告由 `src/cli/index.ts:240` 在 init 流程中打印。
- `src/cli/index.ts:240`: `const deps = ensureDependencies(process.cwd(), { skip: options.deps === false });` → 依赖检测接入点。
- `src/core/templates/workflows/project-init.ts`: 项目初始化技能；Step 0 已有「前置环境检查（Git，非阻断）+ ⛔ 安装确认门」的成熟范式（`destructive-change` 门，展示将执行的确切命令，确认后执行、拒绝记 WARN 继续）。
- `src/core/templates/workflows/test.ts`: 测试生成技能；阶段一已有「语言/框架检测 → schema 路由」与「测试层级路由（Unit / Functional）」，是新增 UI/E2E 层级的自然落点；当前无任何浏览器 / E2E 内容。
- `src/core/templates/tool-whitelist.ts`: 白名单共享常量（`CODEGRAPH_MCP` / `CODEGRAPH_CLI` / `GIT_CLI` / `SUBAGENT_DISPATCH` / `skillDelegation`）。新增 `Bash(ego-browser:*)` 必须在此新增常量。
- `src/core/templates/workflows/spec-apply.ts` §8.11 / §9: 自动补测子阶段与测试执行门，消费 `test-report.md` 的 `**summary**:` 行。
- `src/core/templates/verify-checklist.ts` / `review-dimensions.ts`: 验证清单与审查维度单一源（R2 前端实现），与本次「前端操作验证」可能有交集。
- `test/skill-size-budget.test.ts:193`: `iagent_test: 8938` 冻结基线；**该技能字符数已超 24,000 上限？需核对生成产物**（实测 instructions 8,098 字符，生成后含 frontmatter 约 8.9k，仍在预算内）。
- `test/allowed-tools.test.ts`: 白名单覆盖性测试，含 Skill(...) canonical 校验与星号通配禁令。
- `test/dependencies.test.ts`: 依赖检测测试范式（runner 注入）。

### Identified Symbols

- `ensureDependencies` (`src/core/dependencies.ts:111`): 依赖检测主入口；`DependencyReport` 形状固定，新增 ego 子项会扩展该接口。
- `renderDependencyReport` (`src/core/dependencies.ts:193`): 控制台报告渲染；新子项需在此登记。
- `getTestSkillTemplate` (`src/core/templates/workflows/test.ts:719`): 测试技能模板唯一源。
- `getProjectInitSkillTemplate` (`src/core/templates/workflows/project-init.ts:182`): 初始化技能模板唯一源，Step 0 为 Git 环境检查（可对齐）。
- `CODEGRAPH_MCP` / `GIT_CLI` / `skillDelegation` (`src/core/templates/tool-whitelist.ts`): 白名单共享常量单一源。
- `spawnCommand` (`src/core/child-process.ts`): 子进程执行单一源（外部 CLI 必须走它）。

### Pattern Matches

- **能力探测 + 降级**：CodeGraph 三通道探测 + 锁阶梯（`skipped-*` 留痕）；ego lite 检测应沿用「检测 → 缺失 → 非阻断引导」同构范式。
- **安装确认门**：`project-init` Step 0 Git 安装门（`destructive-change`，展示确切命令，拒绝记 WARN 继续）。
- **注入式 runner**：`dependencies.ts` / `pi-runtime.ts` 均通过 `runner` 注入，测试不产生真实进程。

### 外部事实（爬取 ego-lite 官方仓库 / npm registry，2026-12-14）

- 官方仓库：`citrolabs/ego-lite`（MIT，约 27.8k stars），产品名 **ego lite**，配套 CLI **`ego-browser`**。
- 安装方式（官方 `skills/ego-browser/references/install.md`）：
  - macOS：下载 `.dmg`，拖动安装（`skills/ego-browser/scripts/install.sh` 提供脚本化安装 + 去 quarantine）。
  - **Windows：没有安装脚本**。官方明确要求用户从 <https://lite.ego.app/> 下载 `.exe` 并运行安装器，且需在 GUI 完成 onboarding，onboarding 才把 `ego-browser` 注册到 PATH。
  - 备选：`npx skills add citrolabs/ego-lite`（只安装 Skill，不装浏览器本体）；首次浏览器任务时引导安装。
- 本机现状：`ego-browser` 不在 PATH；`winget search "ego lite"` 无匹配包；npm 无 `ego-browser` 包（只有 `@ego-lite/{dsh,pi,opencode}-plugin` 与社区封装）。
- 运行时用法（官方 `SKILL.md`）：先 `ego-browser skill` 读取与安装版本匹配的使用指南；随后通过 `ego-browser nodejs` 执行内联 JS 调用页面工具（snapshot / fill / click / wait / navigate / capture）。
- Skill 分发：`@ego-lite/pi-plugin` / `@ego-lite/opencode-plugin` / `@ego-lite/dsh-plugin`，`skills/ego-browser/SKILL.md` 是**独立 portable Skill**，不属于 iagent 模板体系。

## Questions

<待 grill 批次 1 回答后填充>

## 术语表 (Term new)

| 术语 | 定义 | 避免使用 |
|------|------|---------|
| Web 前端自动操作验证 | 在真实浏览器中对 web 应用执行页面级操作（导航 / 填表 / 点击 / 断言可见结果）并产出可验证证据的测试层级 | 单元测试（层级不同）、UI 测试（口语） |
| ego lite | 面向 AI Agent 的 Chromium 浏览器产品（`citrolabs/ego-lite`），与人类用户共享登录态，每个 Agent 一个隔离 Space | ego（歧义）、ego 浏览器插件 |
| ego-browser | ego lite 提供的 CLI / 运行时，Agent 通过它执行页面快照与操作 | ego CLI（不存在）、ego-lite CLI |
| 安装确认门 | project-init 在安装外部工具前呈现的 `destructive-change` 类确认门，展示确切命令 / 步骤，拒绝则记 WARN 继续 | 安装提示（非门） |

## 架构决策

无 ADR

## 边界场景

- [x] ego lite 未安装 / 未 onboarding → UI 层 `blocked` + WARN，技能应降级并跳过，MUST NOT 阻断实现与归档。（D6）
- [x] 用户拒绝安装 → 仅记录 WARN + 官方手动安装指引，后续步骤照常。（D3 / D6）
- [x] `ego-browser` 已安装但版本过旧（`ego-browser skill` 报 unknown command）→ 按官方指引**询问后** `ego-browser upgrade`，失败则记录 WARN。
- [x] 项目不是 web 前端（本仓库即 CLI）→ UI 层判定 `not-applicable`，不生成浏览器测试、不要求 ego lite。（D4 / D6）
- [x] 测试环境无 dev server / 无法启动应用 → 记录 `blocked` 原因，MUST NOT 把「未执行」表述为「通过」。（D6）
- [x] Windows / macOS 以外的环境（Linux 未支持）→ 平台判定为不支持，记 WARN 跳过。（D6）
- [x] 与 FIRST 原则冲突：页面操作测试依赖真实浏览器、网络与登录态，不能进单元测试套件；必须作为独立层级并默认关闭。（D4）
- [x] 页面操作中途需要登录或验证码 → 记录 `blocked` + 交由用户交互，MUST NOT 自动清除 Cookie / 缓存「绕过」。（D7）

## Decision Process

### Decision: Web 验证能力归属（待确认）

**Options Considered**:
- Option A：扩展 `iagent_test` 的测试层级路由，新增 UI / E2E 层级（默认对 web 前端项目触发，独立目录与独立运行命令）
- Option B：新建独立技能 `iagent_web_verify`（技能类型需确认，且新增模板 / 命令 / 白名单 / 快照全套）
- Option C：只扩展 `iagent_spec_verify` / `iagent-review`，不碰 `iagent_test`

**Pros/Cons**:
- A：复用既有框架检测、不测闸门、证据与报告机制；改动面最小；与用户「单元测试增加…能力」表述最接近。缺点是 `iagent_test` 字符预算与职责会增长。
- B：职责最清晰；但要新增技能类型 / 命令 / 模板 / 白名单 / parity / 文档对账，成本最高，且与「返回测试证据」的现有门衔接要多一层。
- C：与「单元测试」语义不符，且验证与测试分离会让证据链断裂。

**Chosen**: <待用户确认>

### Decision: ego lite 安装自动化程度（待确认）

**Options Considered**:
- Option A：检测 + ⛔ 安装确认门 + 引导（打开/给出官方下载页与步骤），用户完成 GUI onboarding 后技能复检 `ego-browser`；CLI 层不做静默安装
- Option B：`iagent init` 直接自动下载并运行安装器（Windows 无法静默，且违反「安装需用户确认」）
- Option C：仅检测与 WARN 指引，不设确认门（不满足「自动安装 + 用户确认」）

**Chosen**: <待用户确认，建议 A>

## Decisions

- **D1 能力归属**：Web 前端自动操作验证扩展为 `iagent_test` 的**第三个测试层级「UI 自动操作层」**（与 Unit / Functional 并列），不新建技能、不改 `spec-verify`。理由：复用既有框架检测、不测闸门、测试证据与报告机制；改动面最小；与用户「单元测试增加…能力」的表述一致。
- **D2 执行运行时**：该层经 **ego lite** 的 `ego-browser` 执行。技能只调用 `ego-browser skill` 读取**版本匹配指南**并按指南操作，MUST NOT 在本仓库复制 ego-browser 的工具正文（避免与上游版本漂移，违反单一源原则）。
- **D3 安装落点**：ego lite 的检测与安装引导落在 **`iagent_project_init` 技能 Step 0.5**（位于 Step 0 Git 检查之后、Step 1 读取扫描基线之前；用户已确认单独编号以区分两者失败语义），复用 `⛔ 安装确认门（destructive-change）` 范式。CLI `iagent init` 的 `ensureDependencies` **只做检测与报告**，MUST NOT 新增交互式提问、MUST NOT 静默安装 ego lite。
- **D4 触发开关**：新增 `testGate.uiVerification`，**缺省 `false`**。仅在 `tasks.md` 含 `[UI测试]` 任务或项目显式开启时执行；web 项目（`frontend-app` / `web-fullstack` / `legacy-web`）在项目初始化与测试技能中**提示可启用**。理由：真实浏览器依赖登录态与 dev server，无条件执行破坏可重复性（FIRST 原则）。
- **D5 产出形态**：**agent 驱动 + 逐条证据**，不生成独立可复跑脚本。证据字段固定为「步骤 / 操作 / 预期 / 实际 / 证据（截图或快照引用）」，写入既有测试证据通道（`test-report.md` 追加 UI 层小节）。
- **D6 失败二分**：**环境不可用**（未安装 / 无 GUI / Linux / dev server 未启动 / 用户拒绝安装）→ `not-applicable` 或 `blocked` + WARN，**不阻断**实现与归档；**环境可用但页面操作或断言失败** → 与既有测试门一致，**范围内失败阻断**。
- **D7 凭据与数据边界**：UI 层 MUST NOT 自动清除 Cookie / 缓存 / 站点存储（`references/clearing-state.md` 明确部分清除波及整个 profile）；MUST NOT 把凭据、Token 或用户数据写入证据文件；需要登录态时只使用用户已在 ego lite 中建立的会话。
- **D8 单一源**：新增 `Bash(ego-browser:*)` 白名单常量落 `src/core/templates/tool-whitelist.ts`；ego lite 检测逻辑落 `src/core/dependencies.ts`（供 CLI 报告与技能共同引用），MUST NOT 在技能正文另立第二份检测规则。

## 硬约束

- UI 层 MUST NOT 与单元 / 功能级测试混在同一目录与同一运行命令（FIRST 原则：单元用例毫秒级、不依赖网络与浏览器）。
- `testGate.uiVerification` 缺省值 MUST 为 `false` — source: D4
- CLI `iagent init` MUST NOT 新增 ego lite 的交互式确认或静默安装 — source: D3
- ego lite 安装步骤 MUST NOT 引用官方以外的下载来源（仅 `lite.ego.app` / `cdn.ego.app`） — source: D7
- UI 层 MUST NOT 自动清除浏览器 Cookie / 缓存 / 站点存储 — source: D7
- ego lite 未安装 / 用户拒绝 / 无 GUI 环境时，UI 层 MUST NOT 阻断实现与归档 — source: D6
- 技能正文 MUST NOT 复制 `ego-browser skill` 的工具指南正文，只读官方输出 — source: D2

## Scope Changes

| 变更时间 | 变更类型 | 变更描述 | 原因 |
|---------|---------|---------|------|
| — | — | 暂无 | — |

## Pending (enhanced)

### For Phase 2 Impact Analysis

- `ensureDependencies` (`src/core/dependencies.ts:111`) - Priority: HIGH（ego 检测与报告扩展）
- `renderDependencyReport` (`src/core/dependencies.ts:193`) - Priority: HIGH
- `getTestSkillTemplate` (`src/core/templates/workflows/test.ts:719`) - Priority: HIGH（新增 UI 层级）
- `getProjectInitSkillTemplate` (`src/core/templates/workflows/project-init.ts:182`) - Priority: HIGH（环境检查步骤）
- `tool-whitelist.ts`（新增 `Bash(ego-browser:*)` 常量）- Priority: HIGH
- `test/skill-size-budget.test.ts` 冻结基线 - Priority: MEDIUM（若 `iagent_test` 字符数上涨需登记依据）
- `test/allowed-tools.test.ts` / `dependencies.test.ts` - Priority: MEDIUM（新增断言）

### Security Concerns

- ego lite 使用用户真实登录态与浏览器数据；测试生成不得把凭据写入制品 / 证据文件；`references/clearing-state.md` 明确部分清除操作会波及整个 profile，技能 MUST NOT 自动清 Cookie / 缓存。
- 安装引导必须展示确切来源（官方域名 `lite.ego.app` / `cdn.ego.app`），MUST NOT 引入第三方下载镜像。

### Business Validation

- 用户是否接受「Windows 无静默安装，只能引导下载 + GUI onboarding」这一现实约束。

### Unresolved Decisions

- 能力归属（A/B/C）
- 安装自动化程度（A/B/C）
- UI 层级触发条件与默认开关
- 测试产物目录与证据形态
- 失败策略（WARN / 阻断）
