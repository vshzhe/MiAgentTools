## Why

前几轮优化后仍存在四处问题：

- **口径残留冲突**：1.2.1 仍写「任务级上下文延后到 1.4，届时再用一次 `codegraph_explore` 获取」（`spec-explore.ts:427`）；1.2.2 / 1.2.3 触发未与 1.2.2.5 深度分级对齐。
- **多项目探测违规**：`multi-project-scan.md` / 协议 1.2.1.5 用 `ls <path>/.codegraph/` 目录存在性判定 CodeGraph 初始化，与「MUST NOT 用 `.codegraph/` 目录存在性判定索引可用性」冲突。
- **决策级证据链缺失**：现有自检只要求 `D<n>` 与关键结论证据，未要求每条决策本身带证据位置或推断标记。
- **协议体积过大**：`references/exploration-protocol.md` 739 行 / 29,122 字符，delegated 启动整文件读取，token 成本高。

## What Changes

- **D1**：1.2.1 任务级上下文默认复用已有广查询（仅缺口增量）；1.2.2 / 1.2.3 统一由 1.2.2.5 深度分级决定（深度/标准执行、轻量跳过留痕）。
- **D2**：多项目扫描改为以 `projectPath` 走 `codegraph_explore` 主通道（可选具名工具按需追加）；删除目录存在性判定；失败/busy/锁冲突仅该项目降级 Glob/Grep + WARN。
- **D3**：`renderExploreSelfCheckRules()` 决策结构项增加每条 `D<n>` 的证据链要求（`文件:行` / 类.方法 或 `[推断]` / `[待确认]`），缺项并入既有门呈现。
- **D4**：拆分协议为按步骤子 references：`exploration-baseline.md`（1.1.1 / 1.1.1.5）、`exploration-structure.md`（1.2 结构化模板）、`exploration-codegraph.md`（1.2.1-1.2.4 含 1.2.2.5）；`exploration-protocol.md` 保留 1.1-1.8 骨架与指针，旧路径兼容。
- 更新测试、规格与 `skills/` 快照。

## Capabilities

### New Capabilities

无新增独立能力。

### Modified Capabilities

- `spec-workflow-skills`: 查询复用/深度分级口径统一、多项目扫描主通道探测、决策证据链自检、协议渐进披露拆分。

## Impact

### Impact Analysis

| 符号 | 位置 | 直接上游影响 | 波及的测试面 | 改动要求 |
| :--- | :--- | :--- | :--- | :--- |
| `EXPLORATION_PROTOCOL_FULL` | `src/core/templates/workflows/spec-explore.ts:51` | 生成 `references/exploration-protocol.md` 与拆分 refs | `test/skill-size-budget.test.ts`、`test/template-consistency.test.ts`、`test/grill-paper-trail.test.ts` | 骨架保留、1.2.1/1.2.2/1.2.3 口径修正、拆分子 references |
| `EXPLORATION_BASELINE_FULL` / `EXPLORATION_STRUCTURE_FULL` / `EXPLORATION_CODEGRAPH_FULL` `[新建常量]` | `src/core/templates/workflows/spec-explore.ts` | 新增 references 文件与装配 | `test/skill-size-budget.test.ts`、`test/template-consistency.test.ts` | 从协议拆出原始步骤/模板内容，保留插入式共享渲染器 |
| `MULTI_PROJECT_SCAN_FULL` | `src/core/templates/workflows/spec-explore.ts:790` | 生成 `references/multi-project-scan.md` | `test/explore-analysis.test.ts`、`test/template-consistency.test.ts` | 主通道 `codegraph_explore(projectPath)`；删除目录存在性探测 |
| `renderExploreSelfCheckRules` | `src/core/templates/explore-analysis.ts:295` | 1.5.5 前置自检 | `test/explore-analysis.test.ts`、`test/grill-paper-trail.test.ts` | 新增决策 `D<n>` 证据链校验 |
| `spec-workflow-skills` 主规格 | `openspec/specs/spec-workflow-skills/spec.md` | 归档合并与验证 | 相关测试 | 追加 4 条 Requirement 与 Scenario |

### 直接影响的文件

- `src/core/templates/explore-analysis.ts`、`src/core/templates/workflows/spec-explore.ts`。
- `test/explore-analysis.test.ts`、`test/grill-paper-trail.test.ts`、`test/template-consistency.test.ts`、`test/skill-size-budget.test.ts`。
- `skills/`、`package.json`、`CHANGELOG.md`、`README.md`。

### 向后兼容

- `references/exploration-protocol.md` 路径与 1.1-1.8 骨架保留；新增子 references 为按需读取，不破坏旧引用。
- 不新增阻塞门 / 确认轮次；存量 Decisions 无证据链时记缺项并入既有门，不回溯迁移。
- 主 SKILL 仍 164 行 / 8482 字符不变；既有回归锁保持。
