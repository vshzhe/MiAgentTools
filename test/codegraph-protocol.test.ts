import { describe, it, expect } from 'vitest';

import {
    CODEGRAPH_BUSY_LADDER,
    CODEGRAPH_CALL_DISCIPLINE,
    CODEGRAPH_CLI_BOUNDARY,
    CODEGRAPH_LOCK_CONFLICT_PATTERNS,
    CODEGRAPH_LOCK_LADDER,
    CODEGRAPH_RELEASE_PROTOCOL,
    renderCodegraphLockLadder,
    renderCodegraphProbeOrder,
    renderCodegraphReleaseProtocol,
} from '../src/core/templates/codegraph-protocol.js';
import { getSpecExploreSkillTemplate } from '../src/core/templates/workflows/spec-explore.js';
import { getDebugSkillTemplate } from '../src/core/templates/workflows/debug.js';
import { getProjectInitSkillTemplate } from '../src/core/templates/workflows/project-init.js';
import { getSpecArchiveChangeSkillTemplate } from '../src/core/templates/workflows/spec-archive.js';
import { getMigrationSkillTemplate } from '../src/core/templates/workflows/migration.js';
import { getSpecBulkArchiveSkillTemplate } from '../src/core/templates/workflows/spec-bulk-archive.js';
import { getWorkflowSkillTemplate } from '../src/core/templates/workflows/workflow.js';
import { getAutoWorkflowSkillTemplate } from '../src/core/templates/workflows/auto-workflow.js';
import { getFeatureDocSkillTemplate } from '../src/core/templates/workflows/feature-doc.js';
import { getFrontendSkillGenSkillTemplate } from '../src/core/templates/workflows/frontend-skill-gen.js';
import { getBackendSkillGenSkillTemplate } from '../src/core/templates/workflows/backend-skill-gen.js';
import type { SkillTemplate } from '../src/core/templates/types.js';

/** 技能正文 + 全部参考文件（深潜协议下沉在 references/，断言需覆盖两者） */
function fullText(template: SkillTemplate): string {
    const refs = (template.references ?? []).map((ref) => ref.content).join('\n');
    return `${template.instructions}\n${refs}`;
}

describe('CodeGraph call discipline', () => {
    it('names codegraph_explore as the primary channel and marks other tools optional', () => {
        expect(CODEGRAPH_CALL_DISCIPLINE).toContain('codegraph_explore');
        expect(CODEGRAPH_CALL_DISCIPLINE).toContain('可选');
        for (const tool of ['codegraph_files', 'codegraph_search', 'codegraph_context']) {
            expect(CODEGRAPH_CALL_DISCIPLINE).toContain(tool);
        }
    });

    it('requires serial calls and bounded queries', () => {
        expect(CODEGRAPH_CALL_DISCIPLINE).toContain('同一时刻只发一个');
        expect(CODEGRAPH_CALL_DISCIPLINE).toContain('maxFiles');
        expect(CODEGRAPH_CALL_DISCIPLINE).toContain('MUST NOT 并行');
    });
});

describe('CodeGraph busy ladder', () => {
    it('retries the same call at most twice with a 5-10s wait', () => {
        expect(CODEGRAPH_BUSY_LADDER).toContain('5–10 秒');
        expect(CODEGRAPH_BUSY_LADDER).toContain('2 次');
        expect(CODEGRAPH_BUSY_LADDER).toContain('busy');
    });

    it('degrades to built-in tools without touching the index lock', () => {
        expect(CODEGRAPH_BUSY_LADDER).toContain('Glob / Grep');
        expect(CODEGRAPH_BUSY_LADDER).toContain('MUST NOT 因 busy 判「索引不可用」');
        expect(CODEGRAPH_BUSY_LADDER).toContain('codegraph unlock');
        expect(CODEGRAPH_BUSY_LADDER).toContain('codegraph sync');
    });
});

describe('CodeGraph CLI boundary', () => {
    it('allows only status / unlock / sync', () => {
        expect(CODEGRAPH_CLI_BOUNDARY).toContain('status');
        expect(CODEGRAPH_CLI_BOUNDARY).toContain('unlock');
        expect(CODEGRAPH_CLI_BOUNDARY).toContain('sync');
    });

    it('forbids MCP tool names as CLI subcommands', () => {
        expect(CODEGRAPH_CLI_BOUNDARY).toContain('codegraph search');
        expect(CODEGRAPH_CLI_BOUNDARY).toContain('不存在');
        expect(CODEGRAPH_CLI_BOUNDARY).toContain('unknown command');
    });
});

describe('probe order unchanged', () => {
    it('keeps the three-channel probe and the guardrails', () => {
        const withCli = renderCodegraphProbeOrder({ withCli: true });
        expect(withCli).toContain('codegraph status --json');
        expect(withCli).toContain('工具名缺失 ≠ 索引不可用');
        const withoutCli = renderCodegraphProbeOrder({ withCli: false });
        expect(withoutCli).toContain('本技能不执行 CLI');
    });
});

describe('templates consume the single source', () => {
    it('spec-explore scans through the primary channel', () => {
        const text = fullText(getSpecExploreSkillTemplate());
        expect(text).toContain('CodeGraph 调用纪律');
        expect(text).toContain('主通道 \u0060codegraph_explore\u0060');
        expect(text).toContain('CodeGraph busy 阶梯');
        expect(text).toContain('CodeGraph CLI 边界');
        expect(text).not.toContain('用 \u0060codegraph_files\u0060 工具**扫描项目文件结构**');
    });

    it('debug maps call chain tools to the primary channel', () => {
        const text = fullText(getDebugSkillTemplate());
        expect(text).toContain('CodeGraph 调用纪律');
        expect(text).toContain('可选通道');
        expect(text).toContain('主通道');
    });

    it('project-init / archive / bulk-archive carry busy and CLI boundaries', () => {
        for (const text of [
            fullText(getProjectInitSkillTemplate()),
            fullText(getSpecArchiveChangeSkillTemplate()),
            fullText(getSpecBulkArchiveSkillTemplate()),
        ]) {
            expect(text).toContain('CodeGraph busy 阶梯');
            expect(text).toContain('CodeGraph CLI 边界');
        }
    });

    it('migration carries the call discipline without the CLI boundary (no CLI permission)', () => {
        const text = fullText(getMigrationSkillTemplate());
        expect(text).toContain('CodeGraph 调用纪律');
        expect(text).toContain('CodeGraph busy 阶梯');
        expect(text).not.toContain('codegraph status');
    });
});

describe('CodeGraph 锁阶梯（四类锁产物 + 三元一致性）', () => {
    it('完整形态渲染四类锁产物与五态分流', () => {
        const text = renderCodegraphLockLadder({ withCli: true });
        for (const artifact of ['codegraph.lock', 'writer.pid', 'rebuild.pid', 'daemon.pid']) {
            expect(text).toContain(artifact);
        }
        for (const state of [
            'healthy-writer',
            'stale-suspect',
            'stale-recoverable',
            'rebuild-in-progress',
            'no-lock',
        ]) {
            expect(text).toContain(state);
        }
        expect(text).toContain('daemon.log');
        expect(text).toContain('60 秒');
        expect(text).toContain('stale-cleanable');
        expect(text).toContain('iagent codegraph cleanup --json');
        expect(text).toContain('iagent codegraph status --json');
    });

    it('完整形态声明 unlock 语义与触发条件', () => {
        const text = renderCodegraphLockLadder({ withCli: true });
        expect(text).toContain('不删除 `writer.pid`');
        expect(text).toContain('恰一次');
        expect(text).toContain('MUST NOT 把「`writer.pid` 不存活」写成 unlock 的触发条件');
    });

    it('无 CLI 形态不渲染 unlock / sync / cleanup 指令', () => {
        const text = renderCodegraphLockLadder({ withCli: false });
        // 只读形态不得出现任何「执行」类指令行（禁止性表述除外）
        expect(text).not.toContain('`unlock-once`');
        expect(text).not.toContain('可按需执行 `codegraph sync`');
        expect(text).not.toContain('iagent codegraph cleanup');
        expect(text).not.toContain('codegraph status');
        expect(text).toContain('stale-cleanable');
        expect(text).toContain('MUST NOT 执行 `codegraph unlock` / `codegraph sync`');
        expect(text).toContain('本技能不执行 CLI');
        expect(text).toContain('按**存活**处理');
    });

    it('兼容常量与完整形态渲染结果一致', () => {
        expect(CODEGRAPH_LOCK_LADDER).toBe(renderCodegraphLockLadder({ withCli: true }));
    });

    it('锁冲突文案常量为 busy 阶梯之外的第二条识别源', () => {
        expect(CODEGRAPH_LOCK_CONFLICT_PATTERNS).toContain(
            'CodeGraph database is locked by another process',
        );
        expect(CODEGRAPH_LOCK_CONFLICT_PATTERNS).toContain(
            'CodeGraph index rebuild is in progress',
        );
        expect(CODEGRAPH_BUSY_LADDER).toContain('锁冲突 MUST NOT 判为 busy');
    });
});

describe('CodeGraph busy 与 CLI 边界（扩展断言）', () => {
    it('busy 阶梯保留三次上限并分流锁冲突', () => {
        expect(CODEGRAPH_BUSY_LADDER).toContain('5–10 秒');
        expect(CODEGRAPH_BUSY_LADDER).toContain('至多 **2 次**');
        expect(CODEGRAPH_BUSY_LADDER).toContain('锁冲突 MUST NOT 判为 busy');
        expect(CODEGRAPH_BUSY_LADDER).toContain('CODEGRAPH_LOCK_CONFLICT_PATTERNS');
    });

    it('CLI 边界声明 unlock 只处理死写锁且不碰 writer.pid', () => {
        expect(CODEGRAPH_CLI_BOUNDARY).toContain('stale-recoverable');
        expect(CODEGRAPH_CLI_BOUNDARY).toContain('不删除 `writer.pid`');
        expect(CODEGRAPH_CLI_BOUNDARY).toContain('`lockState=no-lock`');
    });

    it('CLI 边界仍禁止把 MCP 工具名当子命令', () => {
        expect(CODEGRAPH_CLI_BOUNDARY).toContain('unknown command');
        expect(CODEGRAPH_CLI_BOUNDARY).toContain('MUST NOT 重试同类 CLI 子命令');
    });

    it('CLI 边界补充 stale-cleanable / cleanup 触发条件与 iagent codegraph 入口', () => {
        expect(CODEGRAPH_CLI_BOUNDARY).toContain('stale-cleanable');
        expect(CODEGRAPH_CLI_BOUNDARY).toContain('iagent codegraph cleanup --json');
        expect(CODEGRAPH_CLI_BOUNDARY).toContain('iagent codegraph status --json');
        expect(CODEGRAPH_CLI_BOUNDARY).toContain('MUST NOT 调用');
    });
});

describe('CodeGraph 任务后状态归还协议', () => {
    it('可执行形态要求 cleanup 恰一次、记录结果且不停止存活 daemon', () => {
        const text = renderCodegraphReleaseProtocol({ withCli: true });
        expect(text).toBe(CODEGRAPH_RELEASE_PROTOCOL);
        expect(text).toContain('iagent codegraph cleanup --json');
        expect(text).toContain('removed');
        expect(text).toContain('不发送终止信号');
        expect(text).toContain('不主动停止存活 daemon');
        expect(text).toContain('MUST NOT 阻断主流程');
    });

    it('只读形态声明降级且不出现清理命令', () => {
        const text = renderCodegraphReleaseProtocol({ withCli: false });
        expect(text).toContain('只读降级');
        expect(text).toContain('MUST NOT 为清理扩大白名单');
        expect(text).not.toContain('iagent codegraph cleanup');
    });

    it('CLI 型技能模板均插值可执行形态状态归还协议', () => {
        for (const template of [
            getSpecExploreSkillTemplate(),
            getDebugSkillTemplate(),
            getProjectInitSkillTemplate(),
            getSpecArchiveChangeSkillTemplate(),
            getSpecBulkArchiveSkillTemplate(),
            getWorkflowSkillTemplate(),
            getAutoWorkflowSkillTemplate(),
        ]) {
            const text = fullText(template);
            expect(text).toContain('CodeGraph 任务后状态归还');
            expect(text).toContain('iagent codegraph cleanup --json');
        }
    });

    it('migration 与只读 MCP 技能只声明只读降级且不扩白名单', () => {
        for (const template of [
            getMigrationSkillTemplate(),
            getFeatureDocSkillTemplate(),
            getFrontendSkillGenSkillTemplate(),
            getBackendSkillGenSkillTemplate(),
        ]) {
            const text = fullText(template);
            expect(text).toContain('只读降级');
            expect(text).not.toContain('iagent codegraph cleanup');
        }
        for (const template of [
            getFeatureDocSkillTemplate(),
            getFrontendSkillGenSkillTemplate(),
            getBackendSkillGenSkillTemplate(),
        ]) {
            expect(template.allowedTools).not.toContain('Bash(iagent:*)');
        }
    });

    it('spec-bulk-archive 声明清理仅主代理单点执行', () => {
        const text = fullText(getSpecBulkArchiveSkillTemplate());
        expect(text).toContain('仅主代理单点执行');
        expect(text).toContain('并行子代理 MUST NOT 执行');
    });
});
