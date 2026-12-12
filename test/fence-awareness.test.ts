/**
 * 代码围栏遮蔽（fence-aware 单一源）。
 *
 * 对应优化方案 3.3：所有 Markdown 结构识别 MUST 先遮蔽围栏，否则代码示例里的
 * 标题 / checkbox / Requirement 头会被误判为真实结构。
 *
 * 覆盖三处曾各自的实现（已统一到 `markFencedLines`）：
 *   1. parseHeadings（原简易翻转——混合 ``` / ~~~ 会错位）
 *   2. parseTasks（原先完全没有围栏处理）
 *   3. specs-apply 的段/requirement 扫描（原第二份实现）
 *   4. divergence-check 的小节定位（原第三份实现；现判定 proposal「影响承接」）
 */

import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { markFencedLines, parseHeadings, readMarkdownDocument } from '../src/core/spec/parser/markdown-parser.js';
import { parseTasks } from '../src/core/spec/parser/task-parser.js';
import { parseSpec } from '../src/core/spec/parser/spec-parser.js';
import { findImpactHandoffGaps } from '../src/core/spec/validation/divergence-check.js';
import { parseDeltaPlan, buildUpdatedSpec } from '../src/core/spec/specs-apply.js';

let root: string;

beforeEach(() => {
    root = fs.mkdtempSync(path.join(os.tmpdir(), 'iagent-fence-'));
});

afterEach(() => {
    fs.rmSync(root, { recursive: true, force: true });
});

function write(name: string, content: string): string {
    const filePath = path.join(root, name);
    fs.writeFileSync(filePath, content, 'utf8');
    return filePath;
}

describe('markFencedLines 状态机', () => {
    it('关闭标记必须同字符：``` 不会被 ~~~ 关闭', () => {
        const lines = markFencedLines(['```', '~~~', 'inside', '```', 'outside']).map((line) => line.fenced);
        expect(lines).toEqual([true, true, true, true, false]);
    });

    it('关闭标记不短于开启标记（```` 开启需 ```` 关闭）', () => {
        const lines = markFencedLines(['````', '```', 'still inside', '````', 'outside']).map((line) => line.fenced);
        expect(lines).toEqual([true, true, true, true, false]);
    });

    it('未闭合围栏吃到文末', () => {
        const lines = markFencedLines(['```', 'a', '## b']).map((line) => line.fenced);
        expect(lines).toEqual([true, true, true]);
    });

    it('缩进超过 3 空格不算围栏', () => {
        const lines = markFencedLines(['    ```', '## heading']).map((line) => line.fenced);
        expect(lines).toEqual([false, false]);
    });

    it('标记行 rexport 为 marker=true（便于区分围栏标记与内容）', () => {
        const lines = markFencedLines(['```', 'x', '```']);
        expect(lines.map((line) => line.marker)).toEqual([true, false, true]);
    });
});

describe('parseHeadings 围栏遮蔽', () => {
    it('混合围栏内的 ## 不被识别为标题', () => {
        const file = write('h.md', ['```', '~~~', '## 假标题', '~~~', '```', '', '## 真标题'].join('\n'));
        expect(parseHeadings(readMarkdownDocument(file)).map((heading) => heading.text)).toEqual(['真标题']);
    });

    it('Mermaid 代码块内的 # 不干扰结构', () => {
        const file = write('m.md', ['## 真标题', '```mermaid', 'graph TD', '  %% ## 注释', '```'].join('\n'));
        expect(parseHeadings(readMarkdownDocument(file)).map((heading) => heading.text)).toEqual(['真标题']);
    });
});

describe('parseTasks 围栏遮蔽', () => {
    it('围栏内的 checkbox 不计入任务', () => {
        const file = write('t.md', [
            '## 1. 组',
            '',
            '- [ ] [代码] 1.1 真任务',
            '  - 文件: a.ts',
            '',
            '```md',
            '- [ ] [代码] 1.2 假任务',
            '```',
        ].join('\n'));
        expect(parseTasks(file).tasks.map((task) => task.id)).toEqual(['1.1']);
    });

    it('围栏内的 ## 不切换任务分组', () => {
        const file = write('t2.md', [
            '## 1. 甲组',
            '- [ ] [代码] 1.1 任务',
            '```',
            '## 2. 假分组',
            '```',
            '- [ ] [代码] 1.2 仍在甲组',
        ].join('\n'));
        const tasks = parseTasks(file).tasks;
        expect(tasks.map((task) => task.id)).toEqual(['1.1', '1.2']);
        expect(tasks.every((task) => task.group === '1. 甲组')).toBe(true);
    });
});

describe('spec-parser 围栏遮蔽（经 parseHeadings）', () => {
    it('代码块内的 ADDED Requirements 不产生操作段', () => {
        const file = write('s.md', [
            '## ADDED Requirements',
            '',
            '### Requirement: Real',
            '系统 SHALL 真实。',
            '',
            '#### Scenario: S',
            '- **WHEN** a',
            '- **THEN** b',
            '',
            '```md',
            '## REMOVED Requirements',
            '### Requirement: Fake',
            '```',
        ].join('\n'));
        const parsed = parseSpec(file);
        expect(parsed.requirements.map((requirement) => requirement.name)).toEqual(['Real']);
        expect(parsed.sections.has('removed requirements')).toBe(false);
    });
});

describe('findImpactHandoffGaps 围栏遮蔽', () => {
    function proposalOf(raw: string) {
        return { filePath: '/tmp/p.md', rawContent: raw, capabilities: [], diagnostics: [] } as never;
    }

    it('围栏内的 ### Impact Analysis 不构成真实小节', () => {
        const raw = ['## Impact', '', '```', '### Impact Analysis', '- 假条目', '```', ''].join('\n');
        expect(findImpactHandoffGaps(proposalOf(raw))).toHaveLength(1);
    });

    it('围栏内的 ### 不提前结束该小节', () => {
        const raw = [
            '## Impact',
            '',
            '### Impact Analysis',
            '',
            '| 符号 | 位置 |',
            '| :--- | :--- |',
            '| `a` | `src/a.ts:1` |',
            '```',
            '### 代码里的标题',
            '```',
            '',
            '### 其它',
        ].join('\n');
        expect(findImpactHandoffGaps(proposalOf(raw))).toEqual([]);
    });
});

describe('specs-apply 围栏遮蔽', () => {
    it('delta 代码块内的 Requirement 头不计入操作', () => {
        const delta = [
            '## ADDED Requirements',
            '',
            '### Requirement: Real',
            '系统 SHALL 真实。',
            '',
            '#### Scenario: S',
            '- **WHEN** a',
            '- **THEN** b',
            '',
            '```md',
            '### Requirement: Fake',
            '```',
        ].join('\n');
        const plan = parseDeltaPlan(delta, '/tmp/delta.md', 'demo');
        expect(plan.added.map((block) => block.name)).toEqual(['Real']);
    });

    it('主规格代码块内的 Requirement 头不参与合并键', () => {
        const delta = [
            '## ADDED Requirements',
            '',
            '### Requirement: Beta',
            '系统 SHALL Beta。',
            '',
            '#### Scenario: B',
            '- **WHEN** a',
            '- **THEN** b',
        ].join('\n');
        const main = [
            '# demo Specification',
            '',
            '## Purpose',
            '',
            '演示。',
            '',
            '## Requirements',
            '',
            '### Requirement: Alpha',
            '系统 SHALL Alpha。',
            '',
            '#### Scenario: A',
            '- **WHEN** a',
            '- **THEN** b',
            '',
            '```md',
            '### Requirement: Alpha',
            '```',
        ].join('\n');
        const plan = parseDeltaPlan(delta, '/tmp/delta.md', 'demo');
        // 围栏内的重复 Alpha 不应触发「主规格段内重名」结构错误
        const built = buildUpdatedSpec(plan, main, 'demo');
        expect(built.counts.added).toBe(1);
        expect(built.rebuilt).toContain('```md');
    });
});
