/**
 * config rules 对齐（align-config-rules 任务 2.x / 7.2）。
 *
 * 覆盖：已覆盖零写入（字节断言）、缺失追加且保序、未知条目保留、
 * rules 段缺失时追加规范段、声明缺失文件不被删除、幂等、写失败非阻断。
 */

import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { describe, expect, it } from 'vitest';
import {
    CONFIG_FILE_NAME,
    alignRulesInConfig,
    ensureProjectConfig,
    readProjectConfig,
    writeRulesToConfig,
} from '../src/core/project-config.js';

function makeRoot(): string {
    return fs.mkdtempSync(path.join(os.tmpdir(), 'iagent-rules-align-'));
}

function writeConfig(root: string, body: string): string {
    const target = path.join(root, CONFIG_FILE_NAME);
    fs.mkdirSync(path.dirname(target), { recursive: true });
    fs.writeFileSync(target, body, 'utf8');
    return target;
}

const BASE_CONFIG = [
    '# 头部注释',
    'context: |',
    '  背景',
    '',
    '# rules 段前的注释',
    'rules:',
    '  - coding-rules',
    '  - testing-rules',
    '  - spec',
    '  - review',
    '',
    '# 尾部注释与未知段',
    'customSection:',
    '  key: value',
    '',
].join('\n');

describe('alignRulesInConfig', () => {
    it('语义名形态已覆盖时为空操作（字节不变）', () => {
        const root = makeRoot();
        try {
            const configPath = writeConfig(root, BASE_CONFIG);
            const before = fs.readFileSync(configPath, 'utf8');

            const result = alignRulesInConfig(root);

            expect(result.state).toBe('unchanged');
            expect(result.added).toEqual([]);
            expect(fs.readFileSync(configPath, 'utf8')).toBe(before);
        } finally {
            fs.rmSync(root, { recursive: true, force: true });
        }
    });

    it('缺失类型被追加且保留既有条目、注释与未知段', () => {
        const root = makeRoot();
        try {
            const configPath = writeConfig(root, ['context: |', '  背景', '', 'rules:', '  - spec', ''].join('\n'));

            const result = alignRulesInConfig(root);

            expect(result.state).toBe('aligned');
            expect(result.added).toEqual(['impl', 'test', 'review']);
            const written = fs.readFileSync(configPath, 'utf8');
            expect(written).toContain(
                ['rules:', '  - spec', '  - impl', '  - test', '  - review'].join('\n')
            );
            expect(written).toContain('context: |');
        } finally {
            fs.rmSync(root, { recursive: true, force: true });
        }
    });

    it('未知条目保留且不参与覆盖判定', () => {
        const root = makeRoot();
        try {
            const configPath = writeConfig(
                root,
                ['rules:', '  - custom-rule', '  - spec', '', 'tools:', '  - claude', ''].join('\n')
            );

            const result = alignRulesInConfig(root);

            expect(result.added).toEqual(['impl', 'test', 'review']);
            const written = fs.readFileSync(configPath, 'utf8');
            // 未知条目逐字保留在原位，缺失类型追加在后
            expect(written).toContain(
                ['rules:', '  - custom-rule', '  - spec', '  - impl', '  - test', '  - review'].join('\n')
            );
            expect(written).toContain('tools:\n  - claude');
        } finally {
            fs.rmSync(root, { recursive: true, force: true });
        }
    });

    it('rules 段缺失时追加规范段，其余段逐字保留', () => {
        const root = makeRoot();
        try {
            const configPath = writeConfig(root, ['# 头部注释', 'context: |', '  背景', '', 'tools:', '  - claude', ''].join('\n'));

            const result = alignRulesInConfig(root);

            expect(result.state).toBe('aligned');
            expect(result.added).toEqual(['impl', 'test', 'spec', 'review']);
            const written = fs.readFileSync(configPath, 'utf8');
            expect(written).toContain('rules:\n  - impl\n  - test\n  - spec\n  - review');
            expect(written).toContain('# 头部注释');
            expect(written).toContain('tools:\n  - claude');
        } finally {
            fs.rmSync(root, { recursive: true, force: true });
        }
    });

    it('声明缺失文件不被对齐删除', () => {
        const root = makeRoot();
        try {
            const configPath = writeConfig(root, ['rules:', '  - impl', ''].join('\n'));
            // coding-rules.md 不存在：声明仍保留，只追加 test / spec

            const result = alignRulesInConfig(root);

            expect(result.added).toEqual(['test', 'spec', 'review']);
            const written = fs.readFileSync(configPath, 'utf8');
            expect(written).toContain(
                ['rules:', '  - impl', '  - test', '  - spec', '  - review'].join('\n')
            );
            expect(readProjectConfig(root)?.missingRuleFiles).toContain('impl');
        } finally {
            fs.rmSync(root, { recursive: true, force: true });
        }
    });

    it('对齐幂等：连续两次执行字节一致', () => {
        const root = makeRoot();
        try {
            const configPath = writeConfig(root, ['rules:', '  - spec', ''].join('\n'));

            alignRulesInConfig(root);
            const first = fs.readFileSync(configPath, 'utf8');
            const second = alignRulesInConfig(root);

            expect(second.state).toBe('unchanged');
            expect(fs.readFileSync(configPath, 'utf8')).toBe(first);
        } finally {
            fs.rmSync(root, { recursive: true, force: true });
        }
    });

    it('无 config.yaml 时为空操作', () => {
        const root = makeRoot();
        try {
            const result = alignRulesInConfig(root);
            expect(result.state).toBe('unchanged');
            expect(fs.existsSync(path.join(root, CONFIG_FILE_NAME))).toBe(false);
        } finally {
            fs.rmSync(root, { recursive: true, force: true });
        }
    });
});

describe('writeRulesToConfig', () => {
    it('只替换 rules 段，注释与其它段逐字保留', () => {
        const root = makeRoot();
        try {
            const configPath = writeConfig(root, BASE_CONFIG);

            writeRulesToConfig(root, ['impl', 'spec']);

            const written = fs.readFileSync(configPath, 'utf8');
            expect(written).toContain('rules:\n  - impl\n  - spec');
            expect(written).toContain('# 头部注释');
            expect(written).toContain('# rules 段前的注释');
            expect(written).toContain('# 尾部注释与未知段');
            expect(written).toContain('customSection:\n  key: value');
        } finally {
            fs.rmSync(root, { recursive: true, force: true });
        }
    });
});

describe('ensureProjectConfig 的 exists 分支对齐', () => {
    it('已存在 config 且语义名齐全：state=exists 且 ruleAlign=unchanged', () => {
        const root = makeRoot();
        try {
            writeConfig(root, BASE_CONFIG);
            const before = fs.readFileSync(path.join(root, CONFIG_FILE_NAME), 'utf8');

            const result = ensureProjectConfig(root);

            expect(result.state).toBe('exists');
            expect(result.ruleAlign.state).toBe('unchanged');
            expect(fs.readFileSync(path.join(root, CONFIG_FILE_NAME), 'utf8')).toBe(before);
        } finally {
            fs.rmSync(root, { recursive: true, force: true });
        }
    });

    it('created 分支的 ruleAlign 为空操作', () => {
        const root = makeRoot();
        try {
            const result = ensureProjectConfig(root);
            expect(result.state).toBe('created');
            expect(result.ruleAlign.state).toBe('unchanged');
            expect(result.ruleAlign.added).toEqual([]);
        } finally {
            fs.rmSync(root, { recursive: true, force: true });
        }
    });
});

describe('写失败非阻断', () => {
    it('规则目录只读导致 config 写入失败时返回 failed 且不抛出', () => {
        if (process.platform === 'win32') {
            // Windows 下目录只读语义不生效，跳过该用例（行为由 Linux/macOS CI 覆盖）
            return;
        }
        const root = makeRoot();
        try {
            const configPath = writeConfig(root, ['rules:', '  - spec', ''].join('\n'));
            fs.chmodSync(root, 0o555);
            try {
                const result = alignRulesInConfig(root);
                expect(result.state === 'failed' || result.state === 'aligned').toBe(true);
                if (result.state === 'failed') {
                    expect(result.warnings[0]).toContain('对齐写入失败');
                }
            } finally {
                fs.chmodSync(root, 0o755);
            }
            expect(fs.existsSync(configPath)).toBe(true);
        } finally {
            fs.rmSync(root, { recursive: true, force: true });
        }
    });
});

describe('init / update 端点接入对齐（任务 7.3）', () => {
    it('update 对已对齐 config 零写入，对缺失类型追加', async () => {
        const { runUpdate } = await import('../src/commands/update.js');
        const root = makeRoot();
        try {
            const configPath = writeConfig(root, ['context: |', '  背景', '', 'rules:', '  - spec', ''].join('\n'));

            const result = runUpdate(root, { tools: 'claude' });

            expect(result.ruleAlign.state).toBe('aligned');
            expect(result.ruleAlign.added).toEqual(['impl', 'test', 'review']);
            const written = fs.readFileSync(configPath, 'utf8');
            expect(written).toContain(
                ['rules:', '  - spec', '  - impl', '  - test', '  - review'].join('\n')
            );

            // 第二次 update：已对齐 → unchanged，字节不变
            const before = fs.readFileSync(configPath, 'utf8');
            const second = runUpdate(root, { tools: 'claude' });
            expect(second.ruleAlign.state).toBe('unchanged');
            expect(fs.readFileSync(configPath, 'utf8')).toBe(before);
        } finally {
            fs.rmSync(root, { recursive: true, force: true });
        }
    });
});

describe('YAML 块序列形态的读取与对齐口径一致（审查 C1/C2/W1）', () => {
    it('零缩进序列：读取可见且对齐为零写入（不产生重复条目）', () => {
        const root = makeRoot();
        try {
            const configPath = writeConfig(root, ['rules:', '- impl', '- test', '- spec', '- review', 'tools:', '  - claude', ''].join('\n'));
            const before = fs.readFileSync(configPath, 'utf8');

            const result = alignRulesInConfig(root);

            expect(result.state).toBe('unchanged');
            expect(fs.readFileSync(configPath, 'utf8')).toBe(before);
        } finally {
            fs.rmSync(root, { recursive: true, force: true });
        }
    });

    it('列表内含空行：对齐后不重复、二次执行为零写入', () => {
        const root = makeRoot();
        try {
            const configPath = writeConfig(root, ['rules:', '  - impl', '', '  - test', ''].join('\n'));

            const first = alignRulesInConfig(root);
            expect(first.state).toBe('aligned');
            expect(first.added).toEqual(['spec', 'review']);
            const written = fs.readFileSync(configPath, 'utf8');
            expect(written.match(/- test/g)).toHaveLength(1);
            expect(written).toContain('  - spec');
            expect(written).toContain('  - review');

            const second = alignRulesInConfig(root);
            expect(second.state).toBe('unchanged');
            expect(fs.readFileSync(configPath, 'utf8')).toBe(written);
        } finally {
            fs.rmSync(root, { recursive: true, force: true });
        }
    });

    it('列表内注释行不打断段体，对齐后注释不残留为段外内容', () => {
        const root = makeRoot();
        try {
            const configPath = writeConfig(root, ['rules:', '  # 规则说明', '  - impl', ''].join('\n'));

            const result = alignRulesInConfig(root);

            expect(result.added).toEqual(['test', 'spec', 'review']);
            const written = fs.readFileSync(configPath, 'utf8');
            expect(written.match(/- impl/g)).toHaveLength(1);
            expect(written.match(/- test/g)).toHaveLength(1);
            expect(written.match(/- review/g)).toHaveLength(1);
        } finally {
            fs.rmSync(root, { recursive: true, force: true });
        }
    });

    it('段尾注释与后续段逐字保留', () => {
        const root = makeRoot();
        try {
            const configPath = writeConfig(
                root,
                ['rules:', '  - spec', '# 段尾注释', '', 'tools:', '  - claude', ''].join('\n')
            );

            alignRulesInConfig(root);

            const written = fs.readFileSync(configPath, 'utf8');
            expect(written).toContain('# 段尾注释');
            expect(written).toContain('tools:\n  - claude');
            expect(written).toContain(
                ['rules:', '  - spec', '  - impl', '  - test', '  - review'].join('\n')
            );
        } finally {
            fs.rmSync(root, { recursive: true, force: true });
        }
    });
});
