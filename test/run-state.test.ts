import { describe, expect, it } from 'vitest';
import {
    approveGate,
    attachBranchReference,
    attachHandoffReference,
    authorizeStageGate,
    cancelRun,
    completeStage,
    createRun,
    enterStage,
    listOutstandingGates,
    recordAssertion,
    recordCommandEvidence,
    setGateCondition,
    summarizeOutput,
    type RunContext,
} from '../src/core/pipeline/run-state.js';

const at = (second: number, targetFingerprint: string | undefined = 'fp-a'): RunContext => ({
    now: new Date(`2026-01-01T00:00:${String(second).padStart(2, '0')}Z`),
    targetFingerprint,
});

function start(
    profile: 'guided' | 'auto' = 'guided',
    workflowId = 'workflow'
) {
    return createRun({ workflowId, changeName: 'demo', profile });
}

function pass(record: ReturnType<typeof start>, stage: string, sec: number) {
    const entered = enterStage(record, stage, at(sec));
    return completeStage(entered, stage, 'passed', at(sec + 1));
}

function applyEvidence(record: ReturnType<typeof start>, sec: number, fp = 'fp-a') {
    let next = recordCommandEvidence(record, 'apply', ['compile'], 0, 'ok', at(sec, fp), 'compile');
    next = recordCommandEvidence(next, 'apply', ['test'], 0, 'ok', at(sec, fp), 'test');
    return next;
}

describe('运行状态', () => {
    it('创建记录时阶段来自工作流定义且初始无活动阶段', () => {
        const record = start();
        expect(record.stages.map((stage) => stage.id)).toEqual([
            'explore',
            'propose',
            'verify',
            'apply',
            'archive',
        ]);
        expect(record.currentStage).toBeNull();
        expect(record.status).toBe('active');
    });

    it('未通过前序阶段时不能进入后续阶段', () => {
        const record = start();
        expect(() => enterStage(record, 'propose', at(1))).toThrow(/explore/);
    });

    it('失败阶段可以重试，已通过阶段不能重入', () => {
        let record = enterStage(start(), 'explore', at(1));
        record = completeStage(record, 'explore', 'failed', at(2));
        expect(record.stages[0].status).toBe('failed');
        record = enterStage(record, 'explore', at(3));
        expect(record.stages[0].attempts).toBe(2);
        record = completeStage(record, 'explore', 'passed', at(4));
        expect(record.stages[0].status).toBe('passed');
        expect(() => enterStage(record, 'explore', at(5))).toThrow(/已通过/);
    });

    it('退出门未确认时阻塞推进，确认后放行', () => {
        const passedExplore = pass(start(), 'explore', 1);
        expect(() => enterStage(passedExplore, 'propose', at(5))).toThrow(
            /flow-final-confirmation/
        );
        const approved = approveGate(
            passedExplore,
            { gateId: 'flow-final-confirmation', stageId: 'explore', reason: 'scope ok' },
            at(5)
        );
        expect(enterStage(approved, 'propose', at(6)).currentStage).toBe('propose');
    });

    it('审批绑定目标指纹，制品变化后旧审批失效', () => {
        const passedExplore = pass(start(), 'explore', 1);
        const approved = approveGate(
            passedExplore,
            { gateId: 'flow-final-confirmation', stageId: 'explore' },
            { ...at(3), targetFingerprint: 'fp-a' }
        );
        const changed: RunContext = { ...at(4), targetFingerprint: 'fp-b' };
        expect(() => enterStage(approved, 'propose', changed)).toThrow(/尚未确认/);
        expect(listOutstandingGates(approved, changed)[0]?.gateId).toBe(
            'flow-final-confirmation'
        );
    });

    it('进入门在进入阶段前校验，安全门不能由自动策略预授权', () => {
        let record = start('auto');
        record = pass(record, 'explore', 1);
        record = approveGate(
            record,
            { gateId: 'flow-final-confirmation', stageId: 'explore' },
            at(3)
        );
        record = pass(record, 'propose', 4);
        record = pass(record, 'verify', 7);
        expect(() => enterStage(record, 'apply', at(9))).toThrow(/implementation-bridge/);

        // 直接推进到归档前也无法靠 auto 策略越过 archive-confirmation
        record = approveGate(
            record,
            { gateId: 'implementation-bridge', stageId: 'apply' },
            at(9)
        );
        record = enterStage(record, 'apply', at(10));
        record = applyEvidence(record, 10);
        record = completeStage(
            authorizeStageGate(record, 'apply', 'design-confirmation', at(10)).record,
            'apply',
            'passed',
            at(11)
        );
        expect(() => enterStage(record, 'archive', at(15))).toThrow(/archive-confirmation/);
    });

    it('只有 CLI 观察到的证据与断言分开保存，命令摘要不含常见凭据', () => {
        let record = enterStage(start(), 'explore', at(1));
        record = recordCommandEvidence(
            record,
            'explore',
            ['demo'],
            0,
            'token=abc123\nAuthorization: Bearer ghp_abcdefghijk\nall good',
            at(1)
        );
        record = recordAssertion(record, 'explore', 'analysis', 'scope confirmed', at(1));
        const evidence = record.stages[0].evidence;
        expect(evidence[0].origin).toBe('cli');
        expect(evidence[0].outputDigest).toMatch(/^sha256:/);
        expect(evidence[0].summary).not.toContain('abc123');
        expect(evidence[0].summary).not.toContain('ghp_abcdefghijk');
        expect(evidence[1].origin).toBe('actor');
        expect(summarizeOutput('x'.repeat(1000), 100)).toContain('已截断');
    });

    it('制品指纹在后续阶段变化，不会让已跨过的历史门失效', () => {
        const beforeArtifacts = at(1, undefined);
        let record = createRun({ workflowId: 'workflow', changeName: 'demo', profile: 'guided' });
        record = enterStage(record, 'explore', beforeArtifacts);
        record = completeStage(record, 'explore', 'passed', at(2, undefined));
        record = approveGate(
            record,
            { gateId: 'flow-final-confirmation', stageId: 'explore', targetFingerprint: undefined },
            at(3, undefined)
        );
        record = enterStage(record, 'propose', beforeArtifacts);
        record = completeStage(record, 'propose', 'passed', at(4, 'fp-b'));

        // 进入验证时提案已把制品指纹从无变为 fp-b；探索退出门已消费，不应重检
        record = enterStage(record, 'verify', at(5, 'fp-b'));
        record = completeStage(record, 'verify', 'passed', at(6, 'fp-b'));

        record = approveGate(
            record,
            { gateId: 'implementation-bridge', stageId: 'apply', targetFingerprint: 'fp-b' },
            at(7, 'fp-b')
        );
        record = enterStage(record, 'apply', at(7, 'fp-b'));
        record = approveGate(
            record,
            { gateId: 'design-confirmation', stageId: 'apply', targetFingerprint: 'fp-b' },
            at(8, 'fp-b')
        );
        record = authorizeStageGate(record, 'apply', 'design-confirmation', at(8, 'fp-b')).record;
        record = applyEvidence(record, 9, 'fp-b');
        record = completeStage(record, 'apply', 'passed', at(9, 'fp-b'));

        record = approveGate(
            record,
            { gateId: 'archive-confirmation', stageId: 'archive', targetFingerprint: 'fp-b' },
            at(10, 'fp-b')
        );
        record = enterStage(record, 'archive', at(10, 'fp-b'));
        // 归档再次修改制品后指纹变为 fp-c，历史探索门仍不应导致完成失败
        record = completeStage(record, 'archive', 'passed', at(11, 'fp-c'));
        expect(record.status).toBe('completed');
        expect(listOutstandingGates(record, at(12, 'fp-c'))).toEqual([]);
    });

    it('全部阶段通过并完成退出门后运行自动标记完成', () => {
        let record = pass(start(), 'explore', 1);
        record = approveGate(
            record,
            { gateId: 'flow-final-confirmation', stageId: 'explore' },
            at(4)
        );
        record = pass(record, 'propose', 5);
        record = pass(record, 'verify', 8);
        record = approveGate(
            record,
            { gateId: 'implementation-bridge', stageId: 'apply' },
            at(11)
        );
        record = enterStage(record, 'apply', at(12));
        record = approveGate(
            record,
            { gateId: 'design-confirmation', stageId: 'apply' },
            at(12)
        );
        const checked = authorizeStageGate(record, 'apply', 'design-confirmation', at(12));
        expect(checked.allowed).toBe(true);
        record = completeStage(applyEvidence(checked.record, 13), 'apply', 'passed', at(13));
        record = approveGate(
            record,
            { gateId: 'archive-confirmation', stageId: 'archive' },
            at(16)
        );
        record = pass(record, 'archive', 17);
        expect(record.status).toBe('completed');
        expect(record.completedAt).toBeDefined();
    });

    it('阶段内部确认门在通过前校验；自动策略只预授权例行项', () => {
        let guided = enterStage(start('guided'), 'explore', at(1));
        expect(guided.stages[0].status).toBe('active');
        // 直接走完整流程，验证 apply 完成前必须确认 design-confirmation
        let record = pass(start('guided'), 'explore', 1);
        record = approveGate(record, { gateId: 'flow-final-confirmation', stageId: 'explore' }, at(3));
        record = pass(record, 'propose', 4);
        record = pass(record, 'verify', 7);
        record = approveGate(record, { gateId: 'implementation-bridge', stageId: 'apply' }, at(9));
        record = enterStage(record, 'apply', at(10));
        record = applyEvidence(record, 10);
        expect(() => completeStage(record, 'apply', 'passed', at(11))).toThrow(
            /design-confirmation/
        );
        record = approveGate(record, { gateId: 'design-confirmation', stageId: 'apply' }, at(11));
        const checked = authorizeStageGate(record, 'apply', 'design-confirmation', at(11));
        expect(checked.allowed).toBe(true);
        expect(completeStage(checked.record, 'apply', 'passed', at(12)).stages[3].status).toBe('passed');

        // auto 策略对 design-confirmation 留下 policy 审批，不需要用户确认
        let auto = pass(start('auto', 'auto-workflow'), 'explore', 1);
        auto = approveGate(auto, { gateId: 'flow-final-confirmation', stageId: 'explore' }, at(3));
        auto = pass(auto, 'propose', 4);
        auto = pass(auto, 'verify', 7);
        auto = enterStage(auto, 'apply', at(8));
        auto = applyEvidence(auto, 8);
        expect(() => completeStage(auto, 'apply', 'passed', at(9))).toThrow(/gate-check/);
        const autoChecked = authorizeStageGate(auto, 'apply', 'design-confirmation', at(9));
        expect(autoChecked.allowed).toBe(true);
        const done = completeStage(autoChecked.record, 'apply', 'passed', at(9));
        expect(done.stages[3].status).toBe('passed');
        expect(
            done.approvals.some(
                (approval) => approval.gateId === 'design-confirmation' && approval.actor === 'policy'
            )
        ).toBe(true);
    });

    it('条件门在事实产生后可设置适用性；不适用时不阻塞进入', () => {
        let record = createRun({ workflowId: 'debug', changeName: 'bug' });
        record = setGateCondition(record, 'fix-option-confirmation', false, at(1));
        record = enterStage(record, 'investigate', at(1));
        record = approveGate(
            record,
            { gateId: 'diagnostic-confirmation', stageId: 'investigate' },
            at(2)
        );
        record = completeStage(record, 'investigate', 'passed', at(3));
        expect(enterStage(record, 'fix', at(4)).currentStage).toBe('fix');
        expect(() => setGateCondition(record, 'diagnostic-confirmation', false, at(5))).toThrow(
            /未声明条件/
        );
    });

    it('handoff 与分支引用写入运行记录且不复制正文', () => {
        const record = createRun({ workflowId: 'workflow', changeName: 'demo' });
        const withHandoff = attachHandoffReference(
            record,
            { path: '.openspec-tmp/pipeline-demo/handoff-pack.md', fingerprint: 'sha256:abc' },
            at(1)
        );
        const withBranch = attachBranchReference(
            withHandoff,
            { branch: 'iagent/demo', baseBranch: 'main', worktreePath: '.worktrees/demo', branchMode: 'worktree' },
            at(2)
        );
        expect(withBranch.references?.handoff?.fingerprint).toBe('sha256:abc');
        expect(withBranch.references?.branch?.worktreePath).toBe('.worktrees/demo');
        expect(JSON.stringify(withBranch)).not.toContain('# 变更摘要');
    });

    it('取消只结束运行，不修改阶段与审批', () => {
        const record = enterStage(start(), 'explore', at(1));
        const cancelled = cancelRun(record, at(2));
        expect(cancelled.status).toBe('cancelled');
        expect(cancelled.stages[0].status).toBe('active');
        expect(() => enterStage(cancelled, 'explore', at(3))).toThrow(/cancelled/);
    });
});
