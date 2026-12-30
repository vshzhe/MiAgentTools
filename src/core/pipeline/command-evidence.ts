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
import { updateRun } from './run-store.js';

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
}): CommandEvidenceResult {
    if (options.command.length === 0) {
        throw new Error('记录命令证据需要至少一个命令参数');
    }
    const [cmd, ...args] = options.command;
    const result = spawnCommand(cmd, args, {
        cwd: options.cwd,
        timeout: options.timeout,
        stdio: 'pipe',
    });
    const output = `${result.stdout ?? ''}${result.stderr ?? ''}`;
    const exitCode = result.status ?? (result.error === undefined ? 1 : 1);

    const record = updateRun(options.controlRoot, options.runId, (current) =>
        recordCommandEvidence(
            current,
            options.stageId,
            options.command,
            exitCode,
            result.error === undefined ? output : `${output}\n${result.error.message}`,
            options.context
        )
    );

    return { record, exitCode, output };
}
