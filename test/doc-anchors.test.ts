/**
 * 文档锚点校验（`文件:行` 证据锚点防漂移）。
 *
 * 背景：项目知识文档用 `` `路径:行` `` 作为证据锚点。插入式改动（新增导入、新增函数）
 * 会让行号整体位移，锚点静默失效 —— 2026-12 曾出现 `cli/index.ts:112-447` 指向
 * `buildProgram` 之外的代码。本测试把锚点变成可机械校验的契约。
 *
 * 两条规则：
 *   1. **带符号锚点** `` `path:line`（symbol） ``：由符号名反查真实定义行，
 *      要求锚点行号与定义行**完全一致**（不允许容差 —— 容差会让漂移悄悄通过）。
 *      符号定义行由「行首缩进 + 声明关键字 + 符号名」识别，覆盖
 *      `export function f(` / `const X =` / `class C` / `interface I` 等形态。
 *   2. **纯行号锚点** `` `path:line` `` / `` `path:start-end` ``：只校验文件可解析
 *      且行号区间落在文件实际行数内（无符号可核对）。
 *
 * 维护指引：锚点失效时**改文档、不要放宽本测试**。
 */

import { describe, it, expect } from 'vitest';
import * as fs from 'node:fs';
import * as path from 'node:path';

/** 参与校验的文档（项目知识文档 + 根导航文档） */
const DOC_PATHS = [
    'docs/project/README.md',
    'docs/project/architecture/技术框架.md',
    'docs/project/modules/模块与功能点.md',
    'docs/project/security/安全规范.md',
    'AGENTS.md',
    'README.md',
];

/** 不参与锚点目标的目录（生成物 / 第三方 / 版本控制 / 变更缓存） */
const SKIP_DIRS = new Set([
    'node_modules',
    '.git',
    'dist',
    '.codegraph',
    '.openspec-tmp',
    '.claude',
    '.worktrees',
    '.pi',
    '.opencode',
    'skills',
    'openspec',
    'coverage',
]);

/** 带符号锚点：`path:line`（symbol）或 `path:start-end`（symbol） */
const SYMBOL_ANCHOR = /`([^`\s]+?):(\d+)(?:-(\d+))?`（([A-Za-z_$][A-Za-z0-9_$.]*)）/g;

/** 纯行号锚点：`path:line` 或 `path:start-end` */
const RANGE_ANCHOR = /`([^`\s]+?):(\d+)(?:-(\d+))?`/g;

/** 源码扩展名白名单（避免把 URL / 版本号当锚点） */
const SOURCE_EXT = /\.(ts|js|mjs|json|md|ya?ml|xml|java)$/;

/** 仓库内可被锚点引用的文件（posix 相对路径） */
function collectSourceFiles(root: string): string[] {
    const files: string[] = [];
    const walk = (dir: string): void => {
        for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
            if (SKIP_DIRS.has(entry.name)) {
                continue;
            }
            const full = path.join(dir, entry.name);
            if (entry.isDirectory()) {
                walk(full);
            } else {
                files.push(path.relative(root, full).replaceAll('\\', '/'));
            }
        }
    };
    walk(root);
    return files;
}

/** 解析锚点路径：精确匹配优先，其次按「路径后缀唯一」解析（`commands/init.ts` → `src/commands/init.ts`） */
function resolveAnchorFile(ref: string, files: readonly string[]): string | null {
    if (files.includes(ref)) {
        return ref;
    }
    const suffix = `/${ref}`;
    const matches = files.filter((file) => file.endsWith(suffix));
    return matches.length === 1 ? matches[0] : null;
}

/**
 * 由符号名反查真实定义行（1-based；未找到返回 null）。
 *
 * TypeScript / JavaScript（行首缩进 + 声明关键字 + 符号名）：
 *   `export function f(` / `function f(` / `async function f(`
 *   `export const X =` / `const X =`
 *   `export class C` / `class C` / `interface I` / `type T` / `enum E`
 *   `export default function f(`
 * 允许符号名带命名空间前缀（`Class.method` 取末段匹配）。
 *
 * JSON：带点的符号名视为嵌套键路径（`engines.node`），取**首段键**所在行 ——
 * 锚点行指向父键，嵌套值在其下方。
 */
function findDefinitionLine(content: string, symbol: string, file: string): number | null {
    const lines = content.split(/\r?\n/);
    if (file.endsWith('.json')) {
        const firstKey = symbol.split('.')[0];
        const escapedKey = firstKey.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        const jsonPattern = new RegExp(`^\\s*"${escapedKey}"\\s*:`);
        for (let i = 0; i < lines.length; i++) {
            if (jsonPattern.test(lines[i])) {
                return i + 1;
            }
        }
        return null;
    }
    const leaf = symbol.split('.').pop() ?? symbol;
    const escaped = leaf.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const patterns = [
        new RegExp(`^\\s*(?:export\\s+)?(?:default\\s+)?(?:async\\s+)?function\\s+${escaped}\\s*[(<]`),
        new RegExp(`^\\s*(?:export\\s+)?(?:const|let|var)\\s+${escaped}\\s*[:=]`),
        new RegExp(`^\\s*(?:export\\s+)?(?:default\\s+)?(?:abstract\\s+)?class\\s+${escaped}\\b`),
        new RegExp(`^\\s*(?:export\\s+)?interface\\s+${escaped}\\b`),
        new RegExp(`^\\s*(?:export\\s+)?type\\s+${escaped}\\s*[=<]`),
        new RegExp(`^\\s*(?:export\\s+)?enum\\s+${escaped}\\b`),
    ];
    for (let i = 0; i < lines.length; i++) {
        if (patterns.some((pattern) => pattern.test(lines[i]))) {
            return i + 1;
        }
    }
    return null;
}

/** 逐行扫描文档锚点（跳过围栏代码块内的内容） */
interface AnchorHit {
    /** 文档相对路径 */
    doc: string;
    /** 文档内 1-based 行号 */
    line: number;
    /** 锚点路径原文 */
    ref: string;
    /** 锚点起始行 */
    start: number;
    /** 锚点结束行（单行为同一值） */
    end: number;
    /** 带符号锚点的符号名（纯行号锚点为 null） */
    symbol: string | null;
}

function collectAnchors(root: string, docs: readonly string[]): AnchorHit[] {
    const hits: AnchorHit[] = [];
    for (const doc of docs) {
        const fullPath = path.join(root, doc);
        if (!fs.existsSync(fullPath)) {
            continue;
        }
        const lines = fs.readFileSync(fullPath, 'utf8').split(/\r?\n/);
        let inFence = false;
        lines.forEach((line, index) => {
            if (/^\s*```/.test(line)) {
                inFence = !inFence;
                return;
            }
            if (inFence) {
                return;
            }
            const record = (ref: string, start: number, end: number, symbol: string | null): void => {
                if (/^https?:/.test(ref) || !SOURCE_EXT.test(ref)) {
                    return;
                }
                hits.push({ doc, line: index + 1, ref, start, end, symbol });
            };
            let match: RegExpExecArray | null;
            SYMBOL_ANCHOR.lastIndex = 0;
            while ((match = SYMBOL_ANCHOR.exec(line)) !== null) {
                record(match[1], Number(match[2]), match[3] ? Number(match[3]) : Number(match[2]), match[4]);
            }
            RANGE_ANCHOR.lastIndex = 0;
            while ((match = RANGE_ANCHOR.exec(line)) !== null) {
                // 带符号锚点已在上面记录；这里只补纯行号锚点（`path:line` 后无「（symbol）」）
                const tail = line.slice(match.index + match[0].length);
                if (/^（[A-Za-z_$]/.test(tail)) {
                    continue;
                }
                record(match[1], Number(match[2]), match[3] ? Number(match[3]) : Number(match[2]), null);
            }
        });
    }
    return hits;
}

describe('文档锚点校验（文件:行）', () => {
    const root = process.cwd();
    const sourceFiles = collectSourceFiles(root);
    const anchors = collectAnchors(root, DOC_PATHS);

    it('至少收集到锚点（防止扫描逻辑失效导致空转通过）', () => {
        expect(anchors.length).toBeGreaterThan(50);
    });

    it('每条锚点的文件路径可解析（精确匹配或路径后缀唯一）', () => {
        const unresolved = anchors
            .filter((anchor) => resolveAnchorFile(anchor.ref, sourceFiles) === null)
            .map((anchor) => `${anchor.doc}:${anchor.line} — \`${anchor.ref}\` 无法解析到仓库内唯一文件`);
        expect(unresolved).toEqual([]);
    });

    it('纯行号锚点落在文件实际行数内', () => {
        const outOfRange: string[] = [];
        for (const anchor of anchors) {
            const file = resolveAnchorFile(anchor.ref, sourceFiles);
            if (file === null) {
                continue;
            }
            const total = fs.readFileSync(path.join(root, file), 'utf8').split(/\r?\n/).length;
            if (anchor.start < 1 || anchor.end > total || anchor.start > anchor.end) {
                outOfRange.push(
                    `${anchor.doc}:${anchor.line} — \`${anchor.ref}:${anchor.start}${anchor.end === anchor.start ? '' : `-${anchor.end}`}\` 超出 ${file} 的 ${total} 行`
                );
            }
        }
        expect(outOfRange).toEqual([]);
    });

    it('带符号锚点的行号与符号定义行完全一致（无容差）', () => {
        const mismatched: string[] = [];
        for (const anchor of anchors) {
            if (anchor.symbol === null) {
                continue;
            }
            const file = resolveAnchorFile(anchor.ref, sourceFiles);
            if (file === null) {
                continue;
            }
            const content = fs.readFileSync(path.join(root, file), 'utf8');
            const definitionLine = findDefinitionLine(content, anchor.symbol, file);
            if (definitionLine === null) {
                mismatched.push(
                    `${anchor.doc}:${anchor.line} — 符号 \`${anchor.symbol}\` 在 ${file} 中找不到定义（锚点过期或符号已改名）`
                );
                continue;
            }
            if (definitionLine !== anchor.start) {
                mismatched.push(
                    `${anchor.doc}:${anchor.line} — \`${anchor.ref}:${anchor.start}\`（${anchor.symbol}）应为 ${file}:${definitionLine}`
                );
            }
        }
        expect(mismatched).toEqual([]);
    });
});
