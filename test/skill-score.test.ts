/**
 * 维度技能生成后自校验（`skill-self-check`）：四项确定性核验 + 评分 + 缺陷清单。
 *
 * 用例覆盖：
 *   - 计数声明核对（相符 / 不符 / 无作用域跳过 / 非文件类名词跳过 / 多作用域并集）
 *   - 锚点内容核对（范围查找命中 / 偏移未命中 / 中文不参与 / 环境变量前缀归一）
 *   - 负向断言核实（依赖目录排除 / 源码确有则跳过）
 *   - 覆盖矩阵一致性（缺维度 / 未知类型跳过）
 *   - 评分与阈值（90 边界 / 低于阈值 / 全 skipped）
 *   - 真实项目验收夹具（knowledge-hub 上一轮暴露的 5 类错误）
 */

import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import {
    SCORE_THRESHOLD,
    auditAnchorsForTest,
    checkAnchorContent,
    checkCountClaims,
    checkCoverageConsistency,
    checkNegativeAssertions,
    collectScopeFiles,
    finalizeScore,
    renderScoreReport,
    scoreSkill,
} from '../src/core/skill-score.js';
import { VERIFY_THRESHOLD } from '../src/core/templates/verify-checklist.js';

function makeTempProject(): string {
    return fs.mkdtempSync(path.join(os.tmpdir(), 'iagent-skill-score-'));
}

/** 写一组文件（相对路径 → 内容） */
function writeFiles(root: string, files: Record<string, string>): void {
    for (const [rel, content] of Object.entries(files)) {
        const abs = path.join(root, rel);
        fs.mkdirSync(path.dirname(abs), { recursive: true });
        fs.writeFileSync(abs, content, 'utf8');
    }
}

/** 构造一个 tally 容器（内部通过 check 函数填充） */
function emptyTally() {
    return { passed: 0, checked: 0, defects: [], skipped: [] } as Parameters<typeof finalizeScore>[0];
}

describe('阈值单一来源', () => {
    it('SCORE_THRESHOLD 与 VERIFY_THRESHOLD 同值', () => {
        expect(SCORE_THRESHOLD).toBe(VERIFY_THRESHOLD);
        expect(SCORE_THRESHOLD).toBe(90);
    });
});

describe('计数声明核对', () => {
    let root: string;

    beforeEach(() => {
        root = makeTempProject();
        writeFiles(root, {
            'apps/server/svc/a.py': 'x',
            'apps/server/svc/b.py': 'x',
            'apps/server/svc/__init__.py': 'x',
            'apps/server/api/routes_a.py': 'x',
            'apps/server/api/routes_b.py': 'x',
            'pkg1/uv.lock': 'x',
            'pkg2/uv.lock': 'x',
            'web/package-lock.json': 'x',
        });
    });

    afterEach(() => {
        fs.rmSync(root, { recursive: true, force: true });
    });

    it('计数相符 → 通过（桶文件 __init__.py 不计入）', () => {
        const tally = emptyTally();
        checkCountClaims('- 服务层 `apps/server/svc/`（2 个文件）', root, tally);
        const score = finalizeScore(tally);
        expect(score.defects).toEqual([]);
        expect(score.passedChecks).toBe(1);
    });

    it('计数不符 → 缺陷，记录声称值与实际值', () => {
        const tally = emptyTally();
        checkCountClaims('- 服务层 `apps/server/svc/`（17 个文件）', root, tally);
        const score = finalizeScore(tally);
        expect(score.defects).toHaveLength(1);
        expect(score.defects[0].kind).toBe('count-mismatch');
        expect(score.defects[0].claimed).toBe('17 个文件');
        // a.py + b.py 两个（__init__.py 是桶文件，排除）
        expect(score.defects[0].actual).toContain('2');
    });

    it('无作用域线索 → skipped，不进分母', () => {
        const tally = emptyTally();
        checkCountClaims('- 共 31 张表 + 1 视图', root, tally);
        const score = finalizeScore(tally);
        expect(score.checked).toBe(0);
        expect(score.score).toBeNull();
        expect(score.skipped.length).toBeGreaterThan(0);
    });

    it('非文件类名词（装饰器 / 表）→ skipped', () => {
        const tally = emptyTally();
        checkCountClaims('- `apps/server/api/routes*.py`（119 个装饰器）', root, tally);
        const score = finalizeScore(tally);
        expect(score.checked).toBe(0);
        expect(score.skipped[0].reason).toContain('非文件类');
    });

    it('多作用域按并集计数', () => {
        const tally = emptyTally();
        checkCountClaims('- uv（3 份 lock）`pkg1/uv.lock`、`pkg2/uv.lock`、`web/package-lock.json`', root, tally);
        const score = finalizeScore(tally);
        expect(score.defects).toEqual([]);
    });

    it('glob 作用域可计数', () => {
        expect(collectScopeFiles(root, 'apps/server/api/routes*.py')).toHaveLength(2);
        expect(collectScopeFiles(root, 'pkg*/uv.lock')).toHaveLength(2);
    });

    it('跳过依赖目录（.venv / node_modules）', () => {
        writeFiles(root, { 'apps/server/.venv/lib/x.py': 'x', 'apps/server/node_modules/y.js': 'y' });
        const files = collectScopeFiles(root, 'apps/server/');
        expect(files).not.toBeNull();
        expect(files?.some((f) => f.includes('.venv'))).toBe(false);
        expect(files?.some((f) => f.includes('node_modules'))).toBe(false);
    });
});

describe('锚点内容核对', () => {
    let root: string;

    beforeEach(() => {
        root = makeTempProject();
        writeFiles(root, {
            'src/page.tsx': Array.from({ length: 30 }, (_u, i) =>
                i === 13 ? 'const UNCATEGORIZED = "__none__";' : `// line ${i + 1}`,
            ).join('\n'),
            'src/retrieval.py': 'weights: dict[str, float] = {"dense": 1.0}\n',
            'src/config.py': 'redis_url: str = "redis://localhost"\n',
            'src/multi.py': Array.from({ length: 40 }, (_u, i) =>
                i === 24 ? 'def session_scope(): pass' : `# ${i}`,
            ).join('\n'),
        });
    });

    afterEach(() => {
        fs.rmSync(root, { recursive: true, force: true });
    });

    it('锚点范围内命中标识符 → 通过', () => {
        const tally = emptyTally();
        checkAnchorContent('- 哨兵 `UNCATEGORIZED`（证据：`src/page.tsx:14`）', root, tally);
        expect(finalizeScore(tally).defects).toEqual([]);
    });

    it('行号偏移导致内容不匹配 → 缺陷', () => {
        const tally = emptyTally();
        checkAnchorContent('- 哨兵 `UNCATEGORIZED`（证据：`src/page.tsx:15`）', root, tally);
        const score = finalizeScore(tally);
        expect(score.defects).toHaveLength(1);
        expect(score.defects[0].kind).toBe('anchor-content');
    });

    it('范围锚点在中间行命中 → 通过', () => {
        const tally = emptyTally();
        checkAnchorContent('- 事务 `session_scope`（证据：`src/multi.py:20-30`）', root, tally);
        expect(finalizeScore(tally).defects).toEqual([]);
    });

    it('纯中文规则行 → skipped', () => {
        const tally = emptyTally();
        checkAnchorContent('- 业务必须落在设计层（证据：`src/page.tsx:14`）', root, tally);
        expect(finalizeScore(tally).checked).toBe(0);
        expect(finalizeScore(tally).skipped.length).toBeGreaterThan(0);
    });

    it('环境变量前缀归一后命中 → 通过', () => {
        const tally = emptyTally();
        checkAnchorContent('- 缓存 `KBHUB_REDIS_URL`（证据：`src/config.py:1`）', root, tally);
        expect(finalizeScore(tally).defects).toEqual([]);
    });

    it('多跳链路行无命中 → skipped 而非缺陷', () => {
        const tally = emptyTally();
        checkAnchorContent('- 链路 `ingest_jobs` → `claim_job`（证据：`src/page.tsx:14`）', root, tally);
        const score = finalizeScore(tally);
        expect(score.defects).toEqual([]);
        expect(score.skipped.length).toBeGreaterThan(0);
    });
});

describe('负向断言核实', () => {
    let root: string;

    beforeEach(() => {
        root = makeTempProject();
        writeFiles(root, {
            'src/app.py': 'import sqlalchemy\n',
            'src/.venv/lib/site-packages/filelock/_api.py': 'backoff multiply retry',
        });
    });

    afterEach(() => {
        fs.rmSync(root, { recursive: true, force: true });
    });

    it('依赖目录内的同名符号不导致误判 → 通过', () => {
        const tally = emptyTally();
        checkNegativeAssertions('- MUST NOT 假定 `tenacity` 存在（证据：`src/app.py:1`）', root, tally);
        const score = finalizeScore(tally);
        expect(score.defects).toEqual([]);
        expect(score.passedChecks).toBe(1);
    });

    it('源码确有被否定符号 → skipped（确定性判据不足）', () => {
        const tally = emptyTally();
        checkNegativeAssertions('- MUST NOT 假定 `sqlalchemy` 存在（证据：`src/app.py:1`）', root, tally);
        const score = finalizeScore(tally);
        expect(score.defects).toEqual([]);
        expect(score.skipped.length).toBeGreaterThan(0);
    });

    it('无可检索符号 → skipped', () => {
        const tally = emptyTally();
        checkNegativeAssertions('- MUST NOT 假定存在重试机制（证据：`src/app.py:1`）', root, tally);
        expect(finalizeScore(tally).skipped.length).toBeGreaterThan(0);
    });
});

describe('覆盖矩阵一致性', () => {
    it('无缺失 → 通过', () => {
        const tally = emptyTally();
        checkCoverageConsistency(['domain', 'testing'], [], tally);
        expect(finalizeScore(tally).passedChecks).toBe(1);
    });

    it('有缺失 → 缺陷并列出维度', () => {
        const tally = emptyTally();
        checkCoverageConsistency(['domain', 'testing'], ['testing'], tally);
        const score = finalizeScore(tally);
        expect(score.defects[0].kind).toBe('coverage-missing');
        expect(score.defects[0].actual).toContain('testing');
    });

    it('无期望维度 → skipped', () => {
        const tally = emptyTally();
        checkCoverageConsistency([], [], tally);
        expect(finalizeScore(tally).checked).toBe(0);
    });
});

describe('评分与阈值', () => {
    it('恰好 90 判达标', () => {
        const score = finalizeScore({ passed: 18, checked: 20, defects: [], skipped: [] });
        expect(score.score).toBe(90);
        expect(score.passed).toBe(true);
    });

    it('低于阈值判未达标', () => {
        const score = finalizeScore({ passed: 16, checked: 20, defects: [], skipped: [] });
        expect(score.score).toBe(80);
        expect(score.passed).toBe(false);
    });

    it('全部 skipped → score 为 null，不得报 100', () => {
        const score = finalizeScore({ passed: 0, checked: 0, defects: [], skipped: [] });
        expect(score.score).toBeNull();
        expect(score.passed).toBeNull();
    });
});

describe('真实项目验收夹具（knowledge-hub 上一轮暴露的错误）', () => {
    let root: string;

    beforeEach(() => {
        root = makeTempProject();
        writeFiles(root, {
            // services 实际 20 个文件（排除 __init__）
            ...Object.fromEntries(
                Array.from({ length: 19 }, (_u, i) => [`apps/server/kbhub/services/s${i}.py`, 'x']),
            ),
            'apps/server/kbhub/services/__init__.py': '',
            // retrieval.py 只有 689 行
            'apps/server/kbhub/services/retrieval.py': Array.from(
                { length: 689 },
                (_u, i) => `# ${i + 1}`,
            ).join('\n'),
            // kind 无 CHECK 约束
            'db/migrations/0001_init.sql': "kind text not null default 'note',\n",
        });
    });

    afterEach(() => {
        fs.rmSync(root, { recursive: true, force: true });
    });

    it('抓出「services 17 个文件」（实际 20）', () => {
        const content = '- 服务层 | `apps/server/kbhub/services/`（17 个文件）';
        const score = scoreSkill({
            content,
            projectRoot: root,
            expectedDimensions: [],
            missingDimensions: [],
        });
        expect(score.defects.some((d) => d.kind === 'count-mismatch')).toBe(true);
    });

    it('抓出「retrieval.py:45-700」越界（文件 689 行）', () => {
        const content = '- 检索融合 | `apps/server/kbhub/services/retrieval.py:45-700`';
        const audit = auditAnchorsForTest(content, root);
        expect(audit.outOfRange).toContain('apps/server/kbhub/services/retrieval.py:45-700');
    });

    it('抓出「kind 由 CHECK 约束限制」的错位锚点', () => {
        // 锚点行只有 `kind text not null default 'note'`，没有 check
        const content = '- 状态枚举 | 由 `CHECK` 约束限制 | `db/migrations/0001_init.sql:1`';
        const score = scoreSkill({
            content,
            projectRoot: root,
            expectedDimensions: [],
            missingDimensions: [],
        });
        expect(score.defects.some((d) => d.kind === 'anchor-content')).toBe(true);
    });

    it('正确写法不产生缺陷', () => {
        const content = '- 服务层 | `apps/server/kbhub/services/`（20 个文件）';
        const score = scoreSkill({
            content,
            projectRoot: root,
            expectedDimensions: [],
            missingDimensions: [],
        });
        expect(score.defects).toEqual([]);
        expect(score.passed).toBe(true);
    });
});

describe('评分报告渲染', () => {
    it('含评分表与缺陷明细', () => {
        const text = renderScoreReport([
            {
                name: 'domain',
                score: {
                    score: 80,
                    passed: false,
                    checked: 5,
                    passedChecks: 4,
                    defects: [
                        { kind: 'count-mismatch', line: 12, claimed: '17 个文件', actual: '20', evidence: 'x/' },
                    ],
                    skipped: [],
                },
            },
        ]);
        expect(text).toContain('domain');
        expect(text).toContain('80 / 100');
        expect(text).toContain('17 个文件');
        expect(text).toContain('缺陷明细');
    });
});

