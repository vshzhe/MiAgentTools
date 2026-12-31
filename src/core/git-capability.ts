/**
 * Git 能力内核（检测 + 执行）。
 *
 * 设计（见 `openspec/specs/git-capability/spec.md`）：
 *   - **检测函数纯只读**：`detectGit` / `isGitRepository` / `findParentRepository` / `probeInstallers`
 *   - **执行函数接受注入的 `CommandRunner`**：`installGit` / `initRepository` / `stagePathsAndCommit` / `push`
 *   - **分支能力**（变更 git-branch-isolation）：`isWorkingTreeClean`（只读）/
 *     `createWorkBranch` / `mergeWorkBranch` / `deleteMergedBranch`（契约见
 *     `openspec/specs/git-branch-capability/spec.md`）
 *
 * `CommandRunner` 签名与 `src/core/dependencies.ts` 一致 —— 测试注入 mock 时不产生真实进程。
 * 外部进程 MUST 走 `child-process.ts` 的 `spawnCommand`（Windows shell 兼容 + DEP0190 规避）。
 */

import * as fs from 'node:fs';
import * as path from 'node:path';
import { spawnCommand, type SpawnCommandResult } from './child-process.js';

/** 命令执行器（依赖注入，测试时替换为 mock） */
export type GitCommandRunner = (
    cmd: string,
    args: readonly string[],
    options?: { cwd?: string },
) => SpawnCommandResult;

/** 默认执行器：spawnCommand */
export const defaultGitRunner: GitCommandRunner = (cmd, args, options = {}) =>
    spawnCommand(cmd, args, { cwd: options.cwd, timeout: 60_000 });

/** Git 安装状态 */
export interface GitStatus {
    installed: boolean;
    /** 版本号（已安装时）；解析失败时为原始输出首行 */
    version?: string;
}

/** 单个安装器描述 */
export interface GitInstaller {
    /** 安装器名（winget / choco / scoop / brew / apt / dnf / pacman） */
    name: string;
    /** 将执行的确切命令 */
    command: string;
    /** 命令参数 */
    args: string[];
    /** 展示给用户的可读命令 */
    display: string;
}

/** 仓库初始化结果 */
export interface InitResult {
    action: 'created' | 'skipped';
    /** skipped 时的原因 */
    reason?: string;
}

/** 提交结果 */
export interface CommitResult {
    ok: boolean;
    /** 失败摘要（stdout/stderr 尾部） */
    detail?: string;
}

/** 推送结果 */
export interface PushResult {
    ok: boolean;
    /** 无 remote / 无上游分支等可预期情形的说明 */
    detail?: string;
}

/** 版本号解析：从 `git version 2.42.0.windows.1` 提取 `2.42.0` */
const VERSION_PATTERN = /(\d+)\.(\d+)(?:\.(\d+))?/;

/**
 * 检测 Git 是否可用。
 *
 * 执行 `git --version`；非 0 退出或启动失败一律判未安装，MUST NOT 抛错。
 */
export function detectGit(runner: GitCommandRunner = defaultGitRunner, cwd?: string): GitStatus {
    const result = runner('git', ['--version'], { cwd });
    if (result.status !== 0 || result.error !== undefined) {
        return { installed: false };
    }
    const output = `${result.stdout ?? ''}${result.stderr ?? ''}`;
    const match = VERSION_PATTERN.exec(output);
    return {
        installed: true,
        ...(match === null ? { version: output.trim() || undefined } : { version: match[0] }),
    };
}

/** 目标目录本身是否为 Git 仓库（`.git/` 存在性，纯只读） */
export function isGitRepository(dir: string): boolean {
    return fs.existsSync(path.join(dir, '.git'));
}

/**
 * 向上查找当前目录所属的仓库根（含子目录与 linked worktree，纯只读）。
 *
 * 与 `isGitRepository` 的区别：后者只判断目录本身；本函数接受任意子目录，
 * 返回最近的含 `.git`（目录或文件）的祖先目录。
 */
export function findRepositoryRoot(dir: string): string | null {
    let current = path.resolve(dir);
    for (;;) {
        if (fs.existsSync(path.join(current, '.git'))) return current;
        const parent = path.dirname(current);
        if (parent === current) return null;
        current = parent;
    }
}

/**
 * 向上查找上级仓库根路径。
 *
 * 用于防止在既有仓库内部创建嵌套仓库（会造成外层无法追踪内层文件）。
 *
 * @returns 上级仓库根路径；到文件系统根仍无 `.git/` 时返回 `null`
 */
export function findParentRepository(dir: string): string | null {
    let current = path.resolve(dir);
    for (;;) {
        const parent = path.dirname(current);
        if (parent === current) return null;
        if (fs.existsSync(path.join(parent, '.git'))) return parent;
        current = parent;
    }
}

/** 各平台安装器探测配置（顺序即优先级） */
function installerCandidates(platform: NodeJS.Platform): Array<Omit<GitInstaller, 'name'> & { name: string; probe: string[] }> {
    if (platform === 'win32') {
        return [
            { name: 'winget', probe: ['--version'], command: 'winget', args: ['install', '--id', 'Git.Git', '-e', '--source', 'winget'], display: 'winget install --id Git.Git -e --source winget' },
            { name: 'choco', probe: ['--version'], command: 'choco', args: ['install', 'git', '-y'], display: 'choco install git -y' },
            { name: 'scoop', probe: ['--version'], command: 'scoop', args: ['install', 'git'], display: 'scoop install git' },
        ];
    }
    if (platform === 'darwin') {
        return [
            { name: 'brew', probe: ['--version'], command: 'brew', args: ['install', 'git'], display: 'brew install git' },
        ];
    }
    return [
        { name: 'apt', probe: ['--version'], command: 'apt-get', args: ['install', '-y', 'git'], display: 'sudo apt-get install -y git' },
        { name: 'dnf', probe: ['--version'], command: 'dnf', args: ['install', '-y', 'git'], display: 'sudo dnf install -y git' },
        { name: 'pacman', probe: ['--version'], command: 'pacman', args: ['-S', '--noconfirm', 'git'], display: 'sudo pacman -S --noconfirm git' },
    ];
}

/**
 * 探测当前平台可用的安装器（纯只读）。
 *
 * 无任何可用安装器时返回空数组且不抛错 —— 调用方据此只给建议命令，不执行安装。
 */
export function probeInstallers(
    runner: GitCommandRunner = defaultGitRunner,
    platform: NodeJS.Platform = process.platform,
): GitInstaller[] {
    const available: GitInstaller[] = [];
    for (const candidate of installerCandidates(platform)) {
        const result = runner(candidate.command, candidate.probe, {});
        if (result.status === 0 && result.error === undefined) {
            available.push({
                name: candidate.name,
                command: candidate.command,
                args: candidate.args,
                display: candidate.display,
            });
        }
    }
    return available;
}

/**
 * 执行安装（仅在用户已通过安装确认门后调用）。
 *
 * 安装命令可能较慢，超时由 runner 决定；失败返回状态而不抛错。
 */
export function installGit(
    installer: GitInstaller,
    runner: GitCommandRunner = defaultGitRunner,
): { ok: boolean; detail?: string } {
    const result = runner(installer.command, installer.args, {});
    if (result.status === 0 && result.error === undefined) {
        return { ok: true };
    }
    return { ok: false, detail: tailOutput(result) };
}

/**
 * 幂等初始化仓库。
 *
 * - 已有 `.git/` → `skipped`（不覆盖、不重置）
 * - 存在上级仓库 → `skipped`（防嵌套仓库，reason 含上级路径）
 * - Git 不可用 → 返回失败状态（由调用方判为 WARN）
 */
export function initRepository(
    dir: string,
    runner: GitCommandRunner = defaultGitRunner,
    options: { detect?: () => GitStatus } = {},
): InitResult | { action: 'failed'; reason: string } {
    if (isGitRepository(dir)) {
        return { action: 'skipped', reason: '目标目录已是 Git 仓库（.git/ 存在），不覆盖' };
    }
    const parent = findParentRepository(dir);
    if (parent !== null) {
        return { action: 'skipped', reason: `目标目录位于上级仓库内（${parent}），不创建嵌套仓库` };
    }
    const status = (options.detect ?? (() => detectGit(runner, dir)))();
    if (!status.installed) {
        return { action: 'failed', reason: 'Git 不可用（未安装或不在 PATH）' };
    }
    const result = runner('git', ['init'], { cwd: dir });
    if (result.status !== 0 || result.error !== undefined) {
        return { action: 'failed', reason: tailOutput(result) };
    }
    return { action: 'created' };
}

/**
 * 收集归档变更的制品固定清单路径（复用 `iagent_commit` §2.5 清单）。
 *
 * 含：proposal.md / design.md / tasks.md / exploration.md / .openspec.yaml / specs 下全部 .md
 * 排除：attachments/** 与 需求文档.md；不存在的条目跳过且不报错。
 */
export function collectArchiveCommitPaths(changeRoot: string): string[] {
    const relative: string[] = [];
    for (const file of ['proposal.md', 'design.md', 'tasks.md', 'exploration.md', '.openspec.yaml']) {
        if (fs.existsSync(path.join(changeRoot, file))) relative.push(file);
    }
    const specsDir = path.join(changeRoot, 'specs');
    if (fs.existsSync(specsDir)) {
        const walk = (dir: string): void => {
            for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
                if (entry.name.startsWith('.')) continue;
                const full = path.join(dir, entry.name);
                if (entry.isDirectory()) {
                    walk(full);
                } else if (entry.isFile() && entry.name.toLowerCase().endsWith('.md')) {
                    relative.push(path.relative(changeRoot, full).replaceAll('\\', '/'));
                }
            }
        };
        walk(specsDir);
    }
    return relative.sort().map((rel) => path.join(changeRoot, rel));
}

/**
 * 精确暂存并提交。
 *
 * **MUST NOT** 使用 `git add -A` / `git add .` / `git add <目录通配>` —— 只提交传入的具体路径。
 * 提交失败（钩子拒绝 / 身份未配置）返回状态而不抛错。
 */
export function stagePathsAndCommit(
    paths: readonly string[],
    message: string,
    options: { cwd: string; runner?: GitCommandRunner },
): CommitResult {
    const runner = options.runner ?? defaultGitRunner;
    if (paths.length === 0) {
        return { ok: false, detail: '无待提交路径' };
    }
    for (const target of paths) {
        if (target === '.' || target.endsWith('/*') || target.endsWith('/')) {
            return { ok: false, detail: `拒绝暂存非具体路径：${target}` };
        }
    }
    const addResult = runner('git', ['add', '--', ...paths], { cwd: options.cwd });
    if (addResult.status !== 0 || addResult.error !== undefined) {
        return { ok: false, detail: tailOutput(addResult) };
    }
    const commitResult = runner('git', ['commit', '-m', message], { cwd: options.cwd });
    if (commitResult.status !== 0 || commitResult.error !== undefined) {
        return { ok: false, detail: tailOutput(commitResult) };
    }
    return { ok: true };
}

/** 推送当前分支（无 remote / 无上游时返回说明而不抛错） */
export function push(options: { cwd: string; runner?: GitCommandRunner }): PushResult {
    const runner = options.runner ?? defaultGitRunner;
    const remotes = runner('git', ['remote'], { cwd: options.cwd });
    if (remotes.status !== 0 || remotes.error !== undefined) {
        return { ok: false, detail: tailOutput(remotes) };
    }
    if ((remotes.stdout ?? '').trim() === '') {
        return { ok: false, detail: '未配置远程仓库（git remote 为空），已保留本地提交' };
    }
    const result = runner('git', ['push'], { cwd: options.cwd });
    if (result.status !== 0 || result.error !== undefined) {
        return { ok: false, detail: tailOutput(result) };
    }
    return { ok: true };
}

// ── 分支能力（变更 git-branch-isolation） ─────────────────────────────

/** 工作区状态（只读） */
export interface WorkingTreeStatus {
    clean: boolean;
    /** `git status --porcelain` 的非空行（原样保留状态码与路径） */
    dirty: string[];
    /** 命令失败时的摘要（clean 恒为 false） */
    reason?: string;
}

/** 分支创建结果 */
export interface CreateBranchResult {
    action: 'created' | 'reused' | 'skipped' | 'failed';
    branch: string;
    baseBranch?: string;
    reason?: string;
}

/** 分支合并结果 */
export interface MergeBranchResult {
    ok: boolean;
    merged: boolean;
    /** 冲突文件列表（取自 `git diff --name-only --diff-filter=U`） */
    conflicts: string[];
    detail?: string;
}

/** 删除已合并分支的结果 */
export interface DeleteBranchResult {
    action: 'deleted' | 'skipped';
    reason?: string;
}

/**
 * 分支名校验：拒绝可造成路径注入或 git 解析歧义的写法。
 *
 * 允许字母 / 数字 / `-` / `_` / `.` / `/`（git 常规分支名），拒绝以下情形：
 * 空名、含空白、含 `..`、前导或结尾 `/`、前导 `-`、含 `~ ^ : ? * [ \` 任一字符。
 *
 * @returns 合法时返回 `null`；非法时返回原因
 */
export function validateBranchName(name: string): string | null {
    const trimmed = name.trim();
    if (trimmed === '') return '分支名 MUST NOT 为空';
    if (trimmed !== name) return '分支名 MUST NOT 含首尾空白';
    if (/\s/.test(trimmed)) return '分支名 MUST NOT 含空白字符';
    if (trimmed.includes('..')) return '分支名 MUST NOT 含 `..`';
    if (trimmed.startsWith('/') || trimmed.endsWith('/')) return '分支名 MUST NOT 以 `/` 开头或结尾';
    if (trimmed.startsWith('-')) return '分支名 MUST NOT 以 `-` 开头';
    if (/[~^:?*[\\]/.test(trimmed)) return '分支名 MUST NOT 含 `~ ^ : ? * [ \\` 任一字符';
    if (trimmed.includes('//')) return '分支名 MUST NOT 含连续 `/`';
    if (trimmed === '@') return '分支名 MUST NOT 为单个 `@`';
    if (trimmed.includes('@{')) return '分支名 MUST NOT 含 `@{`';
    if (/[\u0000-\u001f\u007f]/.test(trimmed)) return '分支名 MUST NOT 含控制字符';
    if (trimmed.endsWith('.')) return '分支名 MUST NOT 以 `.` 结尾';
    for (const component of trimmed.split('/')) {
        if (component.startsWith('.') || component.endsWith('.')) {
            return '分支名各组件 MUST NOT 以 `.` 开头或结尾';
        }
        if (component.endsWith('.lock')) return '分支名各组件 MUST NOT 以 `.lock` 结尾';
    }
    return null;
}

/**
 * 检查工作区是否干净（纯只读）。
 *
 * 经 `git status --porcelain` 判定；命令失败返回 `clean: false` + `reason` 而不抛错
 * （调用方据此降级或暂停，不得误判为干净）。
 */
export function isWorkingTreeClean(
    dir: string,
    runner: GitCommandRunner = defaultGitRunner,
): WorkingTreeStatus {
    const result = runner('git', ['status', '--porcelain'], { cwd: dir });
    if (result.status !== 0 || result.error !== undefined) {
        return { clean: false, dirty: [], reason: tailOutput(result) };
    }
    const dirty = `${result.stdout ?? ''}`
        .split(/\r?\n/)
        .filter((line) => line.trim() !== '');
    return { clean: dirty.length === 0, dirty };
}

/** 读取当前分支状态（区分 detached HEAD 与读取失败） */
export function readCurrentBranch(
    dir: string,
    runner: GitCommandRunner = defaultGitRunner,
): { branch: string | null; detached: boolean; failed: boolean } {
    const result = runner('git', ['rev-parse', '--abbrev-ref', 'HEAD'], { cwd: dir });
    if (result.status !== 0 || result.error !== undefined) {
        return { branch: null, detached: false, failed: true };
    }
    const raw = `${result.stdout ?? ''}`.trim();
    if (raw === 'HEAD') return { branch: null, detached: true, failed: false };
    if (raw === '') return { branch: null, detached: false, failed: true };
    return { branch: raw, detached: false, failed: false };
}

/** 读取当前分支名（detached HEAD / 失败均返回 null） */
function currentBranch(dir: string, runner: GitCommandRunner): string | null {
    return readCurrentBranch(dir, runner).branch;
}

/**
 * 幂等创建并切换工作分支。
 *
 * 三分支返回：
 *   - 已在目标分支 → `skipped`
 *   - 分支已存在（不在其上）→ `reused`（MUST NOT 覆盖或重置）
 *   - 否则 `git checkout -b <name>`
 *
 * `options.baseBranch` 显式传入时 MUST 与当前分支一致，否则以失败返回
 * （防止在错误基点上创建分支）。
 */
export function createWorkBranch(options: {
    name: string;
    baseBranch?: string;
    cwd: string;
    runner?: GitCommandRunner;
}): CreateBranchResult {
    const runner = options.runner ?? defaultGitRunner;
    const invalid = validateBranchName(options.name);
    if (invalid !== null) {
        return { action: 'failed', branch: options.name, reason: invalid };
    }

    const current = currentBranch(options.cwd, runner);
    if (current === null) {
        return {
            action: 'failed',
            branch: options.name,
            reason: '无法解析当前分支（非仓库 / detached HEAD）',
        };
    }
    if (current === options.name) {
        return {
            action: 'skipped',
            branch: options.name,
            baseBranch: options.baseBranch ?? current,
            reason: '已在目标分支',
        };
    }
    if (options.baseBranch !== undefined && options.baseBranch !== current) {
        return {
            action: 'failed',
            branch: options.name,
            baseBranch: options.baseBranch,
            reason: `基点分支不一致：声明 ${options.baseBranch}，实际当前 ${current}`,
        };
    }

    const exists = runner('git', ['rev-parse', '--verify', '--quiet', `refs/heads/${options.name}`], {
        cwd: options.cwd,
    });
    if (exists.status === 0 && exists.error === undefined) {
        // 复用既有分支时 MUST 切换过去 —— 否则后续写操作仍落在当前分支上，
        // 回执声称 work-branch 却未实际隔离（分支隔离语义被静默破坏）。
        const checkout = runner('git', ['checkout', options.name], { cwd: options.cwd });
        if (checkout.status !== 0 || checkout.error !== undefined) {
            return {
                action: 'failed',
                branch: options.name,
                baseBranch: current,
                reason: tailOutput(checkout),
            };
        }
        return {
            action: 'reused',
            branch: options.name,
            baseBranch: current,
            reason: '分支已存在，复用而不覆盖',
        };
    }

    const created = runner('git', ['checkout', '-b', options.name], { cwd: options.cwd });
    if (created.status !== 0 || created.error !== undefined) {
        return {
            action: 'failed',
            branch: options.name,
            baseBranch: current,
            reason: tailOutput(created),
        };
    }
    return { action: 'created', branch: options.name, baseBranch: current };
}

/**
 * 合并工作分支（`git merge --no-ff`）。
 *
 * 冲突时返回冲突文件清单且 **MUST NOT** 执行 `git merge --abort` / `git reset --hard`
 * —— 冲突态保留供调用方与用户处置。任何失败均返回状态而不抛错。
 */
export function mergeWorkBranch(options: {
    name: string;
    into?: string;
    cwd: string;
    runner?: GitCommandRunner;
}): MergeBranchResult {
    const runner = options.runner ?? defaultGitRunner;
    const invalid = validateBranchName(options.name);
    if (invalid !== null) {
        return { ok: false, merged: false, conflicts: [], detail: invalid };
    }

    if (options.into !== undefined) {
        const checkout = runner('git', ['checkout', options.into], { cwd: options.cwd });
        if (checkout.status !== 0 || checkout.error !== undefined) {
            return { ok: false, merged: false, conflicts: [], detail: tailOutput(checkout) };
        }
    }

    const merge = runner('git', ['merge', '--no-ff', '--no-edit', options.name], { cwd: options.cwd });
    if (merge.status === 0 && merge.error === undefined) {
        return { ok: true, merged: true, conflicts: [] };
    }

    const conflicts = runner('git', ['diff', '--name-only', '--diff-filter=U'], { cwd: options.cwd });
    const conflictFiles =
        conflicts.status === 0 && conflicts.error === undefined
            ? `${conflicts.stdout ?? ''}`
                  .split(/\r?\n/)
                  .map((line) => line.trim())
                  .filter((line) => line !== '')
            : [];

    return {
        ok: false,
        merged: false,
        conflicts: conflictFiles,
        detail: tailOutput(merge),
    };
}

/**
 * 删除已合并分支（`git branch -d`，**非** `-D`）。
 *
 * 未合并分支会被 git 拒绝 → 返回 `skipped` + 原因；MUST NOT 强制删除。
 */
export function deleteMergedBranch(options: {
    name: string;
    cwd: string;
    runner?: GitCommandRunner;
}): DeleteBranchResult {
    const runner = options.runner ?? defaultGitRunner;
    const invalid = validateBranchName(options.name);
    if (invalid !== null) {
        return { action: 'skipped', reason: invalid };
    }
    const result = runner('git', ['branch', '-d', options.name], { cwd: options.cwd });
    if (result.status === 0 && result.error === undefined) {
        return { action: 'deleted' };
    }
    return { action: 'skipped', reason: tailOutput(result) };
}


// ── worktree 能力（变更 worktree-branch-isolation） ─────────────────────

/** worktree 根目录（仓库内子目录，受 .gitignore 忽略） */
export const WORKTREES_DIR = '.worktrees';

/** 种子化：从主工作区复制的条目（含未跟踪 / 被忽略内容） */
export const WORKTREE_SEED_COPY_ENTRIES = ['.iagent', 'openspec'] as const;

/** 种子化：以目录联接 / 符号链接共享的依赖目录 */
export const WORKTREE_SEED_LINK_ENTRIES = ['node_modules', '.venv'] as const;

/** worktree 创建失败的机器可读分类 */
export type CreateWorktreeFailureCode =
    | 'invalid-name'
    | 'invalid-branch'
    | 'not-a-repo'
    | 'detached-head'
    | 'branch-in-use'
    | 'branch-mismatch'
    | 'target-dir-exists'
    | 'worktree-add-failed';

/** worktree 创建结果 */
export interface CreateWorktreeResult {
    action: 'created' | 'reused' | 'skipped' | 'failed';
    worktreePath: string;
    branch: string;
    baseBranch?: string;
    reason?: string;
    warnings?: string[];
    /** 失败分类（可据此给出恢复/手工处置提示） */
    code?: CreateWorktreeFailureCode;
    /** 面向用户/技能的修复提示 */
    hint?: string;
    /** 主工作区根（相对路径 worktreePath 的基准） */
    repoRoot?: string;
    /** worktree 绝对路径（跨 cwd 时的工作根基准） */
    worktreeAbsolutePath?: string;
}

/** Git 注册的单个 worktree（`git worktree list --porcelain` 解析结果） */
export interface WorktreeEntry {
    path: string;
    branch?: string;
    detached: boolean;
    prunable: boolean;
    locked: boolean;
}

/** 当前目录所属仓库上下文 */
export interface RepositoryContext {
    /** 当前 cwd 所属工作树根（`git rev-parse --show-toplevel`，失败时回退 cwd） */
    toplevel: string;
    /** 主工作区根（worktree 列表首项；列表不可用时同 toplevel） */
    mainRoot: string;
    /** cwd 是否位于 linked worktree 内 */
    isLinkedWorktree: boolean;
    branch: string | null;
    detached: boolean;
    /** 分支读取是否失败（非仓库 / Git 不可用） */
    branchFailed: boolean;
    /** 注册的 worktree 列表；读取失败时为 null（走兼容回退） */
    worktrees: WorktreeEntry[] | null;
}

/** worktree 移除结果 */
export interface RemoveWorktreeResult {
    action: 'removed' | 'skipped' | 'failed';
    branchDeleted?: boolean;
    reason?: string;
}

/** worktree 名称校验（与分支名校验同口径，拒绝路径注入） */
export function validateWorktreeName(name: string): string | null {
    return validateBranchName(name);
}

/** 派生 worktree 相对路径（仓库内子目录，正斜杠归一化） */
export function deriveWorktreePath(name: string): string {
    return `${WORKTREES_DIR}/${name}`;
}

/** 种子化：复制条目并建立依赖目录链接；单项失败记入 warnings 而不抛错 */
function seedWorktree(mainRoot: string, worktreeRoot: string): string[] {
    const warnings: string[] = [];
    for (const entry of WORKTREE_SEED_COPY_ENTRIES) {
        const src = path.join(mainRoot, entry);
        if (!fs.existsSync(src)) continue;
        const dst = path.join(worktreeRoot, entry);
        try {
            fs.cpSync(src, dst, {
                recursive: true,
                force: true,
                filter: (item) => {
                    const base = path.basename(item);
                    if (base === '.git' || base === WORKTREES_DIR || base === 'node_modules') {
                        return false;
                    }
                    return true;
                },
            });
        } catch (error) {
            warnings.push(`种子化复制失败：${entry}（${(error as Error).message}）`);
        }
    }
    for (const entry of WORKTREE_SEED_LINK_ENTRIES) {
        const src = path.join(mainRoot, entry);
        const dst = path.join(worktreeRoot, entry);
        if (!fs.existsSync(src) || fs.existsSync(dst)) continue;
        try {
            if (!fs.statSync(src).isDirectory()) {
                warnings.push(`依赖目录链接失败：${entry}（源不是目录）`);
                continue;
            }
            fs.symlinkSync(src, dst, process.platform === 'win32' ? 'junction' : 'dir');
        } catch (error) {
            warnings.push(`依赖目录链接失败：${entry}（${(error as Error).message}）`);
        }
    }
    return warnings;
}

/** 在主工作区 .gitignore 追加 `.worktrees/` 条目（已有则跳过；失败仅记 warning） */
function ensureWorktreesIgnored(mainRoot: string): string[] {
    try {
        const gitignore = path.join(mainRoot, '.gitignore');
        const existing = fs.existsSync(gitignore) ? fs.readFileSync(gitignore, 'utf8') : '';
        if (/^\.worktrees\/?$/m.test(existing)) return [];
        const prefix = existing === '' || existing.endsWith('\n') ? existing : `${existing}\n`;
        fs.writeFileSync(gitignore, `${prefix}.worktrees/\n`, 'utf8');
        return [];
    } catch (error) {
        return [`写入 .gitignore 忽略条目失败：${(error as Error).message}`];
    }
}

/** 路径归一化后比较（Windows 大小写 / 分隔符不敏感） */
function samePath(left: string, right: string): boolean {
    const a = path.resolve(left);
    const b = path.resolve(right);
    if (process.platform === 'win32') return a.toLowerCase() === b.toLowerCase();
    return a === b;
}

/** 解析 `git worktree list --porcelain` 输出（路径保持绝对路径） */
function parseWorktreeList(output: string, cwd: string): WorktreeEntry[] {
    const entries: WorktreeEntry[] = [];
    let current: WorktreeEntry | null = null;
    const push = (): void => {
        if (current !== null) entries.push(current);
        current = null;
    };
    for (const line of output.split(/\r?\n/)) {
        if (line.trim() === '') {
            push();
            continue;
        }
        if (line.startsWith('worktree ')) {
            push();
            const rawPath = line.slice('worktree '.length).trim();
            current = {
                path: path.isAbsolute(rawPath) ? path.resolve(rawPath) : path.resolve(cwd, rawPath),
                detached: false,
                prunable: false,
                locked: false,
            };
            continue;
        }
        if (current === null) continue;
        if (line.startsWith('branch ')) {
            const ref = line.slice('branch '.length).trim();
            current.branch = ref.startsWith('refs/heads/') ? ref.slice('refs/heads/'.length) : ref;
        } else if (line.trim() === 'detached') {
            current.detached = true;
        } else if (line.startsWith('prunable')) {
            current.prunable = true;
        } else if (line.startsWith('locked')) {
            current.locked = true;
        }
    }
    push();
    return entries;
}

/**
 * 读取仓库上下文（cwd 所属工作树根、主工作区根、当前分支、已注册 worktree 列表）。
 *
 * - `git rev-parse --show-toplevel` 失败或输出非绝对路径时回退 cwd（兼容测试 mock / 旧环境）
 * - `git worktree list --porcelain` 失败时 `worktrees = null`，调用方退回既有目录探测逻辑
 */
export function readRepositoryContext(cwd: string, runner: GitCommandRunner = defaultGitRunner): RepositoryContext {
    const resolvedCwd = path.resolve(cwd);
    const topResult = runner('git', ['rev-parse', '--show-toplevel'], { cwd: resolvedCwd });
    const topRaw = topResult.status === 0 && topResult.error === undefined ? `${topResult.stdout ?? ''}`.trim() : '';
    const toplevel = topRaw !== '' && path.isAbsolute(topRaw) ? path.resolve(topRaw) : resolvedCwd;

    const listResult = runner('git', ['worktree', 'list', '--porcelain'], { cwd: toplevel });
    const worktrees =
        listResult.status === 0 && listResult.error === undefined
            ? parseWorktreeList(`${listResult.stdout ?? ''}`, toplevel)
            : null;
    const mainRoot = worktrees !== null && worktrees.length > 0 ? worktrees[0].path : toplevel;

    const current = readCurrentBranch(toplevel, runner);
    let branch = current.branch;
    let detached = current.detached;
    let branchFailed = current.failed;
    if (worktrees !== null) {
        const own = worktrees.find((entry) => samePath(entry.path, toplevel));
        if (own !== undefined) {
            if (own.detached) {
                branch = null;
                detached = true;
                branchFailed = false;
            } else if (own.branch !== undefined) {
                branch = own.branch;
                detached = false;
                branchFailed = false;
            }
        }
    }
    return {
        toplevel,
        mainRoot,
        isLinkedWorktree: !samePath(mainRoot, toplevel),
        branch,
        detached,
        branchFailed,
        worktrees,
    };
}

/** `git worktree add` 失败输出是否属于失效注册 / 占用（可 prune 后重试一次） */
function isStaleWorktreeAddError(message: string): boolean {
    return /already registered|missing but already registered|already checked out|already exists|is a missing but/i.test(
        message,
    );
}

/**
 * 创建 / 复用 worktree（幂等，安全自愈）。
 *
 * - 以主工作区根为基准定位 `.worktrees/<name>`，cwd 为子目录 / linked worktree 时不再嵌套创建
 * - 以 `git worktree list --porcelain` 注册表为准：失效注册（目录缺失 / prunable）自动 prune 后重试；
 *   空的目标目录自动移除；非空未注册目录、分支被其他存活 worktree / 主工作区占用时失败并给 hint
 * - 新建：`git worktree add <path> -b <branch> <base>`
 * - 失败降级返回 `failed` + code/reason/hint（不抛错）
 * - 成功后从当前项目根种子化 `.iagent/` 与 `openspec/` 并链接依赖目录，失败进 `warnings`
 */
export function createWorktree(options: {
    name: string;
    branch?: string;
    baseBranch?: string;
    cwd: string;
    runner?: GitCommandRunner;
    seed?: boolean;
}): CreateWorktreeResult {
    const runner = options.runner ?? defaultGitRunner;
    const branch = options.branch ?? `iagent/${options.name}`;
    const invalidName = validateWorktreeName(options.name);
    if (invalidName !== null) {
        return { action: 'failed', worktreePath: '', branch, reason: invalidName, code: 'invalid-name' };
    }
    const invalidBranch = validateBranchName(branch);
    if (invalidBranch !== null) {
        return {
            action: 'failed',
            worktreePath: deriveWorktreePath(options.name),
            branch,
            reason: invalidBranch,
            code: 'invalid-branch',
        };
    }

    const context = readRepositoryContext(options.cwd, runner);
    const worktreePath = deriveWorktreePath(options.name);
    const mainRoot = context.mainRoot;
    const worktreeAbsolutePath = path.resolve(path.join(mainRoot, worktreePath));
    const worktreeLocation = { repoRoot: mainRoot, worktreeAbsolutePath };

    const fail = (
        code: CreateWorktreeFailureCode,
        reason: string,
        extra: Partial<CreateWorktreeResult> = {},
    ): CreateWorktreeResult => ({
        action: 'failed',
        worktreePath,
        branch,
        ...worktreeLocation,
        reason,
        code,
        ...extra,
    });

    if (context.branchFailed) {
        return fail('not-a-repo', '无法解析仓库上下文（非 Git 仓库或 Git 不可用）', {
            hint: '请确认当前目录位于 Git 仓库内且 git 可用；确认后将降级 branchMode=none 在主工作区继续',
        });
    }
    if (context.detached) {
        return fail('detached-head', '当前处于 detached HEAD，无法确定基分支', {
            hint: '请先切回一个分支后重试',
        });
    }

    // 主工作区为 detached 时，linked worktree 内创建仍可回退到当前分支；记录可用基分支
    const mainEntry = context.worktrees !== null && context.worktrees.length > 0 ? context.worktrees[0] : undefined;
    let defaultBase: string | null = context.branch;
    if (context.isLinkedWorktree && mainEntry !== undefined) {
        defaultBase = mainEntry.detached ? null : (mainEntry.branch ?? null);
    }
    const baseBranch = options.baseBranch ?? defaultBase ?? undefined;

    // 已在目标分支的 linked worktree 内：直接复用当前 worktree，MUST NOT 嵌套创建
    if (context.isLinkedWorktree && context.branch === branch) {
        const relative = path.relative(mainRoot, context.toplevel).replace(/\\/g, '/');
        const reusedPath = relative !== '' && !relative.startsWith('..') ? relative : worktreePath;
        return {
            action: 'reused',
            worktreePath: reusedPath,
            branch,
            ...(baseBranch === undefined ? {} : { baseBranch }),
            repoRoot: mainRoot,
            worktreeAbsolutePath: context.toplevel,
            reason: '当前已在目标分支的 worktree 内，复用当前 worktree',
        };
    }

    let worktrees = context.worktrees;
    let pruneAttempted = false;
    const pruneStaleWorktrees = (): string | null => {
        if (pruneAttempted) return null;
        pruneAttempted = true;
        const pruned = runner('git', ['worktree', 'prune', '--expire', 'now'], { cwd: mainRoot });
        if (pruned.status !== 0 || pruned.error !== undefined) return tailOutput(pruned);
        return null;
    };

    // 1) 目标路径已注册
    const targetEntry = worktrees?.find((entry) => samePath(entry.path, worktreeAbsolutePath));
    if (targetEntry !== undefined) {
        const targetExists = fs.existsSync(worktreeAbsolutePath);
        if (!targetExists || targetEntry.prunable) {
            const pruneError = pruneStaleWorktrees();
            if (pruneError !== null) {
                return fail('worktree-add-failed', `清理失效 worktree 注册失败：${pruneError}`, {
                    hint: `请手工执行 git worktree prune --expire now（仓库：${mainRoot}）后重试`,
                });
            }
            worktrees = worktrees!.filter((entry) => entry !== targetEntry);
        } else if (targetEntry.detached || targetEntry.branch !== branch) {
            return fail(
                'branch-mismatch',
                `worktree 已存在但分支不一致：期望 ${branch}，实际 ${targetEntry.branch ?? 'detached HEAD'}`,
                {
                    ...(baseBranch === undefined ? {} : { baseBranch }),
                    hint: `目标路径：${worktreeAbsolutePath}；MUST NOT 覆盖，请先手工确认或移除该 worktree 后重试`,
                },
            );
        } else {
            return {
                action: 'reused',
                worktreePath,
                branch,
                ...(baseBranch === undefined ? {} : { baseBranch }),
                ...worktreeLocation,
                reason: 'worktree 已注册且分支一致，复用而不覆盖',
            };
        }
    }

    // 2) 注册表不可用（旧 Git / mock 回退）：保留既有「目录存在 + 分支一致即复用」行为
    if (worktrees === null && fs.existsSync(worktreeAbsolutePath)) {
        const existing = runner('git', ['rev-parse', '--abbrev-ref', 'HEAD'], { cwd: worktreeAbsolutePath });
        const existingBranch =
            existing.status === 0 && existing.error === undefined ? `${existing.stdout ?? ''}`.trim() : '';
        if (existingBranch !== branch) {
            return fail(
                'branch-mismatch',
                `worktree 已存在但分支不一致：期望 ${branch}，实际 ${existingBranch || '未知'}`,
                {
                    ...(baseBranch === undefined ? {} : { baseBranch }),
                    hint: `目标路径：${worktreeAbsolutePath}；MUST NOT 覆盖，请先手工确认或移除该 worktree 后重试`,
                },
            );
        }
        return {
            action: 'reused',
            worktreePath,
            branch,
            ...(baseBranch === undefined ? {} : { baseBranch }),
            ...worktreeLocation,
            reason: 'worktree 已存在，复用而不覆盖',
        };
    }

    // 3) 目标路径存在但未注册：仅安全清理空目录，非空目录 MUST NOT 递归删除
    if (worktrees !== null && fs.existsSync(worktreeAbsolutePath)) {
        let isDir = false;
        let isNonEmpty = false;
        try {
            isDir = fs.lstatSync(worktreeAbsolutePath).isDirectory();
            isNonEmpty = isDir && fs.readdirSync(worktreeAbsolutePath).length > 0;
        } catch {
            isDir = false;
        }
        if (!isDir || isNonEmpty) {
            return fail('target-dir-exists', `目标路径已存在但未注册为 worktree：${worktreePath}`, {
                hint: `请检查 ${worktreeAbsolutePath}（git worktree list 查看注册情况）并手工清理后重试；MUST NOT 自动递归删除`,
            });
        }
        try {
            fs.rmdirSync(worktreeAbsolutePath);
        } catch (error) {
            return fail('target-dir-exists', `清理残留空目录失败：${(error as Error).message}`, {
                hint: `请手工删除空目录 ${worktreeAbsolutePath} 后重试`,
            });
        }
    }

    // 4) 目标分支被其他存活 worktree（含主工作区）占用
    const occupant = worktrees?.find((entry) => entry.branch === branch);
    if (occupant !== undefined) {
        const occupantExists = fs.existsSync(occupant.path);
        if (!occupantExists || occupant.prunable) {
            const pruneError = pruneStaleWorktrees();
            if (pruneError !== null) {
                return fail('worktree-add-failed', `清理失效 worktree 注册失败：${pruneError}`, {
                    hint: `请手工执行 git worktree prune --expire now 后重试`,
                });
            }
            worktrees = worktrees!.filter((entry) => entry !== occupant);
        } else {
            const inMain = samePath(occupant.path, mainRoot);
            return fail('branch-in-use', `分支 ${branch} 已被检出在 ${occupant.path}，无法重复检出到 ${worktreePath}`, {
                ...(baseBranch === undefined ? {} : { baseBranch }),
                hint: inMain
                    ? `主工作区当前就在分支 ${branch}，请先在主工作区切回基分支后重试；MUST NOT 在本流程中强制 checkout`
                    : `请先移除占用该分支的 worktree（git worktree remove "${occupant.path}"）或改用其他分支名后重试`,
            });
        }
    }

    // 5) 创建 worktree（失效注册导致的失败 → prune 后重试一次）
    const branchExists = runner('git', ['rev-parse', '--verify', '--quiet', `refs/heads/${branch}`], {
        cwd: mainRoot,
    });
    const hasBranch = branchExists.status === 0 && branchExists.error === undefined;
    const baseRef = baseBranch;
    if (!hasBranch && baseRef === undefined) {
        return fail('detached-head', '无法确定新分支的基分支（主工作区 detached HEAD 且未指定 --base）', {
            hint: '请切回一个分支，或显式传入 --base <branch> 后重试',
        });
    }
    const addArgs = hasBranch
        ? ['worktree', 'add', worktreePath, branch]
        : ['worktree', 'add', worktreePath, '-b', branch, baseRef as string];
    const runAdd = () => runner('git', addArgs, { cwd: mainRoot });
    let added = runAdd();
    if (added.status !== 0 || added.error !== undefined) {
        const firstMessage = tailOutput(added);
        if (isStaleWorktreeAddError(firstMessage)) {
            const pruneError = pruneStaleWorktrees();
            if (pruneError === null) added = runAdd();
        }
        if (added.status !== 0 || added.error !== undefined) {
            const message = tailOutput(added);
            const latestOccupant = worktrees?.find((entry) => entry.branch === branch);
            if (latestOccupant !== undefined && !samePath(latestOccupant.path, worktreeAbsolutePath)) {
                return fail('branch-in-use', `分支 ${branch} 已被检出在 ${latestOccupant.path}`, {
                    ...(baseBranch === undefined ? {} : { baseBranch }),
                    hint: `请先移除占用该分支的 worktree（git worktree remove "${latestOccupant.path}"）后重试`,
                });
            }
            return fail('worktree-add-failed', message, {
                ...(baseBranch === undefined ? {} : { baseBranch }),
                hint: `目标路径：${worktreeAbsolutePath}；可运行 git worktree list 查看注册状态后手工处置`,
            });
        }
    }

    const warnings = [
        ...(options.seed === false ? [] : seedWorktree(context.toplevel, worktreeAbsolutePath)),
        ...ensureWorktreesIgnored(mainRoot),
    ];
    return {
        action: 'created',
        worktreePath,
        branch,
        ...(baseBranch === undefined ? {} : { baseBranch }),
        ...worktreeLocation,
        ...(warnings.length > 0 ? { warnings } : {}),
    };
}

/**
 * 合并 worktree 分支回基分支。
 *
 * 合并前校验主工作区当前分支 === 目标分支（`into` 缺省取当前分支；不一致返回失败而不 checkout）；
 * 冲突返回清单且 MUST NOT abort / reset --hard / stash。
 */
export function mergeWorktreeBranch(options: {
    name: string;
    branch?: string;
    into?: string;
    cwd: string;
    runner?: GitCommandRunner;
}): MergeBranchResult {
    const runner = options.runner ?? defaultGitRunner;
    const branch = options.branch ?? `iagent/${options.name}`;
    const invalid = validateBranchName(branch);
    if (invalid !== null) {
        return { ok: false, merged: false, conflicts: [], detail: invalid };
    }
    const current = currentBranch(options.cwd, runner);
    if (current === null) {
        return { ok: false, merged: false, conflicts: [], detail: '无法解析主工作区当前分支（非仓库 / detached HEAD）' };
    }
    const target = options.into ?? current;
    if (current !== target) {
        return {
            ok: false,
            merged: false,
            conflicts: [],
            detail: `主工作区当前分支与目标分支不一致：当前 ${current}，目标 ${target}`,
        };
    }
    const merge = runner('git', ['merge', '--no-ff', '--no-edit', branch], { cwd: options.cwd });
    if (merge.status === 0 && merge.error === undefined) {
        return { ok: true, merged: true, conflicts: [] };
    }
    const conflicts = runner('git', ['diff', '--name-only', '--diff-filter=U'], { cwd: options.cwd });
    const conflictFiles =
        conflicts.status === 0 && conflicts.error === undefined
            ? `${conflicts.stdout ?? ''}`
                  .split(/\r?\n/)
                  .map((line) => line.trim())
                  .filter((line) => line !== '')
            : [];
    return { ok: false, merged: false, conflicts: conflictFiles, detail: tailOutput(merge) };
}

/**
 * 移除 worktree 并删除已合并分支（`git branch -d`，非 `-D`）。
 *
 * 移除失败返回 `failed` + reason 而不抛错；调用方按 WARN + 残留路径处理。
 */
export function removeWorktree(options: {
    name: string;
    branch?: string;
    cwd: string;
    runner?: GitCommandRunner;
}): RemoveWorktreeResult {
    const runner = options.runner ?? defaultGitRunner;
    const invalid = validateWorktreeName(options.name);
    if (invalid !== null) {
        return { action: 'failed', reason: invalid };
    }
    const worktreePath = deriveWorktreePath(options.name);
    const removed = runner('git', ['worktree', 'remove', worktreePath], { cwd: options.cwd });
    if (removed.status !== 0 || removed.error !== undefined) {
        return { action: 'failed', reason: tailOutput(removed) };
    }
    if (options.branch === undefined) {
        return { action: 'removed', branchDeleted: false };
    }
    const deleted = deleteMergedBranch({ name: options.branch, cwd: options.cwd, runner });
    return {
        action: 'removed',
        branchDeleted: deleted.action === 'deleted',
        ...(deleted.action === 'deleted' ? {} : { reason: deleted.reason ?? '分支未合并，保留' }),
    };
}

/** 截取输出尾部作为失败摘要（最多 3 行 / 300 字符） */
function tailOutput(result: SpawnCommandResult): string {
    const raw = `${result.stderr ?? ''}`.trim() || `${result.stdout ?? ''}`.trim();
    if (raw === '') return `退出码 ${result.status ?? 'null'}`;
    return raw.split(/\r?\n/).slice(-3).join(' | ').slice(0, 300);
}
