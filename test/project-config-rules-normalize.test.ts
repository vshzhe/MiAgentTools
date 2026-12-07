/**
 * rules 条目归一化与解析（align-config-rules 任务 1.x / 7.1）。
 *
 * 覆盖：类型 id / 语义名 stem / 语义名 .md 三形态归一化、两形态并存去重、
 * 未知条目与旧类型 id 的丢弃与告警、`readProjectConfig` 的透传。
 */

import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { describe, expect, it } from 'vitest';
import { CONFIG_FILE_NAME, normalizeRuleEntry, parseProjectConfig, readProjectConfig } from '../src/core/project-config.js';

function makeRoot(): string {
    return fs.mkdtempSync(path.join(os.tmpdir(), 'iagent-rules-normalize-'));
}

function writeConfig(root: string, body: string): void {
    fs.mkdirSync(path.join(root, '.iagent'), { recursive: true });
    fs.writeFileSync(path.join(root, CONFIG_FILE_NAME), body, 'utf8');
}

describe('normalizeRuleEntry 三形态归一化', () => {
    it('类型 id 直接命中', () => {
        expect(normalizeRuleEntry('impl')).toBe('impl');
        expect(normalizeRuleEntry('test')).toBe('test');
        expect(normalizeRuleEntry('spec')).toBe('spec');
        expect(normalizeRuleEntry('commit')).toBe('commit');
    });

    it('语义名 stem 经反查归一化', () => {
        expect(normalizeRuleEntry('coding-rules')).toBe('impl');
        expect(normalizeRuleEntry('testing-rules')).toBe('test');
    });

    it('带 .md 的语义名与带 .md 的类型名同样归一化', () => {
        expect(normalizeRuleEntry('coding-rules.md')).toBe('impl');
        expect(normalizeRuleEntry('testing-rules.md')).toBe('test');
        expect(normalizeRuleEntry('spec.md')).toBe('spec');
    });

    it('未知条目与旧类型 id 返回 null', () => {
        expect(normalizeRuleEntry('custom-rule')).toBeNull();
        expect(normalizeRuleEntry('tr_impl')).toBeNull();
        expect(normalizeRuleEntry('tr_test')).toBeNull();
        expect(normalizeRuleEntry('')).toBeNull();
        expect(normalizeRuleEntry('   ')).toBeNull();
    });

    it('行内注释被剥离后仍可归一化（README 示例形态）', () => {
        expect(normalizeRuleEntry('impl      # 删除某行即停用对应规则')).toBe('impl');
        expect(normalizeRuleEntry('coding-rules # 语义名写法')).toBe('impl');
        // `#` 前无空白属值的一部分（YAML 语义），不当作注释
        expect(normalizeRuleEntry('impl#not-a-comment')).toBeNull();
    });
});

describe('parseProjectConfig 的 rules 归一化', () => {
    it('语义名形态的列表项同样生效', () => {
        const config = parseProjectConfig(['rules:', '  - coding-rules', '  - testing-rules', '  - spec', ''].join('\n'));
        expect(config.rules).toEqual(['impl', 'test', 'spec']);
        expect(config.ruleWarnings).toEqual([]);
    });

    it('条目带行内注释时仍生效且不误报告警', () => {
        const config = parseProjectConfig(
            ['rules:', '  - impl      # 实现规则', '  - coding-rules # 同义', '  - spec', ''].join('\n')
        );
        expect(config.rules).toEqual(['impl', 'spec']);
        expect(config.ruleWarnings).toEqual([]);
    });

    it('两种形态并存按首次出现去重', () => {
        const config = parseProjectConfig(
            ['rules:', '  - impl', '  - coding-rules', '  - test', '  - testing-rules.md', ''].join('\n')
        );
        expect(config.rules).toEqual(['impl', 'test']);
        expect(config.ruleWarnings).toEqual([]);
    });

    it('未知条目产出告警且不进入生效类型', () => {
        const config = parseProjectConfig(['rules:', '  - spec', '  - custom-rule', ''].join('\n'));
        expect(config.rules).toEqual(['spec']);
        expect(config.ruleWarnings).toHaveLength(1);
        expect(config.ruleWarnings[0]).toContain('custom-rule');
        expect(config.ruleWarnings[0]).toContain('无法识别');
    });

    it('旧类型 id 不被接受并产出告警', () => {
        const config = parseProjectConfig(['rules:', '  - tr_impl', '  - spec', ''].join('\n'));
        expect(config.rules).toEqual(['spec']);
        expect(config.ruleWarnings.some((line) => line.includes('tr_impl'))).toBe(true);
    });

    it('rules 段缺失时为空数组且无告警', () => {
        const config = parseProjectConfig('context: |\n  背景\n');
        expect(config.rules).toEqual([]);
        expect(config.ruleWarnings).toEqual([]);
    });
});

describe('readProjectConfig 透传 ruleWarnings 与规则展开', () => {
    it('语义名形态的 config 三类规则全部展开', () => {
        const root = makeRoot();
        try {
            writeConfig(root, 'rules:\n  - coding-rules\n  - testing-rules\n  - spec\n');
            fs.mkdirSync(path.join(root, '.iagent', 'rules'), { recursive: true });
            fs.writeFileSync(path.join(root, '.iagent', 'rules', 'coding-rules.md'), '零猜测\n', 'utf8');
            fs.writeFileSync(path.join(root, '.iagent', 'rules', 'testing-rules.md'), 'Vitest\n', 'utf8');
            fs.writeFileSync(path.join(root, '.iagent', 'rules', 'spec.md'), 'Markdown 真源\n', 'utf8');

            const resolved = readProjectConfig(root);
            expect(resolved?.rules).toEqual({
                impl: ['零猜测'],
                test: ['Vitest'],
                spec: ['Markdown 真源'],
            });
            expect(resolved?.missingRuleFiles).toEqual([]);
            expect(resolved?.ruleWarnings).toEqual([]);
        } finally {
            fs.rmSync(root, { recursive: true, force: true });
        }
    });

    it('未知条目透传到 ResolvedProjectConfig.ruleWarnings', () => {
        const root = makeRoot();
        try {
            writeConfig(root, 'rules:\n  - custom-rule\n');
            const resolved = readProjectConfig(root);
            expect(resolved?.ruleWarnings).toHaveLength(1);
            expect(resolved?.ruleWarnings[0]).toContain('custom-rule');
        } finally {
            fs.rmSync(root, { recursive: true, force: true });
        }
    });
});
