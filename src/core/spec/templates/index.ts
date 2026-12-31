/**
 * 内置 artifact 模板（proposal / specs / design / tasks）。
 *
 * 内容结构对齐 openspec spec-driven 模板（design D5：契约对齐，技能正文仅换命令名）。
 * 模板由 iagent spec instructions 分发给技能正文填充。
 *
 * 验证锚点（`### Impact Analysis` / `### 架构影响` / `### Caller Updates` / `[N<id>]`）
 * 的文本 MUST 来自 `src/core/spec/validation/anchors.ts` 单一源，MUST NOT 在此另写字面量。
 */

import { VERIFY_ANCHORS, renderAnchorHeading } from '../validation/anchors.js';
import {
    NO_RELEVANT_CONSTRAINTS_LITERAL,
    PROJECT_CONSTRAINTS_HEADING,
    PROJECT_GROUNDING_DESIGN_HEADING,
    PROJECT_REVIEWED_SUBHEADING,
} from '../validation/project-grounding.js';

/** 影响面三锚点的三级标题（由单一源渲染） */
const IMPACT_ANALYSIS_HEADING = renderAnchorHeading(VERIFY_ANCHORS.impactAnalysis);
const ARCHITECTURE_IMPACT_HEADING = renderAnchorHeading(VERIFY_ANCHORS.architectureImpact);
const CALLER_UPDATES_HEADING = renderAnchorHeading(VERIFY_ANCHORS.callerUpdates);

export const PROPOSAL_TEMPLATE = `## Why

<!-- 为什么需要这个变更：解决什么问题，为什么是现在 -->

## What Changes

<!-- 变更内容清单：新增能力、修改点、移除项。破坏性变更标注 **BREAKING** -->

## Capabilities

### New Capabilities
<!-- 新增能力，kebab-case 命名，每个能力对应一个 specs/<name>/spec.md -->
- \`<name>\`: <能力简述>

### Modified Capabilities
<!-- 需求发生变化 的既有能力（仅 spec 级行为变化，不含实现细节）。无则留空 -->
- \`<existing-name>\`: <变更的需求>

## Impact

${IMPACT_ANALYSIS_HEADING}

<!-- 必填（验证门 D2/D3 与影响范围一致性检查依赖本小节）：
     逐符号列出影响面 —— 符号 / 位置 / 直接上游影响 / 波及的测试面 / 改动要求。
     无影响分析时可写「无（影响分析未触发）」但 MUST NOT 删除本标题。 -->

| 符号 | 位置 | 直接上游影响 | 波及的测试面 | 改动要求 |
| :--- | :--- | :--- | :--- | :--- |
| \`<symbol>\` | \`<file:line>\` | <调用方 / 依赖方> | <测试文件> | <改什么> |

### 直接影响的文件

- \`<file-path>\`: <变更说明>

<!-- 影响承接（就绪门第 5 判定与 D2/D3 的证据源）：
     本小节与上面的「### Impact Analysis」共同构成影响承接。
     两者至少一个须有非占位条目（符号级影响 / 受影响文件），否则就绪门判 fail。
     MUST NOT 另建独立承接表；影响面推理是镜头而非独立制品（见 divergence.ts 单一源）。 -->

### 向后兼容

<!-- 破坏性变更与迁移策略；无破坏性变更则写"无" -->

${PROJECT_CONSTRAINTS_HEADING}

<!-- 必填（就绪门第 6 判定「项目约束承接」依赖本段）：逐项承接项目知识源
     （README / CLAUDE.md / AGENTS.md / docs/project/** / 项目技能）中与本次变更相关的约束。
     每条约束 MUST 有文档来源与代码证据；文档与代码冲突时以代码为准（状态=代码优先）并记漂移。
     已存在但未产生约束的知识源列入下方「已核对未采用」；确无相关约束时写固定字面量「${NO_RELEVANT_CONSTRAINTS_LITERAL}」。 -->

| id | 约束 | 类别 | 文档来源 | 代码证据 | 状态 | 落点 |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| C1 | \`<项目既有约定 / 复用要求>\` | <数据访问 / 复用 / 契约 / 安全> | \`<path#标题>\` | \`<path:line>\` | <已落实 / 代码优先 / 待建立 / 不适用> | <DD<n> / 任务 id> |

${PROJECT_REVIEWED_SUBHEADING}

- \`<path>\` — <已核对但不采用的理由>
`;

export const SPECS_TEMPLATE = `## ADDED Requirements

### Requirement: <!-- 需求名 -->
<!-- 需求描述：使用 SHALL/MUST 规范语言 -->

#### Scenario: <!-- 场景名 -->
- **WHEN** <!-- 条件 -->
- **THEN** <!-- 预期结果 -->

<!-- 操作类型：ADDED（新能力）/ MODIFIED（行为变化，须含完整更新内容）/ REMOVED（须含 Reason 与 Migration）/ RENAMED（FROM:/TO: 格式） -->
<!-- 硬性约束：每条需求至少一个场景；场景必须精确使用 #### 四级标题 -->
`;

export const DESIGN_TEMPLATE = `## Context

<!-- 架构视角的现状：相关模块、分层与依赖约束。
     MUST NOT 复述 proposal 的 ## Why 背景 —— 此处只写「为什么这样设计」所需的架构前提。 -->

${ARCHITECTURE_IMPACT_HEADING}

<!-- 必填（验证门影响范围一致性检查依赖本小节；无跨切面影响时可写
     「无架构影响」但 MUST NOT 删除本标题）。
     列：受影响模块 / 模块职责 / 本变更对它的影响 / 断裂风险。
     MUST NOT 复制 proposal 的 ### Impact Analysis 符号级影响表 ——
     符号 / 位置 / 上游影响属于 proposal，design 只承接模块级架构视角，
     并在需要时引用 proposal：见 proposal.md 的 ### Impact Analysis。 -->

| 受影响模块 | 模块职责 | 本变更的影响 | 断裂风险 |
| :--- | :--- | :--- | :--- |
| \`<module-path>\` | <职责> | <改什么> | <风险与缓解> |

## Goals / Non-Goals

**Goals**:
- <!-- 本变更要达成什么 -->

**Non-Goals**:
- <!-- 明确不做什么 -->

## Decisions

### DD<N>: <!-- 决策点（设计决策用独立前缀 DD<n>，与探索 D<n> 分域） -->
- **选择**: <!-- 方案 -->
- **理由**: <!-- 为什么这样选 -->
- **备选**: <!-- 被否决的方案与原因 -->

${PROJECT_GROUNDING_DESIGN_HEADING}

<!-- 存在带代码证据或「待建立」的项目约束时必填（就绪门第 6 判定校验）：
     每条 C<n> 必须映射到复用点、影响文件、设计决策 DD<n> 与任务 id。
     不得绕过项目既有封装；确需绕过或新建抽象时在 DD<n> 中写明理由。 -->

| 约束 id | 复用点（symbol / file:line） | 影响文件 | 设计决策 | 任务 id |
| :--- | :--- | :--- | :--- | :--- |
| C1 | \`<symbol / path:line>\` | \`<file>\` | DD1 | 1.1 |

## 实现设计细节

<!-- 按功能点 / 功能流程图节点给出可执行细节；纯文档 / 纯配置变更写「不适用」。
     至少覆盖：调用链、接口与数据结构、复用点、错误与事务、并发/幂等、配置兼容、可观测性、测试策略、实现落点。 -->

| 功能点 / 节点 | 入口 → 出口调用链 | 接口与数据结构 | 复用点 | 错误 / 事务 | 并发 / 幂等 | 配置 / 兼容 | 可观测性 | 测试策略 | 实现落点 |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| <功能点 / N1> | <调用链> | <契约> | <既有封装或 [新建]> | <处理> | <处理> | <处理> | <日志/指标> | <测试点> | <file> |

## Risks / Trade-offs

| 风险 | 缓解 |
|------|------|
| <!-- 风险 --> | <!-- 缓解措施 --> |
`;

export const TASKS_TEMPLATE = `# Tasks: <change-name>

<!-- 任务类型标签（并列四类）：
     [代码] 实现代码 / [测试] 测试代码 / [DB脚本] 数据库脚本 / [使用说明] 补充文档（默认产出至 attachments/）
     [测试] 子标注：层级 [单元]/[功能] + 优先级 [P0]/[P1]/[P2]，形如 \`- [ ] [测试][单元][P0] 1.2 <任务描述>\`
     UI 自动操作层另标 \`[UI测试]\`（描述性标签，需 \`testGate.uiVerification=true\` 或本标签出现才触发；
     解析器不将其识别为任务类型，覆盖判定仍由 \`[测试]\` 任务承担）
     补充文档类（非 [代码]/[测试]）MUST 含 \`产出:\` 字段指定输出路径 -->

<!-- 追溯引用规范形态（每个任务 MUST 标注，推荐拆成两行）：
     Spec Ref：<capability> / <Requirement>
     Scenario Ref：<Scenario>（场景叶子名：只写 #### Scenario: 的名称，不重复 capability / Requirement 前缀）
     叶子名由同一任务的 Spec Ref 补全全路径后参与覆盖校验；任务无 Spec Ref 时报 scenario-ref-missing-context
     （缺少上下文），任务有 ≥2 条 Spec Ref 时报 ambiguous-scenario-ref（歧义），此时 MUST 写全路径
     <capability> / <Requirement> / <Scenario>，MUST NOT 猜测归属。
     只写 <capability> 不是有效 Spec Ref —— 缺少 Requirement 会被报 spec-ref-missing-requirement，必须补 Requirement 名。
     等价写法（解析器接受，规范形态仍是上面两行）：一行同时给出两者，用 → 与 Requirement: / Scenario: 标签，
     例如 HTML 注释式：Spec Ref: <capability> → Requirement: "<Requirement>" → Scenario: "<Scenario>"
     Scenario Ref 值本身含 / 或 → 时视为全路径 / 链式写法，不做叶子补全。
     历史写法（全路径场景名 / 裸 Requirement / Scenario 名）保持兼容，但新任务 MUST 使用规范形态。 -->

## 1. <任务组名>

<!-- 调度字段：文件：写该任务的写入范围（多个用逗号分隔）；有先后关系时加 依赖：<任务 id>。
     缺文件/通配路径/依赖不存在会被调度器降级为独占任务，不能再与其他任务并行。 -->

- [ ] 1.1 [代码] <任务描述> [N<id>]
  - 文件：\`<file-path>\`
  - 约定：C1（<复用点>）  <!-- 承接 proposal ## 项目约束 的任务必填；无则省略 -->
  - 验证：<验证方式>
  - Spec Ref：<capability> / <Requirement>
  - Scenario Ref：<Scenario>

- [ ] 1.2 [测试][单元][P0] <测试任务描述> [N<id>]
  - 文件：\`<test-file-path>\`
  - 验证：<验证方式>
  - Spec Ref：<capability> / <Requirement>
  - Scenario Ref：<Scenario>

${CALLER_UPDATES_HEADING}

<!-- 必填（验证门影响范围一致性检查依赖本小节）：
     受影响模块 → 承接任务；无影响分析时写「无（影响分析未触发）」但 MUST NOT 删除本标题。 -->

| 影响模块 | 承接任务 |
| :--- | :--- |
| \`<module-path>\` | <task ids> |

## 不测清单

<!-- 变更级汇总：逐条列出「已评估、判定无需测试」的 Scenario 与依据。
     一行一条，格式：- <capability> / <Requirement> / <Scenario> — <判定依据>
     该段是 scenario-without-test 的合法覆盖证据（三段式全路径精确匹配，不做语义推断）；
     MUST NOT 借此豁免可测 Scenario —— 可测场景仍 MUST 产出 [测试] 任务。
     全部 Scenario 均可测时写固定字面量：无（全部 Scenario 均可测）。 -->

- <capability> / <Requirement> / <Scenario> — <判定依据>
`;

// ── JSON 模板（JSON-primary 真源示例：change.json 段落 / tasks.json）────
// 供 iagent spec instructions 的 jsonTemplate 字段分发；JSONC 注释仅作字段说明，实际写入不得含注释。

/** change.json 的 proposal 段模板（字段与 ChangeSchema/ProposalSection 对齐） */
export const PROPOSAL_JSON_TEMPLATE = `// change.json 的 proposal 段（文件：openspec/changes/<name>/change.json）
// JSONC 注释仅作字段说明；实际写入的 JSON 不得含注释
// 写入前先读取 change.json，保留已有段（design/specs）与根字段现值，再合并写回
{
    "$schema": "iagent/change/v1",           // 固定值
    "changeName": "<change-name>",          // string：kebab-case，与变更目录同名
    "createdAt": "<ISO 8601>",              // string：创建时间（iagent spec new 已初始化）
    "updatedAt": "<ISO 8601>",              // string：最后更新时间（写回时刷新）
    "phase": "proposal",                    // "proposal" | "apply" | "archive"
    "proposal": {
        "why": "<为什么需要这个变更：解决什么问题、为什么是现在>",       // string
        "whatChanges": [                                            // string[]：变更内容清单
            "<变更项：新增能力/修改点/移除项，破坏性变更标注 **BREAKING**>"
        ],
        "capabilities": {                                           // 涉及能力
            "new": [                                                // CapabilityDecl[]：{ name: string; description: string }
                { "name": "<new-capability>", "description": "<能力简述>" }
            ],
            "modified": [                                           // 形状同 new，无则空数组 []
                { "name": "<existing-name>", "description": "<变更的需求>" }
            ]
        },
        "impact": {
            "files": [                                              // ImpactFile[]：{ path: string; description: string }
                { "path": "<file-path>", "description": "<变更说明>" }
            ],
            "breaking": false,                                      // boolean：是否含破坏性变更
            "compatibility": "<向后兼容说明；无破坏性变更写无>"        // string
        }
    }
}
`;

/** change.json 的 specs 段模板（字段与 SpecEntry/SpecOperation/ScenarioEntry 对齐） */
export const SPECS_JSON_TEMPLATE = `// change.json 的 specs 段（文件：openspec/changes/<name>/change.json）
// JSONC 注释仅作字段说明；实际写入的 JSON 不得含注释
// 写入前先读取 change.json，保留已有段（proposal/design）与根字段现值，再合并写回
{
    "$schema": "iagent/change/v1",
    "changeName": "<change-name>",
    "createdAt": "<ISO 8601>",
    "updatedAt": "<ISO 8601>",
    "phase": "proposal",
    "specs": [                                  // SpecEntry[]：每个能力一个条目
        {
            "name": "<capability-name>",        // string：kebab-case，与 proposal 段 Capabilities 对应
            "path": "specs/<capability-name>/spec.md",   // string：spec.md 渲染目标路径
            "operations": [                     // SpecOperation[]：type 取值 ADDED | MODIFIED | REMOVED | RENAMED
                {
                    "type": "ADDED",            // 新需求：description + scenarios 必填
                    "requirement": "<需求名>",  // string
                    "description": "<需求描述：SHALL/MUST 规范语言>",   // string
                    "scenarios": [              // ScenarioEntry[]：每条需求至少一个场景
                        { "name": "<场景名>", "given": "<前置条件，无则空字符串>", "when": "<条件>", "then": "<预期结果>" }
                    ]
                },
                {
                    "type": "MODIFIED",         // 行为变化：形状同 ADDED，须含完整更新内容
                    "requirement": "<需求名>",
                    "description": "<需求描述：SHALL/MUST 规范语言>",
                    "scenarios": [
                        { "name": "<场景名>", "given": "", "when": "<条件>", "then": "<预期结果>" }
                    ]
                },
                {
                    "type": "REMOVED",          // 移除需求：reason + migration 必填
                    "requirement": "<需求名>",
                    "reason": "<移除原因>",      // string
                    "migration": "<迁移策略>"    // string
                },
                {
                    "type": "RENAMED",          // 重命名需求：from + to 必填
                    "requirement": "<需求名>",
                    "from": "<原需求名>",        // string
                    "to": "<新需求名>"           // string
                }
            ]
        }
    ]
}
`;

/** change.json 的 design 段模板（字段与 DesignSection/DecisionEntry/RiskEntry 对齐） */
export const DESIGN_JSON_TEMPLATE = `// change.json 的 design 段（文件：openspec/changes/<name>/change.json）
// JSONC 注释仅作字段说明；实际写入的 JSON 不得含注释
// 写入前先读取 change.json，保留已有段（proposal/specs）与根字段现值，再合并写回
{
    "$schema": "iagent/change/v1",
    "changeName": "<change-name>",
    "createdAt": "<ISO 8601>",
    "updatedAt": "<ISO 8601>",
    "phase": "proposal",
    "design": {
        "context": "<相关代码、架构现状、影响链（来自探索阶段的分析结论）>",   // string
        "goals": ["<本变更要达成什么>"],                                     // string[]
        "nonGoals": ["<明确不做什么>"],                                      // string[]
        "decisions": [                                                      // DecisionEntry[]
            {
                "id": "D1",                          // string：决策编号
                "title": "<决策点>",                  // string
                "choice": "<选择的方案>",             // string
                "alternatives": ["<被否决的方案与原因>"],   // string[]
                "rationale": "<为什么这样选>",        // string
                "risks": ["<该决策的风险>"],          // string[]
                "relatedFiles": ["<file-path:line>"]        // string[]
            }
        ],
        "risks": [                                  // RiskEntry[]：{ risk: string; mitigation: string }
            { "risk": "<风险>", "mitigation": "<缓解措施>" }
        ]
    }
}
`;

/** tasks.json 模板（独立文件，字段与 TasksSchema/TaskEntry 对齐） */
export const TASKS_JSON_TEMPLATE = `// tasks.json（文件：openspec/changes/<name>/tasks.json，独立文件，不并入 change.json）
// JSONC 注释仅作字段说明；实际写入的 JSON 不得含注释
{
    "$schema": "iagent/tasks/v1",           // 固定值
    "tasks": [                             // TaskEntry[]
        {
            "id": "1.1",                   // string：任务编号
            "label": "代码",                // 类型标签（渲染时自动加方括号）：代码 | 测试 | DB脚本 | 使用说明
            "description": "<任务描述：含涉及文件与验证方式，支持多行子列表>",   // string
            "status": "pending",           // "pending" | "done"
            "dependencies": [],            // string[]：依赖的任务 id（如 ["1.1"]）
            "files": ["<file-path>"],      // string[]：涉及/产出的文件
            "batchGroup": "1. <任务组名>"   // 可选：tasks.md 中 "## N" 分组标题（含序号前缀）
        },
        {
            "id": "1.2",                   // 测试任务示例：subLabel/priority 仅测试任务填写
            "label": "测试",
            "subLabel": "单元",             // 单元 | 功能（渲染为 [单元]）
            "priority": "P0",              // P0 | P1 | P2（渲染为 [P0]）
            "description": "<测试任务描述>",
            "status": "pending",
            "dependencies": ["1.1"],
            "nodeRef": "N4",               // 可选：流程图节点引用
            "specRef": "<spec requirement 引用>",   // 可选：对应的 spec requirement
            "files": ["<test-file-path>"],
            "batchGroup": "1. <任务组名>"
        }
    ],
    "progress": { "total": 2, "complete": 0, "remaining": 2 }   // 进度统计（写入时自动重算）
}
`;
