import { describe, expect, it } from 'vitest';
import {
    canProfileGrantGate,
    isGatePreauthorized,
    resolveGatePolicy,
} from '../src/core/gate-policy.js';
import { GATE_WHITELIST } from '../src/core/host-orchestration/protocol.js';

describe('门策略分类', () => {
    it('白名单中的每道门都有性质', () => {
        for (const entry of GATE_WHITELIST) {
            expect(['quality', 'consent', 'safety']).toContain(entry.kind);
        }
    });

    it('只有明确的例行同意门能随自动策略预授权', () => {
        expect(canProfileGrantGate('design-confirmation', 'auto')).toBe(true);
        expect(isGatePreauthorized('design-confirmation', 'auto')).toBe(true);
        expect(canProfileGrantGate('design-confirmation', 'guided')).toBe(false);
        expect(canProfileGrantGate('flow-final-confirmation', 'auto')).toBe(false);
    });

    it('安全门永远不能预授权，未知门按安全门处理', () => {
        for (const gate of ['archive-confirmation', 'destructive-change', 'unknown-gate']) {
            expect(resolveGatePolicy(gate).kind).toBe('safety');
            expect(canProfileGrantGate(gate, 'auto')).toBe(false);
            expect(isGatePreauthorized(gate, 'auto')).toBe(false);
        }
    });
});
