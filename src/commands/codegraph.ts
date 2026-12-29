/**
 * iagent codegraph 命令：CodeGraph 锁状态查询与陈旧锁产物清理。
 *
 * 子命令：
 *   - `status [--json]`  —— 复用 `readCodegraphSnapshot` + `evaluateCodegraphLock` 输出确定性判定
 *   - `cleanup [--json] [--dry-run]` —— 复用 `cleanupCodegraphStaleArtifacts` 清理已死 PID 产物
 *
 * 判定与清理内核均在 `src/core/codegraph-state.ts`（单一源），本命令层只做 I/O 适配与输出。
 * 清理失败以 warnings 记录并保持退出码 0，不阻断调用方主流程。
 */

import { Command } from 'commander';
import {
    cleanupCodegraphStaleArtifacts,
    evaluateCodegraphLock,
    readCodegraphSnapshot,
    type CleanupCodegraphOptions,
    type CodegraphCleanupResult,
    type CodegraphLockVerdict,
    type LockAction,
    type LockState,
} from '../core/codegraph-state.js';

/** `iagent codegraph status` 输出契约 */
export interface CodegraphStatusReport {
    projectRoot: string;
    /** `.codegraph/` 目录是否存在 */
    dirExists: boolean;
    lockState: LockState;
    action: LockAction;
    evidence: CodegraphLockVerdict['evidence'];
}

/** status / cleanup 共享的注入选项 */
export type CodegraphCommandOptions = Omit<CleanupCodegraphOptions, 'dryRun'>;

/**
 * 读取并判定当前项目的 CodeGraph 锁状态（只读）。
 *
 * @param projectRoot - 项目根目录
 * @param options - 依赖注入项（测试注入快照 / 存活探测）
 */
export function runCodegraphStatus(
    projectRoot: string,
    options: CodegraphCommandOptions = {},
): CodegraphStatusReport {
    const snapshot = readCodegraphSnapshot(projectRoot, options);
    const verdict = evaluateCodegraphLock(snapshot, { isProcessAlive: options.isProcessAlive });
    return {
        projectRoot,
        dirExists: snapshot.dirExists,
        lockState: verdict.lockState,
        action: verdict.action,
        evidence: verdict.evidence,
    };
}

/** 渲染 status 的人类可读输出 */
export function renderCodegraphStatusText(report: CodegraphStatusReport): string {
    const artifacts = report.evidence.artifacts;
    return [
        `CodeGraph 状态：${report.lockState}（建议动作：${report.action}）`,
        `项目：${report.projectRoot}`,
        `索引目录：${report.dirExists ? '存在' : '不存在'}`,
        `锁产物：codegraph.lock=${artifacts.indexLock} / writer.pid=${artifacts.writer} / rebuild.pid=${artifacts.rebuild} / daemon.pid=${artifacts.daemon}`,
    ].join('\n');
}

/**
 * 清理当前项目的陈旧锁产物（任务后状态归还）。
 *
 * @param projectRoot - 项目根目录
 * @param options - 依赖注入项与 dryRun
 */
export function runCodegraphCleanup(
    projectRoot: string,
    options: CleanupCodegraphOptions = {},
): CodegraphCleanupResult {
    return cleanupCodegraphStaleArtifacts(projectRoot, options);
}

/** 渲染 cleanup 的人类可读输出 */
export function renderCodegraphCleanupText(result: CodegraphCleanupResult): string {
    const lines: string[] = [
        result.dryRun
            ? 'CodeGraph 清理（dry-run，不删除文件）'
            : 'CodeGraph 清理',
        `判定状态：${result.lockStateBefore}（${result.action}）`,
    ];
    if (result.removed.length > 0) {
        lines.push(`已清理：${result.removed.join(', ')}`);
    }
    if (result.wouldRemove.length > 0) {
        lines.push(`待清理：${result.wouldRemove.join(', ')}`);
    }
    if (result.preserved.length > 0) {
        lines.push(`保留：${result.preserved.map((entry) => `${entry.file}(${entry.reason})`).join(', ')}`);
    }
    if (result.skipped.length > 0) {
        lines.push(`跳过：${result.skipped.map((entry) => `${entry.file}(${entry.reason})`).join(', ')}`);
    }
    for (const warning of result.warnings) {
        lines.push(`! ${warning}`);
    }
    if (
        result.removed.length === 0
        && result.wouldRemove.length === 0
        && result.skipped.length === 0
        && result.warnings.length === 0
    ) {
        lines.push('无陈旧锁产物，无需清理');
    }
    return lines.join('\n');
}

/** 构造 codegraph 命令组 */
export function buildCodegraphCommand(): Command {
    const command = new Command('codegraph').description(
        'CodeGraph 锁状态查询与陈旧锁产物清理（status / cleanup）',
    );

    command
        .command('status')
        .description('查询 CodeGraph 锁状态（只读，复用 codegraph-state 判定内核）')
        .option('--json', '以 JSON 输出（供程序处理）')
        .action((options: { json?: boolean }) => {
            const report = runCodegraphStatus(process.cwd());
            if (options.json === true) {
                console.log(JSON.stringify(report, null, 2));
            } else {
                console.log(renderCodegraphStatusText(report));
            }
        });

    command
        .command('cleanup')
        .description('清理已死 PID 的陈旧锁产物（任务后状态归还；存活与不可解析产物保留）')
        .option('--json', '以 JSON 输出（供程序处理）')
        .option('--dry-run', '只报告待清理项，不删除文件')
        .action((options: { json?: boolean; dryRun?: boolean }) => {
            const result = runCodegraphCleanup(process.cwd(), { dryRun: options.dryRun === true });
            if (options.json === true) {
                console.log(JSON.stringify(result, null, 2));
            } else {
                console.log(renderCodegraphCleanupText(result));
            }
        });

    return command;
}
