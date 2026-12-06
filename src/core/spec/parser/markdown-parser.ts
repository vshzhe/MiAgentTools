import * as fs from 'node:fs';
import * as path from 'node:path';
import type {
    MarkdownDocument,
    MarkdownHeading,
    MarkdownSection,
} from '../model/artifact-model.js';

/** 读取 Markdown 文档并保留原始内容；只规范化行数组，不改写源文件。 */
export function readMarkdownDocument(filePath: string): MarkdownDocument {
    const content = fs.readFileSync(filePath, 'utf8');
    return {
        filePath,
        content,
        lines: content.split(/\r?\n/),
    };
}

/** 规范化标题文本，供 section 查找和引用匹配使用。 */
export function normalizeHeading(text: string): string {
    return text.replace(/\s+#+\s*$/, '').trim().replace(/\s+/g, ' ');
}

/** 带围栏标注的一行（`fenced` = 处于围栏内；`marker` = 该行本身是围栏标记行） */
export interface FencedLine {
    text: string;
    /** 该行是否为围栏标记行（``` 或 ~~~ 起止） */
    marker: boolean;
    /** 该行是否处于代码围栏内部（含围栏标记行） */
    fenced: boolean;
    /** 该行起始字符偏移（供 section 定位） */
    offset: number;
}

/**
 * 统一围栏状态机（Markdown 解析的单一入口）。
 *
 * 规则对齐 CommonMark 的关键约束：
 *   - 开启标记 ``` 或 ~~~（至多 3 空格缩进）；
 *   - **关闭标记必须同字符**，且长度不短于开启标记（``` 不会被 ~~~ 关闭）；
 *   - 围栏内的一切结构（标题 / 任务 checkbox / Requirement 头）均不参与解析。
 *
 * 此前 `parseHeadings` 的简易翻转（任一 ``` 或 ~~~ 都切换状态）在混合围栏下会错位，
 * 导致围栏内标题被误识别；`task-parser` 则完全没有围栏处理。
 */
export function markFencedLines(lines: readonly string[]): FencedLine[] {
    const result: FencedLine[] = [];
    let open: { char: string; length: number } | null = null;
    let offset = 0;
    for (const text of lines) {
        const match = /^ {0,3}(`{3,}|~{3,})/.exec(text);
        if (open === null) {
            if (match !== null) {
                open = { char: match[1][0], length: match[1].length };
                result.push({ text, marker: true, fenced: true, offset });
            } else {
                result.push({ text, marker: false, fenced: false, offset });
            }
        } else if (match !== null && match[1][0] === open.char && match[1].length >= open.length) {
            open = null;
            result.push({ text, marker: true, fenced: true, offset });
        } else {
            result.push({ text, marker: false, fenced: true, offset });
        }
        offset += text.length + 1;
    }
    return result;
}

/**
 * 解析 ATX 标题。
 *
 * 围栏状态机由 {@link markFencedLines} 统一维护（关闭标记必须与开启标记同字符且不短于开启长度），
 * 代码围栏内的 # 不被当作标题，避免 Mermaid / 代码示例误触发结构解析。
 */
export function parseHeadings(document: MarkdownDocument): MarkdownHeading[] {
    const headings: MarkdownHeading[] = [];
    markFencedLines(document.lines).forEach((line, index) => {
        if (line.fenced || line.marker) {
            return;
        }
        const match = /^(#{1,6})\s+(.+?)\s*$/.exec(line.text);
        if (match !== null) {
            headings.push({
                level: match[1].length,
                text: normalizeHeading(match[2]),
                line: index + 1,
                startOffset: line.offset,
            });
        }
    });
    return headings;
}

/** 将文档拆成标题 section；重复标题由调用方根据 section 数量决定是否告警。 */
export function parseSections(document: MarkdownDocument): MarkdownSection[] {
    const headings = parseHeadings(document);
    return headings.map((heading, index) => {
        const next = headings[index + 1];
        const bodyStart = heading.line;
        const bodyEnd = next === undefined ? document.lines.length : next.line - 1;
        const bodyLines = document.lines.slice(bodyStart, bodyEnd);
        return {
            heading,
            body: bodyLines.join('\n').trim(),
            bodyLines,
            endLine: bodyEnd,
        };
    });
}

/** 以标题文本建立 section 索引；同名标题保留最后一项，重复由解析器自行诊断。 */
export function indexSections(document: MarkdownDocument): Map<string, MarkdownSection[]> {
    const result = new Map<string, MarkdownSection[]>();
    for (const section of parseSections(document)) {
        const existing = result.get(section.heading.text) ?? [];
        existing.push(section);
        result.set(section.heading.text, existing);
    }
    return result;
}

/** 递归收集 Markdown 文件，结果按归一化路径排序。 */
export function findMarkdownFiles(rootDir: string): string[] {
    if (!fs.existsSync(rootDir)) {
        return [];
    }
    const files: string[] = [];
    const visit = (dir: string): void => {
        for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
            if (entry.name.startsWith('.')) {
                continue;
            }
            const fullPath = path.join(dir, entry.name);
            if (entry.isDirectory()) {
                visit(fullPath);
            } else if (entry.isFile() && entry.name.toLowerCase().endsWith('.md')) {
                files.push(fullPath);
            }
        }
    };
    visit(rootDir);
    return files.sort((a, b) => a.localeCompare(b));
}

/** 从任意一行中提取字段值，支持中文冒号和英文冒号。 */
export function readLabeledValue(line: string, labels: readonly string[]): string | undefined {
    for (const label of labels) {
        const pattern = new RegExp(`^\\s*${escapeRegExp(label)}\\s*[：:]\\s*(.*?)\\s*$`);
        const match = pattern.exec(line);
        if (match !== null) {
            return match[1].trim();
        }
    }
    return undefined;
}

export function escapeRegExp(value: string): string {
    return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export function lineNumberForIndex(lines: readonly string[], index: number): number {
    return Math.max(1, Math.min(index + 1, lines.length || 1));
}
