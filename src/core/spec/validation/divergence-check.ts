/**
 * 影响承接判定实现（变更 `skill-divergence-integrate`）。
 *
 * 就绪门第 5 判定 `divergence`（label「影响承接」）的**纯函数**实现：
 * 只做确定性存在性校验 —— proposal 的 `## Impact` 之下是否含非占位的承接内容
 * （`### Impact Analysis` 的符号级条目，或 `### 直接影响的文件` 的条目）。
 *
 * MUST NOT 含 AI 语义判定；MUST NOT 读取 `exploration.md` 或 `## 需求发散` 段。
 * 锚点定义来自 `src/core/templates/divergence.ts`（单一源）。
 *
 * 契约见 `openspec/specs/divergence-analysis/spec.md`。
 */

import type { ParsedProposal } from '../model/artifact-model.js';
import {
    IMPACT_FILES_ANCHOR,
    IMPACT_HANDOFF_ANCHOR,
} from '../../templates/divergence.js';
import { markFencedLines } from '../parser/markdown-parser.js';

/** 占位字面量（不算承接内容） */
const PLACEHOLDER_VALUES = new Set(['', '—', '-', '无', '待补充', 'TBD', '<待确认>']);

/** 表格行拆列 */
function splitCells(line: string): string[] {
    return line.replace(/^\|/, '').replace(/\|$/, '').split('|').map((cell) => cell.trim());
}

/** 是否为表格分隔行（`| :--- | --- |`） */
function isSeparatorRow(line: string): boolean {
    if (!line.startsWith('|')) return false;
    const joined = splitCells(line).join('');
    return joined !== '' && /^[-:\s]+$/.test(joined);
}

/** 常见列名（分段判断的兜底；结构判断以「下一行是分隔行」为准） */
const HEADER_LABELS = new Set([
    '符号', '文件', '模块', '影响模块', '能力', '影响类别', '维度', '位置', '条目', '说明',
    'symbol', 'file', 'module', 'capability', 'impact', 'location', 'description',
]);

/**
 * 从 Markdown 原文中截取指定三级小节正文（至下一个同级或更高级标题为止）。
 *
 * @param raw - 制品全文
 * @param heading - 三级小节的标题文本（不含 `#` 前缀）
 * @returns 小节正文；小节不存在时 `null`
 */
function extractSubsection(raw: string | undefined, heading: string): string | null {
    if (raw === undefined) return null;
    const textLines = raw.split(/\r?\n/);
    const lines = markFencedLines(textLines);
    const target = heading.trim();
    let start = -1;
    for (let i = 0; i < lines.length; i++) {
        if (lines[i].fenced) continue;
        const match = /^(#{1,6})\s+(.+?)\s*$/.exec(lines[i].text);
        if (match === null) continue;
        if (start === -1) {
            if (match[1].length === 3 && match[2].trim() === target) start = i + 1;
            continue;
        }
        if (match[1].length <= 3) return textLines.slice(start, i).join('\n');
    }
    return start === -1 ? null : textLines.slice(start).join('\n');
}

/** 判断小节内是否存在至少一条非占位承接条目 */
export function hasHandoffContent(section: string | null): boolean {
    if (section === null) return false;
    const lines = section.split(/\r?\n/);
    for (let i = 0; i < lines.length; i++) {
        const trimmed = lines[i].trim();
        if (trimmed === '' || trimmed.startsWith('<!--')) continue;

        // 表格分隔行
        if (isSeparatorRow(trimmed)) continue;

        // 表格行
        if (trimmed.startsWith('|')) {
            const next = lines[i + 1]?.trim() ?? '';
            // 下一行是分隔行 → 本行为表头，不是承接条目
            if (isSeparatorRow(next)) continue;
            const cells = splitCells(trimmed);
            if (cells.some((cell) => !PLACEHOLDER_VALUES.has(cell))) return true;
            // 全为列名的单行表头（表格后无分隔行时）
            if (cells.some((cell) => HEADER_LABELS.has(cell.toLowerCase()) || HEADER_LABELS.has(cell))) continue;
            continue;
        }

        // 列表行
        const listMatch = /^[-*+]\s+(.+)$/.exec(trimmed);
        if (listMatch !== null) {
            const value = listMatch[1].replace(/^`|`$/g, '').trim();
            if (!PLACEHOLDER_VALUES.has(value)) return true;
            continue;
        }

        // 普通段落行
        if (!PLACEHOLDER_VALUES.has(trimmed)) return true;
    }
    return false;
}

/**
 * 判定 proposal 的影响承接缺口。
 *
 * @param proposal - 已解析的 proposal（就绪门由调用方注入，本函数不做 I/O）
 * @returns 缺失项清单（空数组 = 齐备）
 */
export function findImpactHandoffGaps(proposal: ParsedProposal | undefined): string[] {
    if (proposal === undefined) {
        return ['proposal.md 缺失，无法判定影响承接'];
    }
    const impactAnalysis = extractSubsection(proposal.rawContent, IMPACT_HANDOFF_ANCHOR);
    const impactFiles = extractSubsection(proposal.rawContent, IMPACT_FILES_ANCHOR);
    if (hasHandoffContent(impactAnalysis) || hasHandoffContent(impactFiles)) {
        return [];
    }
    return [
        `\`## Impact\` 下缺少承接内容：`
        + `\`### ${IMPACT_HANDOFF_ANCHOR}\` 与 \`### ${IMPACT_FILES_ANCHOR}\` 均无有效条目`,
    ];
}
