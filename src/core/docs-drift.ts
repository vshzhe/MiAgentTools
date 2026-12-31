/**
 * 项目知识文档的机械事实提取与漂移判定（`docs` 体检面单一实现）。
 *
 * 定位：`iagent doctor` 的**体检口径**——只读检查、只报不修，与归档收尾的
 * **主动对齐口径**（`spec-archive` Step 4.9 / `spec-bulk-archive` Step 10.7）互补。
 * 两者共用同一组「可机械验证项」定义，但本模块 MUST NOT 写任何文件。
 *
 * 只核**可确定性复算**的三项：
 *   - `commandCount`：CLI 顶层命令数（由调用方注入，core 不得依赖 cli 层）
 *   - `testFileCount`：`test/**\/*.test.ts` 文件数
 *   - `templateCount`：内置技能模板数
 *
 * **不核测试用例数**：需实际运行 vitest，且 `it.each` 使静态计数不准
 * （实测静态计数 2382 vs 运行 2428）。健康检查 MUST NOT 为此启动测试进程。
 */

import * as fs from 'node:fs';
import * as path from 'node:path';
import { getSkillTemplates } from './templates/index.js';
import { PROJECT_KNOWLEDGE_DOCS } from './project-knowledge.js';

/** 参与对账的机械事实 */
export interface DocsFacts {
    /** CLI 顶层命令数（不含 `help`） */
    commandCount: number;
    /** 测试文件数（`test/**\/*.test.ts`） */
    testFileCount: number;
    /** 内置技能模板数 */
    templateCount: number;
}

/** 机械事实的键（对账时按此匹配） */
export type DocsFactKey = keyof DocsFacts;

/** 文档中的一条数字声明 */
export interface DocsFactClaim {
    /** 声明对应的事实键 */
    fact: DocsFactKey;
    /** 人读标签（用于报告） */
    label: string;
    /** 文档声明的数值 */
    value: number;
    /** 项目相对 posix 路径 */
    path: string;
    /** 文档内 1-based 行号 */
    line: number;
    /** 命中处的原文片段（截断，供人工核对） */
    snippet: string;
}

/** 一条漂移（声明值与实测值不一致） */
export interface DocsFactDrift extends DocsFactClaim {
    /** 实测值 */
    actual: number;
}

/** 参与对账的四份文档（与归档 docs 对账范围一致） */
export const DOCS_FACT_TARGETS: readonly string[] = [
    PROJECT_KNOWLEDGE_DOCS.index,
    PROJECT_KNOWLEDGE_DOCS.architecture,
    PROJECT_KNOWLEDGE_DOCS.modules,
    'AGENTS.md',
];

/**
 * 数字声明的识别模式（按事实键分组）。
 *
 * 每条模式 MUST 用捕获组 1 取数值，且 MUST NOT 复用带 `g` 的正则实例
 * （工厂函数避免 `lastIndex` 状态泄漏）。
 */
const CLAIM_PATTERNS: readonly { fact: DocsFactKey; label: string; make: () => RegExp }[] = [
    { fact: 'testFileCount', label: '测试文件数', make: () => /(\d+)\s*个测试文件/g },
    { fact: 'testFileCount', label: '测试文件数', make: () => /(\d+)\s*个 vitest 测试文件/g },
    { fact: 'testFileCount', label: '测试文件数', make: () => /(\d+)\s*个 `\*\.test\.ts` 文件/g },
    // 「N 个命令实现文件」是**文件数**而非命令数，用负向先行断言排除。
    // 不加此断言会把它误读为命令数（实测曾误报 17 → 16）。
    { fact: 'commandCount', label: '命令数', make: () => /(\d+)\s*个命令(?!实现)/g },
    { fact: 'templateCount', label: '技能模板数', make: () => /(\d+)\s*个中文技能模板/g },
    { fact: 'templateCount', label: '技能模板数', make: () => /(\d+)\s*个 skill\/command 模板对/g },
];

/**
 * 收集机械事实。
 *
 * `commandCount` 必须由调用方注入 —— `src/core/` 不得依赖 `src/cli/` 或
 * `src/commands/`（分层约束），而命令清单的权威来源在命令层。
 *
 * @param projectRoot - 项目根目录
 * @param options - `commandCount` 为必填注入项
 */
export function collectDocsFacts(
    projectRoot: string,
    options: { commandCount: number },
): DocsFacts {
    return {
        commandCount: options.commandCount,
        testFileCount: countTestFiles(projectRoot),
        templateCount: getSkillTemplates().length,
    };
}

/** 统计 `test/**\/*.test.ts` 文件数（目录不存在返回 0） */
function countTestFiles(projectRoot: string): number {
    const testDir = path.join(projectRoot, 'test');
    let count = 0;
    const walk = (dir: string): void => {
        let entries: fs.Dirent[];
        try {
            entries = fs.readdirSync(dir, { withFileTypes: true });
        } catch {
            return;
        }
        for (const entry of entries) {
            const full = path.join(dir, entry.name);
            if (entry.isDirectory()) {
                walk(full);
            } else if (entry.name.endsWith('.test.ts')) {
                count += 1;
            }
        }
    };
    walk(testDir);
    return count;
}

/**
 * 从四份文档中提取全部数字声明（只读）。
 *
 * 文件不存在或不可读时跳过该文件（项目未跑过 project-init 属合法终态）。
 */
export function extractDocsClaims(projectRoot: string): DocsFactClaim[] {
    const claims: DocsFactClaim[] = [];
    for (const relPath of DOCS_FACT_TARGETS) {
        const fullPath = path.join(projectRoot, relPath);
        let content: string;
        try {
            content = fs.readFileSync(fullPath, 'utf8');
        } catch {
            continue;
        }
        const lines = content.split(/\r?\n/);
        lines.forEach((line, index) => {
            for (const pattern of CLAIM_PATTERNS) {
                const re = pattern.make();
                let match: RegExpExecArray | null;
                while ((match = re.exec(line)) !== null) {
                    claims.push({
                        fact: pattern.fact,
                        label: pattern.label,
                        value: Number(match[1]),
                        path: relPath,
                        line: index + 1,
                        snippet: line.trim().slice(0, 120),
                    });
                }
            }
        });
    }
    return claims;
}

/**
 * 比对声明与实测值，返回全部漂移（纯函数）。
 *
 * 同一处声明只比对一次；数值相等即视为一致（**不看格式差异**，
 * 因此文档措辞调整不会产生假漂移）。
 */
export function findDocsDrift(
    claims: readonly DocsFactClaim[],
    facts: DocsFacts,
): DocsFactDrift[] {
    const drift: DocsFactDrift[] = [];
    for (const claim of claims) {
        const actual = facts[claim.fact];
        if (claim.value === actual) continue;
        drift.push({ ...claim, actual });
    }
    return drift;
}
