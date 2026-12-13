/**
 * 教训库落点迁移与过渡期读取回退（lessons-out-of-iagent）。
 *
 * 覆盖：新落点写入、逐 topic 迁移、冲突不覆盖、幂等、失败保留源、读取回退、新位置优先。
 */

import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import {
    LEGACY_LESSONS_DIR_NAME,
    LESSONS_DIR_NAME,
    appendLesson,
    lessonFilePath,
    migrateLessonsToDocs,
    readLessonStore,
} from '../src/core/lessons.js';

let root: string;

beforeEach(() => {
    root = fs.mkdtempSync(path.join(os.tmpdir(), 'iagent-lessons-migrate-'));
});

afterEach(() => {
    fs.rmSync(root, { recursive: true, force: true });
});

function writeLegacy(topic: string, content: string): void {
    const dir = path.join(root, '.iagent', 'lessons');
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(path.join(dir, `${topic}.md`), content, 'utf8');
}

function writeNew(topic: string, content: string): void {
    const dir = path.join(root, 'docs', 'lessons');
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(path.join(dir, `${topic}.md`), content, 'utf8');
}

const SAMPLE = `## L-1 示例教训
- **症状**：现象
- **根因**：原因
- **正确做法**：做法
- **证据**：src/a.ts:1
- **适用范围**：spec | src/**
- **发现于**：change / phase
- **状态**：active
`;

describe('落点', () => {
    it('LESSONS_DIR_NAME 为 docs/lessons', () => {
        expect(LESSONS_DIR_NAME).toBe('docs/lessons');
        expect(LEGACY_LESSONS_DIR_NAME).toBe('.iagent/lessons');
    });

    it('lessonFilePath 指向 docs/lessons', () => {
        const p = lessonFilePath(root, 'demo').replaceAll('\\', '/');
        expect(p.endsWith('/docs/lessons/demo.md')).toBe(true);
    });

    it('appendLesson 写入 docs/lessons 且 path 字段正确', () => {
        const result = appendLesson(root, { topic: 'demo', title: 'T', rootCause: 'R' });
        expect(result.path).toBe('docs/lessons/demo.md');
        expect(fs.existsSync(path.join(root, 'docs', 'lessons', 'demo.md'))).toBe(true);
        expect(fs.existsSync(path.join(root, '.iagent', 'lessons'))).toBe(false);
    });
});

describe('migrateLessonsToDocs', () => {
    it('逐 topic 迁移且内容逐字不变', () => {
        writeLegacy('alpha', SAMPLE);
        writeLegacy('beta', SAMPLE.replace('L-1', 'L-1'));
        const result = migrateLessonsToDocs(root);
        expect(result.migrated.sort()).toEqual(['alpha', 'beta']);
        expect(fs.readFileSync(path.join(root, 'docs', 'lessons', 'alpha.md'), 'utf8')).toBe(SAMPLE);
        expect(fs.existsSync(path.join(root, '.iagent', 'lessons', 'alpha.md'))).toBe(false);
    });

    it('目标已存在时不覆盖并记 WARN', () => {
        writeLegacy('dup', SAMPLE);
        writeNew('dup', 'NEW CONTENT\n');
        const result = migrateLessonsToDocs(root);
        expect(result.conflicts).toEqual(['dup']);
        expect(result.warnings.some((w) => w.includes('保留两侧'))).toBe(true);
        expect(fs.readFileSync(path.join(root, 'docs', 'lessons', 'dup.md'), 'utf8')).toBe('NEW CONTENT\n');
        expect(fs.existsSync(path.join(root, '.iagent', 'lessons', 'dup.md'))).toBe(true);
    });

    it('幂等：旧落点不存在时零写入', () => {
        const result = migrateLessonsToDocs(root);
        expect(result).toEqual({ migrated: [], conflicts: [], warnings: [] });
        expect(fs.existsSync(path.join(root, 'docs'))).toBe(false);
    });

    it('旧落点为空目录时不建目标目录', () => {
        fs.mkdirSync(path.join(root, '.iagent', 'lessons'), { recursive: true });
        const result = migrateLessonsToDocs(root);
        expect(result.migrated).toEqual([]);
        expect(fs.existsSync(path.join(root, 'docs'))).toBe(false);
    });

    it('不迁移非 md 文件', () => {
        fs.mkdirSync(path.join(root, '.iagent', 'lessons'), { recursive: true });
        fs.writeFileSync(path.join(root, '.iagent', 'lessons', 'note.txt'), 'x', 'utf8');
        const result = migrateLessonsToDocs(root);
        expect(result.migrated).toEqual([]);
    });
});

describe('过渡期读取回退', () => {
    it('旧位置独有 topic 可读且记 WARN', () => {
        writeLegacy('legacy-topic', SAMPLE);
        const store = readLessonStore(root);
        expect(store.topics).toContain('legacy-topic');
        expect(store.entries.length).toBeGreaterThan(0);
        expect(store.warnings.some((w) => w.includes('尚未迁移'))).toBe(true);
    });

    it('新位置优先且不合并两侧', () => {
        writeLegacy('both', SAMPLE.replace('L-1 示例教训', 'L-1 旧版本'));
        writeNew('both', SAMPLE.replace('L-1 示例教训', 'L-1 新版本'));
        const store = readLessonStore(root);
        const titles = store.entries.map((entry) => entry.title);
        expect(titles).toContain('新版本');
        expect(titles).not.toContain('旧版本');
        expect(store.warnings.some((w) => w.includes('尚未迁移'))).toBe(false);
    });

    it('迁移后旧位置条目不再触发回退警告', () => {
        writeLegacy('moved', SAMPLE);
        migrateLessonsToDocs(root);
        const store = readLessonStore(root);
        expect(store.topics).toContain('moved');
        expect(store.warnings.some((w) => w.includes('尚未迁移'))).toBe(false);
    });

    it('topic 精确筛选在两侧都生效', () => {
        writeLegacy('a', SAMPLE);
        writeNew('b', SAMPLE);
        const store = readLessonStore(root, 'b');
        expect(store.topics).toEqual(['b']);
    });
});
