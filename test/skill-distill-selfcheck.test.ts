/**
 * 蒸馏协议常量的正文断言（`skill-self-check` 的模板侧约定）。
 *
 * 这些常量是三个模板的**单一源文本**，断言其正文含关键语义，
 * 防止后续编辑悄悄删掉自校验或修复循环的某条分支。
 */

import { describe, it, expect } from 'vitest';
import {
    SKILL_DISTILL_SCORE_REPORT,
    SKILL_DISTILL_SELFCHECK_LOOP,
    SKILL_DISTILL_SELFCHECK_RULE,
} from '../src/core/templates/skill-distill.js';
import { getSkillTemplates } from '../src/core/templates/index.js';
import { SCORE_THRESHOLD } from '../src/core/skill-score.js';
import { VERIFY_THRESHOLD } from '../src/core/templates/verify-checklist.js';

/** 取某技能的正文（不含 frontmatter 的部分即可，整份含也行） */
function bodyOf(skillName: string): string {
    const found = getSkillTemplates().find(({ template }) => template.name === skillName);
    expect(found, `未找到模板 ${skillName}`).toBeDefined();
    return found?.template.instructions ?? '';
}

describe('自校验协议常量', () => {
    it('含四项核验的全部名称', () => {
        for (const keyword of ['计数声明核对', '锚点内容核对', '覆盖矩阵一致性', '负向断言反向核实']) {
            expect(SKILL_DISTILL_SELFCHECK_RULE).toContain(keyword);
        }
    });

    it('阈值与 VERIFY_THRESHOLD 一致（不另立第二个数字）', () => {
        expect(SCORE_THRESHOLD).toBe(VERIFY_THRESHOLD);
        expect(SKILL_DISTILL_SELFCHECK_RULE).toContain('90');
        expect(SKILL_DISTILL_SELFCHECK_RULE).toContain('VERIFY_THRESHOLD');
    });

    it('声明依赖目录排除', () => {
        expect(SKILL_DISTILL_SELFCHECK_RULE).toContain('.venv');
        expect(SKILL_DISTILL_SELFCHECK_RULE).toContain('site-packages');
    });

    it('声明 skipped 不进分母、全 skipped 不得报 100', () => {
        expect(SKILL_DISTILL_SELFCHECK_RULE).toContain('skipped');
        expect(SKILL_DISTILL_SELFCHECK_RULE).toMatch(/MUST NOT 报 100/);
    });

    it('声明自校验不修改产物', () => {
        expect(SKILL_DISTILL_SELFCHECK_RULE).toMatch(/MUST NOT 修改产物/);
    });
});

describe('修复循环协议常量', () => {
    it('只重蒸馏失败维度', () => {
        expect(SKILL_DISTILL_SELFCHECK_LOOP).toContain('只重蒸馏失败维度');
        expect(SKILL_DISTILL_SELFCHECK_LOOP).toMatch(/MUST NOT 触碰得分已达标的维度/);
    });

    it('轮次上限 3 且保留最高分', () => {
        expect(SKILL_DISTILL_SELFCHECK_LOOP).toContain('轮次上限 3');
        expect(SKILL_DISTILL_SELFCHECK_LOOP).toContain('得分最高');
    });

    it('全部达标即直通，不进循环', () => {
        expect(SKILL_DISTILL_SELFCHECK_LOOP).toContain('全部达标即直通');
    });

    it('禁止通过放宽检查项凑分', () => {
        expect(SKILL_DISTILL_SELFCHECK_LOOP).toMatch(/MUST NOT 通过放宽检查项/);
    });

    it('缺陷清单覆盖四类缺陷的修法', () => {
        for (const kind of ['count-mismatch', 'anchor-content', 'coverage-missing', 'negative-assertion']) {
            expect(SKILL_DISTILL_SELFCHECK_LOOP).toContain(kind);
        }
    });
});

describe('评分报告协议常量', () => {
    it('要求逐维度给出评分与缺陷明细', () => {
        expect(SKILL_DISTILL_SCORE_REPORT).toContain('评分');
        expect(SKILL_DISTILL_SCORE_REPORT).toContain('缺陷');
    });

    it('要求记录多轮修复的轮次', () => {
        expect(SKILL_DISTILL_SCORE_REPORT).toContain('轮次');
    });
});

describe('三个消费模板均插值自校验协议', () => {
    const cases = ['iagent_project_skill_gen', 'iagent_frontend_skill_gen', 'iagent_backend_skill_gen'];

    it.each(cases)('%s 正文含自校验、修复循环与评分报告', (skillName) => {
        const body = bodyOf(skillName);
        expect(body).toContain('生成后自校验');
        expect(body).toContain('缺陷驱动的修复循环');
        expect(body).toContain('自校验报告');
    });

    it.each(cases)('%s 正文含阈值 90', (skillName) => {
        expect(bodyOf(skillName)).toContain('90');
    });
});
