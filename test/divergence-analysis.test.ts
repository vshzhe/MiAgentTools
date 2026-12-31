/**
 * divergence-analysis：影响面推理镜头、就绪门第 5 判定（影响承接）与消费承接。
 *
 * 覆盖能力 `divergence-analysis` 的全部 Scenario。
 */

import { describe, it, expect } from 'vitest';
import {
    DIVERGENCE_DIMENSIONS,
    DIVERGENCE_LABELS,
    DIVERGENCE_ANALYSIS_FULL,
    IMPACT_HANDOFF_ANCHOR,
    IMPACT_FILES_ANCHOR,
    IMPACT_LENS_TARGETS,
    renderDivergenceDimensions,
    renderDivergenceSection,
} from '../src/core/templates/divergence.js';
import { findImpactHandoffGaps, hasHandoffContent } from '../src/core/spec/validation/divergence-check.js';
import { buildReadiness } from '../src/core/spec/validation/readiness.js';
import type { ParsedChange, ParsedProposal } from '../src/core/spec/model/artifact-model.js';
import { getSkillTemplates } from '../src/core/templates/registry.js';
import { PROPOSAL_TEMPLATE } from '../src/core/spec/templates/index.js';
import { PROPOSE_SELF_CHECK_ITEMS } from '../src/core/templates/verify-checklist.js';

function skillText(name: string): string {
    const found = getSkillTemplates().find(({ template }) => template.name === name);
    if (found === undefined) throw new Error(`缺少模板：${name}`);
    return [found.template.instructions, ...(found.template.references ?? []).map((ref) => ref.content)].join('\n');
}

/** 构造最小可用的 proposal（仅影响承接相关字段） */
function proposal(rawContent: string): ParsedProposal {
    return {
        filePath: '/tmp/demo/proposal.md',
        rawContent,
        capabilities: [],
        diagnostics: [],
    } as unknown as ParsedProposal;
}

const IMPACT_OK = `## Impact

### Impact Analysis

| 符号 | 位置 | 直接上游影响 | 波及的测试面 | 改动要求 |
| :--- | :--- | :--- | :--- | :--- |
| \`buildReadiness\` | \`src/core/spec/validation/readiness.ts:82\` | CLI validate | \`spec-readiness-gate.test.ts\` | 改判定语义 |

### 直接影响的文件

- \`src/core/spec/validation/readiness.ts\`: 第 5 判定语义改造
`;

const IMPACT_FILES_ONLY = `## Impact

### Impact Analysis

| 符号 | 位置 | 直接上游影响 | 波及的测试面 | 改动要求 |
| :--- | :--- | :--- | :--- | :--- |

### 直接影响的文件

- \`src/core/templates/divergence.ts\`: 改为镜头单一源
`;

const IMPACT_MISSING = `## Impact

### Impact Analysis

| 符号 | 位置 | 直接上游影响 | 波及的测试面 | 改动要求 |
| :--- | :--- | :--- | :--- | :--- |

### 直接影响的文件

- 待补充
`;

describe('影响面五维推理镜头', () => {
    it('五维定义与顺序固定', () => {
        expect(DIVERGENCE_LABELS).toEqual(['直接影响', '间接影响', '契约影响', '同类场景', '非功能影响']);
        expect(DIVERGENCE_DIMENSIONS).toHaveLength(5);
        expect(renderDivergenceDimensions()).toContain('| 直接影响 |');
    });

    it('Scenario: 五维作为推理镜头', () => {
        const section = renderDivergenceSection();
        // 不是独立制品：明确禁止独立段落
        expect(section).toContain('不新建独立段落');
        // 三个既有容器
        for (const target of IMPACT_LENS_TARGETS) {
            expect(section).toContain(target.container);
        }
        // 五维标签全部出现
        for (const label of DIVERGENCE_LABELS) {
            expect(section).toContain(label);
        }
    });

    it('Scenario: 结论无内容时不必留痕', () => {
        // 仅直接影响有承接，其余四维无条目 —— 判定仍 pass
        expect(findImpactHandoffGaps(proposal(IMPACT_OK))).toEqual([]);
        // 镜头协议明确不要求占位
        expect(DIVERGENCE_ANALYSIS_FULL).toContain('不必留痕占位');
    });

    it('Scenario: 维度留空即视为缺失（推理未完成需补齐）', () => {
        // 全占位视为无承接
        expect(findImpactHandoffGaps(proposal(IMPACT_MISSING))).toHaveLength(1);
    });

    it('Scenario: 无发散内容时显式声明（仅直接影响亦可 pass）', () => {
        expect(findImpactHandoffGaps(proposal(IMPACT_FILES_ONLY))).toEqual([]);
    });

    it('Scenario: 存量独立段静默忽略', () => {
        const raw = `## 需求发散

| 维度 | 条目 |
| :--- | :--- |
| 直接影响 | 旧段 |
`;
        // 旧段存在但 Impact 无承接 → 缺承接（说明旧段不被当作判定来源）
        expect(findImpactHandoffGaps(proposal(raw))).toHaveLength(1);
        // 旧段 + 有效承接 → pass，且不产生任何额外诊断
        const result = buildReadiness(model(proposal(`${raw}\n${IMPACT_OK}`), { created: '2099-01-01' }), {
            created: '2099-01-01',
        });
        expect(result.diagnostics.some((d) => d.code.includes('divergence'))).toBe(false);
    });

    it('代码围栏内的伪小节不被当作承接内容', () => {
        const fenced = ['## Impact', '', '```', `### ${IMPACT_HANDOFF_ANCHOR}`, '- 假条目', '```', ''].join('\n');
        expect(findImpactHandoffGaps(proposal(fenced))).toHaveLength(1);
    });

    it('占位字面量不计为承接', () => {
        expect(hasHandoffContent(`| — | — | — |`)).toBe(false);
        expect(hasHandoffContent(`- 待补充`)).toBe(false);
        expect(hasHandoffContent(`- 真实条目`)).toBe(true);
    });

    it('模板占位符（尖括号 / 反引号包裹）不计为承接', () => {
        // PROPOSAL_TEMPLATE 实际产出的占位形态
        expect(hasHandoffContent('| `<symbol>` | `<file:line>` | <调用方 / 依赖方> |')).toBe(false);
        expect(hasHandoffContent('- `<file-path>`: <变更说明>')).toBe(false);
        expect(hasHandoffContent('`<symbol>`')).toBe(false);
        // 真实条目仍判为承接
        expect(hasHandoffContent('| `buildReadiness` | `readiness.ts:82` |')).toBe(true);
        expect(hasHandoffContent('- `src/a.ts`: 改造判定')).toBe(true);
    });

    it('原样落模板不得通过就绪门（缺陷 1 回归）', () => {
        // 把 PROPOSAL_TEMPLATE 一字不改地当作 proposal —— 占位符未填，应判缺承接
        expect(findImpactHandoffGaps(proposal(PROPOSAL_TEMPLATE))).toHaveLength(1);
        const result = buildReadiness(model(proposal(PROPOSAL_TEMPLATE)), { created: '2099-01-01' });
        expect(result.checks.find((item) => item.id === 'divergence')?.status).toBe('fail');
        expect(result.diagnostics.some((d) => d.code === 'impact-handoff-missing')).toBe(true);
    });
});

function model(proposalValue: ParsedProposal | undefined, extra: { explorationRaw?: string } = {}): ParsedChange {
    return {
        changeName: 'demo',
        changeRoot: '/tmp/demo',
        specs: [],
        ...(proposalValue === undefined ? {} : { proposal: proposalValue }),
        ...extra,
        diagnostics: [],
        warnings: [],
    };
}

describe('就绪门第 5 判定（影响承接）', () => {
    it('Scenario: 新变更缺影响承接判 fail', () => {
        const result = buildReadiness(model(proposal(IMPACT_MISSING)), { created: '2099-01-01' });
        const check = result.checks.find((item) => item.id === 'divergence');
        expect(check?.status).toBe('fail');
        expect(check?.label).toBe('影响承接');
        expect(result.valid).toBe(false);
        expect(result.diagnostics.some((d) => d.code === 'impact-handoff-missing')).toBe(true);
    });

    it('Scenario: 新变更缺发散段判 fail（旧场景名保留）', () => {
        const result = buildReadiness(model(undefined), { created: '2099-01-01' });
        const check = result.checks.find((item) => item.id === 'divergence');
        expect(check?.status).toBe('fail');
        expect(result.diagnostics.some((d) => d.code === 'impact-handoff-missing')).toBe(true);
    });

    it('Scenario: 存量变更缺承接不阻断', () => {
        const result = buildReadiness(model(proposal(IMPACT_MISSING)), { created: '2020-01-01' });
        const check = result.checks.find((item) => item.id === 'divergence');
        expect(check?.status).toBe('skipped');
        expect(result.legacyWarnings.some((d) => d.code === 'impact-handoff-missing-legacy')).toBe(true);
        expect(result.valid).toBe(true);
    });

    it('Scenario: 存量变更缺发散段不阻断（旧场景名保留）', () => {
        const result = buildReadiness(model(undefined), { created: '2020-01-01' });
        const check = result.checks.find((item) => item.id === 'divergence');
        expect(check?.status).toBe('skipped');
        expect(result.legacyWarnings.some((d) => d.code === 'impact-handoff-missing-legacy')).toBe(true);
    });

    it('Scenario: 五维齐备判 pass', () => {
        const result = buildReadiness(model(proposal(IMPACT_OK)), { created: '2099-01-01' });
        expect(result.checks.find((item) => item.id === 'divergence')?.status).toBe('pass');
    });

    it('Scenario: 判定 id 保持稳定', () => {
        const result = buildReadiness(model(proposal(IMPACT_OK)), { created: '2099-01-01' });
        expect(result.checks.map((item) => item.id)).toEqual([
            'structure', 'coverage', 'anchors', 'capabilities', 'divergence', 'project-grounding',
        ]);
        expect(result.checks.find((item) => item.id === 'divergence')?.label).toBe('影响承接');
    });

    it('skip_specs / legacyJson 不影响本判定（proposal 缺失按 fail-safe 判 fail）', () => {
        const result = buildReadiness(model(undefined), {
            created: '2099-01-01',
            skipSpecs: true,
            legacyJson: true,
        });
        // 本判定不豁免：proposal 缺失按 fail-safe 判 fail（与改造前一致）
        expect(result.checks.find((item) => item.id === 'divergence')?.status).toBe('fail');
    });

    it('Scenario: 就绪门不含语义判定', () => {
        const p = proposal(IMPACT_OK);
        const first = buildReadiness(model(p), { created: '2099-01-01' });
        const again = buildReadiness(model(p), { created: '2099-01-01' });
        expect(again.checks).toEqual(first.checks);
    });

    it('D1-D10 维度编号与阈值不变（不因本判定扩张）', async () => {
        const checklist = await import('../src/core/templates/verify-checklist.js');
        const text = checklist.renderVerifyChecklist();
        expect(text).toContain('D1');
        expect(text).toContain('D10');
        expect(text).toContain('B7');
        expect(text).toContain('90%');
    });
});

describe('影响面镜头的产出时机与呈现', () => {
    it('Scenario: 影响面推理不产独立段', () => {
        const template = getSkillTemplates().find(({ template: t }) => t.name === 'iagent_spec_explore')!.template;
        const main = template.instructions;
        expect(main).not.toContain('1.5.6');
        expect(main).not.toContain('## 需求发散');
        expect(main).toContain('## 影响面推理镜头');
        expect(skillText('iagent_spec_explore')).not.toContain('1.5.6');
    });

    it('Scenario: 合并呈现不新增停点', () => {
        const text = skillText('iagent_spec_explore');
        expect(text).toContain('不新增用户停顿');
        expect(text).toContain('探索阶段仍只有 1 个流程级阻塞门');
    });

    it('Scenario: 修改流程图后重新评估', () => {
        expect(skillText('iagent_spec_explore')).toContain('重新评估');
    });

    it('Scenario: 存量独立段静默忽略（探索侧）', () => {
        const text = skillText('iagent_spec_explore');
        expect(text).toContain('存量');
        expect(text).toContain('忽略');
    });

    it('协议正文下沉 references（主文件只留指针）', () => {
        const template = getSkillTemplates().find(({ template: t }) => t.name === 'iagent_spec_explore')!.template;
        const ref = (template.references ?? []).find((r) => r.path === 'references/divergence-analysis.md');
        expect(ref).toBeDefined();
        expect(ref!.content).toBe(DIVERGENCE_ANALYSIS_FULL);
        expect(template.instructions).toContain('references/divergence-analysis.md');
        expect(template.instructions).not.toContain(renderDivergenceDimensions());
    });
});

describe('影响承接的消费承接', () => {
    it('Scenario: propose 产出影响承接', () => {
        const text = skillText('iagent_spec_propose');
        expect(text).toContain(`### ${IMPACT_HANDOFF_ANCHOR}`);
        expect(text).toContain(`### ${IMPACT_FILES_ANCHOR}`);
        expect(PROPOSAL_TEMPLATE).toContain(`### ${IMPACT_HANDOFF_ANCHOR}`);
        expect(PROPOSE_SELF_CHECK_ITEMS.join()).toContain('影响承接');
    });

    it('Scenario: propose 产出承接表（位置约束）', () => {
        expect(PROPOSAL_TEMPLATE).not.toContain('需求发散承接');
        const template = getSkillTemplates().find(({ template: t }) => t.name === 'iagent_spec_propose')!.template;
        // 允许出现「禁止另建」的否定式表述，但不得把旧小节作为产出位置
        expect(template.instructions).toContain('MUST NOT 另建');
        expect(template.instructions).not.toContain('下产出 `### 需求发散承接`');
    });

    it('Scenario: Phase 2.0 一次广查询（workflow 与 auto-workflow 一致）', () => {
        for (const name of ['iagent_workflow', 'iagent_auto_workflow']) {
            const text = skillText(name);
            expect(text, `${name} 缺一次广查询约束`).toContain('一次广查询');
            expect(text, `${name} 缺禁止逐维查询`).toContain('MUST NOT 为每个维度单独发起查询');
            expect(text, `${name} 缺影响承接`).toContain(IMPACT_HANDOFF_ANCHOR);
        }
    });

    it('Scenario: Phase 2.0 一次广查询（消费承接口径）', () => {
        for (const name of ['iagent_workflow', 'iagent_auto_workflow']) {
            const text = skillText(name);
            expect(text).toContain('MUST NOT 为每个维度单独发起查询');
            expect(text).toContain('Grep');
        }
    });

    it('Scenario: debug 需求面扩展信号', () => {
        const text = skillText('iagent_debug');
        expect(text).toContain('需求面扩展');
        expect(text).toContain('超出');
    });

    it('Scenario: debug 需求面扩展信号（消费承接口径）', () => {
        const text = skillText('iagent_debug');
        expect(text).toContain(IMPACT_HANDOFF_ANCHOR);
        expect(text).not.toContain('### 需求发散承接');
    });
});

describe('影响承接判定的表头识别（回归）', () => {
    it('英文表头不被当作承接条目', () => {
        const raw = [
            '## Impact',
            '',
            '### Impact Analysis',
            '',
            '| Symbol | Location | Impact |',
            '| :--- | :--- | :--- |',
            '',
        ].join('\n');
        expect(hasHandoffContent(
            // 直接取小节正文验证
            raw.split('### Impact Analysis')[1],
        )).toBe(false);
    });

    it('表头下方有真实条目时判有承接', () => {
        const raw = [
            '',
            '| Symbol | Location |',
            '| :--- | :--- |',
            '| `a` | `src/a.ts:1` |',
            '',
        ].join('\n');
        expect(hasHandoffContent(raw)).toBe(true);
    });
});
