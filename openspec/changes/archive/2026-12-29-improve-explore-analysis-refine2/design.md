## Context

`spec-explore` 已具备共享探索规则模块、深度分级、查询复用、类目分析清单与自检增强。本轮在既有单一源与 references 结构上做四处收尾：统一 1.2.x 口径、修复多项目探测违规、补充决策级证据链自检、拆分较大的协议 reference。

### 架构影响

| 受影响模块 | 模块职责 | 本变更的影响 | 断裂风险 |
| :--- | :--- | :--- | :--- |
| `src/core/templates/workflows/spec-explore.ts` | 探索模板与 references 装配 | 协议拆分为核心 + 3 个子 references；修正 1.2.1/1.2.2/1.2.3；多项目扫描主通道；装配新增 references | 必须保留旧 `references/exploration-protocol.md` 路径与 1.1-1.8 骨架；既有测试断言不删除 |
| `src/core/templates/explore-analysis.ts` | 探索规则单一源 | 自检增加决策证据链要求 | 仅文本规则扩展 |
| `test/*`、`skills/*` | 回归锁与快照 | 更新引用断言与快照 | `skills-parity` / 预算 / 语言测试保持通过 |

## Goals / Non-Goals

**Goals**:

- 消除 1.2.1 / 1.2.2 / 1.2.3 与 1.2.2.5 / 查询复用的口径冲突（D1）。
- 多项目扫描不再用 `.codegraph/` 目录存在性判可用性，改主通道探测（D2）。
- 每条 `D<n>` 决策具备证据链或推断标记（D3）。
- 协议拆分渐进披露，降低 delegated 启动读取 token，旧路径兼容（D4）。
- 不新增阻塞门 / 确认轮次，主文件预算与既有回归锁保持。

**Non-Goals**:

- 不改关键词表 / 深度分级判定函数 / 类目分析清单内容。
- 不改 `debug` / `workflow` / `auto-workflow` / `spec-propose`。
- 不新增 CLI 命令或门白名单条目。

## Decisions

### DD1: 口径统一（对应探索 D1）

- **选择**: 1.2.1 任务级上下文默认复用已有广查询（仅缺口增量，删除“再用一次 codegraph_explore”旧句）；1.2.2 step 3 与 1.2.3 触发统一为「由 1.2.2.5 深度分级决定（深度/标准执行，轻量跳过并记录原因）」，保留 Scope.Modify / Depth.Deep 关键词触发说明。
- **理由**: 与既有复用纪律和深度分级一致，避免 AI 在轻量路径重复/过度查询。
- **备选**: 删除深度分级回归旧触发（与上一轮成果冲突，否决）。

### DD2: 多项目扫描主通道探测（对应探索 D2）

- **选择**: `MULTI_PROJECT_SCAN_FULL` 删除 `ls <path>/.codegraph/` 初始化检查；改为每个项目以 `projectPath` 调 `codegraph_explore` 主通道；可选 `codegraph_files` / `codegraph_search` / `codegraph_context` 仅在宿主暴露时追加；查询失败 / busy / 锁冲突 / 超时仅该项目降级 Glob/Grep + WARN，不判目录存在性。
- **理由**: 符合全量护栏与 CodeGraph 能力探测纪律，避免假阴性误判。
- **备选**: 保留 `ls` 检查（违反护栏，否决）。

### DD3: 决策证据链自检（对应探索 D3）

- **选择**: `renderExploreSelfCheckRules()` 第 1 条增加：每条 `D<n>` 必须带证据位置（`文件:行` 或 类.方法）或 `[推断]` / `[待确认]` 标记；无证据且未标注计缺项，并入既有流程最终确认门呈现。
- **理由**: 把证据链要求从“关键结论”提升到“每条决策”，便于与 propose/traceability 对齐。
- **备选**: 只保留关键结论证据（决策级可能缺证据，否决）。

### DD4: 协议拆分渐进披露（对应探索 D4）

- **选择**: 从 `EXPLORATION_PROTOCOL_FULL` 抽出：
  - `references/exploration-baseline.md`：1.1.1 规则基线 + 1.1.1.5 技能基线；
  - `references/exploration-structure.md`：1.2 结构化模板（含 `## 功能实现细节` 模板）；
  - `references/exploration-codegraph.md`：1.2.1 / 1.2.1.5 / 1.2.2 / 1.2.2.5 / 1.2.3 / 1.2.4。
  核心协议保留 1.1-1.8 骨架与对应 `Read references/...` 指针；`references` 数组追加三份新文件；旧 `references/exploration-protocol.md` 路径不变。保持插入式渲染器（`renderImplDetailSectionTemplate` / `renderExploreDepthTierSection` 等）随内容移动。
- **理由**: 降低首次协议读取体积；按步骤按需加载；旧路径/下游引用兼容。
- **备选**: 维持单文件（token 成本高，否决）；删除旧协议路径（破坏兼容，否决）。

## Risks / Trade-offs

| 风险 | 缓解 |
| :--- | :--- |
| 拆分后协议缺少关键约束 / 测试断言失败 | 保留 1.1-1.8 骨架与引用指针；运行全部探索相关测试；测试断言必要时同步到新 references |
| 引用路径遗漏导致技能读不到子 reference | 主协议保留 `Read references/...` 指引；`test/skill-size-budget.test.ts` 校验主文件引用的 references 均存在 |
| 多项目探测改变行为 | 主通道探测失败才降级；保留 WARN 与只对该项目降级语义 |
| 决策证据链新增缺项影响存量探索 | 存量无证据链记缺项 / WARN 并入既有门，不阻断探索 |

## 流程基准

来源：`exploration.md` 的 `## 功能流程图`（N1-N6，用户确认完整实施 1-4）。

| 节点 | 对应设计决策 | 承接任务 |
| :--- | :--- | :--- |
| N1 / N4 / N6 | 既有流程（不变） | tasks 2.x |
| N2 | DD1 / DD2 / DD4 | tasks 2.x |
| N3 | 既有流程（不变） | tasks 2.x |
| N5 | DD3 / DD4 | tasks 1.x / 2.x |
