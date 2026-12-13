/**
 * docs 漂移检查（`docs-drift.ts` + doctor `docs` 面）。
 *
 * 覆盖：机械事实提取、声明识别、漂移判定、doctor 集成与只读性质。
 */

import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import {
    DOCS_FACT_TARGETS,
    collectDocsFacts,
    extractDocsClaims,
    findDocsDrift,
    type DocsFactClaim,
} from '../src/core/docs-drift.js';
import { runDoctor } from '../src/core/doctor.js';
import { listIagentCommandNames } from '../src/commands/completion.js';

const NO_GIT = { installed: false };

let root: string;

beforeEach(() => {
    root = fs.mkdtempSync(path.join(os.tmpdir(), 'iagent-docs-drift-'));
});

afterEach(() => {
    fs.rmSync(root, { recursive: true, force: true });
});

function writeFile(rel: string, content: string): void {
    const full = path.join(root, rel);
    fs.mkdirSync(path.dirname(full), { recursive: true });
    fs.writeFileSync(full, content, 'utf8');
}

function makeTestFiles(count: number): void {
    fs.mkdirSync(path.join(root, 'test'), { recursive: true });
    for (let i = 0; i < count; i += 1) {
        fs.writeFileSync(path.join(root, 'test', `case-${i}.test.ts`), 'export {};\n', 'utf8');
    }
}

describe('collectDocsFacts', () => {
    it('统计测试文件数，命令数与模板数由入参/注册表提供', () => {
        makeTestFiles(3);
        const facts = collectDocsFacts(root, { commandCount: 16 });
        expect(facts.testFileCount).toBe(3);
        expect(facts.commandCount).toBe(16);
        expect(facts.templateCount).toBeGreaterThan(0);
    });

    it('test 目录不存在时文件数为 0', () => {
        expect(collectDocsFacts(root, { commandCount: 16 }).testFileCount).toBe(0);
    });

    it('不递归把非 .test.ts 计入', () => {
        fs.mkdirSync(path.join(root, 'test', 'nested'), { recursive: true });
        fs.writeFileSync(path.join(root, 'test', 'a.test.ts'), 'x', 'utf8');
        fs.writeFileSync(path.join(root, 'test', 'helper.ts'), 'x', 'utf8');
        fs.writeFileSync(path.join(root, 'test', 'nested', 'b.test.ts'), 'x', 'utf8');
        expect(collectDocsFacts(root, { commandCount: 16 }).testFileCount).toBe(2);
    });
});

describe('extractDocsClaims', () => {
    it('识别测试文件数声明并记录路径与行号', () => {
        writeFile('docs/project/README.md', '# 索引\n\n- 测试规模：109 个测试文件 / 2365 个用例\n');
        const claims = extractDocsClaims(root);
        const claim = claims.find((item) => item.fact === 'testFileCount');
        expect(claim).toBeDefined();
        expect(claim?.value).toBe(109);
        expect(claim?.path).toBe('docs/project/README.md');
        expect(claim?.line).toBe(3);
    });

    it('识别「N 个 vitest 测试文件」变体', () => {
        writeFile('docs/project/architecture/技术框架.md', '├── test/  113 个 vitest 测试文件 + setup\n');
        const claims = extractDocsClaims(root);
        expect(claims.some((item) => item.fact === 'testFileCount' && item.value === 113)).toBe(true);
    });

    it('排除「N 个命令实现文件」（文件数不是命令数）', () => {
        writeFile('docs/project/modules/模块与功能点.md', '│   ├── commands/   17 个命令实现文件\n');
        const claims = extractDocsClaims(root);
        expect(claims.filter((item) => item.fact === 'commandCount')).toHaveLength(0);
    });

    it('识别命令数与模板数声明', () => {
        writeFile('docs/project/README.md', '对外接口为 16 个命令；含 23 个中文技能模板\n');
        const claims = extractDocsClaims(root);
        expect(claims.find((item) => item.fact === 'commandCount')?.value).toBe(16);
        expect(claims.find((item) => item.fact === 'templateCount')?.value).toBe(23);
    });

    it('文件缺失时跳过且不报错', () => {
        expect(extractDocsClaims(root)).toEqual([]);
    });

    it('只扫四份目标文档', () => {
        makeTestFiles(1);
        expect(DOCS_FACT_TARGETS).toEqual([
            'docs/project/README.md',
            'docs/project/architecture/技术框架.md',
            'docs/project/modules/模块与功能点.md',
            'AGENTS.md',
        ]);
    });
});

describe('findDocsDrift（纯函数）', () => {
    const facts = { commandCount: 16, testFileCount: 113, templateCount: 23 };

    function claim(over: Partial<DocsFactClaim>): DocsFactClaim {
        return {
            fact: 'testFileCount',
            label: '测试文件数',
            value: 113,
            path: 'docs/project/README.md',
            line: 1,
            snippet: '',
            ...over,
        };
    }

    it('数值相等不报漂移', () => {
        expect(findDocsDrift([claim({})], facts)).toEqual([]);
    });

    it('数值不等报漂移并带实测值', () => {
        const drift = findDocsDrift([claim({ value: 109 })], facts);
        expect(drift).toHaveLength(1);
        expect(drift[0].actual).toBe(113);
        expect(drift[0].value).toBe(109);
    });

    it('多事实混合各按自身键比对', () => {
        const drift = findDocsDrift(
            [claim({ fact: 'commandCount', value: 16 }), claim({ fact: 'templateCount', value: 20 })],
            facts,
        );
        expect(drift).toHaveLength(1);
        expect(drift[0].fact).toBe('templateCount');
    });
});

describe('doctor docs 面', () => {
    it('检出漂移并给 warning + fix', () => {
        makeTestFiles(5);
        writeFile('docs/project/README.md', '- 测试规模：3 个测试文件\n');
        const report = runDoctor(root, { detectGit: () => NO_GIT, commandCount: 16 });
        const finding = report.findings.find((item) => item.code === 'docs-fact-drift');
        expect(finding).toBeDefined();
        expect(finding?.severity).toBe('warning');
        expect(finding?.area).toBe('docs');
        expect(finding?.message).toContain('3');
        expect(finding?.message).toContain('5');
        expect(finding?.fix).toBeDefined();
        expect(finding?.path).toBe('docs/project/README.md');
    });

    it('一致时不报 docs-fact-drift', () => {
        makeTestFiles(5);
        writeFile('docs/project/README.md', '- 测试规模：5 个测试文件\n');
        const report = runDoctor(root, { detectGit: () => NO_GIT, commandCount: 16 });
        expect(report.findings.some((item) => item.code === 'docs-fact-drift')).toBe(false);
    });

    it('未提供命令数时跳过并记 info（不猜测）', () => {
        const report = runDoctor(root, { detectGit: () => NO_GIT });
        const finding = report.findings.find((item) => item.code === 'docs-check-skipped');
        expect(finding).toBeDefined();
        expect(finding?.severity).toBe('info');
    });

    it('无声明时记 info 且不判缺陷', () => {
        const report = runDoctor(root, { detectGit: () => NO_GIT, commandCount: 16 });
        const finding = report.findings.find((item) => item.code === 'no-docs-claims');
        expect(finding).toBeDefined();
        expect(report.findings.some((item) => item.code === 'docs-fact-drift')).toBe(false);
    });

    it('只报不修：体检前后文档内容不变', () => {
        makeTestFiles(5);
        const docPath = path.join(root, 'docs/project/README.md');
        writeFile('docs/project/README.md', '- 测试规模：3 个测试文件\n');
        const before = fs.readFileSync(docPath, 'utf8');
        runDoctor(root, { detectGit: () => NO_GIT, commandCount: 16 });
        expect(fs.readFileSync(docPath, 'utf8')).toBe(before);
    });

    it('warning 级漂移不阻断 ok 语义', () => {
        makeTestFiles(5);
        writeFile('docs/project/README.md', '- 测试规模：3 个测试文件\n');
        const report = runDoctor(root, { detectGit: () => NO_GIT, commandCount: 16 });
        expect(report.summary.warning).toBeGreaterThan(0);
        expect(report.ok).toBe(true);
    });
});

describe('命令数与 CLI 注册同源', () => {
    it('listIagentCommandNames 与 CLI 顶层命令一致', async () => {
        const { buildProgram } = await import('../src/cli/index.js');
        const names = buildProgram()
            .commands.map((command) => command.name())
            .filter((name) => name !== 'help');
        expect(listIagentCommandNames().slice().sort()).toEqual(names.slice().sort());
    });
});
