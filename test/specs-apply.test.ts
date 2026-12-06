/**
 * specs-apply：delta → 主规格确定性合并内核（`iagent spec sync`）。
 *
 * 覆盖：ADDED/MODIFIED/REMOVED/RENAMED 四操作、保序重组、early-sync 幂等、
 * 场景多重集防漂移、near-miss、跨段冲突、结构校验、全量不写盘语义、dry-run。
 */

import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import {
    buildUpdatedSpec,
    foldRequirementName,
    normalizeRequirementName,
    parseDeltaPlan,
    runSpecSync,
} from '../src/core/spec/specs-apply.js';

let projectRoot: string;

beforeEach(() => {
    projectRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'iagent-spec-sync-'));
});

afterEach(() => {
    fs.rmSync(projectRoot, { recursive: true, force: true });
});

/** 写变更 delta spec */
function writeDelta(changeName: string, capability: string, content: string): string {
    const filePath = path.join(projectRoot, 'openspec', 'changes', changeName, 'specs', capability, 'spec.md');
    fs.mkdirSync(path.dirname(filePath), { recursive: true });
    fs.writeFileSync(filePath, content, 'utf8');
    return filePath;
}

/** 写主规格 */
function writeMainSpec(capability: string, content: string): string {
    const filePath = path.join(projectRoot, 'openspec', 'specs', capability, 'spec.md');
    fs.mkdirSync(path.dirname(filePath), { recursive: true });
    fs.writeFileSync(filePath, content, 'utf8');
    return filePath;
}

const MAIN_AUTH = `# auth Specification

## Purpose

认证域提供登录与登出能力，覆盖会话建立、会话销毁与失败路径的统一可观测行为。

## Requirements

### Requirement: Login

系统 SHALL 支持用户名密码登录。

#### Scenario: 登录成功
- **WHEN** 用户提交正确凭据
- **THEN** 返回会话

### Requirement: Logout

系统 SHALL 支持会话销毁。

#### Scenario: 登出成功
- **WHEN** 用户请求登出
- **THEN** 会话失效
`;

describe('normalize / fold 名称', () => {
    it('剥尾部闭合 # 串与空白', () => {
        expect(normalizeRequirementName('Login  ##')).toBe('Login');
    });

    it('fold：大小写与空白折叠（仅 near-miss 用）', () => {
        expect(foldRequirementName('Log In')).toBe('log in');
        expect(foldRequirementName('  LOG   IN ')).toBe('log in');
    });
});

describe('ADDED', () => {
    it('新 capability：创建骨架并携带 Purpose', () => {
        writeDelta('c1', 'auth', `## Purpose\n\n认证与授权能力，提供令牌签发、校验与撤销的完整生命周期行为定义。\n\n## ADDED Requirements\n\n### Requirement: Token Issue\n\n系统 SHALL 签发令牌。\n\n#### Scenario: 签发\n- **WHEN** 请求签发\n- **THEN** 返回令牌\n`);
        const result = runSpecSync(projectRoot, 'c1');
        expect(result.ok).toBe(true);
        expect(result.totals.added).toBe(1);
        const created = fs.readFileSync(path.join(projectRoot, 'openspec', 'specs', 'auth', 'spec.md'), 'utf8');
        expect(created).toContain('# auth Specification');
        expect(created).toContain('令牌签发');
        expect(created).toContain('### Requirement: Token Issue');
        expect(created).toContain('## Requirements');
    });

    it('已有主规格：追加到末尾且保序', () => {
        writeMainSpec('auth', MAIN_AUTH);
        writeDelta('c2', 'auth', `## ADDED Requirements\n\n### Requirement: Refresh\n\n系统 SHALL 刷新会话。\n\n#### Scenario: 刷新\n- **WHEN** 会话将过期\n- **THEN** 返回新会话\n`);
        runSpecSync(projectRoot, 'c2');
        const merged = fs.readFileSync(path.join(projectRoot, 'openspec', 'specs', 'auth', 'spec.md'), 'utf8');
        const loginIdx = merged.indexOf('### Requirement: Login');
        const logoutIdx = merged.indexOf('### Requirement: Logout');
        const refreshIdx = merged.indexOf('### Requirement: Refresh');
        expect(loginIdx).toBeGreaterThan(-1);
        expect(logoutIdx).toBeGreaterThan(loginIdx);
        expect(refreshIdx).toBeGreaterThan(logoutIdx);
    });

    it('同名同内容 → early-sync no-op（in-sync 且不写盘）', () => {
        writeMainSpec('auth', MAIN_AUTH);
        writeDelta('c3', 'auth', `## ADDED Requirements\n\n### Requirement: Login\n\n系统 SHALL 支持用户名密码登录。\n\n#### Scenario: 登录成功\n- **WHEN** 用户提交正确凭据\n- **THEN** 返回会话\n`);
        const result = runSpecSync(projectRoot, 'c3');
        expect(result.ok).toBe(true);
        expect(result.results[0].status).toBe('in-sync');
        expect(result.changedFiles).toEqual([]);
    });

    it('同名不同内容 → added-conflict', () => {
        writeMainSpec('auth', MAIN_AUTH);
        writeDelta('c4', 'auth', `## ADDED Requirements\n\n### Requirement: Login\n\n系统 SHALL 用 OAuth 登录。\n\n#### Scenario: 登录成功\n- **WHEN** 用户提交令牌\n- **THEN** 返回会话\n`);
        const result = runSpecSync(projectRoot, 'c4');
        expect(result.ok).toBe(false);
        expect(result.results[0].diagnostics.some((d) => d.code === 'added-conflict')).toBe(true);
        expect(result.changedFiles).toEqual([]);
    });

    it('near-miss（大小写不同）→ added-near-miss', () => {
        writeMainSpec('auth', MAIN_AUTH);
        writeDelta('c5', 'auth', `## ADDED Requirements\n\n### Requirement: LOGIN\n\n系统 SHALL 用 OAuth 登录。\n\n#### Scenario: 登录\n- **WHEN** 用户提交令牌\n- **THEN** 返回会话\n`);
        const result = runSpecSync(projectRoot, 'c5');
        expect(result.ok).toBe(false);
        expect(result.results[0].diagnostics.some((d) => d.code === 'added-near-miss')).toBe(true);
    });
});

describe('MODIFIED', () => {
    it('整块替换并保留位置', () => {
        writeMainSpec('auth', MAIN_AUTH);
        writeDelta('m1', 'auth', `## MODIFIED Requirements\n\n### Requirement: Logout\n\n系统 SHALL 支持会话销毁并审计。\n\n#### Scenario: 登出成功\n- **WHEN** 用户请求登出\n- **THEN** 会话失效且写入审计\n`);
        const result = runSpecSync(projectRoot, 'm1');
        expect(result.ok).toBe(true);
        expect(result.totals.modified).toBe(1);
        const merged = fs.readFileSync(path.join(projectRoot, 'openspec', 'specs', 'auth', 'spec.md'), 'utf8');
        expect(merged).toContain('写入审计');
        expect(merged.indexOf('### Requirement: Logout')).toBeGreaterThan(merged.indexOf('### Requirement: Login'));
    });

    it('主规格不存在该块 → modified-not-found（MUST NOT 新建）', () => {
        writeMainSpec('auth', MAIN_AUTH);
        writeDelta('m2', 'auth', `## MODIFIED Requirements\n\n### Requirement: Ghost\n\n系统 SHALL 做某事。\n\n#### Scenario: 某场景\n- **WHEN** 某事\n- **THEN** 完成\n`);
        const result = runSpecSync(projectRoot, 'm2');
        expect(result.ok).toBe(false);
        expect(result.results[0].diagnostics.some((d) => d.code === 'modified-not-found')).toBe(true);
    });

    it('场景漂移（丢场景）→ modified-scenario-drift', () => {
        writeMainSpec('auth', MAIN_AUTH);
        // 主规格有「登录成功」场景，MODIFIED 里没有
        writeDelta('m3', 'auth', `## MODIFIED Requirements\n\n### Requirement: Login\n\n系统 SHALL 支持登录。\n\n#### Scenario: 登录失败\n- **WHEN** 凭据错误\n- **THEN** 返回 401\n`);
        const result = runSpecSync(projectRoot, 'm3');
        expect(result.ok).toBe(false);
        const diagnostic = result.results[0].diagnostics.find((d) => d.code === 'modified-scenario-drift');
        expect(diagnostic?.message).toContain('登录成功');
    });

    it('同名同内容 → modified 不计数（in-sync）', () => {
        writeMainSpec('auth', MAIN_AUTH);
        writeDelta('m4', 'auth', `## MODIFIED Requirements\n\n### Requirement: Logout\n\n系统 SHALL 支持会话销毁。\n\n#### Scenario: 登出成功\n- **WHEN** 用户请求登出\n- **THEN** 会话失效\n`);
        const result = runSpecSync(projectRoot, 'm4');
        expect(result.ok).toBe(true);
        expect(result.results[0].status).toBe('in-sync');
    });

    it('新规格含 MODIFIED → target-missing-modified-renamed', () => {
        writeDelta('m5', 'brand-new', `## MODIFIED Requirements\n\n### Requirement: X\n\n系统 SHALL 做某事。\n\n#### Scenario: S\n- **WHEN** 某事\n- **THEN** 完成\n`);
        const result = runSpecSync(projectRoot, 'm5');
        expect(result.ok).toBe(false);
        expect(result.results[0].diagnostics.some((d) => d.code === 'target-missing-modified-renamed')).toBe(true);
    });
});

describe('REMOVED', () => {
    it('删除既有块', () => {
        writeMainSpec('auth', MAIN_AUTH);
        writeDelta('r1', 'auth', `## REMOVED Requirements\n\n### Requirement: Logout\n\n**Reason**: 改为无状态会话\n\n**Migration**: 客户端清理本地令牌\n`);
        const result = runSpecSync(projectRoot, 'r1');
        expect(result.ok).toBe(true);
        expect(result.totals.removed).toBe(1);
        const merged = fs.readFileSync(path.join(projectRoot, 'openspec', 'specs', 'auth', 'spec.md'), 'utf8');
        expect(merged).not.toContain('### Requirement: Logout');
        expect(merged).toContain('### Requirement: Login');
    });

    it('源不存在 → removed-already-synced（warning，不失败）', () => {
        writeMainSpec('auth', MAIN_AUTH);
        writeDelta('r2', 'auth', `## REMOVED Requirements\n\n### Requirement: Ghost\n\n**Reason**: 无\n\n**Migration**: 无\n`);
        const result = runSpecSync(projectRoot, 'r2');
        expect(result.ok).toBe(true);
        expect(result.results[0].diagnostics.some((d) => d.code === 'removed-already-synced' && d.severity === 'warning')).toBe(true);
    });

    it('bullet 拼写也可识别', () => {
        writeMainSpec('auth', MAIN_AUTH);
        writeDelta('r3', 'auth', `## REMOVED Requirements\n\n- ### Requirement: Logout\n  **Reason**: 无状态\n  **Migration**: 清理本地\n`);
        const result = runSpecSync(projectRoot, 'r3');
        expect(result.ok).toBe(true);
        expect(result.totals.removed).toBe(1);
    });

    it('near-miss 拼错 → removed-missing-near-miss', () => {
        writeMainSpec('auth', MAIN_AUTH);
        writeDelta('r4', 'auth', `## REMOVED Requirements\n\n### Requirement: LOGOUT\n\n**Reason**: 无\n\n**Migration**: 无\n`);
        const result = runSpecSync(projectRoot, 'r4');
        expect(result.ok).toBe(false);
        expect(result.results[0].diagnostics.some((d) => d.code === 'removed-missing-near-miss')).toBe(true);
    });
});

describe('RENAMED', () => {
    it('改名保位', () => {
        writeMainSpec('auth', MAIN_AUTH);
        writeDelta('n1', 'auth', `## RENAMED Requirements\n\n- FROM: \`### Requirement: Logout\`\n- TO: \`### Requirement: Sign Out\`\n`);
        const result = runSpecSync(projectRoot, 'n1');
        expect(result.ok).toBe(true);
        expect(result.totals.renamed).toBe(1);
        const merged = fs.readFileSync(path.join(projectRoot, 'openspec', 'specs', 'auth', 'spec.md'), 'utf8');
        expect(merged).toContain('### Requirement: Sign Out');
        expect(merged).not.toContain('### Requirement: Logout');
        expect(merged.indexOf('### Requirement: Sign Out')).toBeGreaterThan(merged.indexOf('### Requirement: Login'));
    });

    it('FROM/TO 未配对 → unpaired-rename', () => {
        writeMainSpec('auth', MAIN_AUTH);
        writeDelta('n2', 'auth', `## RENAMED Requirements\n\n- FROM: \`### Requirement: Logout\`\n`);
        const result = runSpecSync(projectRoot, 'n2');
        expect(result.ok).toBe(false);
        expect(result.results[0].diagnostics.some((d) => d.code === 'unpaired-rename')).toBe(true);
    });

    it('目标已存在 → rename-target-exists', () => {
        writeMainSpec('auth', MAIN_AUTH);
        writeDelta('n3', 'auth', `## RENAMED Requirements\n\n- FROM: \`### Requirement: Logout\`\n- TO: \`### Requirement: Login\`\n`);
        const result = runSpecSync(projectRoot, 'n3');
        expect(result.ok).toBe(false);
        expect(result.results[0].diagnostics.some((d) => d.code === 'rename-target-exists')).toBe(true);
    });
});

describe('跨段冲突与结构校验', () => {
    it('ADDED ∩ MODIFIED → conflict-cross-section', () => {
        writeMainSpec('auth', MAIN_AUTH);
        writeDelta('x1', 'auth', `## ADDED Requirements\n\n### Requirement: Login\n\n系统 SHALL A。\n\n#### Scenario: S\n- **WHEN** a\n- **THEN** b\n\n## MODIFIED Requirements\n\n### Requirement: Login\n\n系统 SHALL B。\n\n#### Scenario: S\n- **WHEN** a\n- **THEN** b\n`);
        const result = runSpecSync(projectRoot, 'x1');
        expect(result.ok).toBe(false);
        expect(result.results[0].diagnostics.some((d) => d.code === 'conflict-cross-section')).toBe(true);
    });

    it('delta 无操作 → no-operations', () => {
        writeMainSpec('auth', MAIN_AUTH);
        writeDelta('x2', 'auth', `## Purpose\n\n只有 Purpose 的 delta。\n`);
        const result = runSpecSync(projectRoot, 'x2');
        expect(result.ok).toBe(false);
        expect(result.results[0].diagnostics.some((d) => d.code === 'no-operations')).toBe(true);
    });

    it('主规格混入 delta 段头 → target-structurally-invalid', () => {
        writeMainSpec('auth', `${MAIN_AUTH}\n## ADDED Requirements\n\n### Requirement: X\n\n系统 SHALL X。\n\n#### Scenario: S\n- **WHEN** a\n- **THEN** b\n`);
        writeDelta('x3', 'auth', `## ADDED Requirements\n\n### Requirement: Y\n\n系统 SHALL Y。\n\n#### Scenario: S2\n- **WHEN** c\n- **THEN** d\n`);
        const result = runSpecSync(projectRoot, 'x3');
        expect(result.ok).toBe(false);
        expect(result.results[0].diagnostics.some((d) => d.code === 'target-structurally-invalid')).toBe(true);
    });

    it('无 delta spec → no-delta-specs（全局诊断）', () => {
        fs.mkdirSync(path.join(projectRoot, 'openspec', 'changes', 'empty'), { recursive: true });
        const result = runSpecSync(projectRoot, 'empty');
        expect(result.ok).toBe(false);
        expect(result.diagnostics.some((d) => d.code === 'no-delta-specs')).toBe(true);
    });
});

describe('全量不写盘语义', () => {
    it('一个 capability 失败 → 其他成功项也不写', () => {
        writeMainSpec('auth', MAIN_AUTH);
        writeMainSpec('billing', `# billing Specification\n\n## Purpose\n\n计费域提供账单生成与计费规则配置，覆盖月度结算与退款流程的完整行为定义。\n\n## Requirements\n\n### Requirement: Invoice\n\n系统 SHALL 生成账单。\n\n#### Scenario: 生成\n- **WHEN** 月末\n- **THEN** 生成账单\n`);
        // auth 合法，billing 失败
        writeDelta('multi', 'auth', `## ADDED Requirements\n\n### Requirement: Refresh\n\n系统 SHALL 刷新会话。\n\n#### Scenario: 刷新\n- **WHEN** 会话将过期\n- **THEN** 返回新会话\n`);
        writeDelta('multi', 'billing', `## ADDED Requirements\n\n### Requirement: Invoice\n\n系统 SHALL 重复定义。\n\n#### Scenario: 重复\n- **WHEN** a\n- **THEN** b\n`);
        const result = runSpecSync(projectRoot, 'multi');
        expect(result.ok).toBe(false);
        expect(result.changedFiles).toEqual([]);
        const authMerged = fs.readFileSync(path.join(projectRoot, 'openspec', 'specs', 'auth', 'spec.md'), 'utf8');
        expect(authMerged).not.toContain('### Requirement: Refresh');
    });
});

describe('dry-run 与幂等', () => {
    it('dry-run 计算 counts 但不写盘', () => {
        writeMainSpec('auth', MAIN_AUTH);
        writeDelta('d1', 'auth', `## ADDED Requirements\n\n### Requirement: Refresh\n\n系统 SHALL 刷新会话。\n\n#### Scenario: 刷新\n- **WHEN** 会话将过期\n- **THEN** 返回新会话\n`);
        const result = runSpecSync(projectRoot, 'd1', { dryRun: true });
        expect(result.ok).toBe(true);
        expect(result.totals.added).toBe(1);
        expect(result.results[0].status).toBe('would-apply');
        expect(result.changedFiles).toEqual([]);
        expect(fs.readFileSync(path.join(projectRoot, 'openspec', 'specs', 'auth', 'spec.md'), 'utf8')).not.toContain('Refresh');
    });

    it('重放同一 delta → 第二次 in-sync', () => {
        writeMainSpec('auth', MAIN_AUTH);
        writeDelta('idem', 'auth', `## ADDED Requirements\n\n### Requirement: Refresh\n\n系统 SHALL 刷新会话。\n\n#### Scenario: 刷新\n- **WHEN** 会话将过期\n- **THEN** 返回新会话\n`);
        expect(runSpecSync(projectRoot, 'idem').totals.added).toBe(1);
        const second = runSpecSync(projectRoot, 'idem');
        expect(second.ok).toBe(true);
        expect(second.results[0].status).toBe('in-sync');
        expect(second.changedFiles).toEqual([]);
    });
});

describe('buildUpdatedSpec 纯函数', () => {
    it('目标为 null 时生成骨架（无 MODIFIED/RENAMED 时）', () => {
        const plan = parseDeltaPlan(
            `## ADDED Requirements\n\n### Requirement: A\n\n系统 SHALL A。\n\n#### Scenario: S\n- **WHEN** a\n- **THEN** b\n`,
            '/tmp/delta.md',
            'demo',
        );
        const built = buildUpdatedSpec(plan, null, 'change-demo');
        expect(built.rebuilt).toContain('# demo Specification');
        expect(built.rebuilt).toContain('TBD - created by sync from change change-demo');
        expect(built.counts.added).toBe(1);
    });
});
