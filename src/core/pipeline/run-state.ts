/**
 * 工作流运行记录的纯状态运算。
 *
 * 这里不读写文件，也不执行命令：输入一条记录与上下文，返回新记录或抛出
 * 可解释的错误。落盘、加锁与命令执行分别在 run-store / command-evidence 中完成。
 *
 * 设计约束：
 *   - 编排器是唯一写入者；并行单元只回传结果，不直接修改记录；
 *   - 门的审批绑定目标指纹，目标变化后旧审批不再满足当前检查；
 *   - CLI 观察到的事实（origin=cli）与执行者断言（origin=actor）分开保存；
 *   - 自动策略只能预授权明确的例行同意门，不能改变质量门或安全门。
 */

import { createHash, randomUUID } from 'node:crypto';
import {
    isGatePreauthorized,
    resolveGatePolicy,
    stageInternalGates,
    type RunProfile,
} from '../gate-policy.js';
import { getWorkflowProtocol } from '../host-orchestration/workflows.js';
import type { GateSpec, PhaseSpec } from '../host-orchestration/protocol.js';

/** 运行记录结构版本；不兼容变更必须递增并在 store 中提供迁移 */
export const RUN_SCHEMA_VERSION = 1;

/** 需要 CLI 观察证据才能标记 passed 的阶段（语义判断不在此列） */
export const REQUIRED_STAGE_EVIDENCE: Readonly<Record<string, readonly string[]>> = {
    apply: ['compile', 'test'],
};

export type RunStatus = 'active' | 'completed' | 'cancelled';

export type StageStatus = 'pending' | 'active' | 'passed' | 'failed' | 'blocked';

/** 一条证据的来源：CLI 观察 / 执行者断言 */
export type EvidenceOrigin = 'cli' | 'actor';

export interface StageEvidence {
    id: string;
    stageId: string;
    origin: EvidenceOrigin;
    kind: 'command' | 'artifact' | 'assertion';
    name: string;
    /** 质量证据标签（如 compile / test）；只有带标签的 CLI 观察可满足阶段要求 */
    label?: string;
    status: 'passed' | 'failed' | 'info';
    /** 命令行（仅 command 证据） */
    command?: readonly string[];
    /** 子进程退出码（仅 command 证据） */
    exitCode?: number;
    /** 输出内容的 sha256，不保存完整输出 */
    outputDigest?: string;
    /** 有界、去除疑似凭据的输出摘要 */
    summary?: string;
    /** 简短说明（断言或制品路径） */
    value?: string;
    recordedAt: string;
}

export interface StageRecord {
    id: string;
    status: StageStatus;
    attempts: number;
    startedAt?: string;
    completedAt?: string;
    evidence: StageEvidence[];
}

/** 门审批：只对声明的门、当时的目标指纹有效 */
export interface GateApproval {
    id: string;
    gateId: string;
    stageId: string;
    actor: 'user' | 'policy';
    approvedAt: string;
    targetFingerprint?: string;
    reason?: string;
    /** 阶段内部门被检查时的执行序号；重试后旧授权不再算数 */
    attempt?: number;
    /** 阶段内部门通过 gate-check 被消费的时间 */
    consumedAt?: string;
}

export interface FileReference {
    path: string;
    fingerprint?: string;
    attachedAt: string;
}

export interface BranchReference {
    branch: string;
    baseBranch?: string;
    worktreePath?: string;
    branchMode: 'worktree' | 'none';
    attachedAt: string;
}

export interface RunRecord {
    schemaVersion: typeof RUN_SCHEMA_VERSION;
    id: string;
    workflowId: string;
    changeName?: string;
    profile: RunProfile;
    status: RunStatus;
    revision: number;
    /** 当前正在执行的阶段；没有活动阶段时为 null */
    currentStage: string | null;
    stages: StageRecord[];
    approvals: GateApproval[];
    /** 阶段产物的引用（不复制正文）；旧记录可缺省 */
    references?: {
        handoff?: FileReference;
        branch?: BranchReference;
    };
    /** 条件门是否适用（缺省 true，fail-safe） */
    gateConditions?: Record<string, boolean>;
    createdAt: string;
    updatedAt: string;
    completedAt?: string;
    cancelledAt?: string;
}

export interface RunContext {
    /** 当前时间（测试注入） */
    now?: Date;
    /**
     * 当前变更制品指纹。门审批只对同一指纹有效；没有可指纹化的制品时省略。
     */
    targetFingerprint?: string;
}

export interface CreateRunInput extends RunContext {
    workflowId: string;
    profile?: RunProfile;
    changeName?: string;
    runId?: string;
    gateConditions?: Record<string, boolean>;
}

/** 状态迁移失败（调用方应把消息原样展示，不自行改写为“可继续”） */
export class RunTransitionError extends Error {
    constructor(message: string) {
        super(message);
        this.name = 'RunTransitionError';
    }
}

function iso(context?: RunContext): string {
    return (context?.now ?? new Date()).toISOString();
}

function sanitizeIdPart(value: string): string {
    return value.replace(/[^a-zA-Z0-9._-]+/g, '-').replace(/^-+|-+$/g, '') || 'run';
}

/** 生成默认运行 id：工作流 + 变更名（无变更名时只用工作流） */
export function makeRunId(workflowId: string, changeName?: string): string {
    return changeName === undefined
        ? sanitizeIdPart(workflowId)
        : `${sanitizeIdPart(workflowId)}-${sanitizeIdPart(changeName)}`;
}

function protocolFor(workflowId: string) {
    const protocol = getWorkflowProtocol(workflowId);
    if (protocol === undefined) {
        throw new RunTransitionError(
            `未知工作流 ${workflowId}（可选：workflow / auto-workflow / debug / migration）`
        );
    }
    return protocol;
}

function phaseFor(workflowId: string, stageId: string): PhaseSpec {
    const phase = protocolFor(workflowId).phases.find((item) => item.id === stageId);
    if (phase === undefined) {
        throw new RunTransitionError(`工作流 ${workflowId} 不包含阶段 ${stageId}`);
    }
    return phase;
}

function gateApplicable(gate: GateSpec, record: RunRecord): boolean {
    if (gate.condition === undefined) {
        return true;
    }
    return record.gateConditions?.[gate.condition] !== false;
}

function timingOf(gate: GateSpec): 'enter' | 'exit' {
    return gate.timing ?? 'exit';
}

function stageGateAt(
    record: RunRecord,
    stageId: string,
    timing: 'enter' | 'exit'
): GateSpec | undefined {
    const gate = phaseFor(record.workflowId, stageId).gate;
    if (gate === undefined || !gateApplicable(gate, record)) {
        return undefined;
    }
    return timingOf(gate) === timing ? gate : undefined;
}

export function createRun(input: CreateRunInput): RunRecord {
    const protocol = protocolFor(input.workflowId);
    const profile = input.profile ?? 'guided';
    const now = iso(input);
    return {
        schemaVersion: RUN_SCHEMA_VERSION,
        id:
            input.runId ??
            (input.changeName === undefined
                ? `${sanitizeIdPart(input.workflowId)}-${Date.parse(now).toString(36)}`
                : makeRunId(input.workflowId, input.changeName)),
        workflowId: input.workflowId,
        changeName: input.changeName,
        profile,
        status: 'active',
        revision: 0,
        currentStage: null,
        stages: protocol.phases.map((phase) => ({
            id: phase.id,
            status: 'pending',
            attempts: 0,
            evidence: [],
        })),
        approvals: [],
        gateConditions: input.gateConditions,
        createdAt: now,
        updatedAt: now,
    };
}

/**
 * 在探索阶段确定变更名后，把变更挂到运行记录上。
 *
 * 已绑定其他变更时拒绝覆盖，避免把状态写到相邻流程。
 */
export function setRunChangeName(
    record: RunRecord,
    changeName: string,
    context?: RunContext
): RunRecord {
    if (record.changeName === changeName) {
        return record;
    }
    if (record.changeName !== undefined) {
        throw new RunTransitionError(
            `运行 ${record.id} 已绑定变更 ${record.changeName}，不能改为 ${changeName}`
        );
    }
    if (changeName.trim() === '') {
        throw new RunTransitionError('变更名不能为空');
    }
    return touch({ ...record, changeName }, context);
}

function touch(record: RunRecord, context?: RunContext): RunRecord {
    return {
        ...record,
        revision: record.revision + 1,
        updatedAt: iso(context),
    };
}

function stageIndex(record: RunRecord, stageId: string): number {
    const index = record.stages.findIndex((stage) => stage.id === stageId);
    if (index < 0) {
        throw new RunTransitionError(`运行 ${record.id} 不包含阶段 ${stageId}`);
    }
    return index;
}

function approvalMatches(
    record: RunRecord,
    gateId: string,
    stageId: string,
    targetFingerprint: string | undefined
): GateApproval | undefined {
    return [...record.approvals]
        .reverse()
        .find(
            (approval) =>
                approval.gateId === gateId &&
                approval.stageId === stageId &&
                approval.targetFingerprint === targetFingerprint
        );
}

interface GateCheckResult {
    record: RunRecord;
    satisfied: boolean;
    gateId?: string;
}

/**
 * 检查某阶段某时点的门。
 *
 * 自动策略可预授权的同意门会在检查时生成 policy 审批，留下可追溯记录；
 * 安全门永远不会走这条路径。
 */
function checkGate(
    record: RunRecord,
    stageId: string,
    timing: 'enter' | 'exit',
    context?: RunContext,
    consume = false
): GateCheckResult {
    const gate = stageGateAt(record, stageId, timing);
    if (gate === undefined) {
        return { record, satisfied: true };
    }
    let approval = approvalMatches(
        record,
        gate.id,
        stageId,
        context?.targetFingerprint
    );
    let next = record;
    if (approval === undefined && isGatePreauthorized(gate.id, record.profile)) {
        approval = {
            id: randomUUID(),
            gateId: gate.id,
            stageId,
            actor: 'policy',
            approvedAt: iso(context),
            targetFingerprint: context?.targetFingerprint,
            reason: `自动运行策略预授权：${gate.id}`,
        };
        next = { ...record, approvals: [...record.approvals, approval] };
    }
    if (approval === undefined) {
        return { record: next, satisfied: false, gateId: gate.id };
    }
    if (consume && approval.consumedAt === undefined) {
        const consumed: GateApproval = { ...approval, consumedAt: iso(context) };
        next = {
            ...next,
            approvals: next.approvals.map((item) =>
                item.id === approval.id ? consumed : item
            ),
        };
    }
    return { record: next, satisfied: true, gateId: gate.id };
}

/**
 * 检查并消费阶段内部确认门。
 *
 * 只在阶段执行期间调用（gate-check / 完成前校验）。审批按目标指纹匹配；
 * 自动策略的例行预授权在此生成 policy 审批。消费记录绑定当前执行序号，
 * 重试后需要重新授权。
 */
function consumeInternalGate(
    record: RunRecord,
    stageId: string,
    gateId: string,
    context?: RunContext
): GateCheckResult {
    const stage = record.stages[stageIndex(record, stageId)];
    if (stage.status !== 'active') {
        return { record, satisfied: false, gateId };
    }
    const target = context?.targetFingerprint;
    let approval = approvalMatches(record, gateId, stageId, target);
    let next = record;
    if (approval === undefined && isGatePreauthorized(gateId, record.profile)) {
        approval = {
            id: randomUUID(),
            gateId,
            stageId,
            actor: 'policy',
            approvedAt: iso(context),
            targetFingerprint: target,
            reason: `自动运行策略预授权：${gateId}`,
        };
        next = { ...next, approvals: [...next.approvals, approval] };
    }
    if (approval === undefined) {
        return { record: next, satisfied: false, gateId };
    }
    const consumed: GateApproval = {
        ...approval,
        attempt: stage.attempts,
        consumedAt: iso(context),
    };
    next = {
        ...next,
        approvals: next.approvals.map((item) =>
            item.id === approval.id ? consumed : item
        ),
    };
    return { record: next, satisfied: true, gateId };
}

/** 当前执行序号内是否已有被消费的内部门授权 */
function hasConsumedInternalGate(
    record: RunRecord,
    stageId: string,
    gateId: string
): boolean {
    const stage = record.stages[stageIndex(record, stageId)];
    return record.approvals.some(
        (approval) =>
            approval.gateId === gateId &&
            approval.stageId === stageId &&
            approval.consumedAt !== undefined &&
            approval.attempt === stage.attempts
    );
}

function allStagesPassed(record: RunRecord): boolean {
    return record.stages.every((stage) => stage.status === 'passed');
}

/** 全部阶段通过且所有适用门均已满足时，把运行标记为完成 */
function refreshCompletion(record: RunRecord, context?: RunContext): RunRecord {
    if (record.status !== 'active' || record.currentStage !== null || !allStagesPassed(record)) {
        return record;
    }
    let next = record;
    const last = record.stages[record.stages.length - 1];
    // 前面阶段的退出门在进入下一阶段时已经消费；完成判定只看最后一个阶段的退出门。
    if (last !== undefined) {
        const result = checkGate(next, last.id, 'exit', context, true);
        next = result.record;
        if (!result.satisfied) {
            return next;
        }
    }
    const at = iso(context);
    return {
        ...next,
        status: 'completed',
        completedAt: at,
        updatedAt: at,
        revision: next.revision + 1,
    };
}

function assertActive(record: RunRecord): void {
    if (record.status !== 'active') {
        throw new RunTransitionError(`运行 ${record.id} 已处于 ${record.status}，不能继续推进`);
    }
}

function assertNoActiveStage(record: RunRecord): void {
    if (record.currentStage !== null) {
        throw new RunTransitionError(
            `阶段 ${record.currentStage} 正在执行，先完成或失败该阶段再进入下一阶段`
        );
    }
}

/** 进入一个阶段（同一失败阶段可重试；已通过阶段不能重入） */
export function enterStage(
    record: RunRecord,
    stageId: string,
    context?: RunContext
): RunRecord {
    assertActive(record);
    assertNoActiveStage(record);
    const index = stageIndex(record, stageId);
    const stage = record.stages[index];

    if (stage.status === 'passed') {
        throw new RunTransitionError(`阶段 ${stageId} 已通过，不能重复进入`);
    }
    if (stage.status === 'active') {
        return record;
    }
    const previous = record.stages.slice(0, index);
    const incomplete = previous.find((item) => item.status !== 'passed');
    if (incomplete !== undefined) {
        throw new RunTransitionError(
            `不能进入 ${stageId}：前序阶段 ${incomplete.id} 尚未通过（当前 ${incomplete.status}）`
        );
    }

    let next = record;
    // 只检查紧邻前一阶段的退出门（更早阶段的退出门已经在前一次推进时消费）。
    const previousStage = previous[previous.length - 1];
    if (previousStage !== undefined) {
        const result = checkGate(next, previousStage.id, 'exit', context, true);
        next = result.record;
        if (!result.satisfied) {
            throw new RunTransitionError(
                `阶段 ${previousStage.id} 的确认门 ${result.gateId} 尚未确认（目标指纹 ${context?.targetFingerprint ?? '无'}）`
            );
        }
    }
    const enterCheck = checkGate(next, stageId, 'enter', context, true);
    next = enterCheck.record;
    if (!enterCheck.satisfied) {
        throw new RunTransitionError(
            `进入阶段 ${stageId} 前需要确认门 ${enterCheck.gateId}（目标指纹 ${context?.targetFingerprint ?? '无'}）`
        );
    }
    const at = iso(context);
    return touch(
        {
            ...next,
            currentStage: stageId,
            stages: next.stages.map((item) =>
                item.id === stageId
                    ? {
                          ...item,
                          status: 'active',
                          attempts: item.attempts + 1,
                          startedAt: at,
                          completedAt: undefined,
                      }
                    : item
            ),
        },
        context
    );
}

/** 完成当前阶段（passed / failed / blocked）；失败后可重试同一阶段 */
export function completeStage(
    record: RunRecord,
    stageId: string,
    status: 'passed' | 'failed' | 'blocked',
    context?: RunContext
): RunRecord {
    assertActive(record);
    if (record.currentStage !== stageId) {
        throw new RunTransitionError(
            `阶段 ${stageId} 当前未在执行（当前阶段：${record.currentStage ?? '无'}）`
        );
    }
    let gated = record;
    if (status === 'passed') {
        for (const label of REQUIRED_STAGE_EVIDENCE[stageId] ?? []) {
            const stage = gated.stages[stageIndex(gated, stageId)];
            const satisfied = stage.evidence.some(
                (evidence) =>
                    evidence.origin === 'cli' &&
                    evidence.kind === 'command' &&
                    evidence.label === label &&
                    evidence.status === 'passed'
            );
            if (!satisfied) {
                throw new RunTransitionError(
                    `阶段 ${stageId} 通过前缺少 CLI 观察证据：${label}`
                );
            }
        }
        for (const gateId of stageInternalGates(stageId)) {
            if (!hasConsumedInternalGate(gated, stageId, gateId)) {
                throw new RunTransitionError(
                    `阶段 ${stageId} 通过前需要通过 gate-check 获得内部确认门 ${gateId}`
                );
            }
        }
    }
    const at = iso(context);
    const next = touch(
        {
            ...gated,
            currentStage: null,
            stages: gated.stages.map((stage) =>
                stage.id === stageId
                    ? { ...stage, status, completedAt: at }
                    : stage
            ),
        },
        context
    );
    return status === 'passed' ? refreshCompletion(next, context) : next;
}

/** 记录一次 CLI 观察到的命令结果（不保存完整输出） */
export function recordCommandEvidence(
    record: RunRecord,
    stageId: string,
    command: readonly string[],
    exitCode: number,
    output: string,
    context?: RunContext,
    label?: string
): RunRecord {
    assertActive(record);
    if (record.currentStage !== stageId) {
        throw new RunTransitionError(`只能为当前阶段记录证据：${record.currentStage ?? '无'}`);
    }
    const evidence: StageEvidence = {
        id: randomUUID(),
        stageId,
        origin: 'cli',
        kind: 'command',
        name: label ?? command.join(' '),
        label,
        status: exitCode === 0 ? 'passed' : 'failed',
        command,
        exitCode,
        outputDigest: digest(output),
        summary: summarizeOutput(output),
        recordedAt: iso(context),
    };
    return appendEvidence(record, stageId, evidence, context);
}

/** 记录执行者的判断或说明；质量门不得只拿这类证据当作已核对事实 */
export function recordAssertion(
    record: RunRecord,
    stageId: string,
    name: string,
    value: string,
    context?: RunContext
): RunRecord {
    assertActive(record);
    if (record.currentStage !== stageId) {
        throw new RunTransitionError(`只能为当前阶段记录证据：${record.currentStage ?? '无'}`);
    }
    const evidence: StageEvidence = {
        id: randomUUID(),
        stageId,
        origin: 'actor',
        kind: 'assertion',
        name,
        status: 'info',
        value,
        recordedAt: iso(context),
    };
    return appendEvidence(record, stageId, evidence, context);
}

function appendEvidence(
    record: RunRecord,
    stageId: string,
    evidence: StageEvidence,
    context?: RunContext
): RunRecord {
    return touch(
        {
            ...record,
            stages: record.stages.map((stage) =>
                stage.id === stageId
                    ? { ...stage, evidence: [...stage.evidence, evidence] }
                    : stage
            ),
        },
        context
    );
}

/** 取得当前边界上真正需要用户处理的进入 / 退出门（供状态展示） */
export function listOutstandingGates(
    record: RunRecord,
    context?: RunContext
): { stageId: string; gateId: string; timing: 'enter' | 'exit' }[] {
    if (record.status !== 'active') {
        return [];
    }
    const outstanding: { stageId: string; gateId: string; timing: 'enter' | 'exit' }[] = [];
    const addPhaseGate = (stageId: string, timing: 'enter' | 'exit'): void => {
        const gate = stageGateAt(record, stageId, timing);
        if (gate === undefined) {
            return;
        }
        if (isGatePreauthorized(gate.id, record.profile)) {
            return;
        }
        if (approvalMatches(record, gate.id, stageId, context?.targetFingerprint) !== undefined) {
            return;
        }
        outstanding.push({ stageId, gateId: gate.id, timing });
    };

    if (record.currentStage !== null) {
        for (const gateId of stageInternalGates(record.currentStage)) {
            if (!hasConsumedInternalGate(record, record.currentStage, gateId)) {
                outstanding.push({ stageId: record.currentStage, gateId, timing: 'enter' });
            }
        }
        return outstanding;
    }

    const nextIndex = record.stages.findIndex((stage) => stage.status !== 'passed');
    if (nextIndex === -1) {
        const last = record.stages[record.stages.length - 1];
        if (last !== undefined) {
            addPhaseGate(last.id, 'exit');
        }
        return outstanding;
    }
    const previousStage = record.stages[nextIndex - 1];
    if (previousStage !== undefined) {
        addPhaseGate(previousStage.id, 'exit');
    }
    addPhaseGate(record.stages[nextIndex].id, 'enter');
    return outstanding;
}

/**
 * 检查（并在自动策略允许时记录）阶段内部确认门的授权。
 *
 * 阶段技能在做出需确认的动作前调用；返回的新记录中若生成 policy 审批，
 * 调用方应落盘。`allowed=false` 时不得继续该动作，而是展示确认内容并等待
 * `approveGate` 后再查。
 */
export function authorizeStageGate(
    record: RunRecord,
    stageId: string,
    gateId: string,
    context?: RunContext
): { record: RunRecord; allowed: boolean } {
    if (!stageInternalGates(stageId).includes(gateId)) {
        throw new RunTransitionError(
            `阶段 ${stageId} 没有内部确认门 ${gateId}`
        );
    }
    const check = consumeInternalGate(record, stageId, gateId, context);
    return { record: check.record, allowed: check.satisfied };
}

/** 记录用户对某道门的确认；审批只绑定当时的目标指纹 */
export function approveGate(
    record: RunRecord,
    input: {
        gateId: string;
        stageId: string;
        reason?: string;
        targetFingerprint?: string;
    },
    context?: RunContext
): RunRecord {
    assertActive(record);
    const gate = phaseFor(record.workflowId, input.stageId).gate;
    const internal = stageInternalGates(input.stageId).includes(input.gateId);
    if (internal) {
        if (stageIndex(record, input.stageId) < 0) {
            throw new RunTransitionError(`运行不包含阶段 ${input.stageId}`);
        }
    } else if (gate === undefined || gate.id !== input.gateId) {
        throw new RunTransitionError(
            `阶段 ${input.stageId} 没有声明的门 ${input.gateId}`
        );
    }
    const policy = resolveGatePolicy(input.gateId);
    if (policy.kind === 'quality') {
        throw new RunTransitionError(`门 ${input.gateId} 是质量门，不能由用户确认替代校验结果`);
    }
    const targetFingerprint = input.targetFingerprint ?? context?.targetFingerprint;
    const approval: GateApproval = {
        id: randomUUID(),
        gateId: input.gateId,
        stageId: input.stageId,
        actor: 'user',
        approvedAt: iso(context),
        targetFingerprint,
        reason: input.reason,
    };
    return refreshCompletion(
        touch({ ...record, approvals: [...record.approvals, approval] }, context),
        context
    );
}

/** 记录 handoff 包引用（路径与指纹由调用方核对后传入） */
export function attachHandoffReference(
    record: RunRecord,
    input: { path: string; fingerprint?: string },
    context?: RunContext
): RunRecord {
    assertActive(record);
    return touch(
        {
            ...record,
            references: {
                ...record.references,
                handoff: {
                    path: input.path,
                    fingerprint: input.fingerprint,
                    attachedAt: iso(context),
                },
            },
        },
        context
    );
}

/** 记录分支 / worktree 引用 */
export function attachBranchReference(
    record: RunRecord,
    input: {
        branch: string;
        baseBranch?: string;
        worktreePath?: string;
        branchMode: 'worktree' | 'none';
    },
    context?: RunContext
): RunRecord {
    assertActive(record);
    return touch(
        {
            ...record,
            references: {
                ...record.references,
                branch: { ...input, attachedAt: iso(context) },
            },
        },
        context
    );
}

/**
 * 记录条件门在事实产生后的适用性。
 *
 * 条件门不在运行开始时猜测；阶段在得到事实后（例如 2.4 合并包是否已确认
 * 方案）调用本函数，后续边界检查按新条件执行。已通过的阶段不再修改条件。
 */
export function setGateCondition(
    record: RunRecord,
    gateId: string,
    applicable: boolean,
    context?: RunContext
): RunRecord {
    assertActive(record);
    const phase = protocolFor(record.workflowId).phases.find(
        (item) => item.gate?.id === gateId
    );
    if (phase === undefined) {
        throw new RunTransitionError(
            `工作流 ${record.workflowId} 没有声明门 ${gateId}`
        );
    }
    if (phase.gate?.condition === undefined) {
        throw new RunTransitionError(`门 ${gateId} 未声明条件，不能设置适用性`);
    }
    const stage = record.stages[stageIndex(record, phase.id)];
    if (stage.status === 'passed') {
        throw new RunTransitionError(`阶段 ${phase.id} 已通过，不能再修改门 ${gateId} 的条件`);
    }
    return touch(
        {
            ...record,
            gateConditions: {
                ...record.gateConditions,
                [phase.gate.condition]: applicable,
            },
        },
        context
    );
}

/** 取消运行：只结束状态，不回滚任何文件或分支 */
export function cancelRun(record: RunRecord, context?: RunContext): RunRecord {
    assertActive(record);
    const at = iso(context);
    return {
        ...record,
        status: 'cancelled',
        currentStage: null,
        cancelledAt: at,
        updatedAt: at,
        revision: record.revision + 1,
    };
}

/** 取得下一待进入阶段（只读展示） */
export function nextStageId(record: RunRecord): string | undefined {
    return record.stages.find((stage) => stage.status !== 'passed')?.id;
}

/** 读取阶段最近一次由 CLI 观察到的命令证据 */
export function lastObservedCommand(
    record: RunRecord,
    stageId: string,
    name?: string
): StageEvidence | undefined {
    const stage = record.stages.find((item) => item.id === stageId);
    if (stage === undefined) {
        return undefined;
    }
    return [...stage.evidence]
        .reverse()
        .find(
            (evidence) =>
                evidence.origin === 'cli' &&
                evidence.kind === 'command' &&
                (name === undefined || evidence.name === name)
        );
}

function digest(output: string): string {
    return `sha256:${createHash('sha256').update(output, 'utf8').digest('hex')}`;
}

/**
 * 生成有界日志摘要并遮蔽常见凭据形态。
 *
 * 只保留首尾各一小段，不足以还原完整输出；不记录环境变量。
 */
export function summarizeOutput(output: string, limit = 600): string {
    const redacted = output
        .replaceAll('\r\n', '\n')
        .replace(/(authorization\s*[:=]\s*)(?:bearer\s+)?\S+/gi, '$1[redacted]')
        .replace(/((?:token|password|passwd|secret|api[_-]?key)\s*[:=]\s*)\S+/gi, '$1[redacted]')
        .replace(/\b(?:sk|ghp|gho|glpat)-[A-Za-z0-9_-]{8,}\b/g, '[redacted]');
    if (redacted.length <= limit) {
        return redacted;
    }
    const head = Math.floor(limit * 0.6);
    const tail = limit - head;
    return `${redacted.slice(0, head)}\n…[已截断]…\n${redacted.slice(-tail)}`;
}

/** 基础结构校验（落盘读取时调用；不替代逐阶段规则） */
export function validateRunRecord(value: unknown): RunRecord {
    if (typeof value !== 'object' || value === null) {
        throw new RunTransitionError('运行记录不是对象');
    }
    const record = value as Partial<RunRecord>;
    if (record.schemaVersion !== RUN_SCHEMA_VERSION) {
        throw new RunTransitionError(
            `不支持的运行记录版本 ${String(record.schemaVersion)}（期望 ${RUN_SCHEMA_VERSION}）`
        );
    }
    if (typeof record.id !== 'string' || typeof record.workflowId !== 'string') {
        throw new RunTransitionError('运行记录缺少 id 或 workflowId');
    }
    if (record.profile !== 'guided' && record.profile !== 'auto') {
        throw new RunTransitionError(`运行记录包含未知策略 ${String(record.profile)}`);
    }
    if (!Array.isArray(record.stages) || !Array.isArray(record.approvals)) {
        throw new RunTransitionError('运行记录缺少阶段或审批数组');
    }
    return record as RunRecord;
}
