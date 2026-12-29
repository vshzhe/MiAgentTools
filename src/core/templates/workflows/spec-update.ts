/**
 * spec 类型技能模板：修订已实现的变更（既有提案的增量修订通道）。
 *
 * 六步内联：前置校验 → 读取既有提案与实现 → 偏差定位（三出口）→
 * 回写清单 + 破坏性改动确认门 + 章节级回写 → 分支准入 + 内联修复 + 编译与受影响测试 →
 * revision.md + 验证后自动合并 + 回执。
 *
 * 与 `iagent_debug` 的边界（更新提案 vs 孤立缺陷）见
 * `openspec/docs/adr/0003-spec-update-boundary-with-debug.md`。
 */
import type { SkillTemplate, CommandTemplate } from '../types.js';
import { deriveCommandContent } from '../derive-command.js';
import { CODEGRAPH_CLI, CODEGRAPH_MCP } from '../tool-whitelist.js';
import { GATE_PROTOCOL_PREAMBLE, renderGateWhitelistSection } from '../prompt-gate.js';
import { BRANCH_ISOLATION_FULL } from '../branch-isolation.js';
import { renderImplDetailLensSection } from '../grill-impl-detail.js';

/** 参考资料正文：回写清单模板 + revision.md 条目模板（主文件按需加载） */
const UPDATE_PROTOCOL_FULL = `# 修订协议参考（spec-update）

## 1. 回写清单模板（提交破坏性改动确认门前 MUST 呈现）

\`\`\`markdown
## 回写清单

- 目标变更：<变更名>
- 问题现象：<用户观察到的现象>
- 偏差结论：<制品声明 vs 实现事实的差异；每条带 文件:行 或章节锚点>
- 实现细节命中：<业务 / 逻辑 / 功能实现细节命中项；无则「无」>
- 影响面：<受影响制品章节 / 代码范围>

| 制品 | 命中章节 / Requirement / 任务组 | 改写内容 | 改写原因 |
| :--- | :--- | :--- | :--- |
| proposal.md | <章节锚点> | <改什么> | <对应偏差> |
| specs/<capability>/spec.md | <Requirement / Scenario> | <改什么> | <对应偏差> |
| design.md | <章节锚点> | <改什么> | <对应偏差> |
| tasks.md | <任务组> | <新增 / 修订哪些任务> | <对应偏差> |

- 改写顺序：proposal.md → specs/** → design.md → tasks.md（只写命中者）
- 回滚方案：写前逐个读入内存快照；任一写入失败即整体回滚并停在回写阶段
\`\`\`

## 2. revision.md 条目模板（追加写入，MUST NOT 覆盖历史条目）

\`\`\`markdown
## 修订记录

### 修订 N（<YYYY-MM-DD>）

- 问题现象：<现象>
- 根因：<偏差结论>
- 实现细节：<业务 / 逻辑 / 功能实现细节命中项；无则「无」>
- 修订点：<改哪些制品的哪些章节>
- 影响制品：<制品清单>
- 回归证据：<编译命令 → PASS|FAIL> / <受影响测试文件 → PASS|FAIL>
- 来源：<三方差异定位 | 用户补充证据>
\`\`\`

- 「回归证据」是修复前后表现的唯一承载位（替代已移除的 capability-comparison.md）
- 纯文档 / 注释类改动未补测试时，在「回归证据」行注明理由

## 3. 实现细节探索镜头（偏差定位补充检查）

${renderImplDetailLensSection()}

- 偏差定位（Step 3）引用上述共享镜头作为补充检查；命中项写入回写清单的「实现细节命中」与 \`revision.md\` 的「实现细节」字段。
- 本技能保持六步内联、零委派、不新建制品；不新增确认门；偏差无结论时走既有三出口。
`;

/**
 * spec-update 技能模板（skill 版正文唯一源；command 版由 deriveCommandContent 派生）。
 */
export function getSpecUpdateSkillTemplate(): SkillTemplate {
    return {
        name: 'iagent_spec_update',
        description:
            '修订已实现的变更。当用户在变更已完成提案与实现、测试后发现问题时使用：读取既有提案与实现 → 偏差定位 → 章节级回写既有制品 → 内联修复与验证 → 追加修订记录；触发词"修订变更 / update / 提案修订 / 修复闭环 / 更新提案"；NOT for 新建变更提案（改用 iagent_spec_propose）、NOT for 实现未完成的变更（改用 iagent_spec_apply）、NOT for 孤立缺陷的根因排查（改用 iagent_debug）。',
        allowedTools: `Read, Write, Edit, Glob, Grep, Bash(iagent:*), Bash(npm:*), Bash(pnpm:*), Bash(yarn:*), Bash(node:*), Bash(git:*), Bash(tsc:*), Bash(mvn:*), Bash(ant:*), Bash(gradle:*), Bash(go:*), Bash(cargo:*), ${CODEGRAPH_CLI}, ${CODEGRAPH_MCP}`,
        type: 'spec',
        instructions: `**修订已实现的变更（既有提案的增量修订通道）。** 读取既有提案与实现 → 偏差定位 → 章节级回写 → 内联修复与验证 → 追写修订记录。**不新建变更、不复制提案、不生成新提案。**

${GATE_PROTOCOL_PREAMBLE}

${renderGateWhitelistSection()}

**输入**：\`<变更名>\` + \`<问题描述>\`（必填；缺任一项先提示补齐，MUST NOT 猜测变更名）。

## 六步（顺序固定；全程内联，MUST NOT 委派任何技能）

1. **前置校验**（不写任何制品，不提供跳过出口）—— 目标变更 MUST 位于 \`openspec/changes/<名>/\`（**不含** \`archive/\`），且 \`iagent spec status --change "<名>" --json\` 的 \`progress.remaining\` MUST 为 \`0\`（\`progress\` 为 \`null\` 视为未完成）。不存在 → 提示 \`iagent spec new <名>\` 或 \`/iagent:spec-propose\`；未完成 → 提示先走 \`/iagent:spec-apply\`；**位于 \`archive/\` → 报告「已归档，归档目录只读」并提示新建提案**。MUST NOT 复制归档变更（禁止 \`cpSync\` 与 \`update-<原名>-<YYYYMMDD>\` 命名），MUST NOT 改写归档目录。

2. **读取既有提案与实现** —— 读 \`proposal.md\` / \`specs/**/spec.md\` / \`design.md\`（存在时）/ \`tasks.md\` / \`exploration.md\`（存在时），用 CodeGraph 与 \`Read\` / \`Grep\` 定位变更涉及的符号。MUST NOT 复制变更目录、MUST NOT 新建变更。每条结论带 \`文件:行\` 或章节锚点；无证据的条目 MUST NOT 计入结论。

3. **偏差定位（三方比对）** —— 「既有提案 ↔ 实际实现 ↔ 用户现象」。按 \`references/update-protocol.md\` 的共享实现细节探索镜头（业务 / 逻辑 / 功能实现细节，单一源 \`src/core/templates/grill-impl-detail.ts\`）补充检查；命中项写入回写清单与 \`revision.md\`，不适用维度显式记「无」。得出高置信偏差 → 进入第 4 步。**无结论 → 暂停并给三出口**：① 补充证据后继续 ② 改用 \`/iagent:debug\` ③ 返回。MUST NOT 委派 debug、MUST NOT 改写任何制品、MUST NOT 生成回写清单，MUST NOT 表述为「已委派 debug」。

4. **回写清单 → ⛔ 门 → 章节级回写** —— 先产出**回写清单**（模板见 \`references/update-protocol.md\`）并完整呈现；**⛔ GATE: 破坏性改动确认门**（归 \`destructive-change\`，不可豁免，MUST NOT 自造第 6 类门）。确认后**只改写清单命中的章节**，顺序 \`proposal.md\` → \`specs/**\` → \`design.md\` → \`tasks.md\`（只写命中者，未命中者 MUST NOT 打开写入）；MUST NOT 引入 \`change.json\` / \`tasks.json\`。拒绝 → 停在方案阶段，不改制品，无跳过出口。写前逐个读入内存快照；任一写入失败 → 用快照还原全部已改写制品、报 WARN、停在回写阶段。

5. **worktree 准入 → 内联修复 → 编译与受影响测试** —— 准入见 \`references/branch-isolation.md\`：运行 \`iagent git worktree --create update-<change> --branch iagent/update-<change> --json\`（幂等；主工作区未提交改动不阻断）；成功后写 handoff \`## 分支状态\`（含 \`worktreePath\`，\`branchMode=worktree\`），后续读写与命令 cwd 以 \`worktreePath\` 为根；无 Git / 非仓库 / detached HEAD 或创建失败 → \`branchMode=none\` + WARN 在主工作区照常。**内联改码**（MUST NOT 委派 \`iagent_spec_apply\`）。验证 = 项目编译命令（\`compileCheck.command\` 优先，否则按构建描述符探测，与 \`iagent-spec-apply\` 同一口径）+ 受影响测试（\`[测试]\` 任务产出 + 变更涉及文件的既有测试）。**修复涉及行为变更时 MUST 补回归测试**（\`tasks.md\` \`[测试]\` 任务 + 测试代码）；纯文档 / 注释类免补并在 \`revision.md\` 说明理由。编译 / 测试失败 → **代码改动保留**、**制品按写前快照回滚**、暂停并报告失败命令与位置；MUST NOT 自动 \`git checkout\` / \`reset --hard\` / \`stash\`。

6. **修订记录 → 自动合并并移除 worktree → 回执** —— 验证 PASS 后向变更目录**追加** \`revision.md\` 一条（问题现象 / 根因 / 修订点 / 影响制品 / 回归证据 / 来源；模板见 \`references/update-protocol.md\`）；MUST NOT 覆盖历史条目。\`branchMode=worktree\` 时验证 PASS 后自动合并并移除 worktree（\`iagent git worktree --merge <name> --into <baseBranch> --json\` → \`iagent git worktree --remove <name> --json\`；见 \`references/branch-isolation.md\`；回执带 \`mergeAuthorized\` / \`mergeResult\`，MUST NOT 写 \`## 已确认门\`；冲突暂停列清单、MUST NOT abort、不构成验证失败）。收束时输出四字段回执 \`phase: spec-update\` / \`status: ok|blocked|failed|incomplete\` / \`artifact: <变更目录>/<revision.md>\` / \`nextAllowed: <下一步允许动作>\`，MUST NOT 以会话小结替代。

## 参考资料

- 回写清单模板、\`revision.md\` 条目模板（含回归证据） → \`Read references/update-protocol.md\`
- worktree 准入与验证后自动合并移除全文 → \`Read references/branch-isolation.md\`

## Guardrails

- 六步顺序 MUST NOT 重排、跳过或颠倒；不提供「跳过」一类出口。
- 全程内联：MUST NOT 委派 \`spec-apply\` / \`spec-verify\` / \`test\` / \`debug\`。
- 归档目录只读：MUST NOT 复制归档变更，MUST NOT 生成 \`update-<原名>-<日期>\`。
- 破坏性改动确认门 MUST NOT 可豁免，也 MUST NOT 归入既有 5 类之外的新类别。
- 偏差无结论 / 门拒绝 / 回写失败时 MUST NOT 改制品；\`revision.md\` MUST 追加写入。
- MUST NOT 产出 \`capability-comparison.md\`；本技能**不执行归档**（归档由 \`iagent-spec-archive\` 承接）。`,
        license: 'MIT',
        compatibility: '依赖 iagent CLI（spec 命令组）。',
        metadata: { author: 'mi-agent-tools' },
        references: [
            { path: 'references/update-protocol.md', content: UPDATE_PROTOCOL_FULL },
            { path: 'references/branch-isolation.md', content: BRANCH_ISOLATION_FULL },
        ],
    };
}

export function getSpecUpdateCommandTemplate(): CommandTemplate {
    return {
        name: 'iAgent: 修订变更',
        description: '修订变更 —— 既有提案的增量修订通道（读取 → 偏差定位 → 章节级回写 → 内联修复与验证）',
        category: 'iAgent / 规格',
        tags: ['iagent', 'spec', 'update', 'revision'],
        content: deriveCommandContent(getSpecUpdateSkillTemplate().instructions),
    };
}
