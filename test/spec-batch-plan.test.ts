/**
 * 确定性 batchPlan 派生测试。
 *
 * 覆盖能力 `apply-scheduling` 的「确定性 batchPlan 派生」全部 Scenario。
 */

import { describe, it, expect } from 'vitest';
import { deriveBatchPlan, type TaskListItem } from '../src/commands/spec.js';

/** 构造一条结构化任务项 */
function task(partial: Partial<TaskListItem> & { id: string }): TaskListItem {
    return {
        text: `- [ ] ${partial.id}`,
        checked: false,
        indent: 0,
        id: partial.id,
        kind: partial.kind ?? '代码',
        testLevel: partial.testLevel ?? null,
        priority: partial.priority ?? null,
        specRefs: partial.specRefs ?? [],
        scenarioRefs: partial.scenarioRefs ?? [],
        dependencies: partial.dependencies ?? [],
        files: partial.files ?? [],
        outputs: partial.outputs ?? [],
        group: partial.group ?? null,
        nodeRefs: partial.nodeRefs ?? [],
    };
}

describe('确定性 batchPlan 派生', () => {
    it('Scenario: 按依赖与文件冲突划分批次', () => {
        const plan = deriveBatchPlan([
            task({ id: '1.1', files: ['x.ts'] }),
            task({ id: '1.2', dependencies: ['1.1'], files: ['y.ts'] }),
        ]);
        expect(plan).toBeDefined();
        const [a, b] = plan!.units;
        expect(a.tasks).toEqual(['1.1']);
        expect(b.tasks).toEqual(['1.2']);
        expect(b.batch).toBeGreaterThan(a.batch);
    });

    it('Scenario: 文件交集触发串行约束', () => {
        const plan = deriveBatchPlan([
            task({ id: '1.1', group: 'G1', files: ['shared.ts'] }),
            task({ id: '1.2', group: 'G2', files: ['shared.ts'] }),
        ]);
        const units = plan!.units;
        const g1 = units.find((u) => u.id === 'G1')!;
        const g2 = units.find((u) => u.id === 'G2')!;
        expect(g1.serial).toBe(true);
        expect(g2.serial).toBe(true);
        expect([g1.reason, g2.reason]).toContain('fileConflict');
    });

    it('Scenario: 无依赖信息时回退串行', () => {
        const plan = deriveBatchPlan([
            task({ id: '1.1' }),
            task({ id: '2.1' }),
            task({ id: '3.1' }),
        ]);
        // 每单元单独成批，全部标 serial
        expect(plan!.units).toHaveLength(3);
        expect(plan!.units.every((u) => u.serial)).toBe(true);
        expect(new Set(plan!.units.map((u) => u.batch)).size).toBe(3);
    });

    it('Scenario: 无任务时字段缺省', () => {
        expect(deriveBatchPlan([])).toBeUndefined();
    });

    it('同 group 任务聚合为同一单元', () => {
        const plan = deriveBatchPlan([
            task({ id: '1.1', group: 'G1', files: ['a.ts'] }),
            task({ id: '1.2', group: 'G1', files: ['b.ts'] }),
        ]);
        expect(plan!.units).toHaveLength(1);
        expect(plan!.units[0].tasks).toEqual(['1.1', '1.2']);
        expect(plan!.units[0].reason).toBe('group');
    });

    it('文件不交叉的同批单元不标串行', () => {
        const plan = deriveBatchPlan([
            task({ id: '1.1', group: 'G1', files: ['a.ts'] }),
            task({ id: '2.1', group: 'G2', files: ['b.ts'] }),
        ]);
        expect(plan!.units.every((u) => u.serial)).toBe(false);
    });
});

describe('依赖顺序与声明顺序相反时仍正确分批（不动点）', () => {
    it('依赖方先声明也排在依赖之后', () => {
        const plan = deriveBatchPlan([
            task({ id: '1.2', group: 'G-dep', dependencies: ['1.1'], files: ['b.ts'] }),
            task({ id: '1.1', group: 'G-base', files: ['a.ts'] }),
        ]);
        const dep = plan!.units.find((u) => u.id === 'G-dep')!;
        const base = plan!.units.find((u) => u.id === 'G-base')!;
        expect(dep.batch).toBeGreaterThan(base.batch);
    });

    it('三级链式依赖逐级递增', () => {
        const plan = deriveBatchPlan([
            task({ id: '3.1', group: 'G3', dependencies: ['2.1'], files: ['c.ts'] }),
            task({ id: '2.1', group: 'G2', dependencies: ['1.1'], files: ['b.ts'] }),
            task({ id: '1.1', group: 'G1', files: ['a.ts'] }),
        ]);
        const g1 = plan!.units.find((u) => u.id === 'G1')!;
        const g2 = plan!.units.find((u) => u.id === 'G2')!;
        const g3 = plan!.units.find((u) => u.id === 'G3')!;
        expect(g2.batch).toBeGreaterThan(g1.batch);
        expect(g3.batch).toBeGreaterThan(g2.batch);
    });

    it('循环依赖不死循环（批次有界）', () => {
        const plan = deriveBatchPlan([
            task({ id: '1.1', group: 'A', dependencies: ['2.1'], files: ['a.ts'] }),
            task({ id: '2.1', group: 'B', dependencies: ['1.1'], files: ['b.ts'] }),
        ]);
        for (const unit of plan!.units) {
            expect(unit.batch).toBeLessThanOrEqual(plan!.units.length);
        }
    });
});
