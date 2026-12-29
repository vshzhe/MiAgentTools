/**
 * lessons CLI 与 doctor 集成：命令契约、补全表、健康度发现。
 *
 * 覆盖 `lesson-capture` 的 CLI / 健康度 / 边界 Scenario。
 */

import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { runDoctor } from '../src/core/doctor.js';
import { generateBashCompletion } from '../src/commands/completion.js';
import { buildProgram } from '../src/cli/index.js';
import {
    appendLesson,
    collectLessonFindings,
    lessonFilePath,
    verifyLessons,
} from '../src/core/lessons.js';
import { buildLessonsCommand } from '../src/commands/lessons.js';

function makeTempProject(): string {
    return fs.mkdtempSync(path.join(os.tmpdir(), 'iagent-lessons-cli-'));
}

describe('CLI 命令组与 JSON 契约', () => {
    it('Scenario: 命令出现在补全表中', () => {
        const script = generateBashCompletion();
        expect(script).toContain('lessons)');
        expect(script).toContain('add list verify');
        expect(script).toContain('--json');
    });

    it('Scenario: 命令面计数同步（新增 codegraph 后顶层命令 16 → 17）', () => {
        const names = buildProgram().commands.map((item) => item.name()).filter((name) => name !== 'help');
        expect(names).toContain('lessons');
        expect(names).toContain('codegraph');
        expect(names).toHaveLength(17);
    });

    it('Scenario: bash 补全脚本含 lessons 分支与子命令', () => {
        const script = generateBashCompletion();
        expect(script).toContain('lessons)');
        expect(script).toContain('add list verify');
        expect(script).toContain('--include-inactive');
    });

    it('Scenario: add 成功输出结构化结果', async () => {
        const projectRoot = makeTempProject();
        const cwd = process.cwd();
        const chunks: string[] = [];
        const originalLog = console.log;
        try {
            process.chdir(projectRoot);
            console.log = (message?: unknown) => { chunks.push(String(message)); };
            const command = buildLessonsCommand();
            await command.parseAsync([
                'node', 'lessons', 'add',
                '--topic', 't', '--title', '标题', '--root-cause', '根因',
                '--fix', '做法', '--evidence', 'a.ts:1', '--applies', 'spec', '--json',
            ]);
        } finally {
            console.log = originalLog;
            process.chdir(cwd);
        }
        const output = JSON.parse(chunks.join('\n'));
        expect(output.lessonId).toBe('L-1');
        expect(output.topic).toBe('t');
        expect(output.path).toBe('docs/lessons/t.md');
        expect(output.fingerprint).toHaveLength(12);
        expect(output.outcome).toBe('added');
        fs.rmSync(projectRoot, { recursive: true, force: true });
    });

    it('Scenario: verify 输出诊断列表', async () => {
        const projectRoot = makeTempProject();
        appendLesson(projectRoot, { topic: 't', title: '无证据', rootCause: 'R1' });
        appendLesson(projectRoot, { topic: 't', title: 'T2', rootCause: 'R2', fix: 'A', evidence: 'x:1' });
        appendLesson(projectRoot, { topic: 't', title: 'T2', rootCause: 'R2', fix: 'B', evidence: 'x:1' });
        // 直接写入一条悬空取代，覆盖 dangling-supersession
        fs.appendFileSync(
            lessonFilePath(projectRoot, 't'),
            [
                '## L-9 悬空取代',
                '- **症状**：s',
                '- **根因**：r',
                '- **正确做法**：f',
                '- **证据**：x:9',
                '- **适用范围**：*',
                '- **发现于**：x',
                '- **状态**：superseded（由 L-99 取代）',
                '',
            ].join(String.fromCharCode(10)),
            'utf8'
        );

        const cwd = process.cwd();
        const chunks: string[] = [];
        const originalLog = console.log;
        try {
            process.chdir(projectRoot);
            console.log = (message?: unknown) => { chunks.push(String(message)); };
            await buildLessonsCommand().parseAsync(['node', 'lessons', 'verify', '--json']);
        } finally {
            console.log = originalLog;
            process.chdir(cwd);
        }
        const output = JSON.parse(chunks.join('\n'));
        const codes = output.diagnostics.map((item: { code: string }) => item.code);
        expect(codes).toContain('lesson-without-evidence');
        expect(codes).toContain('pending-merge');
        expect(codes).toContain('dangling-supersession');
        expect(output.summary).toMatchObject({ active: 2, pendingMerge: 1, withoutEvidence: 1, superseded: 1 });
        fs.rmSync(projectRoot, { recursive: true, force: true });
    });

    it('Scenario: 非法 topic 返回错误信封（exit 1）', async () => {
        const projectRoot = makeTempProject();
        const cwd = process.cwd();
        const chunks: string[] = [];
        const originalLog = console.log;
        const originalExit = process.exitCode;
        try {
            process.chdir(projectRoot);
            process.exitCode = undefined;
            console.log = (message?: unknown) => { chunks.push(String(message)); };
            await buildLessonsCommand().parseAsync([
                'node', 'lessons', 'add', '--topic', 'Bad Name!', '--title', 'x', '--json',
            ]);
            expect(process.exitCode).toBe(1);
        } finally {
            console.log = originalLog;
            process.chdir(cwd);
            process.exitCode = originalExit;
        }
        const envelope = JSON.parse(chunks.join('\n'));
        expect(envelope.status[0].code).toBe('invalid-lesson-topic');
        expect(fs.existsSync(lessonFilePath(projectRoot, 'Bad Name!'))).toBe(false);
        fs.rmSync(projectRoot, { recursive: true, force: true });
    });

    it('Scenario: 非法状态返回错误信封且不落盘（invalid-lesson-status）', async () => {
        const projectRoot = makeTempProject();
        const cwd = process.cwd();
        const chunks: string[] = [];
        const originalLog = console.log;
        const originalExit = process.exitCode;
        try {
            process.chdir(projectRoot);
            process.exitCode = undefined;
            console.log = (message?: unknown) => { chunks.push(String(message)); };
            await buildLessonsCommand().parseAsync([
                'node', 'lessons', 'add', '--topic', 't', '--title', '标题', '--status', 'bogus', '--json',
            ]);
            expect(process.exitCode).toBe(1);
        } finally {
            console.log = originalLog;
            process.chdir(cwd);
            process.exitCode = originalExit;
        }
        const envelope = JSON.parse(chunks.join('\n'));
        expect(envelope.status[0].code).toBe('invalid-lesson-status');
        expect(fs.existsSync(lessonFilePath(projectRoot, 't'))).toBe(false);
        fs.rmSync(projectRoot, { recursive: true, force: true });
    });

    it('--change 与 --found-in 等价（发现于字段）', async () => {
        const projectRoot = makeTempProject();
        const cwd = process.cwd();
        const chunks: string[] = [];
        const originalLog = console.log;
        try {
            process.chdir(projectRoot);
            console.log = (message?: unknown) => { chunks.push(String(message)); };
            await buildLessonsCommand().parseAsync([
                'node', 'lessons', 'add', '--topic', 't', '--title', '标题',
                '--change', 'add-lesson-capture', '--json',
            ]);
        } finally {
            console.log = originalLog;
            process.chdir(cwd);
        }
        const output = JSON.parse(chunks.join('\n'));
        expect(output.outcome).toBe('added');
        expect(fs.readFileSync(lessonFilePath(projectRoot, 't'), 'utf8')).toContain('发现于**：add-lesson-capture');
        fs.rmSync(projectRoot, { recursive: true, force: true });
    });
});

describe('教训健康度校验（doctor 集成）', () => {
    let projectRoot: string;

    beforeEach(() => {
        projectRoot = makeTempProject();
    });

    afterEach(() => {
        fs.rmSync(projectRoot, { recursive: true, force: true });
    });

    it('Scenario: 无证据条目只告警不阻断', () => {
        appendLesson(projectRoot, { topic: 't', title: 'T', rootCause: 'R' });
        const report = runDoctor(projectRoot, { detectGit: () => ({ installed: true }) });
        expect(report.ok).toBe(true);
        expect(report.findings.some((item) => item.code === 'lesson-without-evidence')).toBe(true);
    });

    it('Scenario: doctor 既有发现不受影响', () => {
        const report = runDoctor(projectRoot, { detectGit: () => ({ installed: true }) });
        const areas = new Set(report.findings.map((item) => item.area));
        // 既有检查面仍在
        expect(areas.has('config')).toBe(true);
        expect(areas.has('changes')).toBe(true);
        expect(report.ok).toBe(true);
    });

    it('doctor 汇总行只在库非空时出现', () => {
        const empty = runDoctor(projectRoot, { detectGit: () => ({ installed: true }) });
        expect(empty.findings.some((item) => item.code === 'lessons-summary')).toBe(false);

        appendLesson(projectRoot, { topic: 't', title: 'T', rootCause: 'R', evidence: 'x:1' });
        const filled = runDoctor(projectRoot, { detectGit: () => ({ installed: true }) });
        expect(filled.findings.some((item) => item.code === 'lessons-summary')).toBe(true);
    });

    it('collectLessonFindings 与 verifyLessons 同源', () => {
        appendLesson(projectRoot, { topic: 't', title: 'T', rootCause: 'R' });
        const viaDoctor = collectLessonFindings(projectRoot);
        const viaVerify = verifyLessons(projectRoot);
        expect(viaDoctor.findings.map((item) => item.code)).toEqual(
            viaVerify.diagnostics.map((item) => item.code)
        );
    });
});

describe('教训库与既有载体的边界', () => {
    let projectRoot: string;

    beforeEach(() => {
        projectRoot = makeTempProject();
        fs.mkdirSync(path.join(projectRoot, '.iagent', 'rules'), { recursive: true });
        fs.writeFileSync(path.join(projectRoot, '.iagent', 'rules', 'coding-rules.md'), '- 零猜测\n', 'utf8');
    });

    afterEach(() => {
        fs.rmSync(projectRoot, { recursive: true, force: true });
    });

    it('Scenario: 规则目录不被写入', () => {
        const before = fs.readFileSync(path.join(projectRoot, '.iagent', 'rules', 'coding-rules.md'), 'utf8');
        appendLesson(projectRoot, { topic: 't', title: 'T', rootCause: 'R' });
        const after = fs.readFileSync(path.join(projectRoot, '.iagent', 'rules', 'coding-rules.md'), 'utf8');
        expect(after).toBe(before);
    });

    it('Scenario: 技能枚举不含教训', async () => {
        appendLesson(projectRoot, { topic: 't', title: 'T', rootCause: 'R' });
        const { collectProjectSkills } = await import('../src/core/project-skills.js');
        const output = collectProjectSkills(projectRoot);
        const serialized = JSON.stringify(output);
        expect(serialized).not.toContain('docs/lessons');
        expect(serialized).not.toContain('.iagent/lessons');
    });
});
