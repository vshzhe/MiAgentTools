/**
 * apply 并行单元的隔离工作区。
 *
 * 不依赖 Git：从当前工作状态复制源码（含未提交改动），排除仓库元数据、依赖与
 * 构建输出。结束时不按 Git 提交计算差异，而是与创建时的文件指纹比较；整合前
 * 先确认工作区改动都在声明写集内，再确认主工作区对应文件没有被其他单元改动，
 * 校验全部通过后才写入。任何一步失败都保持主工作区不变。
 */

import * as crypto from 'crypto';
import * as fs from 'fs';
import * as path from 'path';

/** 不进入隔离工作区、也不参与整合的目录名（任一层级命中即跳过） */
export const ISOLATION_IGNORED_ENTRIES = [
    '.git',
    '.worktrees',
    '.openspec-tmp',
    'node_modules',
    '.venv',
    'dist',
    'coverage',
    '.vitest',
    'target',
] as const;

/** 工作区清单（保存在工作区同级的 `.meta` 目录） */
export interface IsolatedWorkspaceMeta {
    version: 1;
    changeName: string;
    unitId: string;
    sourceRoot: string;
    workspacePath: string;
    writeSet: string[];
    createdAt: string;
    /** 相对路径（/ 分隔）→ 复制时的 SHA-256 */
    files: Record<string, string>;
    warnings: string[];
}

export interface CreateIsolatedWorkspaceOptions {
    sourceRoot: string;
    workspaceRoot: string;
    changeName: string;
    unitId: string;
    writeSet: readonly string[];
    reuse?: boolean;
}

export interface IsolatedWorkspaceResult {
    ok: boolean;
    action: 'created' | 'reused' | 'failed';
    workspacePath?: string;
    metaPath?: string;
    reason?: string;
    warnings?: string[];
}

export interface IsolatedFileChange {
    path: string;
    kind: 'added' | 'modified' | 'deleted';
}

export interface InspectIsolatedWorkspaceResult {
    ok: boolean;
    workspacePath?: string;
    changes: IsolatedFileChange[];
    outsideScope: string[];
    reason?: string;
}

export interface IntegrateIsolatedWorkspaceResult {
    ok: boolean;
    integrated: string[];
    conflicts: string[];
    outsideScope: string[];
    reason?: string;
}

const IGNORED = new Set<string>(ISOLATION_IGNORED_ENTRIES);

function normalizeRelative(value: string): string {
    return value.replaceAll('\\', '/').replace(/^\.\//, '').replace(/\/+/g, '/');
}

/** 路径是否位于声明写集内（文件相同，或位于声明的目录之下） */
export function isWithinWriteSet(relativePath: string, writeSet: readonly string[]): boolean {
    const target = normalizeRelative(relativePath);
    return writeSet.some((raw) => {
        const allowed = normalizeRelative(raw).replace(/\/$/, '');
        return allowed !== '' && (target === allowed || target.startsWith(`${allowed}/`));
    });
}

function isSafeWritePath(raw: string): boolean {
    const value = normalizeRelative(raw);
    return value !== '' && !value.startsWith('/') && !/^[A-Za-z]:/.test(value)
        && !value.split('/').includes('..');
}

function safeUnitName(unitId: string): string {
    const readable = unitId.replace(/[^A-Za-z0-9._-]+/g, '_').slice(0, 60);
    const suffix = crypto.createHash('sha1').update(unitId).digest('hex').slice(0, 8);
    return `${readable || 'unit'}-${suffix}`;
}

/** 隔离工作区路径（由调用方给出的根目录 + 变更 + 单元确定） */
export function deriveIsolatedWorkspacePath(workspaceRoot: string, changeName: string, unitId: string): string {
    return path.join(workspaceRoot, `${changeName}-${safeUnitName(unitId)}`);
}

function metaPathFor(workspacePath: string): string {
    return path.join(path.dirname(workspacePath), '.meta', `${path.basename(workspacePath)}.json`);
}

/** 由工作区根、变更名与单元 id 派生元数据路径 */
export function deriveIsolatedWorkspaceMetaPath(workspaceRoot: string, changeName: string, unitId: string): string {
    return metaPathFor(deriveIsolatedWorkspacePath(workspaceRoot, changeName, unitId));
}

function shouldSkip(name: string): boolean {
    return IGNORED.has(name);
}

/** 递归列出普通文件（跳过符号链接与忽略目录），相对路径以 / 分隔 */
function listFiles(root: string): string[] {
    const files: string[] = [];
    const visit = (dir: string, prefix: string): void => {
        for (const entry of fs.readdirSync(dir, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
            if (shouldSkip(entry.name)) continue;
            const relative = prefix === '' ? entry.name : `${prefix}/${entry.name}`;
            const absolute = path.join(dir, entry.name);
            if (entry.isSymbolicLink()) continue;
            if (entry.isDirectory()) {
                visit(absolute, relative);
            } else if (entry.isFile()) {
                files.push(relative);
            }
        }
    };
    visit(root, '');
    return files;
}

function hashFile(filePath: string): string {
    return crypto.createHash('sha256').update(fs.readFileSync(filePath)).digest('hex');
}

function copyTree(sourceRoot: string, workspacePath: string, changeName: string): string[] {
    const warnings: string[] = [];
    for (const relative of listFiles(sourceRoot)) {
        const destination = path.join(workspacePath, relative);
        fs.mkdirSync(path.dirname(destination), { recursive: true });
        fs.copyFileSync(path.join(sourceRoot, relative), destination);
    }
    // 流程临时工作区只读带入（handoff / 进度），不进入清单，工作区内的改动不会整合
    const pipeline = path.join(sourceRoot, '.openspec-tmp', `pipeline-${changeName}`);
    if (fs.existsSync(pipeline)) {
        try {
            fs.cpSync(pipeline, path.join(workspacePath, '.openspec-tmp', `pipeline-${changeName}`), { recursive: true });
        } catch (error) {
            warnings.push(`流程临时目录复制失败：${(error as Error).message}`);
        }
    }
    // 依赖目录不复制，用链接共享；失败只告警（调用方仍可选择内联）
    for (const entry of ['node_modules', '.venv']) {
        const source = path.join(sourceRoot, entry);
        const destination = path.join(workspacePath, entry);
        if (!fs.existsSync(source) || fs.existsSync(destination)) continue;
        try {
            if (!fs.statSync(source).isDirectory()) continue;
            fs.symlinkSync(source, destination, process.platform === 'win32' ? 'junction' : 'dir');
        } catch (error) {
            warnings.push(`依赖目录链接失败：${entry}（${(error as Error).message}）`);
        }
    }
    return warnings;
}

export function readIsolatedWorkspaceMeta(metaPath: string): IsolatedWorkspaceMeta | null {
    if (!fs.existsSync(metaPath)) return null;
    try {
        return JSON.parse(fs.readFileSync(metaPath, 'utf8')) as IsolatedWorkspaceMeta;
    } catch {
        return null;
    }
}

/**
 * 创建隔离工作区。
 *
 * 目录已存在时默认失败；`reuse=true` 仅复用元数据与源、写集都一致的工作区。
 */
export function createIsolatedWorkspace(options: CreateIsolatedWorkspaceOptions): IsolatedWorkspaceResult {
    const sourceRoot = path.resolve(options.sourceRoot);
    const workspacePath = deriveIsolatedWorkspacePath(options.workspaceRoot, options.changeName, options.unitId);
    const metaPath = metaPathFor(workspacePath);
    const writeSet = [...new Set(options.writeSet.map(normalizeRelative))];
    if (writeSet.length === 0 || writeSet.some((entry) => !isSafeWritePath(entry))) {
        return { ok: false, action: 'failed', reason: '写集为空或包含不安全路径，不能创建隔离工作区' };
    }

    if (fs.existsSync(workspacePath)) {
        const existing = readIsolatedWorkspaceMeta(metaPath);
        if (options.reuse === true && existing !== null
            && existing.sourceRoot === sourceRoot
            && existing.changeName === options.changeName
            && existing.unitId === options.unitId
            && JSON.stringify(existing.writeSet) === JSON.stringify(writeSet)) {
            return { ok: true, action: 'reused', workspacePath, metaPath, warnings: existing.warnings };
        }
        return { ok: false, action: 'failed', workspacePath, reason: '隔离工作区已存在；如非有意续跑请先 discard' };
    }

    try {
        fs.mkdirSync(workspacePath, { recursive: true });
        const warnings = copyTree(sourceRoot, workspacePath, options.changeName);
        const files: Record<string, string> = {};
        for (const relative of listFiles(workspacePath)) {
            files[relative] = hashFile(path.join(workspacePath, relative));
        }
        const meta: IsolatedWorkspaceMeta = {
            version: 1,
            changeName: options.changeName,
            unitId: options.unitId,
            sourceRoot,
            workspacePath,
            writeSet,
            createdAt: new Date().toISOString(),
            files,
            warnings,
        };
        fs.mkdirSync(path.dirname(metaPath), { recursive: true });
        fs.writeFileSync(metaPath, `${JSON.stringify(meta, null, 2)}\n`, 'utf8');
        return { ok: true, action: 'created', workspacePath, metaPath, warnings };
    } catch (error) {
        fs.rmSync(workspacePath, { recursive: true, force: true });
        return { ok: false, action: 'failed', reason: `创建隔离工作区失败：${(error as Error).message}` };
    }
}

/** 读取工作区相对于创建时清单的改动，并标出写集之外的路径 */
export function inspectIsolatedWorkspace(metaPath: string): InspectIsolatedWorkspaceResult {
    const meta = readIsolatedWorkspaceMeta(metaPath);
    if (meta === null) return { ok: false, changes: [], outsideScope: [], reason: '隔离工作区元数据不存在或不可解析' };
    if (!fs.existsSync(meta.workspacePath)) {
        return { ok: false, changes: [], outsideScope: [], reason: '隔离工作区目录不存在' };
    }
    const currentFiles = new Set(listFiles(meta.workspacePath));
    const changes: IsolatedFileChange[] = [];
    for (const [relative, baseHash] of Object.entries(meta.files)) {
        if (!currentFiles.has(relative)) {
            changes.push({ path: relative, kind: 'deleted' });
            continue;
        }
        if (hashFile(path.join(meta.workspacePath, relative)) !== baseHash) {
            changes.push({ path: relative, kind: 'modified' });
        }
        currentFiles.delete(relative);
    }
    for (const added of currentFiles) changes.push({ path: added, kind: 'added' });
    changes.sort((a, b) => a.path.localeCompare(b.path));
    return {
        ok: true,
        workspacePath: meta.workspacePath,
        changes,
        outsideScope: changes
            .map((change) => change.path)
            .filter((relative) => !isWithinWriteSet(relative, meta.writeSet)),
    };
}

/** 读取主工作区当前文件指纹；文件不存在返回 null */
function currentHash(sourceRoot: string, relative: string): string | null {
    const absolute = path.join(sourceRoot, relative);
    return fs.existsSync(absolute) && fs.statSync(absolute).isFile() ? hashFile(absolute) : null;
}

/**
 * 把隔离结果整合到主工作区。
 *
 * 先完成全部校验（写集、主工作区漂移），再应用。应用过程中出错时用内存备份恢复
 * 已写路径；不会自动合并冲突，也不会删除隔离工作区。
 */
export function integrateIsolatedWorkspace(metaPath: string): IntegrateIsolatedWorkspaceResult {
    const meta = readIsolatedWorkspaceMeta(metaPath);
    if (meta === null) {
        return { ok: false, integrated: [], conflicts: [], outsideScope: [], reason: '隔离工作区元数据不存在或不可解析' };
    }
    const inspected = inspectIsolatedWorkspace(metaPath);
    if (!inspected.ok) {
        return { ok: false, integrated: [], conflicts: [], outsideScope: [], reason: inspected.reason };
    }
    if (inspected.outsideScope.length > 0) {
        return {
            ok: false,
            integrated: [],
            conflicts: [],
            outsideScope: inspected.outsideScope,
            reason: '工作区存在写集之外的改动，未整合',
        };
    }

    // 主工作区在隔离期间是否被其他任务改过：必须仍等于创建时的指纹
    const conflicts = inspected.changes
        .map((change) => change.path)
        .filter((relative) => currentHash(meta.sourceRoot, relative) !== (meta.files[relative] ?? null));
    if (conflicts.length > 0) {
        return { ok: false, integrated: [], conflicts, outsideScope: [], reason: '主工作区文件已变化，未整合' };
    }

    const backups = new Map<string, Buffer | null>();
    const applied: string[] = [];
    try {
        for (const change of inspected.changes) {
            const destination = path.join(meta.sourceRoot, change.path);
            backups.set(destination, fs.existsSync(destination) ? fs.readFileSync(destination) : null);
            if (change.kind === 'deleted') {
                fs.rmSync(destination, { force: true });
            } else {
                fs.mkdirSync(path.dirname(destination), { recursive: true });
                fs.copyFileSync(path.join(meta.workspacePath, change.path), destination);
            }
            applied.push(change.path);
        }
        return { ok: true, integrated: applied, conflicts: [], outsideScope: [] };
    } catch (error) {
        for (const [destination, backup] of backups) {
            try {
                if (backup === null) fs.rmSync(destination, { force: true });
                else fs.writeFileSync(destination, backup);
            } catch {
                // 恢复失败时保留现场，错误信息中说明
            }
        }
        return {
            ok: false,
            integrated: [],
            conflicts: [],
            outsideScope: [],
            reason: `整合写入失败，已尝试恢复：${(error as Error).message}`,
        };
    }
}

/** 丢弃隔离工作区与元数据（不触碰主工作区） */
export function discardIsolatedWorkspace(metaPath: string): { ok: boolean; reason?: string } {
    const meta = readIsolatedWorkspaceMeta(metaPath);
    if (meta === null) return { ok: false, reason: '隔离工作区元数据不存在或不可解析' };
    try {
        fs.rmSync(meta.workspacePath, { recursive: true, force: true });
        fs.rmSync(metaPath, { force: true });
        return { ok: true };
    } catch (error) {
        return { ok: false, reason: `清理隔离工作区失败：${(error as Error).message}` };
    }
}
