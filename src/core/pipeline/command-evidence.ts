/**
 * 由 CLI 代为执行命令并记录可核对的事实。
 *
 * 阶段中的编译、测试等结论若要作为质量门证据，必须经此入口执行并记录退出码；
 * 仅由执行者写一句“已通过”不会生成 origin=cli 的证据。
 */

import { spawnCommand } from '../child-process.js';
import {
    recordCommandEvidence,
    type RunContext,
    type RunRecord,
} from './run-state.js';
import { loadRun, updateRun } from './run-store.js';
import { RunTransitionError } from './run-state.js';

export interface CommandEvidenceResult {
    record: RunRecord;
    exitCode: number;
    output: string;
}

/**
 * 在指定运行阶段中执行一条命令并把结果记入运行记录。
 *
 * 命令在取得证据前不持有运行锁，避免长测试阻塞其他读操作；记录时重新校验
 * 当前阶段仍为同一个，防止执行期间流程被切换。
 */
export function runCommandForEvidence(options: {
    controlRoot: string;
    runId: string;
    stageId: string;
    command: readonly string[];
    cwd?: string;
    timeout?: number;
    context?: RunContext;
    /** 质量证据标签（如 compile / test） */
    evidenceName?: string;
}): CommandEvidenceResult {
    if (options.command.length === 0) {
        throw new Error('记录命令证据需要至少一个命令参数');
    }
    const before = loadRun(options.controlRoot, options.runId);
    if (before === undefined) {
        throw new RunTransitionError(`运行记录不存在：${options.runId}`);
    }
    if (before.status !== 'active' || before.currentStage !== options.stageId) {
        throw new RunTransitionError(
            `不能为阶段 ${options.stageId} 执行证据命令：当前运行状态为 ${before.status}，活动阶段为 ${before.currentStage ?? '无'}`
        );
    }
    const [cmd, ...args] = options.command;
    const result = spawnCommand(cmd, args, {
        cwd: options.cwd,
        timeout: options.timeout,
        stdio: 'pipe',
    });
    const output = `${result.stdout ?? ''}${result.stderr ?? ''}`;
    const exitCode = result.status ?? (result.error === undefined ? 1 : 1);

    const record = updateRun(options.controlRoot, options.runId, (current) => {
        if (current.status !== 'active' || current.currentStage !== options.stageId) {
            throw new RunTransitionError(
                `命令已执行，但阶段已变为 ${current.currentStage ?? '无'}（状态 ${current.status}）；结果未记入运行记录`
            );
        }
        return recordCommandEvidence(
            current,
            options.stageId,
            options.command,
            exitCode,
            result.error === undefined ? output : `${output}\n${result.error.message}`,
            options.context,
            options.evidenceName
        );
    });

    return { record, exitCode, output };
}
