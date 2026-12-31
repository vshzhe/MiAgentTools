/**
 * 确认门策略的单一判定入口。
 *
 * 门分成质量、同意与安全三类：
 *   - 质量门由确定性规则或命令结果裁决，运行策略不能让它“通过”；
 *   - 同意门可由用户在启动自动运行时一次性预授权，但只限明确列出的例行项；
 *   - 安全门必须在动作发生前逐次取得确认。
 *
 * 旧 `gate-skip` 表达的是“某道同意门已由上层取得确认”。它只映射到
 * `AUTO_PREAUTHORIZED_GATES`，不构成跳过任意门的能力。
 */

import { GATE_SKIP_IDS } from './host-orchestration/delegation-contract.js';
import {
    GATE_WHITELIST,
    type GateKind,
    type GateWhitelistId,
} from './host-orchestration/protocol.js';

/** 运行策略：引导式逐阶段确认，或经用户显式选择后自动推进 */
export type RunProfile = 'guided' | 'auto';

/** 全部运行策略（展示与校验用） */
export const RUN_PROFILES: readonly RunProfile[] = ['guided', 'auto'];

/**
 * 自动运行时可一次性预授权的例行同意门。
 *
 * 与既有门承载 id 保持同一取值域：兼容期继续由 `GATE_SKIP_IDS` 提供，
 * 避免出现第二份“哪些门可跳过”的清单。
 */
export const AUTO_PREAUTHORIZED_GATES: readonly string[] = GATE_SKIP_IDS;

/** 门的完整策略视图 */
export interface GatePolicy {
    /** 阶段门或技能内动作 id */
    id: string;
    /** 所属白名单类别；质量门不在确认门白名单中，返回 undefined */
    category?: GateWhitelistId;
    /** 门性质 */
    kind: GateKind;
    /** 是否可由自动策略预授权 */
    preauthorizedInAuto: boolean;
}

/** 按阶段门 / 动作 id 查找白名单条目 */
function findWhitelistEntry(gateId: string) {
    return GATE_WHITELIST.find((entry) => entry.anchors.includes(gateId));
}

/**
 * 取得门的策略视图。
 *
 * 未知 id 按安全门处理：不会被自动策略预授权，也不会被静默当作通过。
 */
export function resolveGatePolicy(gateId: string): GatePolicy {
    const entry = findWhitelistEntry(gateId);
    if (entry === undefined) {
        return {
            id: gateId,
            kind: 'safety',
            preauthorizedInAuto: false,
        };
    }
    return {
        id: gateId,
        category: entry.id,
        kind: entry.kind,
        preauthorizedInAuto:
            entry.kind === 'consent' &&
            AUTO_PREAUTHORIZED_GATES.includes(gateId),
    };
}

/** 该门在当前运行策略下是否已经获得可继续的授权 */
export function isGatePreauthorized(gateId: string, profile: RunProfile): boolean {
    const policy = resolveGatePolicy(gateId);
    return profile === 'auto' && policy.preauthorizedInAuto;
}

/**
 * 自动策略不能改变质量门结果，也不能预授权安全门。
 *
 * 供结构测试直接断言，避免以后把新的安全门加入可预授权清单。
 */
export function canProfileGrantGate(gateId: string, profile: RunProfile): boolean {
    if (profile === 'guided') {
        return false;
    }
    const policy = resolveGatePolicy(gateId);
    return policy.kind === 'consent' && policy.preauthorizedInAuto;
}

/** 未知门 id 是否属于白名单（供模板与状态校验复用） */
export function isKnownGate(gateId: string): boolean {
    return findWhitelistEntry(gateId) !== undefined;
}

/**
 * 阶段内部的确认门（不是宿主阶段协议上的门）。
 *
 * 这些门由阶段技能自身触发，但仍由运行记录统一授权：自动策略只能在
 * 预授权清单内放行，且必须留下 policy 审批。当前仅有 apply 的设计确认门。
 */
export const STAGE_INTERNAL_GATES: Readonly<Record<string, readonly string[]>> = {
    apply: ['design-confirmation'],
};

/** 取得某阶段内部的确认门 id */
export function stageInternalGates(stageId: string): readonly string[] {
    return STAGE_INTERNAL_GATES[stageId] ?? [];
}
