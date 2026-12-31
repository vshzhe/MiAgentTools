/**
 * worktree 分支隔离协议的单一源（变更 `worktree-branch-isolation`）。
 *
 * 四类技能（spec-apply / spec-archive / debug / spec-update）与编排入口
 * （spec-propose / spec-explore / workflow / auto-workflow）共享同一份正文，
 * MUST NOT 在各模板内各写一份副本（否则会产生第二份真源与漂移）。
 *
 * 契约见：
 *   - `openspec/specs/worktree-branch-capability/spec.md`
 *   - `openspec/specs/branch-isolated-workflow/spec.md`
 */

/** `## 分支状态` 段落名（handoff 包并列节，与六节并列、不计入六节） */
export const BRANCH_STATE_SECTION = '## 分支状态';

/** `branchMode` 取值域（旧 `work-branch` 仅兼容读，不写入） */
export const BRANCH_MODES = ['worktree', 'none'] as const;

/** `branchMode` 类型 */
export type BranchMode = (typeof BRANCH_MODES)[number];

/** 分支名前缀（工作分支 = `iagent/<name>`） */
export const WORK_BRANCH_PREFIX = 'iagent/';

/** worktree 目录前缀（仓库内子目录，受 .gitignore 忽略） */
export const WORKTREES_DIR = '.worktrees';

/**
 * 渲染「分支状态载体」段（全流程共享）。
 *
 * 说明写入位置、字段、读取方与缺失处置。
 */
export function renderBranchStateSection(): string {
    return `**${BRANCH_STATE_SECTION}（handoff 包并列节，与六节并列、不计入六节）**：由**首个创建 worktree 的技能**在创建后立即写入，字段为 \`branch\` / \`baseBranch\` / \`worktreePath\` / \`branchMode\` / \`createdAt\`；\`branchMode\` 取值域为 \`worktree\` / \`none\`（旧值 \`work-branch\` 仅兼容读并记 WARN）。\`worktreePath\` 为相对项目根的 \`${WORKTREES_DIR}/<name>\`（正斜杠归一化）。worktree 建立后流程内全部读写与命令 cwd MUST 以 \`worktreePath\` 为根；读取方**只读复用**，段缺失 / 字段缺失 / 旧 \`work-branch\` 时按 \`branchMode=none\` 继续并记 WARN，MUST NOT 猜测 worktree 路径或分支名。`;
}

/**
 * 渲染通用 worktree 准入段（实现入口，强制）。
 *
 * @param label - 入口说明（如「apply Step 5.5 之后、Step 6 之前」）
 * @param nameExpr - worktree 名称表达式
 * @param branchExpr - 工作分支表达式
 */
export function renderWorktreeEntry(label: string, nameExpr: string, branchExpr: string): string {
    return `**worktree 准入（${label}，强制）**

1. 运行 \`iagent git status --json\` 探测 Git 可用性与仓库状态：\`installed=false\` / \`repoRoot\` 缺失（非仓库）→ 置 \`branchMode=none\` 并记 WARN，在主工作区照常继续（行为与无 worktree 能力时一致）；\`detached=true\` → 置 \`branchMode=none\` 并记 WARN（detached HEAD 无法确定基分支），在主工作区照常继续
2. 可用 → 运行 \`iagent git worktree --create ${nameExpr} --branch ${branchExpr} --json\`（幂等：\`created\` / \`reused\` 均视为就绪；已存在 worktree（中断续跑 / 已在目标 worktree 内 / 空目录或失效注册已安全自愈）→ 复用同一 worktree，不重置不覆盖；主工作区存在未提交改动 MUST NOT 阻断；\`failed\` / 非法名 → MUST 把返回的 \`code\` / \`reason\` / \`hint\` 记入 WARN 并向用户展示，MUST NOT 只写 \`branchMode=none\` 而不输出原因，随后降级 \`branchMode=none\` 并继续；\`branch-in-use\` / \`target-dir-exists\` 等无法自愈的失败按 \`hint\` 提示手工处置）
3. 成功 → 把状态写入 handoff 包 \`${BRANCH_STATE_SECTION}\`（\`branch\` / \`baseBranch\` / \`worktreePath\` / \`branchMode=worktree\` / \`createdAt\`）；种子化 warnings 非空时记 WARN 并提示手工修复
4. worktree 就绪后，后续所有文件读写与命令 cwd MUST 以 \`worktreePath\` 为根，\`.openspec-tmp/\` 证据落在 worktree 内；工作根的解析优先取返回的 \`worktreeAbsolutePath\`，缺失时以 \`repoRoot\` + \`worktreePath\` 拼接，MUST NOT 直接相对当前 cwd 拼接 \`worktreePath\`

**MUST NOT 在主工作区 \`git checkout\` 切换分支**、**MUST NOT 自动 \`git stash\`**、**MUST NOT 覆盖既有同名 worktree / 分支**。\`branchMode=none\` 时保持主工作区既有行为。`;
}

/**
 * 渲染 apply 侧 worktree 准入段（Step 5.5 设计确认门之后、Step 6 之前）。
 */
export function renderApplyBranchAdmission(): string {
    return renderWorktreeEntry('Step 5.5 设计确认门之后、Step 6 批调度之前', '<change-name>', 'iagent/<change-name>');
}

/**
 * 渲染 apply 侧的实现期提交段（Step 10.5 语义分叉）。
 */
export function renderApplyBranchCommit(): string {
    return `**worktree 模式下的实现期提交**：\`branchMode=worktree\` 时，Step 10.5 的「只暂存不提交」升级为**精确提交到 worktree 内工作分支** —— 固定清单（\`proposal.md\` / \`design.md\` / \`tasks.md\` / \`exploration.md\` / \`.openspec.yaml\` / \`specs/**/*.md\`）+ 本次变更相关代码改动，逐条 \`git add -- <具体路径>\` 后 \`git commit\`（cwd=\`worktreePath\`；提交信息沿用 \`iagent_commit\` 规范，尾行 \`提案: <change-name>\`）；提交前展示拟暂存清单，失败记 WARN 不阻断。**MUST NOT 使用 \`git add -A\` / \`git add .\` / 目录通配**。该提交属**实现期隔离动作**（合并的前提），MUST NOT 表述为归档自动提交；\`branchMode=none\` 时保持原「只暂存不提交」。`;
}

/**
 * 渲染 archive 侧的归档合并与移除段（主文件精简版；全文在 `BRANCH_MERGE_FULL`）。
 */
export function renderArchiveMergeSection(): string {
    return `读 \`${BRANCH_STATE_SECTION}\`；缺失或 \`branchMode≠worktree\` → 跳过合并与移除并记日志（旧 \`work-branch\` 记 WARN 后跳过）。否则**默认自动合并**（不再呈现合并确认门）：\`iagent git worktree --merge <name> --into <baseBranch> --json\`（内部先校验主工作区当前分支 === \`baseBranch\`，不一致暂停报告、MUST NOT 强制 \`git checkout\`）→ 成功 \`iagent git worktree --remove <name> --json\`（\`git worktree remove\` + \`git branch -d\`，失败仅 WARN + 残留路径）→ 推送确认门照常。**用户显式指令优先**（拒绝合并 → 保留 worktree 与分支；指定目标分支 → 按指定；要求保留 → 不移除）。**冲突 / 主工作区脏导致失败** → 暂停列清单，MUST NOT 自动 \`git stash\` / \`git merge --abort\` / \`git reset --hard\` / 丢弃产出。**合并失败 MUST NOT 回滚归档**、MUST NOT 改写 \`openspec/changes/archive/**\`。`;
}

/**
 * 渲染 debug / update 侧的「验证后自动合并」段（主文件精简版；全文在 `BRANCH_ISOLATION_FULL`）。
 */
export function renderAutoMergeSection(phaseLabel: string): string {
    return `读 \`${BRANCH_STATE_SECTION}\`，\`branchMode=worktree\` 才执行（\`branchMode=none\` 跳过合并与移除并记日志）。授权 = ${phaseLabel} **验证 PASS**；回执带 \`mergeAuthorized\` / \`mergeResult\`，**MUST NOT 写 \`## 已确认门\`**（域外 id 触发 \`invalid-receipt\`）。\`iagent git worktree --merge <name> --into <baseBranch> --json\` → 成功 \`iagent git worktree --remove <name> --json\`（失败仅 WARN）；**冲突暂停列清单，MUST NOT abort**，冲突不构成验证失败；非冲突失败 WARN。不新增停点。全文见 \`references/branch-isolation.md\`。`;
}

/**
 * 渲染非目标声明（全流程共享）。
 */
export function renderBranchNonGoals(): string {
    return `**worktree 分支隔离的非目标（全流程一致）**：① **不覆盖 SVN 项目** —— 由 \`iagent_svn_commit\` 承担，分支语义不适用；② **不实现自动冲突解决** —— 冲突一律暂停由用户处置；③ **\`spec-bulk-archive\` 不纳入** —— 沿用整批一次提交，不做分支合并；④ **MUST NOT 自动 \`git stash\` / \`git merge --abort\` / \`git reset --hard\` / 丢弃产出**；⑤ **MUST NOT 在主工作区强制 \`git checkout\` 覆盖用户的分支切换**。`;
}

/** worktree 分支隔离协议全文（写入 `references/branch-isolation.md`，apply / debug / update 共用） */
export const BRANCH_ISOLATION_FULL = `## worktree 分支隔离实现协议

${renderBranchStateSection()}

### worktree 准入（apply / debug / update / propose）

${renderApplyBranchAdmission()}

### 实现期提交（apply）

${renderApplyBranchCommit()}

### 验证后自动合并与移除（debug / spec-update）

${renderAutoMergeSection('debug Phase 7 / spec-update 第 6 步')}

### 数据种子化与工作根

创建 worktree 时自动从主工作区复制 \`.iagent/\` 与 \`openspec/\`（含未跟踪 / 被忽略内容），并为 \`node_modules\` / \`.venv\` 建立目录联接或符号链接（单项失败记 WARN 不阻断）。worktree 建立后流程内所有文件读写、命令 cwd 与 \`.openspec-tmp/\` 证据均以 \`worktreePath\` 为根。

### 非目标

${renderBranchNonGoals()}
`;

/** 归档合并协议全文（写入 `references/branch-merge.md`，archive 用） */
export const BRANCH_MERGE_FULL = `## 归档合并与移除协议

${renderBranchStateSection()}

### 归档合并与移除步骤

${renderArchiveMergeSection()}

### 非目标

${renderBranchNonGoals()}
`;
