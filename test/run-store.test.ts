import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { cancelRun, createRun, enterStage, completeStage } from '../src/core/pipeline/run-state.js';
import {
    createRunRecord,
    loadRun,
    resolveRun,
    runRecordPath,
    updateRun,
} from '../src/core/pipeline/run-store.js';

const roots: string[] = [];
function tempRoot(): string {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), 'iagent-run-store-'));
    roots.push(root);
    return root;
}

afterEach(() => {
    for (const root of roots.splice(0)) {
        fs.rmSync(root, { recursive: true, force: true });
    }
});

describe('运行记录落盘', () => {
    it('创建后可读取，更新递增 revision；mutator 抛错不写盘', () => {
        const root = tempRoot();
        const record = createRun({ workflowId: 'workflow', changeName: 'demo' });
        createRunRecord(root, record);
        expect(loadRun(root, record.id)?.revision).toBe(0);
        const next = updateRun(root, record.id, (current) => enterStage(current, 'explore'));
        expect(next.revision).toBe(1);
        expect(loadRun(root, record.id)?.currentStage).toBe('explore');
        expect(() =>
            updateRun(root, record.id, (current) => {
                completeStage(current, 'explore', 'passed');
                throw new Error('模拟写入前失败');
            })
        ).toThrow('模拟写入前失败');
        expect(loadRun(root, record.id)?.currentStage).toBe('explore');
    });

    it('同一运行 id 不静默覆盖', () => {
        const root = tempRoot();
        const record = createRun({ workflowId: 'workflow', changeName: 'demo' });
        createRunRecord(root, record);
        expect(() => createRunRecord(root, record)).toThrow(/已存在/);
    });

    it('同一变更拒绝第二条活跃运行；取消后可重新创建', () => {
        const root = tempRoot();
        const first = createRun({ workflowId: 'workflow', changeName: 'demo' });
        createRunRecord(root, first);
        expect(resolveRun(root, { changeName: 'demo' })?.id).toBe(first.id);
        const second = createRun({
            workflowId: 'auto-workflow',
            changeName: 'demo',
            runId: 'second-run',
        });
        expect(() => createRunRecord(root, second)).toThrow(/已有活跃运行/);
        updateRun(root, first.id, (current) => cancelRun(current));
        createRunRecord(root, second);
        expect(resolveRun(root, { changeName: 'demo' })?.id).toBe('second-run');
    });

    it('运行记录位于控制根的 .openspec-tmp/runs 下且 id 必须安全', () => {
        const root = tempRoot();
        const record = createRun({ workflowId: 'workflow', changeName: 'demo' });
        expect(runRecordPath(root, record.id)).toBe(
            path.join(root, '.openspec-tmp', 'runs', 'workflow-demo.json')
        );
        expect(() => runRecordPath(root, '../escape')).toThrow(/非法运行 id/);
    });
});
