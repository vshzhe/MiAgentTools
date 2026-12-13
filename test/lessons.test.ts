/**
 * lessons：教训库内核（条目模型 / 指纹去重 / 状态机 / 筛选 / 边界）。
 *
 * 覆盖能力 `lesson-capture` 的全部 Scenario。
 */

import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import {
    appendLesson,
    buildLessonEntry,
    computeLessonFingerprint,
    isValidLessonTopic,
    lessonFilePath,
    normalizeForFingerprint,
    nextLessonId,
    parseLessonFile,
    readLessonStore,
    renderApplies,
    renderLessonEntry,
    selectLessons,
    verifyLessons,
    MAX_LIST_ITEMS,
    OVERSIZED_TOPIC_THRESHOLD,
    type LessonEntry,
} from '../src/core/lessons.js';

function makeTempProject(): string {
    return fs.mkdtempSync(path.join(os.tmpdir(), 'iagent-lessons-'));
}

function readTopic(projectRoot: string, topic: string): string {
    return fs.readFileSync(lessonFilePath(projectRoot, topic), 'utf8');
}

describe('教训条目模型与写回', () => {
    let projectRoot: string;

    beforeEach(() => {
        projectRoot = makeTempProject();
    });

    afterEach(() => {
        fs.rmSync(projectRoot, { recursive: true, force: true });
    });

    it('Scenario: 写入单条教训到新 topic 文件', () => {
        const result = appendLesson(projectRoot, {
            topic: 'template-generation',
            title: '改模板后必须重生成快照',
            symptom: 'skills-parity 失败',
            rootCause: '快照未重生成',
            fix: 'pnpm build && pnpm generate:skills',
            evidence: 'src/core/templates/workflows/debug.ts:1',
            appliesTypes: ['spec'],
            appliesScope: 'src/core/templates/**',
            foundIn: 'add-lesson-capture / apply / 2026-12-10',
        });
        expect(result.outcome).toBe('added');
        expect(result.lessonId).toBe('L-1');
        expect(result.path).toBe('docs/lessons/template-generation.md');

        const text = readTopic(projectRoot, 'template-generation');
        expect(text).toContain('## L-1 改模板后必须重生成快照');
        expect(text).toContain('- **症状**：skills-parity 失败');
        expect(text).toContain('- **根因**：快照未重生成');
        expect(text).toContain('- **状态**：active');
    });

    it('Scenario: 同 topic 追加第二条教训', () => {
        for (let index = 1; index <= 3; index++) {
            appendLesson(projectRoot, {
                topic: 't',
                title: `教训 ${index}`,
                rootCause: `根因 ${index}`,
            });
        }
        const before = readTopic(projectRoot, 't');
        appendLesson(projectRoot, { topic: 't', title: '教训 4', rootCause: '根因 4' });
        const after = readTopic(projectRoot, 't');

        expect(after).toContain('## L-4 教训 4');
        // 既有三条逐字保留
        for (const index of [1, 2, 3]) {
            expect(after).toContain(`## L-${index} 教训 ${index}`);
        }
        expect(after.length).toBeGreaterThan(before.length);
    });

    it('Scenario: 非法 topic 名被拒绝', () => {
        expect(isValidLessonTopic('Bad Name!')).toBe(false);
        expect(isValidLessonTopic('template-generation')).toBe(true);
        expect(isValidLessonTopic('Bad_Name')).toBe(false);
        expect(isValidLessonTopic('-lead')).toBe(false);
    });

    it('读侧宽容：非法状态回落 active 并告警（不中断整文件读取）', () => {
        const content = [
            '## L-1 标题',
            '- **症状**：症状',
            '- **根因**：根因',
            '- **正确做法**：做法',
            '- **证据**：a.ts:1',
            '- **适用范围**：spec',
            '- **发现于**：x',
            '- **状态**：bogus',
        ].join('\n');
        const parsed = parseLessonFile(content, 't');
        // 非法状态回落 active 并告警（宽容解析，MUST NOT 中断读取）
        expect(parsed.entries[0]?.status).toBe('active');
        expect(parsed.warnings.join(' ')).toContain('未知的教训状态');
    });

    it('往返一致：渲染 → 解析得到等价条目', () => {
        const entry = buildLessonEntry(
            {
                topic: 't',
                title: '往返',
                symptom: 's',
                rootCause: 'r',
                fix: 'f',
                evidence: 'e:1',
                appliesTypes: ['impl', 'test'],
                appliesScope: 'src/**',
                foundIn: 'change / phase / date',
            },
            'L-7'
        );
        const parsed = parseLessonFile(renderLessonEntry(entry), 't');
        expect(parsed.entries).toHaveLength(1);
        expect(parsed.entries[0]).toMatchObject({
            id: 'L-7',
            title: '往返',
            symptom: 's',
            rootCause: 'r',
            fix: 'f',
            evidence: 'e:1',
            foundIn: 'change / phase / date',
            status: 'active',
        });
        expect(parsed.entries[0]?.appliesTypes).toEqual(['impl', 'test']);
        expect(parsed.entries[0]?.appliesScope).toBe('src/**');
    });

    it('nextLessonId 单调递增且不复用已删除序号', () => {
        const entries: LessonEntry[] = [
            buildLessonEntry({ topic: 't', title: 'a' }, 'L-1'),
            buildLessonEntry({ topic: 't', title: 'b' }, 'L-5'),
        ];
        expect(nextLessonId(entries)).toBe('L-6');
        expect(nextLessonId([])).toBe('L-1');
    });

    it('renderApplies 组装类型与 glob', () => {
        expect(renderApplies(['spec', 'impl'], 'src/**')).toBe('spec, impl | src/**');
        expect(renderApplies([], '')).toBe('*');
        expect(renderApplies(['*'], 'src/**')).toBe('* | src/**');
    });
});

describe('教训指纹去重与冲突处置', () => {
    let projectRoot: string;

    beforeEach(() => {
        projectRoot = makeTempProject();
    });

    afterEach(() => {
        fs.rmSync(projectRoot, { recursive: true, force: true });
    });

    it('Scenario: 完全一致的重复写入被识别', () => {
        const input = {
            topic: 't',
            title: '同一标题',
            rootCause: '同一根因',
            fix: '同一做法',
            evidence: 'a.ts:1',
        };
        const first = appendLesson(projectRoot, input);
        expect(first.outcome).toBe('added');

        const before = readTopic(projectRoot, 't');
        const second = appendLesson(projectRoot, input);
        const after = readTopic(projectRoot, 't');

        expect(second.outcome).toBe('duplicate');
        expect(second.lessonId).toBe(first.lessonId);
        expect(after).toBe(before);
    });

    it('Scenario: 同指纹不同内容进入待合并', () => {
        appendLesson(projectRoot, {
            topic: 't',
            title: 'T',
            rootCause: 'R',
            fix: '做法 A',
            evidence: 'a.ts:1',
        });
        const second = appendLesson(projectRoot, {
            topic: 't',
            title: 'T',
            rootCause: 'R',
            fix: '做法 B',
            evidence: 'a.ts:1',
        });

        expect(second.outcome).toBe('added');
        expect(second.pendingMerge).toEqual(['L-1']);

        const store = readLessonStore(projectRoot, 't');
        expect(store.entries).toHaveLength(2);
        expect(store.entries[0]?.status).toBe('pending-merge');
        expect(store.entries[1]?.status).toBe('active');
        expect(store.entries[1]?.fix).toBe('做法 B');
    });

    it('Scenario: 指纹算法对空白差异不敏感', () => {
        const a = computeLessonFingerprint('  同一 标题 ', ' 同一  根因');
        const b = computeLessonFingerprint('同一 标题', '同一 根因');
        expect(a).toBe(b);
        expect(a).toHaveLength(12);
        expect(normalizeForFingerprint('  a   b  ')).toBe('a b');
    });

    it('Scenario: 不删除历史条目', () => {
        for (let index = 1; index <= 3; index++) {
            appendLesson(projectRoot, { topic: 't', title: 'T', rootCause: 'R', fix: `做法 ${index}` });
        }
        const store = readLessonStore(projectRoot, 't');
        expect(store.entries).toHaveLength(3);
        // 三次同指纹异内容：前两条被标待合并，最后一条 active
        expect(store.entries.map((entry) => entry.status)).toEqual([
            'pending-merge',
            'pending-merge',
            'active',
        ]);
    });

    it('发现于不同不构成内容差异（不应误判待合并）', () => {
        appendLesson(projectRoot, {
            topic: 't',
            title: 'T',
            rootCause: 'R',
            fix: 'F',
            foundIn: 'change-a / apply / 2026-12-01',
        });
        const second = appendLesson(projectRoot, {
            topic: 't',
            title: 'T',
            rootCause: 'R',
            fix: 'F',
            foundIn: 'change-b / review / 2026-12-02',
        });
        expect(second.outcome).toBe('duplicate');
        expect(second.pendingMerge).toEqual([]);
    });
});

describe('教训状态机与取代关系', () => {
    let projectRoot: string;

    beforeEach(() => {
        projectRoot = makeTempProject();
        fs.mkdirSync(path.join(projectRoot, '.iagent', 'lessons'), { recursive: true });
    });

    afterEach(() => {
        fs.rmSync(projectRoot, { recursive: true, force: true });
    });

    function writeTopic(topic: string, entries: string[]): void {
        const target = lessonFilePath(projectRoot, topic);
        fs.mkdirSync(path.dirname(target), { recursive: true });
        fs.writeFileSync(target, `${entries.join('\n\n')}\n`, 'utf8');
    }

    function lessonBody(id: string, status: string): string {
        return [
            `## ${id} 标题 ${id}`,
            '- **症状**：s',
            '- **根因**：r',
            '- **正确做法**：f',
            '- **证据**：a.ts:1',
            '- **适用范围**：spec',
            '- **发现于**：x',
            `- **状态**：${status}`,
        ].join('\n');
    }

    it('Scenario: 合法取代关系', () => {
        writeTopic('t', [lessonBody('L-2', 'superseded（由 L-5 取代）'), lessonBody('L-5', 'active')]);
        const store = readLessonStore(projectRoot, 't');
        expect(store.entries[0]?.status).toBe('superseded');
        expect(store.entries[0]?.supersessionOf).toBe('L-5');

        const result = verifyLessons(projectRoot, 't');
        expect(result.diagnostics.some((item) => item.code === 'dangling-supersession')).toBe(false);
    });

    it('Scenario: 悬空取代被报出', () => {
        writeTopic('t', [lessonBody('L-2', 'superseded（由 L-9 取代）')]);
        const result = verifyLessons(projectRoot, 't');
        const codes = result.diagnostics.map((item) => item.code);
        expect(codes).toContain('dangling-supersession');
    });

    it('Scenario: 取代链成环被报出', () => {
        writeTopic('t', [lessonBody('L-2', 'superseded（由 L-3 取代）'), lessonBody('L-3', 'superseded（由 L-2 取代）')]);
        const result = verifyLessons(projectRoot, 't');
        expect(result.diagnostics.some((item) => item.code === 'supersession-cycle')).toBe(true);
    });
});

describe('教训自动加载筛选', () => {
    let projectRoot: string;

    beforeEach(() => {
        projectRoot = makeTempProject();
    });

    afterEach(() => {
        fs.rmSync(projectRoot, { recursive: true, force: true });
    });

    it('Scenario: 按技能类型拉取相关教训', () => {
        appendLesson(projectRoot, { topic: 'a', title: 'Spec 教训', rootCause: 'r1', appliesTypes: ['spec'], evidence: 'x:1' });
        appendLesson(projectRoot, { topic: 'b', title: 'Impl 教训', rootCause: 'r2', appliesTypes: ['impl'], evidence: 'x:2' });
        appendLesson(projectRoot, { topic: 'c', title: '全局教训', rootCause: 'r3', appliesTypes: ['*'], evidence: 'x:3' });

        const store = readLessonStore(projectRoot);
        const result = selectLessons(store, { type: 'spec' });
        const titles = result.lessons.map((item) => item.title);
        expect(titles).toContain('Spec 教训');
        expect(titles).toContain('全局教训');
        expect(titles).not.toContain('Impl 教训');
    });

    it('Scenario: list 按路径 glob 筛选（含 Windows 反斜杠归一化）', () => {
        appendLesson(projectRoot, {
            topic: 'a', title: 'A', rootCause: 'r1',
            appliesTypes: ['spec'], appliesScope: 'src/core/templates/**', evidence: 'x:1',
        });
        appendLesson(projectRoot, {
            topic: 'b', title: 'B', rootCause: 'r2',
            appliesTypes: ['spec'], appliesScope: 'src/commands/**', evidence: 'x:2',
        });
        const store = readLessonStore(projectRoot);

        const hit = selectLessons(store, { scope: 'src/core/templates/workflows/x.ts' });
        expect(hit.lessons.map((item) => item.title)).toEqual(['A']);

        const win = selectLessons(store, { scope: 'src\\core\\templates\\workflows\\x.ts' });
        expect(win.lessons.map((item) => item.title)).toEqual(['A']);
    });

    it('Scenario: 无证据条目不进必读集合（筛选仍返回，由协议侧分级）', () => {
        appendLesson(projectRoot, { topic: 'a', title: '有证据', rootCause: 'r1', evidence: 'x.ts:1' });
        appendLesson(projectRoot, { topic: 'a', title: '无证据', rootCause: 'r2' });
        const result = verifyLessons(projectRoot);
        expect(result.summary.withoutEvidence).toBe(1);
        expect(result.diagnostics.some((item) => item.code === 'lesson-without-evidence')).toBe(true);
    });

    it('Scenario: 非活跃条目默认排除', () => {
        appendLesson(projectRoot, { topic: 't', title: 'T', rootCause: 'R', fix: 'A', evidence: 'x:1' });
        appendLesson(projectRoot, { topic: 't', title: 'T', rootCause: 'R', fix: 'B', evidence: 'x:1' });

        const store = readLessonStore(projectRoot);
        const defaults = selectLessons(store, {});
        expect(defaults.lessons).toHaveLength(1);
        expect(defaults.lessons[0]?.status).toBe('active');

        const withInactive = selectLessons(store, { includeInactive: true });
        expect(withInactive.lessons).toHaveLength(2);
    });

    it('Scenario: 结果截断', () => {
        const dir = path.join(projectRoot, '.iagent', 'lessons');
        fs.mkdirSync(dir, { recursive: true });
        const blocks: string[] = [];
        for (let index = 1; index <= MAX_LIST_ITEMS + 5; index++) {
            blocks.push([
                `## L-${index} 标题 ${index}`,
                '- **症状**：s',
                '- **根因**：r',
                `- **正确做法**：f${index}`,
                '- **证据**：a.ts:1',
                '- **适用范围**：*',
                '- **发现于**：x',
                '- **状态**：active',
            ].join('\n'));
        }
        fs.writeFileSync(path.join(dir, 'big.md'), `${blocks.join('\n\n')}\n`, 'utf8');

        const store = readLessonStore(projectRoot);
        const result = selectLessons(store, {});
        expect(result.lessons).toHaveLength(MAX_LIST_ITEMS);
        expect(result.truncated).toBe(true);
    });
});

describe('教训写入的失败处置与目录边界', () => {
    let projectRoot: string;

    beforeEach(() => {
        projectRoot = makeTempProject();
    });

    afterEach(() => {
        fs.rmSync(projectRoot, { recursive: true, force: true });
    });

    it('Scenario: 无 .iagent 目录时惰性创建（且不建 config.yaml / rules/）', () => {
        expect(fs.existsSync(path.join(projectRoot, '.iagent'))).toBe(false);
        appendLesson(projectRoot, { topic: 't', title: 'T', rootCause: 'R' });

        expect(fs.existsSync(lessonFilePath(projectRoot, 't'))).toBe(true);
        expect(fs.existsSync(path.join(projectRoot, '.iagent', 'config.yaml'))).toBe(false);
        expect(fs.existsSync(path.join(projectRoot, '.iagent', 'rules'))).toBe(false);
    });

    it('Scenario: 写入失败不阻断调用方（返回 warning 而非抛错）', () => {
        // 用「同名文件占住 docs/lessons 目录路径」制造 mkdir 失败
        fs.mkdirSync(path.join(projectRoot, 'docs'), { recursive: true });
        fs.writeFileSync(path.join(projectRoot, 'docs', 'lessons'), 'blocker', 'utf8');

        const result = appendLesson(projectRoot, { topic: 't', title: 'T', rootCause: 'R' });
        expect(result.warnings.join(' ')).toMatch(/创建失败|写入失败/);
        // 不抛错即达标（调用方流程不受影响）
        expect(result.outcome).toBe('added');
    });

    it('Scenario: 不改写 .gitignore', () => {
        const gitignore = path.join(projectRoot, '.gitignore');
        fs.writeFileSync(gitignore, 'node_modules/\n', 'utf8');
        appendLesson(projectRoot, { topic: 't', title: 'T', rootCause: 'R' });
        expect(fs.readFileSync(gitignore, 'utf8')).toBe('node_modules/\n');
    });

    it('Scenario: 教训库不存在时 list 返回空集合', () => {
        const store = readLessonStore(projectRoot);
        expect(store.entries).toEqual([]);
        expect(store.topics).toEqual([]);
        expect(store.warnings).toEqual([]);
    });

    it('Scenario: 不创建锁文件', () => {
        appendLesson(projectRoot, { topic: 't', title: 'T', rootCause: 'R' });
        const files = fs.readdirSync(path.join(projectRoot, 'docs', 'lessons'));
        expect(files).toEqual(['t.md']);
    });

    it('Scenario: Windows 反斜杠证据被原样保留', () => {
        appendLesson(projectRoot, {
            topic: 't', title: 'T', rootCause: 'R', evidence: 'src\\core\\lessons.ts:12',
        });
        expect(readTopic(projectRoot, 't')).toContain('src\\core\\lessons.ts:12');
        const store = readLessonStore(projectRoot, 't');
        expect(store.entries[0]?.evidence).toBe('src\\core\\lessons.ts:12');
    });
});

describe('教训健康度校验', () => {
    let projectRoot: string;

    beforeEach(() => {
        projectRoot = makeTempProject();
    });

    afterEach(() => {
        fs.rmSync(projectRoot, { recursive: true, force: true });
    });

    it('Scenario: 超大 topic 触发告警', () => {
        const dir = path.join(projectRoot, '.iagent', 'lessons');
        fs.mkdirSync(dir, { recursive: true });
        const blocks: string[] = [];
        for (let index = 1; index <= OVERSIZED_TOPIC_THRESHOLD + 1; index++) {
            blocks.push([
                `## L-${index} 标题 ${index}`,
                '- **症状**：s',
                '- **根因**：r',
                '- **正确做法**：f',
                '- **证据**：a.ts:1',
                '- **适用范围**：*',
                '- **发现于**：x',
                '- **状态**：active',
            ].join('\n'));
        }
        fs.writeFileSync(path.join(dir, 'huge.md'), `${blocks.join('\n\n')}\n`, 'utf8');

        const result = verifyLessons(projectRoot);
        expect(result.diagnostics.some((item) => item.code === 'oversized-topic')).toBe(true);
        // 不自动拆分
        expect(result.total).toBe(OVERSIZED_TOPIC_THRESHOLD + 1);
    });

    it('Scenario: 规则重复只提示（不修改任一侧）', () => {
        fs.mkdirSync(path.join(projectRoot, '.iagent', 'rules'), { recursive: true });
        const ruleLine = '改技能模板后必须依次执行 pnpm build 与 pnpm generate:skills';
        const ruleFile = path.join(projectRoot, '.iagent', 'rules', 'coding-rules.md');
        fs.writeFileSync(ruleFile, `- ${ruleLine}\n`, 'utf8');

        appendLesson(projectRoot, {
            topic: 't', title: '模板快照', rootCause: '忘记重生成', fix: ruleLine, evidence: 'x:1',
        });

        const result = verifyLessons(projectRoot);
        const duplicate = result.diagnostics.find((item) => item.code === 'possible-rule-duplicate');
        expect(duplicate).toBeDefined();
        expect(duplicate?.severity).toBe('warning');
        // 两侧均未被修改
        expect(fs.readFileSync(ruleFile, 'utf8')).toBe(`- ${ruleLine}\n`);
        expect(readTopic(projectRoot, 't')).toContain(ruleLine);
    });
});

describe('写侧状态约束与并发追加', () => {
    let projectRoot: string;

    beforeEach(() => {
        projectRoot = makeTempProject();
    });

    afterEach(() => {
        fs.rmSync(projectRoot, { recursive: true, force: true });
    });

    it('Scenario: 状态取值受限（写入被拒绝且不落盘）', () => {
        const result = appendLesson(projectRoot, {
            topic: 't', title: '标题', rootCause: '根因',
            // 刻意越界：三态之外（类型断言模拟外部调用方 / 手改数据的场景）
            status: 'bogus' as never,
        });
        expect(result.outcome).toBe('invalid-status');
        expect(result.warnings.join(' ')).toContain('非法的教训状态');
        // MUST NOT 落盘（连目录都不建）
        expect(fs.existsSync(lessonFilePath(projectRoot, 't'))).toBe(false);
    });

    it('整行状态「待合并」经确认后写入的成功路径', () => {
        const result = appendLesson(projectRoot, {
            topic: 't', title: '标题', rootCause: '根因', status: 'pending-merge',
        });
        expect(result.outcome).toBe('added');
        expect(readTopic(projectRoot, 't')).toContain('- **状态**：待合并');
    });

    it('Scenario: 并发追加不丢条目（同快照后写者的条目仍落盘且文件合法）', () => {
        appendLesson(projectRoot, { topic: 't', title: 'A', rootCause: 'r1', evidence: 'x:1' });
        // 模拟竞争窗口：两个写者读到同一快照后先后写回；后者覆盖前者是已知代价（无锁，D13），
        // 但文件 MUST 仍为合法 Markdown，且后写条目 MUST 可见（不得静默丢失全部条目）
        const snapshot = readTopic(projectRoot, 't');
        fs.writeFileSync(lessonFilePath(projectRoot, 't'), snapshot, 'utf8');
        appendLesson(projectRoot, { topic: 't', title: 'B', rootCause: 'r2', evidence: 'x:2' });

        const store = readLessonStore(projectRoot, 't');
        expect(store.entries.length).toBeGreaterThanOrEqual(1);
        expect(store.entries.some((entry) => entry.title === 'B')).toBe(true);
        // 解析无告警 = 未被写坏
        expect(store.warnings).toEqual([]);
        for (const entry of store.entries) {
            expect(entry.id).toMatch(/^L-\d+$/);
        }
    });

    it('Scenario: 与探索记忆互不写入（归档不把教训复制到 explorations.md）', () => {
        fs.mkdirSync(path.join(projectRoot, 'openspec', 'changes'), { recursive: true });
        const explorations = path.join(projectRoot, 'openspec', 'specs', 'demo', 'explorations.md');
        fs.mkdirSync(path.dirname(explorations), { recursive: true });
        fs.writeFileSync(explorations, '# 探索记忆\n\n- 既有内容\n', 'utf8');

        appendLesson(projectRoot, {
            topic: 't', title: '只有教训库能看到的条目', rootCause: 'r', fix: 'f', evidence: 'x:1',
        });

        // 教训写入不触碰任何 openspec 制品 / 探索记忆
        const after = fs.readFileSync(explorations, 'utf8');
        expect(after).toBe('# 探索记忆\n\n- 既有内容\n');
        expect(after).not.toContain('只有教训库能看到的条目');
    });
});
