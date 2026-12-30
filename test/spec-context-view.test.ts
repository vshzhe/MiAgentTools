/**
 * 阶段上下文：按单元引选取原文，不复制无关需求，超预算明确截断。
 */

import { describe, it, expect, afterEach } from 'vitest';
import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import { buildSpecContext } from '../src/core/spec/context-view.js';

const roots: string[] = [];

function makeProject(): { root: string; changeRoot: string } {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), 'iagent-context-'));
    roots.push(root);
    const changeRoot = path.join(root, 'openspec', 'changes', 'demo');
    fs.mkdirSync(path.join(changeRoot, 'specs', 'auth'), { recursive: true });
    fs.writeFileSync(path.join(changeRoot, 'proposal.md'), [
        '## Why', '需要登录。', '', '## What Changes', '- 新增登录', '', '## Impact', '### Impact Analysis', '- `login()`', '',
    ].join('\n'));
    fs.writeFileSync(path.join(changeRoot, 'design.md'), [
        '## Decisions', '使用现有会话机制。', '', '## 架构影响', '鉴权模块。', '',
    ].join('\n'));
    fs.writeFileSync(path.join(changeRoot, 'exploration.md'), [
        '## Decisions', 'D1 采用现有会话。', '', '## 未决问题', '无。', '',
    ].join('\n'));
    fs.writeFileSync(path.join(changeRoot, 'specs', 'auth', 'spec.md'), [
        '## ADDED Requirements', '',
        '### Requirement: 登录', '系统 SHALL 校验凭据。', '',
        '#### Scenario: 成功登录', '- **WHEN** 凭据正确', '- **THEN** 返回会话', '',
        '### Requirement: 注销', '系统 SHALL 清除会话。', '',
        '#### Scenario: 退出登录', '- **WHEN** 用户退出', '- **THEN** 会话失效', '',
    ].join('\n'));
    fs.writeFileSync(path.join(changeRoot, 'tasks.md'), [
        '## 1. 实现', '',
        '- [ ] 1.1 [代码] 实现登录',
        '  - 文件：`src/login.ts`',
        '  - 验证：单测通过',
        '  - Spec Ref：auth / 登录',
        '  - Scenario Ref：成功登录', '',
        '- [ ] 1.2 [代码] 实现注销',
        '  - 文件：`src/logout.ts`', '',
    ].join('\n'));
    return { root, changeRoot };
}

afterEach(() => {
    for (const root of roots.splice(0)) fs.rmSync(root, { recursive: true, force: true });
});

describe('阶段上下文', () => {
    it('apply 返回任务片段与命中的需求/场景，不返回无关需求', () => {
        const { root } = makeProject();
        const view = buildSpecContext({ projectRoot: root, changeName: 'demo', phase: 'apply', unit: '1.1' });
        const headings = view.sections.map((section) => section.heading);
        expect(headings).toContain('Task 1.1');
        expect(headings).toContain('Requirement: 登录');
        expect(headings).toContain('Scenario: 成功登录');
        expect(headings).not.toContain('Requirement: 注销');
        expect(view.task?.files).toEqual(['src/login.ts']);
        const task = view.sections.find((section) => section.heading === 'Task 1.1')!;
        expect(task.content).toContain('验证：单测通过');
        expect(task.startLine).toBe(3);
    });

    it('apply 不把下一个任务的内容并入当前任务', () => {
        const { root } = makeProject();
        const view = buildSpecContext({ projectRoot: root, changeName: 'demo', phase: 'apply', unit: '1.1' });
        const task = view.sections.find((section) => section.heading === 'Task 1.1')!;
        expect(task.content).not.toContain('实现注销');
    });

    it('propose 优先给探索决策，verify 给需求与任务', () => {
        const { root } = makeProject();
        const propose = buildSpecContext({ projectRoot: root, changeName: 'demo', phase: 'propose' });
        expect(propose.sections[0].heading).toBe('Decisions');
        const verify = buildSpecContext({ projectRoot: root, changeName: 'demo', phase: 'verify' });
        const headings = verify.sections.map((section) => section.heading);
        expect(headings).toEqual(expect.arrayContaining(['Requirement: 登录', 'Scenario: 成功登录', '1. 实现']));
        expect(verify.fingerprint).not.toBe('unavailable');
    });

    it('超出预算时截断并说明后续读取位置', () => {
        const { root, changeRoot } = makeProject();
        fs.appendFileSync(path.join(changeRoot, 'proposal.md'), `\n${'补充说明'.repeat(400)}\n`);
        const view = buildSpecContext({
            projectRoot: root, changeName: 'demo', phase: 'verify', maxChars: 1000,
        });
        expect(view.truncated).toBe(true);
        const truncated = view.sections.find((section) => section.truncated === true);
        expect(truncated?.content).toContain('已截断');
        expect(view.sections.reduce((sum, section) => sum + section.content.length, 0))
            .toBeLessThanOrEqual(1000 + 100);
        expect(view.omitted.sections).toBeGreaterThan(0);
    });

    it('apply 缺少 unit 或任务不存在时拒绝', () => {
        const { root } = makeProject();
        expect(() => buildSpecContext({ projectRoot: root, changeName: 'demo', phase: 'apply' }))
            .toThrow('必须指定 --unit');
        expect(() => buildSpecContext({ projectRoot: root, changeName: 'demo', phase: 'apply', unit: '9.9' }))
            .toThrow('任务 9.9 不存在');
    });
});
