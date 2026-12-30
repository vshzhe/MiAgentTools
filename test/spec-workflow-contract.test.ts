/**
 * 变更流水线模板契约：门由运行记录授权，阶段不接收跳过参数。
 */

import { describe, it, expect } from 'vitest';
import { getSkillTemplates } from '../src/core/templates/index.js';
import { renderDelegationModeContract } from '../src/core/host-orchestration/delegation-contract.js';

function body(commandId: string): string {
    const entry = getSkillTemplates().find((item) => item.commandId === commandId);
    if (!entry) {
        throw new Error(`技能模板缺失：${commandId}`);
    }
    return entry.template.instructions;
}

describe('门授权退出调用参数', () => {
    it('编排器、实现与归档入口不再携带跳过参数或旧门账本', () => {
        for (const id of ['workflow', 'auto-workflow', 'spec-apply', 'spec-archive', 'spec-verify']) {
            const text = body(id);
            expect(text, id).not.toContain('gate-skip');
            expect(text, id).not.toContain('auto-mode');
            expect(text, id).not.toContain('## 已确认门');
        }
    });

    it('委托契约只描述执行归属，并指向运行记录检查', () => {
        const text = renderDelegationModeContract();
        expect(text).not.toContain('gate-skip');
        expect(text).not.toContain('auto-mode');
        expect(text).toContain('gate-check');
        expect(text).toContain('不豁免任何确认门');
    });

    it('spec-apply 通过 gate-check 检查设计确认，并在未授权时等待用户', () => {
        const text = body('spec-apply');
        expect(text).toContain('iagent spec run gate-check --run <id> --stage apply --gate design-confirmation');
        expect(text).toContain('allowed=false');
        expect(text).toContain('iagent spec run approve');
        expect(text).toContain('不得通过任何跳过参数绕过本门');
    });

    it('workflow 在确认实现桥后写运行审批并进入 apply', () => {
        const text = body('workflow');
        expect(text).toContain('iagent spec run approve --run <id> --stage apply --gate implementation-bridge');
        expect(text).toContain('iagent spec run approve --run <id> --stage apply --gate design-confirmation');
        expect(text).toContain('iagent spec run enter --run <id> --stage apply');
        expect(text).toContain('run=<id>');
    });

    it('auto-workflow 只预授权例行设计门，归档确认仍逐次取得', () => {
        const text = body('auto-workflow');
        expect(text).toContain('设计确认由自动策略在阶段内 `gate-check` 时留下审批');
        expect(text).toContain('iagent spec run approve --run <id> --stage archive --gate archive-confirmation');
        expect(text).toContain('iagent spec run enter --run <id> --stage archive');
    });

    it('两个编排入口与实现阶段都带运行记录协议', () => {
        for (const id of ['workflow', 'auto-workflow']) {
            const text = body(id);
            expect(text).toContain('iagent spec run start --workflow');
            expect(text).toContain('iagent spec run exec');
            expect(text).toContain('运行记录是状态、审批与引用源');
        }
    });
});

describe('阶段 Input 与委派语义', () => {
    it('spec-explore 的 Input 声明委托模式，但不再声明跳过门', () => {
        const text = body('spec-explore');
        expect(text).toContain('mode=interactive|delegated');
        expect(text).not.toContain('gate-skip=design-confirmation');
    });

    it('spec-propose 保留委托模式的抑制停点与结构化回执语义', () => {
        const text = body('spec-propose');
        expect(text).toContain('mode=delegated');
        expect(text).toContain('exploration-file=<path>');
        expect(text).toContain('结构化回执');
    });

    it('spec-apply 保留确定性 batchPlan 与共享资源约束', () => {
        const text = body('spec-apply');
        expect(text).toContain('iagent spec instructions apply --json');
        expect(text).toContain('batchPlan');
        expect(text).toContain('共享资源协议');
        expect(text).toContain('MUST NOT 由 AI 从 design 文本另行推断');
    });

    it('实现与归档仍由编排器调用，而不是重写其协议', () => {
        const workflow = body('workflow');
        expect(workflow).toContain('iagent_spec_apply');
        expect(workflow).toContain('iagent_spec_archive');
        const auto = body('auto-workflow');
        expect(auto).toContain('iagent_spec_apply');
        expect(auto).toContain('iagent_spec_archive');
    });

    it('debug 与 migration 也以运行记录推进阶段与门', () => {
        const debug = body('debug');
        expect(debug).toContain('iagent spec run start --workflow debug');
        expect(debug).toContain('run enter --stage investigate');
        expect(debug).toContain('run enter --stage fix');
        expect(debug).toContain('run enter --stage verify-close');
        expect(debug).toContain('diagnostic-confirmation');
        expect(debug).toContain('fix-option-confirmation');

        const migration = body('migration');
        expect(migration).toContain('iagent spec run start --workflow migration');
        expect(migration).toContain('run enter --stage source-scan');
        expect(migration).toContain('run enter --stage implement-and-check');
        expect(migration).toContain('implementation-bridge');
        expect(migration).toContain('set-change');
    });

    it('归档确认门保留不可跳过语义', () => {
        const text = body('spec-archive');
        expect(text).toContain('推送确认门');
        expect(text).toContain('不可豁免');
        expect(text).not.toContain('gate-skip');
    });
});
