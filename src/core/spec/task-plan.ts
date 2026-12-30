/**
 * apply 阶段的任务级批调度（纯函数）。
 *
 * 同批的含义是「可以同时执行」：任务间没有依赖路径，写集两两不交，且没有
 * 独占任务。显式依赖优先；没有依赖关系的写冲突按 tasks.md 的声明顺序定向，
 * 因此不会再用「同批但串行」表达先后。无法证明安全的任务（缺写集、写集含
 * 通配、依赖不存在）作为独占屏障，与所有任务形成先后，不与其他任务同批。
 */

/** 调度所需的最小任务字段（与命令层 TaskListItem 结构兼容） */
export interface TaskPlanTask {
    id: string | null;
    dependencies: readonly string[];
    files: readonly string[];
    outputs: readonly string[];
    group: string | null;
    /** tasks.md 行号（可选，供按行读取） */
    line?: number;
}

/** 批计划单元（任务级） */
export interface BatchPlanUnit {
    /** 单元标识（任务 id） */
    id: string;
    /** 该单元包含的任务 id（新计划恒为单任务） */
    tasks: string[];
    /** 批次序号（从 1 开始） */
    batch: number;
    /** 是否只能独占执行（无数可证明的写集或存在未解析依赖） */
    serial: boolean;
    /** 批次/独占约束的来源 */
    reason: 'dependencies' | 'fileConflict' | 'exclusive';
    /** 归一化后的写入路径（独占任务可为空） */
    writeSet: string[];
    /** 所属展示分组（不参与调度） */
    group: string | null;
    /** tasks.md 行号（可选） */
    line?: number;
}

/** 计划诊断（不阻断读取，但决定计划是否可用） */
export interface BatchPlanIssue {
    code: 'dependency-cycle' | 'duplicate-task-id' | 'unknown-dependency' | 'missing-write-set';
    severity: 'error' | 'warning';
    message: string;
    tasks: string[];
}

/** 确定性批调度计划 */
export interface BatchPlan {
    /** 计划格式标识；旧消费方仍读取 units */
    strategy: 'task-graph';
    units: BatchPlanUnit[];
    issues: BatchPlanIssue[];
    /** false 时不得按 units 执行（存在环或重复 id） */
    valid: boolean;
}

/** 归一化写入路径；无法可靠判断范围的路径返回 null */
function normalizeWritePath(raw: string): string | null {
    const value = raw.trim().replaceAll('\\', '/').replace(/^\.\//, '').replace(/\/+/g, '/');
    if (value === '' || value === '.' || value === '/') return null;
    // 通配或目录推导无法静态确定写入范围，按独占处理
    if (/[*?[\]{}]/.test(value) || value.endsWith('/')) return null;
    return value.replace(/\/$/, '');
}

/** 两条路径是否可能写同一位置（相同文件或目录包含关系） */
function pathsConflict(a: string, b: string): boolean {
    return a === b || a.startsWith(`${b}/`) || b.startsWith(`${a}/`);
}

/** 两个写集是否有交集 */
function writeSetsConflict(a: readonly string[], b: readonly string[]): boolean {
    return a.some((left) => b.some((right) => pathsConflict(left, right)));
}

/** 返回有向图中从 from 到 to 是否可达（不含 from === to） */
function hasPath(adjacency: ReadonlyMap<string, Set<string>>, from: string, to: string): boolean {
    const seen = new Set<string>();
    const stack = [...(adjacency.get(from) ?? [])];
    while (stack.length > 0) {
        const current = stack.pop()!;
        if (current === to) return true;
        if (seen.has(current)) continue;
        seen.add(current);
        for (const next of adjacency.get(current) ?? []) stack.push(next);
    }
    return false;
}

/** 找出一个有向环的任务序列；无环时返回 null */
function findCycle(ids: readonly string[], adjacency: ReadonlyMap<string, Set<string>>): string[] | null {
    const state = new Map<string, 0 | 1 | 2>();
    const stack: string[] = [];

    const visit = (id: string): string[] | null => {
        state.set(id, 1);
        stack.push(id);
        for (const next of adjacency.get(id) ?? []) {
            if (state.get(next) === 1) {
                const start = stack.indexOf(next);
                return [...stack.slice(start), next];
            }
            if ((state.get(next) ?? 0) === 0) {
                const found = visit(next);
                if (found !== null) return found;
            }
        }
        stack.pop();
        state.set(id, 2);
        return null;
    };

    for (const id of ids) {
        if ((state.get(id) ?? 0) === 0) {
            const found = visit(id);
            if (found !== null) return found;
        }
    }
    return null;
}

/**
 * 从任务清单派生批次。
 *
 * - 显式依赖构成初始有向图；环直接判计划无效。
 * - 写集冲突且尚无先后关系时，按声明顺序添加顺序边；独占任务与所有其他任务
 *   形成屏障，因此不会和任何任务同批。
 * - 批次序号是到当前节点的最长路径层数；同层节点保证互不冲突。
 */
export function deriveBatchPlan(taskList: readonly TaskPlanTask[]): BatchPlan | undefined {
    const tasks = taskList.filter((task): task is TaskPlanTask & { id: string } => task.id !== null);
    if (tasks.length === 0) return undefined;

    const issues: BatchPlanIssue[] = [];
    const byId = new Map<string, TaskPlanTask & { id: string }>();
    for (const task of tasks) {
        if (byId.has(task.id)) {
            issues.push({
                code: 'duplicate-task-id',
                severity: 'error',
                message: `任务编号重复：${task.id}`,
                tasks: [task.id],
            });
            continue;
        }
        byId.set(task.id, task);
    }
    const ids = [...byId.keys()];
    const order = new Map(ids.map((id, index) => [id, index]));
    const adjacency = new Map<string, Set<string>>(ids.map((id) => [id, new Set<string>()]));

    const addEdge = (from: string, to: string): boolean => {
        if (from === to || hasPath(adjacency, to, from)) return false;
        adjacency.get(from)!.add(to);
        return true;
    };

    // 1) 显式依赖
    for (const id of ids) {
        const task = byId.get(id)!;
        for (const dependency of task.dependencies) {
            if (!byId.has(dependency)) {
                issues.push({
                    code: 'unknown-dependency',
                    severity: 'warning',
                    message: `任务 ${id} 依赖不存在的任务 ${dependency}，按独占任务调度`,
                    tasks: [id],
                });
                continue;
            }
            adjacency.get(dependency)!.add(id);
        }
    }

    const initialCycle = findCycle(ids, adjacency);
    if (initialCycle !== null) {
        issues.push({
            code: 'dependency-cycle',
            severity: 'error',
            message: `任务依赖成环：${initialCycle.join(' → ')}`,
            tasks: [...new Set(initialCycle)],
        });
        return { strategy: 'task-graph', units: [], issues, valid: false };
    }

    // 2) 写集与依赖缺失决定独占；独占任务与所有其他任务必须有先后
    const writeSets = new Map<string, string[]>();
    const exclusive = new Set<string>();
    const unknownDependency = new Set(issues
        .filter((issue) => issue.code === 'unknown-dependency')
        .flatMap((issue) => issue.tasks));
    for (const id of ids) {
        const task = byId.get(id)!;
        const rawPaths = [...task.files, ...task.outputs];
        const normalized = rawPaths.map(normalizeWritePath);
        if (rawPaths.length === 0 || normalized.some((item) => item === null)) {
            exclusive.add(id);
            writeSets.set(id, []);
            issues.push({
                code: 'missing-write-set',
                severity: 'warning',
                message: rawPaths.length === 0
                    ? `任务 ${id} 未声明写入文件，按独占任务调度`
                    : `任务 ${id} 的写入路径无法静态确定，按独占任务调度`,
                tasks: [id],
            });
        } else {
            writeSets.set(id, [...new Set(normalized as string[])]);
        }
        if (unknownDependency.has(id)) exclusive.add(id);
    }

    // 3) 冲突定向：有路径则沿用，无路径按声明顺序；独占任务与所有任务有序
    const conflictOrdered = new Set<string>();
    for (let i = 0; i < ids.length; i += 1) {
        for (let j = i + 1; j < ids.length; j += 1) {
            const left = ids[i];
            const right = ids[j];
            const conflict = exclusive.has(left)
                || exclusive.has(right)
                || writeSetsConflict(writeSets.get(left)!, writeSets.get(right)!);
            if (!conflict) continue;
            if (hasPath(adjacency, left, right) || hasPath(adjacency, right, left)) continue;
            if (addEdge(left, right)) conflictOrdered.add(right);
        }
    }

    const finalCycle = findCycle(ids, adjacency);
    if (finalCycle !== null) {
        issues.push({
            code: 'dependency-cycle',
            severity: 'error',
            message: `任务依赖与写入顺序成环：${finalCycle.join(' → ')}`,
            tasks: [...new Set(finalCycle)],
        });
        return { strategy: 'task-graph', units: [], issues, valid: false };
    }

    // 4) 最长路径分层；Kahn 顺序保证前驱先计算
    const indegree = new Map(ids.map((id) => [id, 0]));
    for (const targets of adjacency.values()) {
        for (const target of targets) indegree.set(target, (indegree.get(target) ?? 0) + 1);
    }
    const queue = ids.filter((id) => indegree.get(id) === 0);
    const batch = new Map(ids.map((id) => [id, 1]));
    const processOrder: string[] = [];
    while (queue.length > 0) {
        queue.sort((a, b) => (order.get(a) ?? 0) - (order.get(b) ?? 0));
        const current = queue.shift()!;
        processOrder.push(current);
        for (const next of adjacency.get(current) ?? []) {
            batch.set(next, Math.max(batch.get(next) ?? 1, (batch.get(current) ?? 1) + 1));
            indegree.set(next, (indegree.get(next) ?? 0) - 1);
            if (indegree.get(next) === 0) queue.push(next);
        }
    }

    const units: BatchPlanUnit[] = processOrder.map((id) => {
        const task = byId.get(id)!;
        const reason = exclusive.has(id)
            ? 'exclusive'
            : conflictOrdered.has(id)
                ? 'fileConflict'
                : 'dependencies';
        return {
            id,
            tasks: [id],
            batch: batch.get(id) ?? 1,
            serial: exclusive.has(id),
            reason,
            writeSet: writeSets.get(id) ?? [],
            group: task.group,
            line: task.line,
        };
    });
    units.sort((a, b) => a.batch - b.batch || (order.get(a.id) ?? 0) - (order.get(b.id) ?? 0));

    const valid = !issues.some((issue) => issue.severity === 'error');
    return { strategy: 'task-graph', units, issues, valid };
}
