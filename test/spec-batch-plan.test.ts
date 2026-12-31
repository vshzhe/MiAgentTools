/**
 * 任务级 batchPlan 派生测试。
 *
 * 同批是并行承诺：写集不交、依赖已满足；先后关系只能通过批次顺序表达。
 */

import { describe, it, expect } from 'vitest';
import { deriveBatchPlan, type TaskPlanTask } from '../src/core/spec/task-plan.js';

/** 构造一条结构化任务项 */
function task(partial: Partial<TaskPlanTask> & { id: string }): TaskPlanTask {
    return {
        id: partial.id,
        dependencies: partial.dependencies ?? [],
        files: partial.files ?? [],
        outputs: partial.outputs ?? [],
        group: partial.group ?? null,
    };
}

describe('任务级 batchPlan', () => {
    it('依赖任务晚于被依赖任务', () => {
        const plan = deriveBatchPlan([
            task({ id: '1.2', dependencies: ['1.1'], files: ['y.ts'] }),
            task({ id: '1.1', files: ['x.ts'] }),
        ]);
        expect(plan?.valid).toBe(true);
        const a = plan!.units.find((unit) => unit.id === '1.1')!;
        const b = plan!.units.find((unit) => unit.id === '1.2')!;
        expect(b.batch).toBeGreaterThan(a.batch);
    });

    it('写集不交的独立任务可同批，group 不强制串行', () => {
        const plan = deriveBatchPlan([
            task({ id: '1.1', group: 'G1', files: ['a.ts'] }),
            task({ id: '1.2', group: 'G1', files: ['b.ts'] }),
        ]);
        expect(plan!.units).toHaveLength(2);
        expect(plan!.units.every((unit) => unit.batch === 1)).toBe(true);
        expect(plan!.units.every((unit) => !unit.serial)).toBe(true);
    });

    it('同写集任务按声明顺序分批，不使用「同批但串行」', () => {
        const plan = deriveBatchPlan([
            task({ id: '1.1', files: ['shared.ts'] }),
            task({ id: '1.2', files: ['shared.ts'] }),
        ]);
        const first = plan!.units.find((unit) => unit.id === '1.1')!;
        const second = plan!.units.find((unit) => unit.id === '1.2')!;
        expect(second.batch).toBeGreaterThan(first.batch);
        expect(first.serial).toBe(false);
        expect(second.reason).toBe('fileConflict');
        expect(plan!.units.filter((unit) => unit.batch === first.batch)).toHaveLength(1);
    });

    it('显式依赖可覆盖声明顺序，不制造伪环', () => {
        const plan = deriveBatchPlan([
            task({ id: '1.1', dependencies: ['1.2'], files: ['shared.ts'] }),
            task({ id: '1.2', files: ['shared.ts'] }),
        ]);
        expect(plan?.valid).toBe(true);
        expect(plan!.units.find((unit) => unit.id === '1.2')!.batch)
            .toBeLessThan(plan!.units.find((unit) => unit.id === '1.1')!.batch);
    });

    it('目录与其下文件视为写冲突', () => {
        const plan = deriveBatchPlan([
            task({ id: '1.1', files: ['src'] }),
            task({ id: '1.2', files: ['src/a.ts'] }),
        ]);
        expect(new Set(plan!.units.map((unit) => unit.batch)).size).toBe(2);
    });

    it('未声明写集的任务独占，不与其他任务并行', () => {
        const plan = deriveBatchPlan([
            task({ id: '1.1' }),
            task({ id: '1.2' }),
        ]);
        expect(plan!.units.every((unit) => unit.serial && unit.reason === 'exclusive')).toBe(true);
        expect(new Set(plan!.units.map((unit) => unit.batch)).size).toBe(2);
        expect(plan!.issues.some((issue) => issue.code === 'missing-write-set')).toBe(true);
    });

    it('通配写集无法静态证明范围，按独占处理', () => {
        const plan = deriveBatchPlan([
            task({ id: '1.1', files: ['src/**/*.ts'] }),
            task({ id: '1.2', files: ['docs/a.md'] }),
        ]);
        expect(plan!.units.find((unit) => unit.id === '1.1')!.serial).toBe(true);
        expect(new Set(plan!.units.map((unit) => unit.batch)).size).toBe(2);
    });

    it('输出路径也参与写冲突判断', () => {
        const plan = deriveBatchPlan([
            task({ id: '1.1', outputs: ['out/a.txt'] }),
            task({ id: '1.2', files: ['out/a.txt'] }),
        ]);
        expect(new Set(plan!.units.map((unit) => unit.batch)).size).toBe(2);
    });

    it('依赖成环时计划无效且不给出可执行单元', () => {
        const plan = deriveBatchPlan([
            task({ id: '1.1', dependencies: ['1.2'], files: ['a.ts'] }),
            task({ id: '1.2', dependencies: ['1.1'], files: ['b.ts'] }),
        ]);
        expect(plan!.valid).toBe(false);
        expect(plan!.units).toEqual([]);
        expect(plan!.issues.find((issue) => issue.code === 'dependency-cycle')!.tasks)
            .toEqual(expect.arrayContaining(['1.1', '1.2']));
    });

    it('重复任务编号使计划无效', () => {
        const plan = deriveBatchPlan([
            task({ id: '1.1', files: ['a.ts'] }),
            task({ id: '1.1', files: ['b.ts'] }),
        ]);
        expect(plan!.valid).toBe(false);
    });

    it('不存在的依赖给出告警并把任务降为独占', () => {
        const plan = deriveBatchPlan([
            task({ id: '1.1', dependencies: ['9.9'], files: ['a.ts'] }),
            task({ id: '1.2', files: ['b.ts'] }),
        ]);
        expect(plan!.valid).toBe(true);
        expect(plan!.issues.some((issue) => issue.code === 'unknown-dependency')).toBe(true);
        expect(plan!.units.find((unit) => unit.id === '1.1')!.serial).toBe(true);
    });

    it('同样输入得到稳定顺序', () => {
        const tasks = [
            task({ id: '1.1', files: ['a.ts'] }),
            task({ id: '1.2', files: ['b.ts'] }),
            task({ id: '2.1', dependencies: ['1.1'], files: ['c.ts'] }),
        ];
        const first = deriveBatchPlan(tasks);
        const second = deriveBatchPlan([...tasks].reverse());
        const key = (plan: typeof first): string[] => plan!.units
            .map((unit) => `${unit.id}:${unit.batch}`)
            .sort();
        expect(key(second)).toEqual(key(first));
    });

    it('无任务时字段缺省', () => {
        expect(deriveBatchPlan([])).toBeUndefined();
    });
});
