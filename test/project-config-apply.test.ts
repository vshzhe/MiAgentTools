/**
 * apply 批调度配置契约：`.iagent/config.yaml` 的 `apply:` 段解析。
 *
 * 覆盖能力 `apply-scheduling` 的「apply 批调度配置契约」全部 Scenario：
 * - 配置段缺失取默认值
 * - 非法配置值回退并告警
 * - 旧配置位置只读告警
 */

import { describe, it, expect } from 'vitest';
import {
    DEFAULT_APPLY_CONFIG,
    detectLegacyApplyConfig,
    parseApply,
    resolveApply,
} from '../src/core/project-config.js';

describe('apply 批调度配置契约', () => {
    it('Scenario: 配置段缺失取默认值', () => {
        const parsed = parseApply('# 空配置\ncontext: x\n');
        expect(parsed.present).toBe(false);
        const resolved = resolveApply(parsed);
        expect(resolved.source).toBe('default');
        expect(resolved.config).toEqual(DEFAULT_APPLY_CONFIG);
        expect(DEFAULT_APPLY_CONFIG).toEqual({ concurrency: 3, mergeAdjacent: true, maxParallelSubagents: 1 });
    });

    it('合法字段逐项生效', () => {
        const raw = ['apply:', '  concurrency: 5', '  mergeAdjacent: false', '  maxParallelSubagents: 3'].join('\n');
        const resolved = resolveApply(parseApply(raw));
        expect(resolved.source).toBe('config');
        expect(resolved.config).toEqual({ concurrency: 5, mergeAdjacent: false, maxParallelSubagents: 3 });
        expect(resolved.warnings).toEqual([]);
    });

    it('Scenario: 非法配置值回退并告警', () => {
        const raw = [
            'apply:',
            '  concurrency: 0',
            '  mergeAdjacent: yes',
            '  maxParallelSubagents: -1',
        ].join('\n');
        const resolved = resolveApply(parseApply(raw));
        expect(resolved.config).toEqual(DEFAULT_APPLY_CONFIG);
        expect(resolved.warnings).toHaveLength(3);
        expect(resolved.warnings.join('\n')).toContain('concurrency');
        expect(resolved.warnings.join('\n')).toContain('mergeAdjacent');
        expect(resolved.warnings.join('\n')).toContain('maxParallelSubagents');
    });

    it('部分合法时其余字段照常生效', () => {
        const raw = ['apply:', '  concurrency: 7', '  mergeAdjacent: maybe'].join('\n');
        const resolved = resolveApply(parseApply(raw));
        expect(resolved.config.concurrency).toBe(7);
        expect(resolved.config.mergeAdjacent).toBe(DEFAULT_APPLY_CONFIG.mergeAdjacent);
        expect(resolved.warnings).toHaveLength(1);
    });

    it('maxParallelSubagents 允许 0（显式关闭派发）', () => {
        const resolved = resolveApply(parseApply(['apply:', '  maxParallelSubagents: 0'].join('\n')));
        expect(resolved.config.maxParallelSubagents).toBe(0);
    });

    it('未知字段忽略并告警', () => {
        const resolved = resolveApply(parseApply(['apply:', '  unknownField: 1'].join('\n')));
        expect(resolved.warnings.some((w) => w.includes('未知字段'))).toBe(true);
    });

    it('Scenario: 旧配置位置只读告警', () => {
        const legacy = ['apply:', '  concurrency: 5', '  incrementalCheck: true'].join('\n');
        const warnings = detectLegacyApplyConfig(legacy);
        expect(warnings).toHaveLength(1);
        expect(warnings[0]).toContain('.iagent/config.yaml');
        expect(warnings[0]).toContain('不会被采用');

        // 无旧字段时不告警
        expect(detectLegacyApplyConfig('# 无 apply\n')).toEqual([]);
        expect(detectLegacyApplyConfig(undefined)).toEqual([]);
    });
});
