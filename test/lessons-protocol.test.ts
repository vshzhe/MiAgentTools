/**
 * lessons 协议单一源与技能接入：加载分级 / 回执字段 / 授权面 / 加载契约边界。
 *
 * 覆盖 `lesson-loading-contract` 的全部 Scenario。
 */

import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import {
    LESSONS_PROTOCOL_REFERENCE,
    LESSONS_PROTOCOL_FULL,
    LESSON_LOADING_PROTOCOL,
    renderLessonCaptureProtocol,
    renderLessonProtocolPointer,
} from '../src/core/templates/lessons-protocol.js';
import { DYNAMIC_RULE_LOADING_FULL } from '../src/core/templates/rule-loading-protocol.js';
import { classifyRuleSources, type RuleSourceLike } from '../src/core/rule-selection.js';
import { collectRuleSources } from '../src/commands/rules.js';
import { appendLesson, readLessonStore, selectLessons } from '../src/core/lessons.js';
import { getDebugSkillTemplate } from '../src/core/templates/workflows/debug.js';
import { getSpecApplyChangeSkillTemplate } from '../src/core/templates/workflows/spec-apply.js';
import { getSpecVerifyProposalSkillTemplate } from '../src/core/templates/workflows/spec-verify-proposal.js';
import { getReviewSkillTemplate } from '../src/core/templates/workflows/review.js';

function makeTempProject(): string {
    return fs.mkdtempSync(path.join(os.tmpdir(), 'iagent-lessons-protocol-'));
}

/** 受接入的 4 个技能 */
function attachedSkills(): { name: string; instructions: string; allowedTools: string; references: { path: string }[] }[] {
    const list = [
        [getDebugSkillTemplate(), 'iagent_debug'],
        [getSpecApplyChangeSkillTemplate(), 'iagent_spec_apply'],
        [getSpecVerifyProposalSkillTemplate(), 'iagent_spec_verify_proposal'],
        [getReviewSkillTemplate(), 'iagent_review'],
    ] as const;
    return list.map(([template, name]) => ({
        name,
        instructions: template.instructions,
        allowedTools: template.allowedTools ?? '',
        references: template.references ?? [],
    }));
}

describe('阶段收尾自评协议接入', () => {
    it('Scenario: apply 编译失败后修复成功触发自评（触发信号在正文）', () => {
        const text = getSpecApplyChangeSkillTemplate().instructions;
        expect(text).toContain('收尾自评');
        expect(text).toContain('§8 或 §9 曾失败并经修复通过');
    });

    it('Scenario: review 仅有 P2 不写教训（正文声明）', () => {
        // 变更 upgrade-review-multistage-dimensions：分级由 SUGGESTION 改为 P2（语义等价）
        const text = getReviewSkillTemplate().instructions;
        expect(text).toContain('P2 不写教训');
    });

    it('Scenario: debug 根因定位成功写入教训（触发信号在正文）', () => {
        const text = getDebugSkillTemplate().instructions;
        expect(text).toContain('存在「症状 → 根因」对');
    });

    it('Scenario: 无教训时直通（协议正文声明）', () => {
        expect(LESSONS_PROTOCOL_FULL).toContain('判定为无教训');
        expect(LESSONS_PROTOCOL_FULL).toContain('MUST NOT 写入空条目');
        expect(LESSONS_PROTOCOL_FULL).toContain('MUST NOT 请求用户确认');
    });

    it('4 个技能正文均含协议引用与 references 定义', () => {
        for (const skill of attachedSkills()) {
            expect(skill.instructions).toContain('教训');
            expect(skill.instructions).toContain(LESSONS_PROTOCOL_REFERENCE);
            expect(skill.references.map((item) => item.path)).toContain(LESSONS_PROTOCOL_REFERENCE);
        }
    });

    it('Scenario: 加载动作落在实质工作之前（不回退为仅收尾段提及）', () => {
        // 回归护栏：曾出现「只有收尾指针、加载协议要等收尾才被读到」的接线缺失。
        // 加载指令 MUST 出现在规则基线段（或该段强制阅读的 references）里，而不是只在收尾段。
        const refload = (skill: { references: { path: string; content: string }[] }): string =>
            skill.references.map((item) => item.content).join('\n');
        for (const skill of attachedSkills()) {
            const full = `${skill.instructions}\n${refload(skill)}`;
            expect(full, `${skill.name} 缺加载动作`).toContain('iagent lessons list --json --type');
        }
    });

    it('加载指针按技能类型取值（impl / spec / review）', () => {
        const joined = (skill: { instructions: string; references?: { content: string }[] }): string =>
            [skill.instructions, ...(skill.references ?? []).map((item) => item.content)].join('\n');

        // debug：加载指令在规则基线细则（references/gates-and-rules.md）
        expect(joined(getDebugSkillTemplate())).toContain('iagent lessons list --json --type impl');
        // review / verify-proposal：加载指针在主文件（规则基线段之后）
        expect(getReviewSkillTemplate().instructions).toContain('iagent lessons list --json --type review');
        expect(getSpecVerifyProposalSkillTemplate().instructions).toContain('iagent lessons list --json --type spec');
        // spec-apply：加载指令在规则基线细则（references/rule-loading.md）
        expect(joined(getSpecApplyChangeSkillTemplate())).toContain('iagent lessons list --json --type <本技能类型>');
    });

    it('协议正文为单一源（含加载与收尾两段）', () => {
        expect(LESSONS_PROTOCOL_FULL).toContain(LESSON_LOADING_PROTOCOL);
        expect(LESSONS_PROTOCOL_FULL).toContain('阶段收尾自评');
        expect(LESSONS_PROTOCOL_FULL).toContain('MUST NOT 覆盖或删除旧条目');
        expect(renderLessonCaptureProtocol('触发').length).toBeGreaterThan(100);
        expect(renderLessonProtocolPointer('触发').length).toBeLessThan(400);
    });
});

describe('教训自动加载协议', () => {
    let projectRoot: string;

    beforeEach(() => {
        projectRoot = makeTempProject();
    });

    afterEach(() => {
        fs.rmSync(projectRoot, { recursive: true, force: true });
    });

    it('Scenario: 按技能类型拉取相关教训', () => {
        appendLesson(projectRoot, { topic: 'a', title: '实现教训', rootCause: 'r', appliesTypes: ['impl'], evidence: 'x:1' });
        appendLesson(projectRoot, { topic: 'b', title: '设计教训', rootCause: 'r2', appliesTypes: ['spec'], evidence: 'x:2' });
        const result = selectLessons(readLessonStore(projectRoot), { type: 'impl' });
        expect(result.lessons.map((item) => item.title)).toEqual(['实现教训']);
    });

    it('Scenario: 无证据条目不进必读集合（协议分级规则）', () => {
        expect(LESSON_LOADING_PROTOCOL).toContain('**必读**');
        expect(LESSON_LOADING_PROTOCOL).toContain('**参考**');
        expect(LESSON_LOADING_PROTOCOL).toContain('MUST NOT 作为硬约束引用');
    });

    it('Scenario: 非活跃条目默认排除（协议声明）', () => {
        expect(LESSON_LOADING_PROTOCOL).toContain('--include-inactive');
        expect(LESSON_LOADING_PROTOCOL).toContain('待合并');
        expect(LESSON_LOADING_PROTOCOL).toContain('superseded');
    });

    it('Scenario: 结果截断（协议声明上限）', () => {
        expect(LESSON_LOADING_PROTOCOL).toContain('最多 50 条');
        expect(LESSON_LOADING_PROTOCOL).toContain('truncated');
    });

    it('Scenario: 不改变规则三层语义', () => {
        const sources: RuleSourceLike[] = [
            { path: 'AGENTS.md', kind: 'agents-md', exists: true },
            { path: '.iagent/rules/spec.md', kind: 'rule-file', exists: true },
        ];
        const result = classifyRuleSources(sources, { type: 'spec' });
        // 教训不得出现在任一层
        const all = [...result.always, ...result.phase, ...result.onDemand].map((item) => item.path);
        expect(all.some((item) => item.includes('lessons'))).toBe(false);
    });

    it('iagent rules 枚举不含教训源', () => {
        appendLesson(projectRoot, { topic: 'a', title: 'x', rootCause: 'y' });
        const output = collectRuleSources(projectRoot, ['spec']);
        expect(output.sources.some((item) => item.path.includes('lessons'))).toBe(false);
        expect(output.classification?.always.some((item) => item.includes('lessons'))).toBe(false);
    });
});

describe('回执字段与读取声明', () => {
    it('Scenario: 回执携带写入结果（协议字段名）', () => {
        expect(LESSON_LOADING_PROTOCOL).toContain('lessonsRead');
    });

    it('Scenario: 缺字段的回执仍通过校验（可选字段语义）', () => {
        expect(LESSON_LOADING_PROTOCOL).toContain('可选字段');
    });

    it('Scenario: 读取失败标未读', () => {
        expect(LESSON_LOADING_PROTOCOL).toContain('教训未读');
        expect(LESSON_LOADING_PROTOCOL).toContain('MUST NOT 伪装为已读');
    });
});

describe('接入技能的授权面', () => {
    it('Scenario: review 不获得 Write 权限', () => {
        const allowed = getReviewSkillTemplate().allowedTools ?? '';
        expect(allowed).not.toContain('Write');
        expect(allowed).not.toContain('Edit');
        expect(allowed).toContain('Bash(iagent:*)');
    });

    it('Scenario: 只读技能经 CLI 写教训（协议声明 CLI 通道）', () => {
        expect(renderLessonCaptureProtocol('触发', '只读技能示例')).toContain('授权边界');
        // 只读技能说明在 references 全文的收尾段内
        expect(LESSONS_PROTOCOL_FULL).toContain('iagent lessons add');
    });

    it('Scenario: 空白名单条目复用（无手写新字面量）', () => {
        for (const skill of attachedSkills()) {
            if (skill.name === 'iagent_review') continue;
            expect(skill.allowedTools).toContain('Bash(iagent:*)');
        }
        // 白名单中不出现教训专用条目（复用既有 iagent 通道）
        for (const skill of attachedSkills()) {
            expect(skill.allowedTools).not.toContain('Bash(iagent lessons');
        }
    });
});

describe('协议与既有加载契约的边界', () => {
    it('Scenario: 三层归类结果不变', () => {
        const sources: RuleSourceLike[] = [
            { path: '.iagent/config.yaml', kind: 'config', exists: true },
            { path: '.iagent/rules/testing-rules.md', kind: 'rule-file', exists: true },
            { path: 'CLAUDE.md', kind: 'claude-md', exists: true },
        ];
        const result = classifyRuleSources(sources, { type: 'test' });
        expect(result.always.map((item) => item.path)).toEqual(['.iagent/config.yaml', 'CLAUDE.md']);
        expect(result.phase.map((item) => item.path)).toEqual(['.iagent/rules/testing-rules.md']);
        expect(result.fallback).toBe(false);
    });

    it('Scenario: 加载顺序固定（协议声明在规则基线之后）', () => {
        expect(LESSON_LOADING_PROTOCOL).toContain('规则基线建立后');
        expect(LESSON_LOADING_PROTOCOL).toContain('MUST NOT 在技能启动期全量读取');
    });

    it('Scenario: fallback 语义不变且教训加载不影响', () => {
        const sources: RuleSourceLike[] = [{ path: 'AGENTS.md', kind: 'agents-md', exists: true }];
        const result = classifyRuleSources(sources, { type: 'commit' });
        expect(result.fallback).toBe(true);
        expect(result.fallbackReason).toContain('MUST NOT 回退为全量');
    });

    it('规则加载细则单一源含教训边界小节', () => {
        expect(DYNAMIC_RULE_LOADING_FULL).toContain('教训加载的边界');
        expect(DYNAMIC_RULE_LOADING_FULL).toContain('MUST NOT 因教训库改变');
    });
});
