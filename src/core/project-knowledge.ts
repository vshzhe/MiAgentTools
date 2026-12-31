/**
 * 项目知识源枚举（只读、确定性）。
 *
 * 知识源独立于 `.iagent/rules` 三层与教训库，是探索 / 提案 / 实现 / 验证
 * 共同消费的「项目现实」输入面：README、CLAUDE.md、AGENTS.md、project-init
 * 生成的 `docs/project/**` 五类文档，以及项目技能（含 phases=implement 的实现约定）。
 *
 * 本模块只做枚举与标题解析，不输出全文、不写文件。
 */

import * as fs from 'node:fs';
import * as path from 'node:path';
import { collectProjectSkills, type ProjectSkillEntry } from './project-skills.js';

/** 五类知识文档与索引的固定路径（唯一源） */
export const PROJECT_KNOWLEDGE_DOCS = {
    index: 'docs/project/README.md',
    architecture: 'docs/project/architecture/技术框架.md',
    modules: 'docs/project/modules/模块与功能点.md',
    database: 'docs/project/database/数据库.md',
    api: 'docs/project/api/API规范.md',
    security: 'docs/project/security/安全规范.md',
} as const;

/** 知识源种类 */
export type ProjectKnowledgeKind =
    | 'readme'
    | 'claude-md'
    | 'agents-md'
    | 'docs-index'
    | 'docs-architecture'
    | 'docs-modules'
    | 'docs-database'
    | 'docs-api'
    | 'docs-security'
    | 'project-skill';

/** 知识源的文档状态 */
export type ProjectKnowledgeStatus =
    | 'generated'
    | 'not-applicable'
    | 'missing'
    | 'unknown';

/** 标题大纲条目 */
export interface KnowledgeHeading {
    level: number;
    text: string;
    /** 1-based 行号 */
    line: number;
}

/** 单个知识源 */
export interface ProjectKnowledgeSource {
    /** 项目相对路径（正斜杠） */
    path: string;
    kind: ProjectKnowledgeKind;
    exists: boolean;
    /** 仅 docs/project 五类文档 + 索引：生成 / 不适用 / 缺失 / 未知 */
    status?: ProjectKnowledgeStatus;
    /** 仅项目技能 */
    phases?: string | null;
    dimension?: string | null;
    scope?: string | null;
    headings: KnowledgeHeading[];
}

/** `iagent knowledge --json` 输出 */
export interface ProjectKnowledgeOutput {
    sources: ProjectKnowledgeSource[];
    warnings: string[];
}

interface FixedDocDescriptor {
    kind: Exclude<ProjectKnowledgeKind, 'project-skill'>;
    path: string;
    /** 索引中用于识别的标签 */
    label: string;
}

const FIXED_SOURCES: readonly FixedDocDescriptor[] = [
    { kind: 'readme', path: 'README.md', label: 'README' },
    { kind: 'claude-md', path: 'CLAUDE.md', label: 'CLAUDE' },
    { kind: 'agents-md', path: 'AGENTS.md', label: 'AGENTS' },
    { kind: 'docs-index', path: PROJECT_KNOWLEDGE_DOCS.index, label: '索引' },
    { kind: 'docs-architecture', path: PROJECT_KNOWLEDGE_DOCS.architecture, label: '技术框架' },
    { kind: 'docs-modules', path: PROJECT_KNOWLEDGE_DOCS.modules, label: '模块与功能点' },
    { kind: 'docs-database', path: PROJECT_KNOWLEDGE_DOCS.database, label: '数据库' },
    { kind: 'docs-api', path: PROJECT_KNOWLEDGE_DOCS.api, label: 'API 规范' },
    { kind: 'docs-security', path: PROJECT_KNOWLEDGE_DOCS.security, label: '安全规范' },
];

/** 解析 Markdown 标题（跳过围栏代码块） */
export function parseKnowledgeHeadings(content: string): KnowledgeHeading[] {
    const headings: KnowledgeHeading[] = [];
    const lines = content.split('\n');
    let fence: string | null = null;
    for (let index = 0; index < lines.length; index += 1) {
        const raw = lines[index] ?? '';
        const trimmed = raw.trim();
        const fenceMatch = /^(```+|~~~+)/.exec(trimmed);
        if (fenceMatch !== null) {
            const marker = fenceMatch[1] ?? '';
            if (fence === null) {
                fence = marker[0] ?? '`';
            } else if (marker.startsWith(fence)) {
                fence = null;
            }
            continue;
        }
        if (fence !== null) continue;
        const match = /^(#{1,6})\s+(.+?)\s*#*\s*$/.exec(raw);
        if (match === null) continue;
        headings.push({
            level: (match[1] ?? '').length,
            text: (match[2] ?? '').trim(),
            line: index + 1,
        });
    }
    return headings;
}

function readTextIfFile(absolutePath: string): string | null {
    try {
        if (!fs.existsSync(absolutePath) || !fs.statSync(absolutePath).isFile()) return null;
        return fs.readFileSync(absolutePath, 'utf8');
    } catch {
        return null;
    }
}

/** 解析 docs/project/README.md 对某类文档的适用性标注 */
function resolveDocStatus(
    relativePath: string,
    label: string,
    indexContent: string | null,
): ProjectKnowledgeStatus {
    if (indexContent === null) return 'missing';
    const baseName = path.posix.basename(relativePath);
    const stem = baseName.replace(/\.md$/i, '');
    const matching = indexContent
        .split('\n')
        .filter((line) => line.includes(relativePath) || line.includes(baseName) || line.includes(stem) || line.includes(label));
    if (matching.some((line) => /不适用/.test(line))) return 'not-applicable';
    // 索引有记录但文件缺失：以磁盘事实为准，不谎报 generated
    if (matching.length > 0) return 'missing';
    return 'unknown';
}

/**
 * 枚举项目知识源（纯只读，顺序稳定）。
 *
 * @param projectRoot - 项目根目录
 */
export function collectProjectKnowledge(projectRoot: string): ProjectKnowledgeOutput {
    const warnings: string[] = [];
    const sources: ProjectKnowledgeSource[] = [];

    const indexAbs = path.join(projectRoot, PROJECT_KNOWLEDGE_DOCS.index);
    const indexContent = readTextIfFile(indexAbs);
    if (indexContent === null && fs.existsSync(path.join(projectRoot, 'docs', 'project'))) {
        warnings.push('docs/project 目录存在但缺少 README.md 索引，文档适用性无法判定');
    }

    for (const descriptor of FIXED_SOURCES) {
        const abs = path.join(projectRoot, descriptor.path);
        const content = readTextIfFile(abs);
        const exists = content !== null;
        const status = descriptor.kind === 'docs-index'
            ? (exists ? 'generated' : 'missing')
            : exists
                ? 'generated'
                : resolveDocStatus(descriptor.path, descriptor.label, indexContent);
        sources.push({
            path: descriptor.path,
            kind: descriptor.kind,
            exists,
            ...(descriptor.kind.startsWith('docs-') ? { status } : {}),
            headings: content === null ? [] : parseKnowledgeHeadings(content),
        });
    }

    let skills: ProjectSkillEntry[] = [];
    try {
        const output = collectProjectSkills(projectRoot);
        skills = output.groups.flatMap((group) => group.entries);
    } catch (error) {
        warnings.push(`项目技能枚举失败：${error instanceof Error ? error.message : String(error)}`);
    }
    for (const skill of skills) {
        const relative = skill.path ?? `.iagent/skills/${skill.name}.md`;
        const content = skill.exists ? readTextIfFile(path.join(projectRoot, relative)) : null;
        sources.push({
            path: relative,
            kind: 'project-skill',
            exists: skill.exists,
            phases: skill.phases,
            dimension: skill.dimension,
            scope: skill.scope,
            headings: content === null ? [] : parseKnowledgeHeadings(content),
        });
    }

    return { sources, warnings };
}

/** 渲染人类可读文本 */
export function renderKnowledgeText(output: ProjectKnowledgeOutput): string {
    const lines = ['项目知识源：'];
    for (const source of output.sources) {
        if (!source.exists) {
            const status = source.status !== undefined ? `，${source.status}` : '';
            lines.push(`  - ${source.path}（不存在${status}）`);
            continue;
        }
        const meta = [
            source.kind,
            source.status,
            source.phases !== undefined && source.phases !== null ? `phases=${source.phases}` : null,
            source.dimension !== undefined && source.dimension !== null ? `dimension=${source.dimension}` : null,
        ].filter((item): item is string => item !== null && item !== undefined);
        lines.push(`  - ${source.path}（${meta.join(' / ')}；${source.headings.length} 个标题）`);
    }
    for (const warning of output.warnings) {
        lines.push(`  ! ${warning}`);
    }
    return lines.join('\n');
}
