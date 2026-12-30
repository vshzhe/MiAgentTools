/**
 * 隔离工作区：复制当前状态、只整合声明写集、检测主工作区漂移。
 */

import { describe, it, expect, afterEach } from 'vitest';
import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import {
    createIsolatedWorkspace,
    discardIsolatedWorkspace,
    inspectIsolatedWorkspace,
    integrateIsolatedWorkspace,
    type IsolatedWorkspaceMeta,
} from '../src/core/spec/isolated-workspace.js';

const roots: string[] = [];

function tempDir(prefix: string): string {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), prefix));
    roots.push(dir);
    return dir;
}

function setupSource(): { sourceRoot: string; workspaceRoot: string } {
    const sourceRoot = tempDir('iagent-iso-src-');
    fs.mkdirSync(path.join(sourceRoot, 'src'), { recursive: true });
    fs.writeFileSync(path.join(sourceRoot, 'src', 'a.ts'), 'export const a = 1;\n');
    fs.writeFileSync(path.join(sourceRoot, 'README.md'), 'readme\n');
    fs.mkdirSync(path.join(sourceRoot, 'dist'), { recursive: true });
    fs.writeFileSync(path.join(sourceRoot, 'dist', 'out.js'), 'built\n');
    return { sourceRoot, workspaceRoot: path.join(sourceRoot, '.worktrees', 'isolation') };
}

function readMeta(metaPath: string): IsolatedWorkspaceMeta {
    return JSON.parse(fs.readFileSync(metaPath, 'utf8')) as IsolatedWorkspaceMeta;
}

afterEach(() => {
    for (const root of roots.splice(0)) fs.rmSync(root, { recursive: true, force: true });
});

describe('隔离工作区', () => {
    it('复制当前工作状态，排除构建与仓库目录', () => {
        const { sourceRoot, workspaceRoot } = setupSource();
        // 未提交改动必须在隔离副本中可见
        fs.writeFileSync(path.join(sourceRoot, 'src', 'a.ts'), 'export const a = 2;\n');
        fs.mkdirSync(path.join(sourceRoot, '.openspec-tmp', 'pipeline-demo'), { recursive: true });
        fs.writeFileSync(path.join(sourceRoot, '.openspec-tmp', 'pipeline-demo', 'handoff-pack.md'), 'handoff\n');
        const created = createIsolatedWorkspace({
            sourceRoot,
            workspaceRoot,
            changeName: 'demo',
            unitId: '1.1',
            writeSet: ['src/a.ts'],
        });
        expect(created.ok).toBe(true);
        expect(fs.readFileSync(path.join(created.workspacePath!, 'src', 'a.ts'), 'utf8')).toContain('2');
        expect(fs.readFileSync(path.join(created.workspacePath!, '.openspec-tmp', 'pipeline-demo', 'handoff-pack.md'), 'utf8')).toBe('handoff\n');
        expect(fs.existsSync(path.join(created.workspacePath!, 'dist'))).toBe(false);
        expect(fs.existsSync(path.join(created.workspacePath!, '.worktrees'))).toBe(false);
    });

    it('报告写集内外的改动及删除', () => {
        const { sourceRoot, workspaceRoot } = setupSource();
        const created = createIsolatedWorkspace({
            sourceRoot,
            workspaceRoot,
            changeName: 'demo',
            unitId: '1.1',
            writeSet: ['src/a.ts'],
        });
        const ws = created.workspacePath!;
        fs.writeFileSync(path.join(ws, 'src', 'a.ts'), 'changed\n');
        fs.writeFileSync(path.join(ws, 'README.md'), 'changed\n');
        fs.rmSync(path.join(ws, 'src', 'a.ts'));
        fs.writeFileSync(path.join(ws, 'src', 'new.ts'), 'new\n');

        const inspected = inspectIsolatedWorkspace(created.metaPath!);
        expect(inspected.ok).toBe(true);
        expect(inspected.changes).toEqual(expect.arrayContaining([
            { path: 'README.md', kind: 'modified' },
            { path: 'src/a.ts', kind: 'deleted' },
            { path: 'src/new.ts', kind: 'added' },
        ]));
        expect(inspected.outsideScope).toEqual(['README.md', 'src/new.ts']);
    });

    it('写集外改动拒绝整合，主工作区保持原样', () => {
        const { sourceRoot, workspaceRoot } = setupSource();
        const created = createIsolatedWorkspace({
            sourceRoot,
            workspaceRoot,
            changeName: 'demo',
            unitId: '1.1',
            writeSet: ['src/a.ts'],
        });
        fs.writeFileSync(path.join(created.workspacePath!, 'src', 'a.ts'), 'changed\n');
        fs.writeFileSync(path.join(created.workspacePath!, 'README.md'), 'changed\n');

        const integrated = integrateIsolatedWorkspace(created.metaPath!);
        expect(integrated.ok).toBe(false);
        expect(integrated.outsideScope).toEqual(['README.md']);
        expect(fs.readFileSync(path.join(sourceRoot, 'src', 'a.ts'), 'utf8')).toContain('1');
        expect(fs.readFileSync(path.join(sourceRoot, 'README.md'), 'utf8')).toBe('readme\n');
    });

    it('声明写集内的新增、修改、删除可整合', () => {
        const { sourceRoot, workspaceRoot } = setupSource();
        const created = createIsolatedWorkspace({
            sourceRoot,
            workspaceRoot,
            changeName: 'demo',
            unitId: '1.1',
            writeSet: ['src'],
        });
        const ws = created.workspacePath!;
        fs.writeFileSync(path.join(ws, 'src', 'a.ts'), 'changed\n');
        fs.writeFileSync(path.join(ws, 'src', 'new.ts'), 'new\n');
        fs.rmSync(path.join(ws, 'README.md'));

        const integrated = integrateIsolatedWorkspace(created.metaPath!);
        // README 不在写集内，仍被拒绝
        expect(integrated.ok).toBe(false);
        expect(integrated.outsideScope).toEqual(['README.md']);

        fs.writeFileSync(path.join(ws, 'README.md'), 'readme\n');
        const second = integrateIsolatedWorkspace(created.metaPath!);
        expect(second.ok).toBe(true);
        expect(second.integrated.sort()).toEqual(['src/a.ts', 'src/new.ts']);
        expect(fs.readFileSync(path.join(sourceRoot, 'src', 'a.ts'), 'utf8')).toBe('changed\n');
        expect(fs.readFileSync(path.join(sourceRoot, 'src', 'new.ts'), 'utf8')).toBe('new\n');
    });

    it('删除写集内文件可整合', () => {
        const { sourceRoot, workspaceRoot } = setupSource();
        const created = createIsolatedWorkspace({
            sourceRoot,
            workspaceRoot,
            changeName: 'demo',
            unitId: '1.1',
            writeSet: ['README.md'],
        });
        fs.rmSync(path.join(created.workspacePath!, 'README.md'));
        const integrated = integrateIsolatedWorkspace(created.metaPath!);
        expect(integrated.ok).toBe(true);
        expect(fs.existsSync(path.join(sourceRoot, 'README.md'))).toBe(false);
    });

    it('主工作区漂移时拒绝整合', () => {
        const { sourceRoot, workspaceRoot } = setupSource();
        const created = createIsolatedWorkspace({
            sourceRoot,
            workspaceRoot,
            changeName: 'demo',
            unitId: '1.1',
            writeSet: ['src/a.ts'],
        });
        fs.writeFileSync(path.join(created.workspacePath!, 'src', 'a.ts'), 'worker\n');
        fs.writeFileSync(path.join(sourceRoot, 'src', 'a.ts'), 'other\n');

        const integrated = integrateIsolatedWorkspace(created.metaPath!);
        expect(integrated.ok).toBe(false);
        expect(integrated.conflicts).toEqual(['src/a.ts']);
        expect(fs.readFileSync(path.join(sourceRoot, 'src', 'a.ts'), 'utf8')).toBe('other\n');
    });

    it('拒绝空写集、不安全路径和重复创建；可显式复用与丢弃', () => {
        const { sourceRoot, workspaceRoot } = setupSource();
        expect(createIsolatedWorkspace({
            sourceRoot, workspaceRoot, changeName: 'demo', unitId: '1.1', writeSet: [],
        }).ok).toBe(false);
        expect(createIsolatedWorkspace({
            sourceRoot, workspaceRoot, changeName: 'demo', unitId: '1.1', writeSet: ['../outside'],
        }).ok).toBe(false);

        const args = {
            sourceRoot, workspaceRoot, changeName: 'demo', unitId: '1.1', writeSet: ['src/a.ts'],
        };
        const created = createIsolatedWorkspace(args);
        expect(created.ok).toBe(true);
        expect(createIsolatedWorkspace(args).ok).toBe(false);
        expect(createIsolatedWorkspace({ ...args, reuse: true }).action).toBe('reused');
        expect(readMeta(created.metaPath!).unitId).toBe('1.1');
        expect(discardIsolatedWorkspace(created.metaPath!).ok).toBe(true);
        expect(fs.existsSync(created.workspacePath!)).toBe(false);
        expect(createIsolatedWorkspace(args).action).toBe('created');
    });
});
