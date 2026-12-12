/**
 * 既有契约不变回归（变更 upgrade-review-multistage-dimensions）。
 *
 * 锁定硬约束：D1-D10 / 90% 阈值 / 总分公式不变、verify-checklist 变体不变、
 * 技能总数 23、无审查配置段、skill-coverage 8 维未合并、白名单未扩大、
 * 报告与模板不含凭据值或可复现攻击载荷。
 */

import { describe, it, expect } from 'vitest';
import {
    VERIFY_DIMENSIONS,
    VERIFY_THRESHOLD,
    VERIFY_SCORE_FORMULA,
    VERIFY_BOUNDARY_RULES,
    PROPOSE_SELF_CHECK_ITEMS,
    renderVerifyChecklist,
} from '../src/core/templates/verify-checklist.js';
import { SKILL_DIMENSIONS } from '../src/core/skill-coverage.js';
import { getSkillTemplates } from '../src/core/templates/index.js';
import { getReviewSkillTemplate } from '../src/core/templates/workflows/review.js';
import { getProposalReviewSkillTemplate } from '../src/core/templates/workflows/proposal-review.js';

describe('验证体系不变', () => {
    it('D1-D10 维度编号与名称不变', () => {
        expect(VERIFY_DIMENSIONS.map((d) => d.id)).toEqual(['D1', 'D2', 'D3', 'D4', 'D5', 'D6-D10']);
        expect(VERIFY_DIMENSIONS.map((d) => d.label)).toEqual([
            '需求覆盖',
            '技术一致性',
            '任务完整性',
            '边界覆盖',
            'Pending 解决',
            '条件维度',
        ]);
    });

    it('90% 阈值与总分公式不变', () => {
        expect(VERIFY_THRESHOLD).toBe(90);
        expect(VERIFY_SCORE_FORMULA).toBe(
            'Overall Score = (D1 + D2 + D3 + D4 + D5 + sum(triggered D6-D10)) / (5 + triggered_count)',
        );
    });

    it('B1-B7 边界清单条数不变', () => {
        expect(VERIFY_BOUNDARY_RULES).toHaveLength(7);
        expect(VERIFY_BOUNDARY_RULES[0]).toContain('B1');
        expect(VERIFY_BOUNDARY_RULES[6]).toContain('B7');
    });

    it('propose 自检项含六条确定性判据', () => {
        expect(PROPOSE_SELF_CHECK_ITEMS).toHaveLength(6);
    });

    it('两种变体渲染均可调用且含各自标题', () => {
        expect(renderVerifyChecklist()).toContain('D1-D10');
        expect(renderVerifyChecklist({ variant: 'propose-selfcheck' })).toContain('压缩自检清单');
    });
});

describe('项目技能蒸馏维度未合并', () => {
    it('skill-coverage 保持 8 维', () => {
        expect(SKILL_DIMENSIONS).toHaveLength(8);
        expect(SKILL_DIMENSIONS).toEqual([
            'domain',
            'architecture',
            'data-contracts',
            'frontend',
            'service',
            'integration',
            'testing',
            'build-release',
        ]);
    });

    it('审查维度 id（R1-R9）与项目技能维度 id 不重叠', () => {
        const reviewIds = ['R1', 'R2', 'R3', 'R4', 'R5', 'R6', 'R7', 'R8', 'R9'];
        for (const id of reviewIds) {
            expect(SKILL_DIMENSIONS as readonly string[]).not.toContain(id);
        }
    });
});

describe('技能集合不变', () => {
    it('技能总数为 23', () => {
        expect(getSkillTemplates()).toHaveLength(23);
    });

    it('审查相关技能仍只有一个（iagent_review）', () => {
        const names = getSkillTemplates().map((s) => s.template.name);
        expect(names.filter((name) => name.includes('review'))).toEqual(['iagent_proposal_review', 'iagent_review']);
        expect(names.filter((name) => name === 'iagent_review')).toHaveLength(1);
    });
});

describe('白名单与安全边界', () => {
    const review = getReviewSkillTemplate();

    it('review 白名单未扩大', () => {
        expect(review.allowedTools).toBe(
            'Bash(iagent:*), Bash(git diff:*), Bash(git log:*), Bash(git status:*), Read, Glob, Grep',
        );
        expect(review.allowedTools).not.toContain('Bash(*)');
        expect(review.allowedTools).not.toMatch(/(^|,)\s*\*(,|$)/);
    });

    it('proposal-review 白名单未新增宽授权', () => {
        const pr = getProposalReviewSkillTemplate();
        expect(pr.allowedTools ?? '').not.toContain('Bash(*)');
    });

    it('review 正文禁止写入凭据值与可复现攻击载荷', () => {
        expect(review.instructions).toContain('MUST NOT 写入凭据值');
        expect(review.instructions).toContain('MUST NOT 写入可直接复现的攻击载荷');
    });

    it('review 的维度细则 references 亦含安全边界', () => {
        const ref = review.references?.find((r) => r.path === 'references/review-dimensions.md');
        expect(ref).toBeDefined();
        expect(ref!.content).toContain('可直接复现的攻击载荷');
    });

    it('正文与 references 不含明文口令 / 令牌样例', () => {
        const texts = [review.instructions, ...(review.references ?? []).map((r) => r.content)];
        for (const text of texts) {
            expect(text).not.toMatch(/password\s*=\s*['"][^'"]+['"]/i);
            expect(text).not.toMatch(/token\s*=\s*['"][^'"]{8,}['"]/i);
        }
    });
});

describe('既有审查步骤保留', () => {
    const review = getReviewSkillTemplate().instructions;

    it('变更关联检测与提案↔实现一致性检查均保留', () => {
        expect(review).toContain('变更关联检测');
        expect(review).toContain('提案与实现一致性检查');
        expect(review).toContain('结构层证据缺失');
    });

    it('叙事定位与 NOT for 排歧保留', () => {
        const description = getReviewSkillTemplate().description;
        expect(description).toContain('NOT for');
        expect(description).toContain('iagent_proposal_review');
    });
});
