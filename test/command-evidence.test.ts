import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { runCommandForEvidence } from '../src/core/pipeline/command-evidence.js';
import { createRun, enterStage } from '../src/core/pipeline/run-state.js';
import { createRunRecord, loadRun } from '../src/core/pipeline/run-store.js';

const roots: string[] = [];
function tempRoot(): string {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), 'iagent-command-evidence-'));
    roots.push(root);
    return root;
}

afterEach(() => {
    for (const root of roots.splice(0)) {
        fs.rmSync(root, { recursive: true, force: true });
    }
});

describe('run exec 证据命令', () => {
    it('阶段不是当前活动阶段时不执行命令', () => {
        const root = tempRoot();
        const marker = path.join(root, 'should-not-exist');
        const record = createRun({ workflowId: 'workflow', changeName: 'demo' });
        createRunRecord(root, record);

        expect(() =>
            runCommandForEvidence({
                controlRoot: root,
                runId: record.id,
                stageId: 'explore',
                command: [
                    process.execPath,
                    '-e',
                    "require('fs').writeFileSync(process.argv[1],'x')",
                    marker,
                ],
                cwd: root,
            })
        ).toThrow(/当前运行状态/);
        expect(fs.existsSync(marker)).toBe(false);
    });

    it('活动阶段执行命令并把观察证据记入记录', () => {
        const root = tempRoot();
        const marker = path.join(root, 'evidence-ran');
        const record = createRun({ workflowId: 'workflow', changeName: 'demo' });
        createRunRecord(root, record);
        const active = updateEnter(root, record.id);

        const result = runCommandForEvidence({
            controlRoot: root,
            runId: active.id,
            stageId: 'explore',
            command: [
                process.execPath,
                '-e',
                "require('fs').writeFileSync(process.argv[1],'x')",
                marker,
            ],
            cwd: root,
        });
        expect(result.exitCode).toBe(0);
        expect(fs.existsSync(marker)).toBe(true);
        const saved = loadRun(root, record.id);
        expect(saved?.stages[0].evidence[0]?.origin).toBe('cli');
    });
});

function updateEnter(root: string, runId: string) {
    // 直接重写记录以进入第一阶段，避免把本测试耦合到 CLI
    const record = loadRun(root, runId)!;
    const next = enterStage(record, 'explore');
    fs.writeFileSync(
        path.join(root, '.openspec-tmp', 'runs', `${runId}.json`),
        `${JSON.stringify(next, null, 2)}\n`,
        'utf8'
    );
    return next;
}
