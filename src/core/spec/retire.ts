/**
 * capability 退休（retire）机制 —— 对齐 OpenSpec #1484（`.openspec.yaml` 的 `retire_capabilities`）。
 *
 * 语义：当一次变更把某 capability 的全部 requirement 删除（delta 合并后主规格为空）时，
 * 该主规格成为无意义空壳。声明 `retire_capabilities: true` 的变更可以在归档时
 * **显式授权**删除该 capability 的主规格文件。
 *
 * 安全约束（不可豁免）：
 *   1. **显式授权**：只有 `.openspec.yaml` 写明 `retire_capabilities: true` 才允许，
 *      MUST NOT 从 delta 形状（"看起来空了"）推断授权；
 *   2. **确实已空**：主规格在合并后必须不含任何 requirement 块（有内容一律拒绝退休）；
 *   3. **路径围栏**：目标必须位于 `openspec/specs/` 之下，解析后仍在该目录内
 *      （防 `../` 与符号链接逃逸）；
 *   4. **只删文件不删目录树**：退休的是 `<capability>/spec.md`，父目录残留由用户处理；
 *   5. **不做隐式删除**：未声明授权的空壳主规格只报 info（退休候选），不删。
 *
 * 本模块是纯判定 + 显式执行，MUST NOT 在 `spec sync` 中自动触发删除。
 */

import * as fs from 'node:fs';
import * as path from 'node:path';
import { markFencedLines } from './parser/markdown-parser.js';

/** 变更元数据键（`.openspec.yaml`） */
export const RETIRE_CAPABILITIES_KEY = 'retire_capabilities';

/** 退休候选（主规格已空但尚未删除） */
export interface RetireCandidate {
    /** capability id（相对 specs 根的 posix 路径） */
    capability: string;
    /** 主规格绝对路径 */
    specPath: string;
    /** 该 capability 是否已被变更显式授权退休 */
    authorized: boolean;
    /** 主规格中剩余的 requirement 块数（>0 时不可退休） */
    requirementCount: number;
}

/** 退休执行结果 */
export interface RetireResult {
    retired: string[];
    skipped: Array<{ capability: string; reason: string }>;
}

/**
 * 读取变更是否声明了 `retire_capabilities: true`。
 *
 * 与 `skip_specs` 同一契约：只认 `.openspec.yaml` 顶层的裸布尔键，
 * 缺失 / 非 true 一律视为未授权（fail-safe：宁可少删）。
 */
export function readRetireCapabilities(changeRoot: string): boolean {
    const metadataPath = path.join(changeRoot, '.openspec.yaml');
    if (!fs.existsSync(metadataPath)) return false;
    const content = fs.readFileSync(metadataPath, 'utf8');
    const match = new RegExp(`^${RETIRE_CAPABILITIES_KEY}:\\s*(true|false)\\s*$`, 'm').exec(content);
    return match?.[1] === 'true';
}

/** 统计主规格中的 requirement 块数（围栏内不计；`## Requirements` 之外的 canonical 头也计入，保守判定） */
export function countRequirements(content: string): number {
    let count = 0;
    for (const line of markFencedLines(content.split(/\r?\n/))) {
        if (line.fenced) continue;
        if (/^ {0,3}###\s+Requirement:\s*\S/.test(line.text)) count += 1;
    }
    return count;
}

/** specs 根下全部主规格（`<capability>/spec.md`，支持嵌套 capability） */
export function listMainSpecs(projectRoot: string): Array<{ capability: string; specPath: string }> {
    const specsRoot = path.join(projectRoot, 'openspec', 'specs');
    if (!fs.existsSync(specsRoot)) return [];
    const found: Array<{ capability: string; specPath: string }> = [];
    const walk = (dir: string, prefix: string): void => {
        for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
            const entryPath = path.join(dir, entry.name);
            if (entry.isDirectory()) {
                walk(entryPath, prefix.length > 0 ? `${prefix}/${entry.name}` : entry.name);
            } else if (entry.isFile() && entry.name === 'spec.md' && prefix.length > 0) {
                found.push({ capability: prefix, specPath: entryPath });
            }
        }
    };
    walk(specsRoot, '');
    return found.sort((left, right) => left.capability.localeCompare(right.capability));
}

/**
 * 判定各 capability 的退休候选状态（纯只读）。
 *
 * 只有「主规格存在且 requirement 数为 0」的 capability 才是候选；
 * 非空主规格不进入结果（不提示、不误删）。
 */
export function findRetireCandidates(projectRoot: string, changeName: string): RetireCandidate[] {
    const changeRoot = path.join(projectRoot, 'openspec', 'changes', changeName);
    const authorized = readRetireCapabilities(changeRoot);
    const candidates: RetireCandidate[] = [];
    for (const { capability, specPath } of listMainSpecs(projectRoot)) {
        const content = fs.readFileSync(specPath, 'utf8');
        const requirementCount = countRequirements(content);
        if (requirementCount > 0) continue;
        candidates.push({ capability, specPath, authorized, requirementCount });
    }
    return candidates;
}

/**
 * 校验路径确实落在 `openspec/specs/` 内（词法 + 解析后双重围栏，防 `../` 与符号链接逃逸）。
 *
 * @throws 越界时抛出（调用方 MUST 视为拒绝退休）
 */
export function assertSpecPathContained(projectRoot: string, specPath: string): void {
    const specsRoot = path.join(projectRoot, 'openspec', 'specs');
    const resolvedRoot = path.resolve(specsRoot);
    const resolvedTarget = path.resolve(specPath);
    if (!resolvedTarget.startsWith(`${resolvedRoot}${path.sep}`)) {
        throw new Error(`退休目标越界（不在 openspec/specs/ 内）：${specPath}`);
    }
    // 符号链接逃逸：目标存在时比对真实路径
    if (fs.existsSync(resolvedTarget)) {
        const realRoot = fs.realpathSync(resolvedRoot);
        const realTarget = fs.realpathSync(resolvedTarget);
        if (!realTarget.startsWith(`${realRoot}${path.sep}`)) {
            throw new Error(`退休目标经符号链接逃逸到 openspec/specs/ 之外：${specPath} → ${realTarget}`);
        }
    }
}

/**
 * 执行 capability 退休（仅在**显式授权**且主规格为空时删除）。
 *
 * 未授权的空壳主规格**不删除**，记入 `skipped` 并给出原因（只报不修）。
 *
 * @param projectRoot - 项目根
 * @param changeName - 变更名（读取 `.openspec.yaml` 的授权声明）
 * @param options.dryRun - 只判定不删除
 */
export function runRetireCapabilities(
    projectRoot: string,
    changeName: string,
    options: { dryRun?: boolean } = {},
): RetireResult {
    const dryRun = options.dryRun === true;
    const changeRoot = path.join(projectRoot, 'openspec', 'changes', changeName);
    const authorized = readRetireCapabilities(changeRoot);
    const result: RetireResult = { retired: [], skipped: [] };

    if (!authorized) {
        // 未授权：不做任何退休，也不把候选当错误（只报不修由 doctor/归档摘要承担）
        return result;
    }

    for (const candidate of findRetireCandidates(projectRoot, changeName)) {
        try {
            assertSpecPathContained(projectRoot, candidate.specPath);
        } catch (error) {
            result.skipped.push({
                capability: candidate.capability,
                reason: error instanceof Error ? error.message : String(error),
            });
            continue;
        }
        if (candidate.requirementCount > 0) {
            result.skipped.push({
                capability: candidate.capability,
                reason: `主规格仍含 ${candidate.requirementCount} 个 requirement，拒绝退休（仅空壳可退休）`,
            });
            continue;
        }
        if (dryRun) {
            result.retired.push(candidate.capability);
            continue;
        }
        fs.rmSync(candidate.specPath);
        result.retired.push(candidate.capability);
    }
    return result;
}
