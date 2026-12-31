import { describe, it, expect } from 'vitest';
import {
    DELEGATION_MODES,
    DELEGATION_MODE_PARAM,
    GATE_SKIP_IDS,
    renderDelegationModeContract,
    resolveDelegationContract,
} from '../src/core/host-orchestration/delegation-contract.js';

describe('委托契约词汇常量', () => {
    it('只保留执行归属与自动预授权门标识', () => {
        expect(DELEGATION_MODES).toEqual(['interactive', 'delegated']);
        expect(GATE_SKIP_IDS).toEqual(['design-confirmation']);
        expect(DELEGATION_MODE_PARAM).toBe('mode');
    });
});

describe('resolveDelegationContract', () => {
    it('缺省为 interactive', () => {
        expect(resolveDelegationContract().mode).toBe('interactive');
    });

    it('接受合法 mode 并拒绝非法值', () => {
        expect(resolveDelegationContract({ mode: 'delegated' }).mode).toBe('delegated');
        const invalid = resolveDelegationContract({ mode: 'other' });
        expect(invalid.mode).toBe('interactive');
        expect(invalid.warnings.some((warning) => warning.includes('未知委托模式'))).toBe(true);
    });

    it('旧 gate-skip / auto-mode 不再解析为门的授权', () => {
        for (const options of [
            { 'gate-skip': 'design-confirmation' },
            { 'auto-mode': 'true' },
        ]) {
            const contract = resolveDelegationContract(options);
            expect(contract.mode).toBe('interactive');
            expect(contract.warnings.some((warning) => warning.includes('未知委托参数'))).toBe(true);
        }
    });
});

describe('契约正文渲染', () => {
    it('只描述执行归属并指向运行记录门检查', () => {
        const text = renderDelegationModeContract();
        expect(text).toContain('mode');
        expect(text).toContain('interactive');
        expect(text).toContain('delegated');
        expect(text).toContain('不豁免任何确认门');
        expect(text).toContain('gate-check');
        expect(text).toContain('run=<id>');
        expect(text).not.toContain('gate-skip');
        expect(text).not.toContain('auto-mode');
    });
});
