/**
 * iagent git 命令组：Git 环境与仓库状态的确定性查询、幂等初始化与分支操作。
 *
 * 供技能正文确定性调用，避免模型自行拼命令：
 *   iagent git status [--json]                          环境与仓库状态快照（纯只读）
 *   iagent git init   [--json]                          幂等初始化仓库
 *   iagent git branch [--create <name>|--delete <name>] 工作分支创建 / 复用 / 删除
 *   iagent git merge  <branch> [--into <branch>]        合并工作分支（冲突不 abort）
 *
 * 契约见 `openspec/specs/git-capability-cli/spec.md` 与
 * `openspec/specs/git-branch-capability/spec.md`。
 */

import { Command } from 'commander';
import * as path from 'node:path';
import {
    detectGit,
    findRepositoryRoot,
    readCurrentBranch,
    initRepository,
    probeInstallers,
    defaultGitRunner,
    createWorkBranch,
    mergeWorkBranch,
    deleteMergedBranch,
    createWorktree,
    mergeWorktreeBranch,
    removeWorktree,
    type GitCommandRunner,
    type CreateWorktreeResult,
} from '../core/git-capability.js';

/** status 输出结构 */
export interface GitStatusOutput {
    installed: boolean;
    version?: string;
    isRepo: boolean;
    parentRepo: string | null;
    /** 当前目录所属仓库根（含子目录 / linked worktree） */
    repoRoot?: string;
    /** 当前分支；detached HEAD 时缺省 */
    branch?: string;
    /** 是否处于 detached HEAD */
    detached?: boolean;
    installers: Array<{ name: string; display: string }>;
}

/** init 输出结构 */
export interface GitInitOutput {
    action: 'created' | 'skipped' | 'failed';
    reason?: string;
}

/** branch 输出结构（创建 / 复用 / 跳过 / 删除 / 失败的统一形态） */
export interface GitBranchOutput {
    action: 'created' | 'reused' | 'skipped' | 'deleted' | 'failed';
    branch: string;
    baseBranch?: string;
    reason?: string;
}

/** merge 输出结构 */
export interface GitMergeOutput {
    ok: boolean;
    merged: boolean;
    conflicts: string[];
    detail?: string;
}

/** worktree 输出结构（创建 / 复用 / 移除 / 跳过 / 失败的统一形态） */
export interface GitWorktreeOutput {
    action: 'created' | 'reused' | 'removed' | 'skipped' | 'failed';
    worktreePath?: string;
    branch?: string;
    baseBranch?: string;
    branchDeleted?: boolean;
    reason?: string;
    warnings?: string[];
    /** 失败分类（机器可读） */
    code?: CreateWorktreeResult['code'];
    /** 修复提示 */
    hint?: string;
    /** 主工作区根（worktreePath 的基准） */
    repoRoot?: string;
    /** worktree 绝对路径（工作根） */
    worktreeAbsolutePath?: string;
}

/**
 * 收集 Git 环境状态（纯只读）。
 *
 * @param projectRoot - 项目根目录
 * @param options - 可注入 detect/runner 以便测试（缺省走真实命令）
 */
export function runGitStatus(
    projectRoot: string,
    options: {
        detect?: () => ReturnType<typeof detectGit>;
        probInstallers?: () => ReturnType<typeof probeInstallers>;
        runner?: GitCommandRunner;
    } = {},
): GitStatusOutput {
    const status = (options.detect ?? (() => detectGit()))();
    const installers = status.installed
        ? []
        : (options.probInstallers ?? (() => probeInstallers()))();
    const cwd = path.resolve(projectRoot);
    const repoRoot = findRepositoryRoot(cwd);
    const isRepo = repoRoot !== null;
    const branchInfo = isRepo ? readCurrentBranch(cwd, options.runner ?? defaultGitRunner) : null;
    return {
        installed: status.installed,
        ...(status.version === undefined ? {} : { version: status.version }),
        isRepo,
        parentRepo: isRepo && repoRoot !== cwd ? repoRoot : null,
        ...(repoRoot === null ? {} : { repoRoot }),
        ...(branchInfo !== null && !branchInfo.failed && branchInfo.detached ? { detached: true } : {}),
        ...(branchInfo !== null && !branchInfo.failed && branchInfo.branch !== null
            ? { branch: branchInfo.branch, detached: false }
            : {}),
        installers: installers.map((item) => ({ name: item.name, display: item.display })),
    };
}

/**
 * 执行幂等初始化。
 *
 * @param projectRoot - 项目根目录
 * @param options - 可注入 detect（测试用）
 */
export function runGitInit(
    projectRoot: string,
    options: { detect?: () => ReturnType<typeof detectGit> } = {},
): GitInitOutput {
    const result = initRepository(path.resolve(projectRoot), defaultGitRunner, options);
    return result.action === 'created' || result.action === 'skipped'
        ? { action: result.action, ...(result.reason === undefined ? {} : { reason: result.reason }) }
        : { action: 'failed', reason: result.reason };
}

/**
 * 执行分支创建 / 删除（可注入 runner 以便测试）。
 *
 * `--create` 与 `--delete` 互斥；两者皆缺时只读输出当前分支状态。
 */
export function runGitBranch(
    projectRoot: string,
    options: { create?: string; delete?: string; base?: string; runner?: GitCommandRunner } = {},
): GitBranchOutput {
    const runner = options.runner ?? defaultGitRunner;
    if (options.create !== undefined) {
        const result = createWorkBranch({
            name: options.create,
            ...(options.base === undefined ? {} : { baseBranch: options.base }),
            cwd: path.resolve(projectRoot),
            runner,
        });
        return {
            action: result.action,
            branch: result.branch,
            ...(result.baseBranch === undefined ? {} : { baseBranch: result.baseBranch }),
            ...(result.reason === undefined ? {} : { reason: result.reason }),
        };
    }
    if (options.delete !== undefined) {
        const result = deleteMergedBranch({
            name: options.delete,
            cwd: path.resolve(projectRoot),
            runner,
        });
        return {
            action: result.action === 'deleted' ? 'deleted' : 'skipped',
            branch: options.delete,
            ...(result.reason === undefined ? {} : { reason: result.reason }),
        };
    }
    return { action: 'skipped', branch: '', reason: '未指定 --create 或 --delete' };
}

/** 执行分支合并（可注入 runner 以便测试） */
export function runGitMerge(
    projectRoot: string,
    branch: string,
    options: { into?: string; runner?: GitCommandRunner } = {},
): GitMergeOutput {
    return mergeWorkBranch({
        name: branch,
        ...(options.into === undefined ? {} : { into: options.into }),
        cwd: path.resolve(projectRoot),
        runner: options.runner ?? defaultGitRunner,
    });
}

/**
 * 执行 worktree 创建 / 移除 / 合并（可注入 runner 以便测试）。
 */
export function runGitWorktree(
    projectRoot: string,
    options: {
        create?: string;
        remove?: string;
        merge?: string;
        branch?: string;
        base?: string;
        into?: string;
        runner?: GitCommandRunner;
    } = {},
): GitWorktreeOutput {
    const runner = options.runner ?? defaultGitRunner;
    const cwd = path.resolve(projectRoot);
    if (options.create !== undefined) {
        const result = createWorktree({
            name: options.create,
            ...(options.branch === undefined ? {} : { branch: options.branch }),
            ...(options.base === undefined ? {} : { baseBranch: options.base }),
            cwd,
            runner,
        });
        return {
            action: result.action,
            worktreePath: result.worktreePath,
            branch: result.branch,
            ...(result.baseBranch === undefined ? {} : { baseBranch: result.baseBranch }),
            ...(result.reason === undefined ? {} : { reason: result.reason }),
            ...(result.warnings === undefined ? {} : { warnings: result.warnings }),
            ...(result.code === undefined ? {} : { code: result.code }),
            ...(result.hint === undefined ? {} : { hint: result.hint }),
            ...(result.repoRoot === undefined ? {} : { repoRoot: result.repoRoot }),
            ...(result.worktreeAbsolutePath === undefined
                ? {}
                : { worktreeAbsolutePath: result.worktreeAbsolutePath }),
        };
    }
    if (options.remove !== undefined) {
        const result = removeWorktree({
            name: options.remove,
            branch: options.branch ?? `iagent/${options.remove}`,
            cwd,
            runner,
        });
        return {
            action: result.action,
            worktreePath: `.worktrees/${options.remove}`,
            branch: options.branch ?? `iagent/${options.remove}`,
            ...(result.branchDeleted === undefined ? {} : { branchDeleted: result.branchDeleted }),
            ...(result.reason === undefined ? {} : { reason: result.reason }),
        };
    }
    if (options.merge !== undefined) {
        return { action: 'skipped', reason: '--merge 请使用 runGitWorktreeMerge' };
    }
    return { action: 'skipped', reason: '未指定 --create / --remove / --merge' };
}

/** 执行 worktree 合并（独立输出与 merge 同形） */
export function runGitWorktreeMerge(
    projectRoot: string,
    name: string,
    options: { branch?: string; into?: string; runner?: GitCommandRunner } = {},
): GitMergeOutput {
    return mergeWorktreeBranch({
        name,
        ...(options.branch === undefined ? {} : { branch: options.branch }),
        ...(options.into === undefined ? {} : { into: options.into }),
        cwd: path.resolve(projectRoot),
        runner: options.runner ?? defaultGitRunner,
    });
}

/** 构造 git 子命令组 */
export function buildGitCommand(): Command {
    const git = new Command('git')
        .description('Git 环境与仓库状态查询、幂等初始化');

    git.command('status')
        .description('输出 Git 环境与仓库状态（纯只读）')
        .option('--json', '以 JSON 输出（供程序处理）')
        .action((options: { json?: boolean }) => {
            const output = runGitStatus(process.cwd());
            if (options.json === true) {
                console.log(JSON.stringify(output, null, 2));
                return;
            }
            console.log(`Git：${output.installed ? `已安装（${output.version ?? '版本未知'}）` : '未安装'}`);
            console.log(
                `仓库：${output.isRepo ? `是（根：${output.repoRoot ?? output.parentRepo ?? '未知'}）` : output.parentRepo === null ? '否' : `否（上级仓库：${output.parentRepo}）`}`,
            );
            if (output.detached === true) {
                console.log('分支：detached HEAD');
            } else if (output.branch !== undefined) {
                console.log(`分支：${output.branch}`);
            }
            if (output.installers.length > 0) {
                console.log('可用安装器：');
                for (const installer of output.installers) console.log(`  - ${installer.name}：${installer.display}`);
            }
            // 状态查询不是错误：未安装也返回 0
        });

    git.command('init')
        .description('幂等初始化 Git 仓库（已存在或上级有仓库时跳过）')
        .option('--json', '以 JSON 输出（供程序处理）')
        .action((options: { json?: boolean }) => {
            const output = runGitInit(process.cwd());
            if (options.json === true) {
                console.log(JSON.stringify(output, null, 2));
            } else {
                const text =
                    output.action === 'created' ? 'Git 仓库已初始化' :
                    output.action === 'skipped' ? `已跳过：${output.reason ?? ''}` :
                    `初始化失败：${output.reason ?? '未知原因'}`;
                console.log(text);
            }
            if (output.action === 'failed') {
                process.exitCode = 1;
            }
        });

    git.command('branch')
        .description('工作分支创建 / 复用 / 删除（无参数时仅报告跳过）')
        .option('--create <name>', '创建并切换到工作分支（已存在则复用）')
        .option('--delete <name>', '删除已合并的工作分支（未合并时跳过）')
        .option('--base <branch>', '声明基点分支（须与当前分支一致）')
        .option('--json', '以 JSON 输出（供程序处理）')
        .action((options: { create?: string; delete?: string; base?: string; json?: boolean }) => {
            const output = runGitBranch(process.cwd(), options);
            if (options.json === true) {
                console.log(JSON.stringify(output, null, 2));
            } else {
                const text =
                    output.action === 'created' ? `工作分支已创建：${output.branch}（基分支 ${output.baseBranch ?? '?'}）` :
                    output.action === 'reused' ? `工作分支已存在，已复用：${output.branch}（${output.reason ?? ''}）` :
                    output.action === 'deleted' ? `工作分支已删除：${output.branch}` :
                    `已跳过：${output.reason ?? ''}`;
                console.log(text);
            }
            if (output.action === 'failed') {
                process.exitCode = 1;
            }
        });

    git.command('merge <branch>')
        .description('合并工作分支到当前分支（--no-ff；冲突不 abort）')
        .option('--into <branch>', '先切换到目标分支再合并')
        .option('--json', '以 JSON 输出（供程序处理）')
        .action((branch: string, options: { into?: string; json?: boolean }) => {
            const output = runGitMerge(process.cwd(), branch, options);
            if (options.json === true) {
                console.log(JSON.stringify(output, null, 2));
            } else if (output.ok) {
                console.log(`已合并 ${branch}（--no-ff）`);
            } else if (output.conflicts.length > 0) {
                console.log(`合并冲突（未 abort，请手工处置）：`);
                for (const file of output.conflicts) console.log(`  - ${file}`);
            } else {
                console.log(`合并失败：${output.detail ?? '未知原因'}`);
            }
            if (!output.ok) {
                process.exitCode = 1;
            }
        });

    git.command('worktree')
        .description('worktree 创建 / 移除 / 合并（隔离流程工作目录）')
        .option('--create <name>', '创建并进入 .worktrees/<name>（幂等，已存在则复用）')
        .option('--remove <name>', '移除 worktree 并删除已合并分支')
        .option('--merge <name>', '合并 worktree 分支回目标分支（先校验主工作区当前分支）')
        .option('--branch <branch>', '指定工作分支名（缺省 iagent/<name>）')
        .option('--base <branch>', '指定基分支（缺省当前分支）')
        .option('--into <branch>', 'merge 的目标分支（缺省当前分支）')
        .option('--json', '以 JSON 输出（供程序处理）')
        .action(
            (options: {
                create?: string;
                remove?: string;
                merge?: string;
                branch?: string;
                base?: string;
                into?: string;
                json?: boolean;
            }) => {
                if (options.merge !== undefined) {
                    const output = runGitWorktreeMerge(process.cwd(), options.merge, options);
                    if (options.json === true) {
                        console.log(JSON.stringify(output, null, 2));
                    } else if (output.ok) {
                        console.log(`已合并 worktree 分支 ${options.merge}（--no-ff）`);
                    } else if (output.conflicts.length > 0) {
                        console.log('合并冲突（未 abort，请手工处置）：');
                        for (const file of output.conflicts) console.log(`  - ${file}`);
                    } else {
                        console.log(`合并失败：${output.detail ?? '未知原因'}`);
                    }
                    if (!output.ok) process.exitCode = 1;
                    return;
                }
                const output = runGitWorktree(process.cwd(), options);
                if (options.json === true) {
                    console.log(JSON.stringify(output, null, 2));
                } else {
                    const text =
                        output.action === 'created'
                            ? `worktree 已创建：${output.worktreePath ?? ''}（分支 ${output.branch ?? '?'}，基分支 ${output.baseBranch ?? '?'}）`
                            : output.action === 'reused'
                              ? `worktree 已存在，已复用：${output.worktreePath ?? ''}（${output.reason ?? ''}）`
                              : output.action === 'removed'
                                ? `worktree 已移除：${output.worktreePath ?? ''}`
                                : output.action === 'failed'
                                  ? `worktree 创建失败：${output.reason ?? '未知原因'}${output.code === undefined ? '' : ` [${output.code}]`}${output.hint === undefined ? '' : `；提示：${output.hint}`}`
                                  : `已跳过：${output.reason ?? ''}`;
                    console.log(text);
                    if (output.warnings !== undefined && output.warnings.length > 0) {
                        for (const warning of output.warnings) console.log(`WARN: ${warning}`);
                    }
                }
                if (output.action === 'failed') process.exitCode = 1;
            },
        );

    return git;
}
