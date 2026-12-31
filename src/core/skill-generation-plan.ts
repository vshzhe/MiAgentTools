/**
 * 项目维度技能的生成计划（确定性）。
 *
 * 生成技能不再自行推导“哪些维度适用、关注点是什么、写到哪里”。计划由 CLI
 * 根据扫描基线、覆盖清单和磁盘上的技能文件算出，生成技能只消费其中的一个
 * 维度；覆盖与登记仍按现有入口维护。
 */

import * as fs from 'node:fs';
import * as path from 'node:path';
import {
    SKILL_DIMENSION_MAP,
    readCoverage,
    resolveCoverage,
    type CoverageReview,
    type SkillDimensionId,
} from './skill-coverage.js';
import { collectProjectSkills, parseSkillFrontmatter } from './project-skills.js';
import { readProjectConfig, resolveActiveTools } from './project-config.js';
import { AI_TOOLS } from './config.js';
import { SCAN_BASELINE_PATH, parseScanBaseline } from './project-scan.js';
import type { ProjectType } from './project-type.js';

export type GenerationPlanAction =
    | 'generate'
    | 'needs-evidence'
    | 'generated'
    | 'not-applicable';

export interface SkillGenerationPlanDimension {
    id: SkillDimensionId;
    label: string;
    scope: string;
    /** 当前矩阵登记的维度执行者（迁移期保留；目标由统一生成入口执行） */
    owner: string;
    applicability: 'applicable' | 'conditional' | 'not-applicable';
    focusPoints: string[];
    action: GenerationPlanAction;
    reason: string;
    /** 期望的默认落点（拆分产物由生成技能决定并在报告中说明） */
    targetPath: string;
    existing: { name: string; path: string }[];
}

export interface SkillGenerationPlan {
    projectType: ProjectType;
    source: 'scan-baseline' | 'coverage' | 'unknown';
    targetRoot: '.iagent/skills';
    dimensions: SkillGenerationPlanDimension[];
    legacySkills: string[];
    warnings: string[];
}

function projectTypeFromBaseline(
    projectRoot: string
): { projectType: ProjectType; source: 'scan-baseline' } | null {
    const baselinePath = path.join(projectRoot, SCAN_BASELINE_PATH);
    if (!fs.existsSync(baselinePath)) {
        return null;
    }
    try {
        const report = parseScanBaseline(fs.readFileSync(baselinePath, 'utf8'));
        if (report.projectType !== null) {
            return { projectType: report.projectType.primary, source: 'scan-baseline' };
        }
    } catch {
        return null;
    }
    return null;
}

function existingByDimension(
    output: ReturnType<typeof collectProjectSkills>
): Map<string, { name: string; path: string }[]> {
    const map = new Map<string, { name: string; path: string }[]>();
    for (const group of output.groups) {
        for (const entry of group.entries) {
            if (entry.dimension === null || entry.path === null || !entry.exists) {
                continue;
            }
            const list = map.get(entry.dimension) ?? [];
            list.push({ name: entry.name, path: entry.path });
            map.set(entry.dimension, list);
        }
    }
    return map;
}

function scanUndeclaredLocalSkills(
    projectRoot: string,
    into: Map<string, { name: string; path: string }[]>
): string[] {
    const dir = path.join(projectRoot, '.iagent', 'skills');
    if (!fs.existsSync(dir)) {
        return [];
    }
    const legacy: string[] = [];
    for (const name of fs.readdirSync(dir)) {
        if (!name.endsWith('.md')) {
            continue;
        }
        const full = path.join(dir, name);
        const file = parseSkillFrontmatter(fs.readFileSync(full, 'utf8'));
        const stem = name.slice(0, -'.md'.length);
        if (file.dimension !== null) {
            const list = into.get(file.dimension) ?? [];
            if (!list.some((entry) => entry.name === stem)) {
                list.push({ name: stem, path: `.iagent/skills/${name}` });
            }
            into.set(file.dimension, list);
        } else {
            legacy.push(stem);
        }
    }
    return legacy;
}

/** 扫描已声明宿主技能目录中的维度技能，避免未登记但已存在的技能被重复生成 */
function scanHostDimensionSkills(
    projectRoot: string,
    into: Map<string, { name: string; path: string }[]>
): void {
    let tools = AI_TOOLS.filter((tool) => !tool.optIn);
    try {
        const config = readProjectConfig(projectRoot);
        tools = resolveActiveTools(undefined, config?.tools, AI_TOOLS);
    } catch {
        // 配置不可解析时只按默认工具扫描
    }
    for (const tool of tools) {
        const skillsRoot = path.join(projectRoot, tool.skillsDir, 'skills');
        if (!fs.existsSync(skillsRoot)) {
            continue;
        }
        for (const entry of fs.readdirSync(skillsRoot, { withFileTypes: true })) {
            if (!entry.isDirectory() || entry.name.startsWith('iagent-') || entry.name.startsWith('openspec-')) {
                continue;
            }
            const skillFile = path.join(skillsRoot, entry.name, 'SKILL.md');
            if (!fs.existsSync(skillFile)) {
                continue;
            }
            const fm = parseSkillFrontmatter(fs.readFileSync(skillFile, 'utf8'));
            if (fm.dimension === null) {
                continue;
            }
            const list = into.get(fm.dimension) ?? [];
            if (!list.some((item) => item.name === entry.name)) {
                list.push({
                    name: entry.name,
                    path: path.relative(projectRoot, skillFile).split(path.sep).join('/'),
                });
            }
            into.set(fm.dimension, list);
        }
    }
}

/**
 * 构造项目维度技能生成计划。
 *
 * 读取失败均降级为 unknown 并记 warning，不抛出（除非项目路径本身无法读取）。
 */
export function buildSkillGenerationPlan(projectRoot: string): SkillGenerationPlan {
    const warnings: string[] = [];
    const output = collectProjectSkills(projectRoot);
    const coverage: CoverageReview | undefined = output.coverage;
    const baseline = projectTypeFromBaseline(projectRoot);

    let projectType: ProjectType = 'unknown';
    let source: SkillGenerationPlan['source'] = 'unknown';
    if (baseline !== null && baseline.projectType !== 'unknown') {
        projectType = baseline.projectType;
        source = 'scan-baseline';
    } else if (coverage !== undefined && coverage.projectType !== 'unknown') {
        projectType = coverage.projectType;
        source = 'coverage';
    } else if (readCoverage(projectRoot) !== null) {
        warnings.push('扫描基线与覆盖清单均未给出有效项目类型：按 unknown 逐维度补证据');
    } else {
        warnings.push('扫描基线不存在：按 unknown 维度集生成，适用性由证据决定');
    }
    if (coverage !== undefined) {
        warnings.push(...coverage.notices);
    }

    const plan = resolveCoverage(projectType);
    warnings.push(...plan.warnings);
    const existing = existingByDimension(output);
    const undeclaredLegacy = scanUndeclaredLocalSkills(projectRoot, existing);
    scanHostDimensionSkills(projectRoot, existing);
    const generated = new Set(coverage?.expected ?? []);
    const missing = new Set(coverage?.missing ?? []);
    const notApplicable = new Set(coverage?.notApplicable ?? []);

    const dimensions = plan.dimensions.map((dim) => {
        const def = SKILL_DIMENSION_MAP.get(dim.id)!;
        const files = existing.get(dim.id) ?? [];
        let action: GenerationPlanAction;
        let reason: string;

        if (notApplicable.has(dim.id) || dim.status === 'not-applicable') {
            action = 'not-applicable';
            reason = dim.reason ?? '覆盖矩阵判定不适用';
        } else if (generated.has(dim.id) || files.length > 0) {
            action = 'generated';
            reason = '磁盘上已存在带 dimension 标注的技能';
        } else if (missing.has(dim.id)) {
            action = 'generate';
            reason = dim.reason ?? '适用且尚无产物';
        } else if (dim.status === 'applicable') {
            action = 'generate';
            reason = dim.reason ?? '适用且尚无产物';
        } else {
            action = 'needs-evidence';
            reason = dim.reason ?? '条件适用：先按证据判定，再决定是否生成';
        }

        return {
            id: dim.id,
            label: def.label,
            scope: def.scope,
            owner: dim.owner,
            applicability: dim.status,
            focusPoints: dim.focusPoints,
            action,
            reason,
            targetPath: `.iagent/skills/${dim.id}.md`,
            existing: files,
        };
    });

    return {
        projectType,
        source,
        targetRoot: '.iagent/skills',
        dimensions,
        legacySkills: [...new Set([...(coverage?.legacy ?? []), ...undeclaredLegacy])].sort(),
        warnings: [...new Set(warnings)],
    };
}

/** 文本渲染（供命令在非 --json 模式下展示） */
export function renderSkillGenerationPlan(plan: SkillGenerationPlan): string {
    const lines: string[] = [];
    lines.push(`项目类型：${plan.projectType}（来源：${plan.source}）`);
    lines.push(`目标目录：${plan.targetRoot}`);
    for (const dim of plan.dimensions) {
        lines.push(`- [${dim.action}] ${dim.id}（${dim.applicability}，owner=${dim.owner}）`);
        lines.push(`  ${dim.label}：${dim.reason}`);
        for (const file of dim.existing) {
            lines.push(`  已有：${file.path}`);
        }
    }
    if (plan.legacySkills.length > 0) {
        lines.push(`存量技能（仅报告，不自动删除）：${plan.legacySkills.join('、')}`);
    }
    for (const warning of plan.warnings) {
        lines.push(`WARN: ${warning}`);
    }
    return lines.join('\n');
}
