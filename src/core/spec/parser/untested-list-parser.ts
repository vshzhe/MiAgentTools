/**
 * 「不测清单」解析（变更级不可测 Scenario 汇总）。
 *
 * 结构（写在 `tasks.md` 末尾，`## 不测清单` 段下，每行一条）：
 * ```markdown
 * ## 不测清单
 *
 * - <capability> / <Requirement> / <Scenario> — <依据>
 * ```
 *
 * 解析是**确定性**的：只接受三段式全路径与 `—` / `-` 分隔的依据；不做语义推断。
 * 该清单是 `scenario-without-test` 判定的合法覆盖证据，但 MUST NOT 豁免可测 Scenario
 * （是否可测由清单作者判定，判定口径由 `artifact-generation-protocol` 约束）。
 */

import { normalizeRef } from './reference-resolver.js';

/** 一条不测清单条目 */
export interface UntestedScenarioEntry {
    capability: string;
    requirement: string;
    scenario: string;
    /** 判定依据（用于报告留痕；可为空） */
    reason: string;
    /** 源文件行号（1 基） */
    line: number;
    /** 归一化全路径（`capability / Requirement / Scenario`） */
    key: string;
}

/** 不测清单段标题（二级） */
const UNTESTED_HEADING = /^##\s+不测清单\s*$/;

/**
 * 解析 Markdown 中的「不测清单」段。
 *
 * @param markdown - tasks.md 原文
 * @returns 条目列表（段缺失时为空数组）
 */
export function parseUntestedList(markdown: string): UntestedScenarioEntry[] {
    const lines = markdown.split(/\r?\n/);
    const entries: UntestedScenarioEntry[] = [];
    let inSection = false;
    let fenced = false;

    for (let index = 0; index < lines.length; index += 1) {
        const line = lines[index];
        const trimmed = line.trim();
        if (/^(```|~~~)/.test(trimmed)) {
            fenced = !fenced;
            continue;
        }
        if (fenced) continue;

        if (UNTESTED_HEADING.test(line.trim())) {
            inSection = true;
            continue;
        }
        if (!inSection) continue;
        // 段结束：下一个二级及以上标题
        if (/^#{1,2}\s+/.test(line) && !UNTESTED_HEADING.test(line.trim())) {
            break;
        }

        const item = /^\s*[-*]\s+(.+)$/.exec(line);
        if (item === null) continue;
        const parsed = parseEntry(item[1]);
        if (parsed === null) continue;
        entries.push({ ...parsed, line: index + 1, key: normalizeRef(`${parsed.capability} / ${parsed.requirement} / ${parsed.scenario}`) });
    }
    return entries;
}

/** 解析单条 `capability / Requirement / Scenario — reason` */
function parseEntry(text: string): Omit<UntestedScenarioEntry, 'line' | 'key'> | null {
    // 依据分隔：`—`（em dash）或 ` - `；先剥离依据，再按 `/` 切三段落
    const separator = /\s+[—–]\s+|\s+-\s+/.exec(text);
    const refPart = separator === null ? text.trim() : text.slice(0, separator.index).trim();
    const reason = separator === null ? '' : text.slice(separator.index).replace(/^\s+[—–-]\s+/, '').trim();
    const segments = refPart.split('/').map((segment) => segment.trim()).filter((segment) => segment.length > 0);
    if (segments.length !== 3) return null;
    return { capability: segments[0], requirement: segments[1], scenario: segments[2], reason };
}

/** 把条目按归一化全路径索引（供覆盖判定 O(1) 命中） */
export function indexUntestedList(entries: readonly UntestedScenarioEntry[]): ReadonlySet<string> {
    return new Set(entries.map((entry) => entry.key));
}
