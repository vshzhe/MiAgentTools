/**
 * capability 退休（retire）—— 对齐 OpenSpec #1484。
 *
 * 核心安全约束逐条断言：显式授权、确实已空、路径围栏、不隐式删除。
 */

import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import {
    assertSpecPathContained,
    countRequirements,
    findRetireCandidates,
    readRetireCapabilities,
    runRetireCapabilities,
} from '../src/core/spec/retire.js';

let root: string;

beforeEach(() => {
    root = fs.mkdtempSync(path.join(os.tmpdir(), 'iagent-retire-'));
});

afterEach(() => {
    fs.rmSync(root, { recursive: true, force: true });
});

function makeChange(name: string, metadata: string): string {
    const dir = path.join(root, 'openspec', 'changes', name);
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(path.join(dir, '.openspec.yaml'), metadata, 'utf8');
    return dir;
}

function writeSpec(capability: string, content: string): string {
    const specPath = path.join(root, 'openspec', 'specs', capability, 'spec.md');
    fs.mkdirSync(path.dirname(specPath), { recursive: true });
    fs.writeFileSync(specPath, content, 'utf8');
    return specPath;
}

const EMPTY_SPEC = `# demo Specification

## Purpose

此能力已整体移除，保留骨架以便退休。

## Requirements
`;

const NON_EMPTY_SPEC = `# demo Specification

## Purpose

演示能力。

## Requirements

### Requirement: Alpha

系统 SHALL Alpha。

#### Scenario: A
- **WHEN** a
- **THEN** b
`;

describe('readRetireCapabilities（显式授权）', () => {
    it('retire_capabilities: true → 授权', () => {
        const dir = makeChange('c1', 'schema: spec-driven\nretire_capabilities: true\n');
        expect(readRetireCapabilities(dir)).toBe(true);
    });

    it('未声明 / false → 未授权（fail-safe）', () => {
        expect(readRetireCapabilities(makeChange('c2', 'schema: spec-driven\n'))).toBe(false);
        expect(readRetireCapabilities(makeChange('c3', 'retire_capabilities: false\n'))).toBe(false);
    });

    it('元数据缺失 → 未授权', () => {
        const dir = path.join(root, 'openspec', 'changes', 'c4');
        fs.mkdirSync(dir, { recursive: true });
        expect(readRetireCapabilities(dir)).toBe(false);
    });
});

describe('countRequirements（围栏内不计）', () => {
    it('统计 canonical requirement 头', () => {
        expect(countRequirements(NON_EMPTY_SPEC)).toBe(1);
        expect(countRequirements(EMPTY_SPEC)).toBe(0);
    });

    it('代码块内的 Requirement 头不计', () => {
        const content = `${EMPTY_SPEC}\n\`\`\`md\n### Requirement: Fake\n\`\`\`\n`;
        expect(countRequirements(content)).toBe(0);
    });
});

describe('findRetireCandidates', () => {
    it('只返回已清空的主规格（非空不进入候选）', () => {
        writeSpec('empty-cap', EMPTY_SPEC);
        writeSpec('full-cap', NON_EMPTY_SPEC);
        makeChange('c5', 'retire_capabilities: true\n');
        const candidates = findRetireCandidates(root, 'c5');
        expect(candidates.map((candidate) => candidate.capability)).toEqual(['empty-cap']);
        expect(candidates[0].authorized).toBe(true);
        expect(candidates[0].requirementCount).toBe(0);
    });

    it('未授权时候选仍被列出但 authorized=false', () => {
        writeSpec('empty-cap', EMPTY_SPEC);
        makeChange('c6', 'schema: spec-driven\n');
        const candidates = findRetireCandidates(root, 'c6');
        expect(candidates).toHaveLength(1);
        expect(candidates[0].authorized).toBe(false);
    });
});

describe('路径围栏', () => {
    it('specs 目录内通过', () => {
        const specPath = writeSpec('ok-cap', EMPTY_SPEC);
        expect(() => assertSpecPathContained(root, specPath)).not.toThrow();
    });

    it('../ 逃逸被拒绝', () => {
        const outside = path.join(root, 'openspec', 'outside', 'spec.md');
        fs.mkdirSync(path.dirname(outside), { recursive: true });
        fs.writeFileSync(outside, EMPTY_SPEC, 'utf8');
        expect(() => assertSpecPathContained(root, outside)).toThrowError(/越界/);
    });
});

describe('runRetireCapabilities（执行与拒绝）', () => {
    it('已授权 + 空壳 → 删除主规格', () => {
        const specPath = writeSpec('empty-cap', EMPTY_SPEC);
        makeChange('c7', 'retire_capabilities: true\n');
        const result = runRetireCapabilities(root, 'c7');
        expect(result.retired).toEqual(['empty-cap']);
        expect(fs.existsSync(specPath)).toBe(false);
    });

    it('未授权 → 一个字节不删', () => {
        const specPath = writeSpec('empty-cap', EMPTY_SPEC);
        makeChange('c8', 'schema: spec-driven\n');
        const result = runRetireCapabilities(root, 'c8');
        expect(result.retired).toEqual([]);
        expect(fs.existsSync(specPath)).toBe(true);
    });

    it('已授权但主规格非空 → 拒绝退休', () => {
        const specPath = writeSpec('full-cap', NON_EMPTY_SPEC);
        makeChange('c9', 'retire_capabilities: true\n');
        const result = runRetireCapabilities(root, 'c9');
        expect(result.retired).toEqual([]);
        expect(fs.existsSync(specPath)).toBe(true);
    });

    it('dry-run → 报告但保留文件', () => {
        const specPath = writeSpec('empty-cap', EMPTY_SPEC);
        makeChange('c10', 'retire_capabilities: true\n');
        const result = runRetireCapabilities(root, 'c10', { dryRun: true });
        expect(result.retired).toEqual(['empty-cap']);
        expect(fs.existsSync(specPath)).toBe(true);
    });

    it('只删 spec.md，父目录保留', () => {
        const specPath = writeSpec('nested/deep-cap', EMPTY_SPEC);
        makeChange('c11', 'retire_capabilities: true\n');
        const result = runRetireCapabilities(root, 'c11');
        expect(result.retired).toEqual(['nested/deep-cap']);
        expect(fs.existsSync(path.dirname(specPath))).toBe(true);
    });
});
