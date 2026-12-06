/**
 * artifact 指令分发：返回指定 artifact 的模板内容、输出路径与依赖信息。
 *
 * 对应 iagent spec instructions <artifact-id> --change <name> --json。
 */

import * as fs from 'fs';
import * as path from 'path';
import {
    SPEC_DRIVEN_SCHEMA,
    depIdOf,
    getArtifactIds,
    isOptionalDep,
    isValidArtifactId,
} from './schema.js';
import { detectCompleted, resolveWritablePath } from './status.js';
import { findMarkdownFiles } from './parser/markdown-parser.js';
import {
    DESIGN_TEMPLATE,
    PROPOSAL_TEMPLATE,
    SPECS_TEMPLATE,
    TASKS_TEMPLATE,
} from './templates/index.js';

/** artifact 的依赖项信息 */
export interface ArtifactDependency {
    id: string;
    /** 该依赖是否已完成（文件存在性判定） */
    done: boolean;
    /** 是否为可选依赖（声明为 `id?`，缺失时不阻塞本制品） */
    optional: boolean;
    /** 输出路径（相对变更目录） */
    path: string;
    description: string;
}

/** instructions 输出（iagent spec instructions --json 的数据源） */
export interface ArtifactInstructions {
    changeName: string;
    artifactId: string;
    schemaName: string;
    changeDir: string;
    outputPath: string;
    resolvedOutputPath: string;
    description: string;
    /** 生成该 artifact 的指导说明 */
    instruction: string;
    /** artifact 模板全文 */
    template: string;
    dependencies: ArtifactDependency[];
    /** 依赖本 artifact 的后续 artifact id 列表 */
    unlocks: string[];
    /** 部分完成检查（中断续写：glob 制品已有部分输出时提示补齐） */
    partialArtifact?: {
        /** 期望输出模式（声明路径，如 specs/**\/*.md） */
        expectedPattern: string;
        /** 已存在的输出文件（绝对路径） */
        existing: string[];
        /** glob 制品已有部分输出（重入时应先补齐） */
        partial: boolean;
    };
}

/** artifact id → 内置模板映射 */
const TEMPLATES: Record<string, string> = {
    proposal: PROPOSAL_TEMPLATE,
    specs: SPECS_TEMPLATE,
    design: DESIGN_TEMPLATE,
    tasks: TASKS_TEMPLATE,
};

/**
 * 获取指定 artifact 的生成指令信息。
 *
 * @param projectRoot - 目标项目根目录
 * @param changeName - 变更名
 * @param artifactId - artifact 标识（proposal/specs/design/tasks）
 * @throws artifactId 非法时抛出（错误信息列出全部合法 id）
 * @throws 变更目录不存在时抛出
 */
export function getArtifactInstructions(
    projectRoot: string,
    changeName: string,
    artifactId: string
): ArtifactInstructions {
    if (!isValidArtifactId(artifactId)) {
        throw new Error(`无效的 artifact id："${artifactId}"。合法 id：${getArtifactIds().join(' / ')}`);
    }
    const changeDir = path.join(projectRoot, 'openspec', 'changes', changeName);
    if (!isDirectory(changeDir)) {
        throw new Error(`变更不存在：${changeName}（期望目录 ${changeDir}）。可先运行 iagent spec new "${changeName}" 创建`);
    }

    const artifact = SPEC_DRIVEN_SCHEMA.artifacts.find((a) => a.id === artifactId);
    if (artifact === undefined) {
        throw new Error(`artifact 定义缺失：${artifactId}`);
    }
    const completed = detectCompleted(changeDir);
    const dependencies: ArtifactDependency[] = artifact.requires.map((rawDep) => {
        const depId = depIdOf(rawDep);
        const dep = SPEC_DRIVEN_SCHEMA.artifacts.find((a) => a.id === depId);
        return {
            id: depId,
            done: completed.has(depId),
            optional: isOptionalDep(rawDep),
            path: dep?.outputPath ?? depId,
            description: dep?.description ?? '',
        };
    });
    // unlocks 走 depIdOf 归一化：`design?` 之类的可选依赖同样算作解锁关系
    const unlocks = SPEC_DRIVEN_SCHEMA.artifacts
        .filter((a) => a.requires.some((dep) => depIdOf(dep) === artifactId))
        .map((a) => a.id);

    return {
        changeName,
        artifactId,
        schemaName: SPEC_DRIVEN_SCHEMA.schemaName,
        changeDir,
        outputPath: artifact.outputPath,
        // 可直接写入的目标：specs 为 <changeDir>/specs 目录，其余为单文件绝对路径（不含 glob）
        resolvedOutputPath: resolveWritablePath(changeDir, artifact.outputPath),
        description: artifact.description,
        instruction: artifact.instruction,
        template: TEMPLATES[artifactId] ?? '',
        dependencies,
        unlocks,
        partialArtifact: inspectPartialArtifact(changeDir, artifact),
    };
}

/**
 * 部分完成制品检查（中断续写用）。
 *
 * `done` 判定只看"是否存在任一输出文件"；glob 制品（specs/**）被中断时可能只写了部分
 * capability —— 这里给出「已存在的输出 + 期望目录」，供技能在重入时先补齐再继续。
 * 非 glob 制品缺失时 `missing` 为空（正常待生成，不算部分完成）。
 */
function inspectPartialArtifact(
    changeDir: string,
    artifact: { id: string; outputPath: string },
): { expectedPattern: string; existing: string[]; partial: boolean } {
    const isGlob = artifact.outputPath.includes('*');
    const resolved = resolveWritablePath(changeDir, artifact.outputPath);
    const existing = isGlob
        ? (fs.existsSync(resolved) ? findMarkdownFiles(resolved) : [])
        : (fs.existsSync(resolved) ? [resolved] : []);
    return {
        expectedPattern: artifact.outputPath,
        existing,
        // 仅 glob 制品的"已存在部分输出"算部分完成信号（单文件制品存在即完整）
        partial: isGlob && existing.length > 0,
    };
}

/** 判断路径是否为存在的目录 */
function isDirectory(dirPath: string): boolean {
    try {
        return fs.statSync(dirPath).isDirectory();
    } catch {
        return false;
    }
}
