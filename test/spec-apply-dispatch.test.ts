/**
 * apply 条件多 agent 派发与并行安全边界。
 *
 * 覆盖能力 `apply-scheduling`：
 * - 条件多 agent 派发与 fail-safe 降级（4 Scenario）
 * - 批内并行写入的安全边界（2 Scenario）
 * - spec-apply 正文消费 batchPlan 与派发协议（spec-workflow-skills）
 */

import { describe, it, expect } from 'vitest';
import { getSkillTemplates } from '../src/core/templates/index.js';
import { getSpecApplyChangeSkillTemplate } from '../src/core/templates/workflows/spec-apply.js';
import { SUBAGENT_DISPATCH } from '../src/core/templates/tool-whitelist.js';

function body(commandId: string): string {
    const entry = getSkillTemplates().find((item) => item.commandId === commandId);
    if (!entry) throw new Error(`技能模板缺失：${commandId}`);
    return entry.template.instructions;
}

const applySkill = getSpecApplyChangeSkillTemplate();
// 批调度细则下沉 references/batch-scheduling.md；正文与引用合并断言
const APPLY = [applySkill.instructions, ...(applySkill.references ?? []).map((ref) => ref.content)].join('\n');

describe('条件多 agent 派发与 fail-safe 降级', () => {
    it('Scenario: 三条件满足时按单元派发', () => {
        expect(APPLY).toContain('宿主协商声明 `delegate`');
        expect(APPLY).toContain('本批单元数 ≥ 3');
        expect(APPLY).toContain('两两不相交');
        expect(APPLY).toContain('Stage Envelope');
        expect(APPLY).toContain('<task id> | <status> | <output file> | <public signature>');
    });

    it('Scenario: 条件不满足回退内联', () => {
        expect(APPLY).toContain('任一不满足');
        expect(APPLY).toContain('立即回退内联');
    });

    it('Scenario: 派发失败回退内联（MUST NOT 重试派发）', () => {
        expect(APPLY).toContain('MUST NOT 重试派发');
        expect(APPLY).toContain('降级原因');
    });

    it('Scenario: 派发关闭时纯内联', () => {
        expect(APPLY).toContain('maxParallelSubagents');
        expect(APPLY).toContain('缺省 1');
        expect(APPLY).toContain('完全不派发');
    });

    it('allowedTools 含 SUBAGENT_DISPATCH（正文确有派发段）', () => {
        const skill = getSpecApplyChangeSkillTemplate();
        expect(skill.allowedTools).toContain(SUBAGENT_DISPATCH);
        expect(APPLY).toContain('派发子代理');
    });
});

describe('批内并行写入的安全边界', () => {
    it('Scenario: 不同文件同回合写', () => {
        expect(APPLY).toContain('写不同文件的任务 MAY 在同一回合发起');
        expect(APPLY).toContain('MUST NOT 声称这是独立上下文的并行实现');
    });

    it('Scenario: 同文件强制串行', () => {
        expect(APPLY).toContain('写同一文件的任务 MUST 串行');
        expect(APPLY).toContain('批前重叠检查');
    });
});

describe('spec-apply 消费确定性 batchPlan', () => {
    it('Scenario: 消费确定性 batchPlan', () => {
        expect(APPLY).toContain('batchPlan');
        expect(APPLY).toContain('MUST NOT 由 AI 从 design 文本另行推断');
        expect(APPLY).toContain('batchPlan 缺失');
    });

    it('配置载体为 .iagent/config.yaml（旧位置弃用）', () => {
        expect(APPLY).toContain('权威载体：`.iagent/config.yaml` 的 `apply:` 段');
        expect(APPLY).toContain('openspec/config.yaml` 的同名字段不再生效');
    });

    it('默认内联、条件派发', () => {
        expect(APPLY).toContain('默认由主 agent 内联');
        expect(APPLY).toContain('条件派发');
    });

    it('共享资源协议与 auto-mode 仍生效（既有 Scenario 回归）', () => {
        expect(APPLY).toContain('handoff 包');
        expect(APPLY).toContain('apply-progress.md');
        expect(APPLY).toContain('auto-mode=true');
    });
});
