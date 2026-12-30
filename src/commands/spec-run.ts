/**
 * `iagent spec run`：工作流运行记录的确定性入口。
 *
 * 技能只需在阶段边界调用本命令，不再手写状态文件：
 *   start    创建运行（一条变更同一时间只应有一个活跃运行）
 *   show     查看阶段、待确认门与证据摘要
 *   enter    进入阶段（检查前序阶段与进入门）
 *   complete 结束阶段（passed / failed / blocked）
 *   approve  记录用户对某道门的确认（绑定当前目标指纹）
 *   gate-condition 记录条件门在阶段事实产生后的适用性
 *   attach-handoff / attach-branch 记录阶段产物与分支引用
 *   exec     执行命令并记录 CLI 观察到的退出码证据
 *   cancel   取消运行（不回滚任何文件）
 */

import { Command } from 'commander';
import * as path from 'node:path';
import * as fs from 'node:fs';
import { createHash } from 'node:crypto';
import {
    approveGate,
    attachBranchReference,
    attachHandoffReference,
    authorizeStageGate,
    cancelRun,
    completeStage,
    createRun,
    enterStage,
    listOutstandingGates,
    nextStageId,
    setGateCondition,
    setRunChangeName,
    type RunContext,
    type RunRecord,
} from '../core/pipeline/run-state.js';
import {
    assertChangeHasNoActiveRun,
    createRunRecord,
    listRuns,
    loadRun,
    resolveControlRoot,
    resolveRun,
    updateRun,
} from '../core/pipeline/run-store.js';
import { runCommandForEvidence } from '../core/pipeline/command-evidence.js';
import { computeChangeFingerprint, resolveChangeRoot } from '../core/spec/fingerprint.js';
import { RUN_PROFILES, type RunProfile } from '../core/gate-policy.js';

interface RunSelector {
    run?: string;
    change?: string;
}

function contextFor(cwd: string, record: RunRecord): RunContext {
    let targetFingerprint: string | undefined;
    if (record.changeName !== undefined) {
        try {
            const changeRoot = resolveChangeRoot(record.changeName, cwd);
            targetFingerprint = computeChangeFingerprint(record.changeName, changeRoot).fingerprint;
        } catch {
            // 变更尚未生成制品或已归档：不使用旧指纹匹配任何门
            targetFingerprint = undefined;
        }
    }
    return { now: new Date(), targetFingerprint };
}

function resolveOne(cwd: string, selector: RunSelector): RunRecord {
    const controlRoot = resolveControlRoot(cwd);
    const record = resolveRun(controlRoot, {
        runId: selector.run,
        changeName: selector.change,
    });
    if (record === undefined) {
        throw new Error('没有匹配的运行记录；先用 `iagent spec run start` 创建');
    }
    return record;
}

function formatRun(record: RunRecord, context: RunContext): string {
    const lines: string[] = [];
    lines.push(`运行：${record.id}`);
    lines.push(`工作流：${record.workflowId} | 策略：${record.profile} | 状态：${record.status}`);
    if (record.changeName !== undefined) {
        lines.push(`变更：${record.changeName}`);
    }
    if (record.references?.handoff !== undefined) {
        const handoff = record.references.handoff;
        lines.push(`handoff：${handoff.path}（${handoff.fingerprint ?? '无指纹'}）`);
    }
    if (record.references?.branch !== undefined) {
        const branch = record.references.branch;
        lines.push(
            `分支：${branch.branch}（${branch.branchMode}${branch.worktreePath ? `，${branch.worktreePath}` : ''}）`
        );
    }
    lines.push(`目标指纹：${context.targetFingerprint ?? '（当前无）'}`);
    lines.push('阶段：');
    for (const stage of record.stages) {
        const marker =
            stage.status === 'active'
                ? '▶'
                : stage.status === 'passed'
                  ? '✓'
                  : stage.status === 'failed' || stage.status === 'blocked'
                    ? '!'
                    : '·';
        lines.push(`  ${marker} ${stage.id}  ${stage.status}  attempts=${stage.attempts}`);
    }
    const next = nextStageId(record);
    if (next !== undefined && record.status === 'active') {
        lines.push(`下一阶段：${next}`);
    }
    const gates = listOutstandingGates(record, context);
    if (gates.length > 0) {
        lines.push('待确认门：');
        for (const gate of gates) {
            lines.push(`  - ${gate.gateId}（阶段 ${gate.stageId}，${gate.timing}）`);
        }
    }
    return lines.join('\n');
}

function printRun(record: RunRecord, context: RunContext, json?: boolean): void {
    if (json === true) {
        console.log(
            JSON.stringify(
                {
                    ...record,
                    nextStage: nextStageId(record),
                    outstandingGates: listOutstandingGates(record, context),
                    targetFingerprint: context.targetFingerprint,
                },
                null,
                2
            )
        );
        return;
    }
    console.log(formatRun(record, context));
}

function handleError(error: unknown, json?: boolean): void {
    const message = error instanceof Error ? error.message : String(error);
    if (json === true) {
        console.error(JSON.stringify({ ok: false, error: message }, null, 2));
    } else {
        console.error(`运行操作失败：${message}`);
    }
    process.exitCode = 1;
}

interface StartOptions {
    workflow: string;
    change?: string;
    profile?: string;
    run?: string;
    json?: boolean;
}

interface ActionOptions extends RunSelector {
    stage: string;
    json?: boolean;
}

/** 构造 run 子命令组 */
export function buildSpecRunCommand(): Command {
    const run = new Command('run');
    run.description('工作流运行记录：开始 / 展示 / 阶段推进 / 门确认 / 命令证据');

    run.command('start')
        .description('为工作流与变更创建一条运行记录')
        .requiredOption('--workflow <id>', '工作流 id（workflow / auto-workflow / debug / migration）')
        .option('--change <name>', '关联的变更名')
        .option('--profile <profile>', '运行策略：guided（默认）或 auto')
        .option('--run <id>', '显式指定运行 id')
        .option('--json', '以 JSON 输出')
        .action((options: StartOptions) => {
            try {
                if (options.profile !== undefined && !(RUN_PROFILES as readonly string[]).includes(options.profile)) {
                    throw new Error(`未知运行策略 ${options.profile}（可选：${RUN_PROFILES.join(' / ')}）`);
                }
                const profile = (options.profile as RunProfile | undefined) ?? 'guided';
                const expectedWorkflow = profile === 'auto' ? 'auto-workflow' : undefined;
                if (
                    profile === 'auto' &&
                    options.workflow !== expectedWorkflow
                ) {
                    throw new Error('auto 策略只能用于 auto-workflow；其他工作流使用 guided 策略');
                }
                const cwd = process.cwd();
                const record = createRun({
                    workflowId: options.workflow,
                    changeName: options.change,
                    profile,
                    runId: options.run,
                });
                createRunRecord(resolveControlRoot(cwd), record);
                printRun(record, contextFor(cwd, record), options.json);
            } catch (error) {
                handleError(error, options.json);
            }
        });

    run.command('show')
        .description('展示当前运行状态、下一阶段与待确认门')
        .option('--run <id>', '显式指定运行 id')
        .option('--change <name>', '按变更名查找')
        .option('--all', '列出全部运行摘要')
        .option('--json', '以 JSON 输出')
        .action((options: RunSelector & { all?: boolean; json?: boolean }) => {
            try {
                const cwd = process.cwd();
                const controlRoot = resolveControlRoot(cwd);
                if (options.all === true) {
                    const records = listRuns(controlRoot);
                    if (options.json === true) {
                        console.log(JSON.stringify(records, null, 2));
                    } else if (records.length === 0) {
                        console.log('没有运行记录');
                    } else {
                        for (const record of records) {
                            console.log(
                                `${record.id}  ${record.workflowId}  ${record.profile}  ${record.status}  ${record.changeName ?? '-'}`
                            );
                        }
                    }
                    return;
                }
                const record = resolveOne(cwd, options);
                printRun(record, contextFor(cwd, record), options.json);
            } catch (error) {
                handleError(error, options.json);
            }
        });

    run.command('set-change')
        .description('把探索阶段确定的变更名绑定到运行记录（已绑定其他变更时拒绝）')
        .requiredOption('--name <change>', '变更名')
        .option('--run <id>', '显式指定运行 id')
        .option('--change <name>', '按变更名查找（通常不需要）')
        .option('--json', '以 JSON 输出')
        .action((options: RunSelector & { name: string; json?: boolean }) => {
            try {
                const cwd = process.cwd();
                const controlRoot = resolveControlRoot(cwd);
                const record = resolveOne(cwd, options);
                assertChangeHasNoActiveRun(controlRoot, options.name, record.id);
                const next = updateRun(controlRoot, record.id, (current) =>
                    setRunChangeName(current, options.name)
                );
                printRun(next, contextFor(cwd, next), options.json);
            } catch (error) {
                handleError(error, options.json);
            }
        });

    run.command('gate-condition')
        .description('记录条件门在当前运行中的适用性（阶段取得事实后调用）')
        .requiredOption('--gate <id>', '条件门 id')
        .requiredOption('--applicable <bool>', 'true 或 false')
        .option('--run <id>', '显式指定运行 id')
        .option('--change <name>', '按变更名查找')
        .option('--json', '以 JSON 输出')
        .action((options: RunSelector & { gate: string; applicable: string; json?: boolean }) => {
            try {
                if (options.applicable !== 'true' && options.applicable !== 'false') {
                    throw new Error('--applicable 只接受 true 或 false');
                }
                const cwd = process.cwd();
                const controlRoot = resolveControlRoot(cwd);
                const record = resolveOne(cwd, options);
                const next = updateRun(controlRoot, record.id, (current) =>
                    setGateCondition(current, options.gate, options.applicable === 'true', contextFor(cwd, current))
                );
                printRun(next, contextFor(cwd, next), options.json);
            } catch (error) {
                handleError(error, options.json);
            }
        });

    run.command('attach-handoff')
        .description('登记 handoff 包引用（路径与内容指纹，不复制正文）')
        .requiredOption('--path <path>', 'handoff 包路径')
        .option('--fingerprint <value>', '显式指纹（缺省按文件内容计算）')
        .option('--run <id>', '显式指定运行 id')
        .option('--change <name>', '按变更名查找')
        .option('--json', '以 JSON 输出')
        .action((options: RunSelector & { path: string; fingerprint?: string; json?: boolean }) => {
            try {
                const cwd = process.cwd();
                const target = path.resolve(cwd, options.path);
                if (!fs.existsSync(target) || !fs.statSync(target).isFile()) {
                    throw new Error(`handoff 包不存在：${target}`);
                }
                const fingerprint =
                    options.fingerprint ??
                    `sha256:${createHash('sha256').update(fs.readFileSync(target)).digest('hex')}`;
                const relative = path.relative(cwd, target).split(path.sep).join('/');
                const controlRoot = resolveControlRoot(cwd);
                const record = resolveOne(cwd, options);
                const next = updateRun(controlRoot, record.id, (current) =>
                    attachHandoffReference(current, { path: relative, fingerprint }, contextFor(cwd, current))
                );
                printRun(next, contextFor(cwd, next), options.json);
            } catch (error) {
                handleError(error, options.json);
            }
        });

    run.command('attach-branch')
        .description('登记当前运行使用的分支 / worktree 引用')
        .requiredOption('--branch <name>', '工作分支')
        .option('--base <name>', '基线分支')
        .option('--worktree <path>', 'worktree 路径')
        .requiredOption('--mode <mode>', 'worktree 或 none')
        .option('--run <id>', '显式指定运行 id')
        .option('--change <name>', '按变更名查找')
        .option('--json', '以 JSON 输出')
        .action((options: RunSelector & { branch: string; base?: string; worktree?: string; mode: string; json?: boolean }) => {
            try {
                if (options.mode !== 'worktree' && options.mode !== 'none') {
                    throw new Error('--mode 只接受 worktree 或 none');
                }
                const cwd = process.cwd();
                const controlRoot = resolveControlRoot(cwd);
                const record = resolveOne(cwd, options);
                const next = updateRun(controlRoot, record.id, (current) =>
                    attachBranchReference(
                        current,
                        {
                            branch: options.branch,
                            baseBranch: options.base,
                            worktreePath: options.worktree,
                            branchMode: options.mode as 'worktree' | 'none',
                        },
                        contextFor(cwd, current)
                    )
                );
                printRun(next, contextFor(cwd, next), options.json);
            } catch (error) {
                handleError(error, options.json);
            }
        });

    run.command('enter')
        .description('进入下一阶段（检查前序阶段、退出门与本阶段进入门）')
        .requiredOption('--stage <id>', '阶段 id')
        .option('--run <id>', '显式指定运行 id')
        .option('--change <name>', '按变更名查找')
        .option('--json', '以 JSON 输出')
        .action((options: ActionOptions) => {
            try {
                const cwd = process.cwd();
                const controlRoot = resolveControlRoot(cwd);
                const record = resolveOne(cwd, options);
                const context = contextFor(cwd, record);
                const next = updateRun(controlRoot, record.id, (current) => {
                    const currentContext = current.changeName === record.changeName ? context : contextFor(cwd, current);
                    return enterStage(current, options.stage, currentContext);
                });
                printRun(next, contextFor(cwd, next), options.json);
            } catch (error) {
                handleError(error, options.json);
            }
        });

    run.command('complete')
        .description('结束当前阶段（passed / failed / blocked）')
        .requiredOption('--stage <id>', '阶段 id')
        .requiredOption('--status <status>', 'passed | failed | blocked')
        .option('--run <id>', '显式指定运行 id')
        .option('--change <name>', '按变更名查找')
        .option('--json', '以 JSON 输出')
        .action((options: ActionOptions & { status: string }) => {
            try {
                if (!['passed', 'failed', 'blocked'].includes(options.status)) {
                    throw new Error(`未知阶段状态 ${options.status}（可选：passed / failed / blocked）`);
                }
                const cwd = process.cwd();
                const controlRoot = resolveControlRoot(cwd);
                const record = resolveOne(cwd, options);
                const next = updateRun(controlRoot, record.id, (current) =>
                    completeStage(
                        current,
                        options.stage,
                        options.status as 'passed' | 'failed' | 'blocked',
                        contextFor(cwd, current)
                    )
                );
                printRun(next, contextFor(cwd, next), options.json);
            } catch (error) {
                handleError(error, options.json);
            }
        });

    run.command('gate-check')
        .description('检查阶段内部确认门是否已授权（自动策略预授权时写入审批记录）')
        .requiredOption('--stage <id>', '阶段 id')
        .requiredOption('--gate <id>', '门 id')
        .option('--run <id>', '显式指定运行 id')
        .option('--change <name>', '按变更名查找')
        .option('--json', '以 JSON 输出')
        .action((options: ActionOptions & { gate: string }) => {
            try {
                const cwd = process.cwd();
                const controlRoot = resolveControlRoot(cwd);
                const record = resolveOne(cwd, options);
                const context = contextFor(cwd, record);
                let allowed = false;
                const next = updateRun(controlRoot, record.id, (current) => {
                    const result = authorizeStageGate(
                        current,
                        options.stage,
                        options.gate,
                        context
                    );
                    allowed = result.allowed;
                    return result.record;
                });
                if (options.json === true) {
                    console.log(JSON.stringify({ allowed, run: next.id, gate: options.gate }, null, 2));
                } else {
                    console.log(
                        allowed
                            ? `门 ${options.gate} 已授权，可以继续`
                            : `门 ${options.gate} 尚未授权：先展示确认内容并等待用户确认，再运行 spec run approve`
                    );
                }
                if (!allowed) {
                    process.exitCode = 2;
                }
            } catch (error) {
                handleError(error, options.json);
            }
        });

    run.command('approve')
        .description('记录用户对某道门的确认（绑定当前目标指纹）')
        .requiredOption('--stage <id>', '门所属阶段 id')
        .requiredOption('--gate <id>', '门 id')
        .option('--reason <text>', '确认说明')
        .option('--run <id>', '显式指定运行 id')
        .option('--change <name>', '按变更名查找')
        .option('--json', '以 JSON 输出')
        .action((options: ActionOptions & { gate: string; reason?: string }) => {
            try {
                const cwd = process.cwd();
                const controlRoot = resolveControlRoot(cwd);
                const record = resolveOne(cwd, options);
                const context = contextFor(cwd, record);
                const next = updateRun(controlRoot, record.id, (current) =>
                    approveGate(
                        current,
                        {
                            gateId: options.gate,
                            stageId: options.stage,
                            reason: options.reason,
                            targetFingerprint: context.targetFingerprint,
                        },
                        context
                    )
                );
                printRun(next, contextFor(cwd, next), options.json);
            } catch (error) {
                handleError(error, options.json);
            }
        });

    run.command('exec')
        .description('在活动阶段中执行命令并记录退出码证据（如 --cmd pnpm --arg test）')
        .requiredOption('--stage <id>', '当前活动阶段 id')
        .requiredOption('--cmd <exe>', '要执行的程序')
        .option('--arg <value>', '程序参数（可重复）', (value: string, previous: string[]) => [...previous, value], [])
        .option('--name <label>', '质量证据标签（如 compile / test）')
        .option('--cwd <dir>', '命令工作目录（默认当前目录）')
        .option('--run <id>', '显式指定运行 id')
        .option('--change <name>', '按变更名查找')
        .option('--json', '以 JSON 输出')
        .action((options: ActionOptions & { cwd?: string; cmd: string; arg: string[]; name?: string }) => {
            try {
                const cwd = process.cwd();
                const record = resolveOne(cwd, options);
                const result = runCommandForEvidence({
                    controlRoot: resolveControlRoot(cwd),
                    runId: record.id,
                    stageId: options.stage,
                    command: [options.cmd, ...options.arg],
                    cwd: options.cwd === undefined ? cwd : path.resolve(cwd, options.cwd),
                    context: contextFor(cwd, record),
                    evidenceName: options.name,
                });
                if (options.json === true) {
                    console.log(JSON.stringify(result, null, 2));
                } else {
                    printRun(result.record, contextFor(cwd, result.record));
                    console.log(`命令退出码：${result.exitCode}`);
                }
                if (result.exitCode !== 0) {
                    process.exitCode = result.exitCode;
                }
            } catch (error) {
                handleError(error, options.json);
            }
        });

    run.command('cancel')
        .description('取消运行（只结束状态，不回滚文件或分支）')
        .option('--run <id>', '显式指定运行 id')
        .option('--change <name>', '按变更名查找')
        .option('--json', '以 JSON 输出')
        .action((options: RunSelector & { json?: boolean }) => {
            try {
                const cwd = process.cwd();
                const controlRoot = resolveControlRoot(cwd);
                const record = resolveOne(cwd, options);
                const next = updateRun(controlRoot, record.id, (current) => cancelRun(current));
                printRun(next, contextFor(cwd, next), options.json);
            } catch (error) {
                handleError(error, options.json);
            }
        });

    return run;
}

/** 供 CLI 内部错误分支复用的加载函数（不导出私有接口） */
export function loadRunById(controlRoot: string, runId: string): RunRecord | undefined {
    return loadRun(controlRoot, runId);
}
