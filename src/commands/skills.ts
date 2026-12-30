/**
 * iagent skills 命令：枚举项目技能（`.iagent/config.yaml` 的 `skills:` 段）。
 *
 * 只读：解析配置条目、路径（`.iagent` 优先 → 宿主技能目录回退）、
 * frontmatter 与完整性校验（`validation`），并在无筛选时附覆盖复核（`coverage`）
 * 与声明对账（`declarationAudit`）。
 *
 * 写通道仅 `--prune`：按名称移除**解析为不存在**的声明（受守护，见规格
 * `project-skill-declaration-audit` 的「受守护的声明移除命令」）。
 */

import { Command } from 'commander';
import * as fs from 'node:fs';
import * as path from 'node:path';
import {
    collectProjectSkills,
    parseSkillFrontmatter,
    rebuildCoverage,
    renderScoreText,
    renderSkillsText,
    type ProjectSkillFilter,
    type ProjectSkillsOutput,
} from '../core/project-skills.js';
import { registerSkillInConfig, removeSkillFromConfig } from '../core/project-config.js';
import { SKILL_DIMENSIONS } from '../core/skill-coverage.js';
import { SCORE_THRESHOLD, scoreSkill } from '../core/skill-score.js';
import {
    buildSkillGenerationPlan,
    renderSkillGenerationPlan,
} from '../core/skill-generation-plan.js';

export type { ProjectSkillsOutput } from '../core/project-skills.js';

/** 合法阶段值 */
const SKILL_PHASES = ['design', 'implement'] as const;
/** 合法范围值 */
const SKILL_SCOPES = ['backend', 'frontend'] as const;

/** `--prune` 的守护校验结论 */
type PruneCheck =
    | { ok: true; names: string[] }
    | { ok: false; message: string };

/**
 * 校验 `--prune` 入参：只允许移除解析为不存在的声明。
 *
 * 任一名称不满足即整体拒绝（不做部分成功）—— 破坏性操作要么全做、要么全不做，
 * 半成功会让配置处于难以描述的中间态。
 */
export function checkPruneNames(output: ProjectSkillsOutput, raw: string | undefined): PruneCheck {
    if (raw === undefined || raw.trim() === '') {
        return { ok: false, message: '--prune 需要至少一个技能名（逗号分隔）' };
    }
    const requested = [...new Set(raw.split(',').map((item) => item.trim()).filter((item) => item.length > 0))];
    if (requested.length === 0) {
        return { ok: false, message: '--prune 需要至少一个技能名（逗号分隔）' };
    }
    const entries = output.groups.flatMap((group) => group.entries);
    const rejected: string[] = [];
    for (const name of requested) {
        const entry = entries.find((item) => item.name === name);
        if (entry === undefined) {
            rejected.push(`${name}（未在 skills: 段声明）`);
            continue;
        }
        if (entry.exists) {
            rejected.push(`${name}（技能文件存在，拒绝移除有效声明）`);
        }
    }
    if (rejected.length > 0) {
        return { ok: false, message: `拒绝执行（整批不写盘）：${rejected.join('；')}` };
    }
    return { ok: true, names: requested };
}

/** 渲染声明对账段（文本模式） */
export function renderDeclarationAudit(output: ProjectSkillsOutput): string[] {
    const audit = output.declarationAudit;
    if (audit === undefined) return [];
    if (audit.missing.length === 0 && audit.undeclared.length === 0) {
        return ['声明对账：一致（声明集与 .iagent/skills/ 无差异）'];
    }
    const lines = ['声明对账：'];
    for (const item of audit.missing) {
        lines.push(`  - 缺失声明 [${item.role}] ${item.name}（文件不存在；可 --prune 移除）`);
    }
    for (const item of audit.undeclared) {
        lines.push(`  - 未声明文件 ${item.path}（仅报告，不自动登记）`);
    }
    return lines;
}

/** 构造 skills 子命令。 */
export function buildSkillsCommand(): Command {
    return new Command('skills')
        .description('枚举项目技能（.iagent/config.yaml 的 skills 段）并校验完整性与维度覆盖')
        .option('--json', '以 JSON 输出（供程序处理）')
        .option('--phase <phase>', `按阶段筛选（合法值：${SKILL_PHASES.join(' / ')}）`)
        .option('--scope <scope>', `按范围筛选（合法值：${SKILL_SCOPES.join(' / ')}）`)
        .option('--dimension <dimension>', `按维度筛选（合法值：${SKILL_DIMENSIONS.join(' / ')}）`)
        .option('--sync-coverage', '由扫描基线与技能枚举对账并落盘 .iagent/skill-coverage.json')
        .option('--score', '只输出维度技能的自校验评分表（含缺陷明细）')
        .option('--plan', '输出项目维度技能的确定性生成计划（不改文件）')
        .option('--prune <names>', '移除缺失声明（仅限文件不存在的声明；逗号分隔；其余整批拒绝）')
        .option('--register <names>', '按 .iagent/skills/<name>.md 的 dimension 登记技能（单点 CLI 写入，保序配置）')
        .option('--validate-file <path>', '对未登记的候选维度技能做确定性自校验（不写配置）')
        .action((options: {
            json?: boolean; phase?: string; scope?: string; dimension?: string;
            syncCoverage?: boolean; score?: boolean; prune?: string; plan?: boolean; register?: string; validateFile?: string;
        }) => {
            if (options.plan === true) {
                const plan = buildSkillGenerationPlan(process.cwd());
                console.log(options.json === true ? JSON.stringify(plan, null, 2) : renderSkillGenerationPlan(plan));
                return;
            }
            const filter: ProjectSkillFilter = {};
            if (options.phase !== undefined) {
                if (!(SKILL_PHASES as readonly string[]).includes(options.phase)) {
                    console.error(`未知的阶段：${options.phase}（合法值：${SKILL_PHASES.join(' / ')}）`);
                    process.exitCode = 1;
                    return;
                }
                filter.phase = options.phase as ProjectSkillFilter['phase'];
            }
            if (options.scope !== undefined) {
                if (!(SKILL_SCOPES as readonly string[]).includes(options.scope)) {
                    console.error(`未知的范围：${options.scope}（合法值：${SKILL_SCOPES.join(' / ')}）`);
                    process.exitCode = 1;
                    return;
                }
                filter.scope = options.scope as ProjectSkillFilter['scope'];
            }
            if (options.dimension !== undefined) {
                if (!(SKILL_DIMENSIONS as readonly string[]).includes(options.dimension)) {
                    console.error(
                        `未知的维度：${options.dimension}（合法值：${SKILL_DIMENSIONS.join(' / ')}）`
                    );
                    process.exitCode = 1;
                    return;
                }
                filter.dimension = options.dimension as ProjectSkillFilter['dimension'];
            }
            if (options.validateFile !== undefined) {
                const file = path.resolve(process.cwd(), options.validateFile);
                if (!fs.existsSync(file)) {
                    console.error(`候选文件不存在：${options.validateFile}`);
                    process.exitCode = 1;
                    return;
                }
                const content = fs.readFileSync(file, 'utf8');
                const fm = parseSkillFrontmatter(content);
                if (fm.dimension === null) {
                    console.error('候选文件缺少合法 dimension 字段，无法自校验');
                    process.exitCode = 1;
                    return;
                }
                const score = scoreSkill({
                    content,
                    projectRoot: process.cwd(),
                    expectedDimensions: [fm.dimension],
                    missingDimensions: [],
                });
                const payload = { action: 'validate-file', file: options.validateFile, dimension: fm.dimension, score };
                if (options.json === true) {
                    console.log(JSON.stringify(payload, null, 2));
                } else {
                    console.log(`候选校验：${fm.dimension}，评分 ${score.score ?? '无法评估'}（阈值 ${SCORE_THRESHOLD}）`);
                    for (const defect of score.defects) {
                        console.log(`  - ${defect.kind} L${defect.line}: ${defect.claimed} → ${defect.actual}`);
                    }
                }
                if (score.score === null || score.score < SCORE_THRESHOLD) {
                    process.exitCode = 1;
                }
                return;
            }
            if (options.register !== undefined) {
                const names = [...new Set(options.register.split(',').map((item) => item.trim()).filter(Boolean))];
                const plan: { name: string; role: 'frontend' | 'backend' | 'project'; exists: boolean }[] = [];
                for (const name of names) {
                    if (!/^[A-Za-z0-9._-]+$/.test(name)) {
                        console.error(`非法技能名：${name}`);
                        process.exitCode = 1;
                        return;
                    }
                    const file = path.join(process.cwd(), '.iagent', 'skills', `${name}.md`);
                    if (!fs.existsSync(file)) {
                        console.error(`技能文件不存在：.iagent/skills/${name}.md`);
                        process.exitCode = 1;
                        return;
                    }
                    const fm = parseSkillFrontmatter(fs.readFileSync(file, 'utf8'));
                    if (fm.dimension === null) {
                        console.error(`技能 ${name} 缺少合法 dimension 字段，拒绝登记`);
                        process.exitCode = 1;
                        return;
                    }
                    const role = fm.dimension === 'frontend' ? 'frontend' : fm.dimension === 'service' ? 'backend' : 'project';
                    plan.push({ name, role, exists: true });
                }
                const changed: string[] = [];
                for (const item of plan) {
                    if (registerSkillInConfig(process.cwd(), item.role, item.name)) {
                        changed.push(item.name);
                    }
                }
                if (options.json === true) {
                    console.log(JSON.stringify({ action: 'register', changed, names }, null, 2));
                    return;
                }
                console.log(changed.length > 0 ? `已登记：${changed.join(', ')}` : '条目已存在，无变更');
                return;
            }
            // 先对账再枚举：保证本次输出的 coverage 反映刚写出的清单（同回合一致）
            if (options.syncCoverage === true) {
                const rebuilt = rebuildCoverage(process.cwd());
                if (rebuilt.warn !== null) {
                    console.error(`WARN：${rebuilt.warn}`);
                }
            }
            // --prune 的守护校验必须基于**未筛选**的全量枚举
            if (options.prune !== undefined) {
                const full = collectProjectSkills(process.cwd());
                const check = checkPruneNames(full, options.prune);
                if (!check.ok) {
                    if (options.json === true) {
                        console.log(JSON.stringify({ error: 'prune-rejected', message: check.message }, null, 2));
                    } else {
                        console.error(check.message);
                    }
                    process.exitCode = 1;
                    return;
                }
                const result = removeSkillFromConfig(process.cwd(), check.names);
                const after = collectProjectSkills(process.cwd());
                const payload = {
                    action: 'prune',
                    removed: result.removed,
                    declarationAudit: after.declarationAudit ?? { missing: [], undeclared: [] },
                };
                if (options.json === true) {
                    console.log(JSON.stringify(payload, null, 2));
                    return;
                }
                console.log(
                    result.removed.length > 0
                        ? `已移除声明：${result.removed.join(', ')}`
                        : '无声明被移除'
                );
                for (const line of renderDeclarationAudit(after)) {
                    console.log(line);
                }
                return;
            }
            const output = collectProjectSkills(process.cwd(), undefined, filter);
            if (options.json === true) {
                console.log(JSON.stringify(output, null, 2));
                return;
            }
            if (options.score === true) {
                console.log(renderScoreText(output));
                return;
            }
            console.log(renderSkillsText(output));
            for (const line of renderDeclarationAudit(output)) {
                console.log(line);
            }
        });
}
