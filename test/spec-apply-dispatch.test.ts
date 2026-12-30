/**
 * apply 条件多 agent 派发与并行安全边界。
 *
 * 新约束：同批写集不交由调度器保证；并行派发还必须有隔离工作区。
 */

import { describe, it, expect } from 'vitest';
import { getSpecApplyChangeSkillTemplate } from '../src/core/templates/workflows/spec-apply.js';
import { SUBAGENT_DISPATCH } from '../src/core/templates/tool-whitelist.js';

const applySkill = getSpecApplyChangeSkillTemplate();
const APPLY = [applySkill.instructions, ...(applySkill.references ?? []).map((ref) => ref.content)].join('\n');

describe('条件多 agent 派发与 fail-safe 降级', () => {
    it('Scenario: 具备宿主能力、配置和隔离工作区时才按单元派发', () => {
        expect(APPLY).toContain('宿主声明 `delegate`');
        expect(APPLY).toContain('apply.maxParallelSubagents` 大于 1');
        expect(APPLY).toContain('每个单元都能建立隔离工作区');
        expect(APPLY).toContain('workspace create');
        expect(APPLY).toContain('Stage Envelope');
        expect(APPLY).toContain('<task id> | <status> | <output file> | <public signature>');
    });

    it('Scenario: 任一条件不满足、整合冲突或回执不完整时回退内联', () => {
        expect(APPLY).toContain('任一条件不满足');
        expect(APPLY).toContain('整合冲突');
        expect(APPLY).toContain('立即回退内联');
        expect(APPLY).toContain('MUST NOT 在同一工作区并发写入');
    });

    it('Scenario: 派发关闭时纯内联', () => {
        expect(APPLY).toContain('maxParallelSubagents');
        expect(APPLY).toContain('缺省 1');
        expect(APPLY).toContain('纯内联');
    });

    it('allowedTools 含 SUBAGENT_DISPATCH', () => {
        expect(applySkill.allowedTools).toContain(SUBAGENT_DISPATCH);
        expect(APPLY).toContain('派发子代理');
    });
});

describe('并行写入的安全边界', () => {
    it('Scenario: 写集冲突通过批次先后解决，不放在同批', () => {
        expect(APPLY).toContain('写集冲突');
        expect(APPLY).toContain('写集两两不交');
        expect(APPLY).not.toContain('同批但串行');
    });

    it('Scenario: 无写集任务独占，不能与其他任务并行', () => {
        expect(APPLY).toContain('无写集合的任务按独占处理');
        expect(APPLY).toContain('独占或单任务批');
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

    it('默认内联、隔离是派发前提', () => {
        expect(APPLY).toContain('默认由主 agent 内联');
        expect(APPLY).toContain('隔离条件');
    });

    it('共享资源协议仍生效，跳过参数已退出正文', () => {
        expect(APPLY).toContain('handoff 包');
        expect(APPLY).toContain('apply-progress.md');
        expect(APPLY).not.toContain('auto-mode');
        expect(APPLY).not.toContain('gate-skip');
    });
});
