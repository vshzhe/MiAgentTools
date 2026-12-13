/**
 * 内审收敛断言：verify-proposal 收敛为语义评分层、proposal-review 不重复量化评分。
 *
 * 覆盖能力 `spec-verify-proposal` 的两条新增 Requirement 的全部 Scenario。
 */

import { describe, it, expect } from 'vitest';
import { getSpecVerifyProposalSkillTemplate } from '../src/core/templates/workflows/spec-verify-proposal.js';
import { getProposalReviewSkillTemplate } from '../src/core/templates/workflows/proposal-review.js';

function allText(skill: { instructions: string; references?: Array<{ content: string }> }): string {
    return [skill.instructions, ...(skill.references ?? []).map((ref) => ref.content)].join('\n');
}

describe('提案验证门收敛为语义评分层', () => {
    const verify = getSpecVerifyProposalSkillTemplate();
    const body = allText(verify);

    it('Scenario: 消费 CLI 确定性结论', () => {
        expect(body).toContain('确定性判定（下沉 CLI，强制）');
        expect(body).toContain('iagent spec validate --ready --json');
        expect(body).toContain('iagent spec conformance --change <name> --json');
        expect(body).toContain('MUST NOT 重新实现');
    });

    it('Scenario: 确定性结论优先于语义', () => {
        expect(body).toContain('以 CLI 确定性结论为准');
        expect(body).toContain('WARN 列出冲突项与证据');
    });

    it('Scenario: 阈值来自单一源', () => {
        // 阈值经插值渲染：正文出现 90% 来自 VERIFY_THRESHOLD
        expect(body).toContain('≥90%');
        // 结构判定细则下沉，不再罗列锚点匹配表
        expect(body).not.toContain('影响面制品存在性判定（条件检查点，流程节点 N3）');
    });

    it('保留语义评分维度（D1-D5 + 条件维度）', () => {
        expect(body).toContain('### Dimension 1: 需求覆盖');
        expect(body).toContain('### Dimension 5: 待办消解');
        expect(body).toContain('D6-D10');
    });
});

describe('proposal-review 深度复查不重复量化评分', () => {
    const review = getProposalReviewSkillTemplate();
    const body = allText(review);

    it('Scenario: 消费 verify-proposal 报告', () => {
        expect(body).toContain('reportPath');
        expect(body).toContain('iagent_spec_verify_proposal');
        expect(body).toContain('dependsOn');
    });

    it('Scenario: 无独立评分阶段', () => {
        // Phase 8 改为「评分结论消费」，不再定义维度评分表 / 总分公式
        expect(body).not.toContain('## Phase 8: 量化评分');
        expect(body).toContain('MUST NOT 自行计算 D1-DN 量化评分');
        // 旧评分表头已移除
        expect(body).not.toContain('| 检查维度 | 场景覆盖率 | 合规性评分 | 关键遗漏 |');
    });

    it('Scenario: 报告缺失时降级', () => {
        expect(body).toContain('报告缺失 / 不可读 → 退化为独立全量语义复查并记 WARN');
        expect(body).toContain('MUST NOT 伪造量化评分结论');
    });
});
