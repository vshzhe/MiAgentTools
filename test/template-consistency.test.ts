/**
 * 跨切面一致性回归锁（变更 improve-skill-orchestration-consistency）。
 *
 * 锁定四项不变量，防止同类漂移再次逃逸：
 *   1. 调用类白名单与正文委派双向一致（无幽灵条目、编排技能委派齐备）
 *   2. 门控导言单一源（字面量仅存于 prompt-gate.ts）
 *   3. references 无孤儿（声明即被正文引用）
 *   4. 提案验证维度契约唯一（无 D1-D6 / D1-D9 子集表述）
 */

import { describe, it, expect } from 'vitest';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { getSkillTemplates, getCommandTemplates } from '../src/core/templates/index.js';
import { deriveCommandContent } from '../src/core/templates/derive-command.js';
import { GATE_WHITELIST } from '../src/core/host-orchestration/protocol.js';

const WORKFLOWS_DIR = path.join(process.cwd(), 'src', 'core', 'templates', 'workflows');
const PROMPT_GATE_FILE = path.join(process.cwd(), 'src', 'core', 'templates', 'prompt-gate.ts');

const skills = getSkillTemplates();

function skillBody(name: string): string {
    const entry = skills.find((s) => s.template.name === name);
    if (!entry) {
        throw new Error(`技能模板缺失: ${name}`);
    }
    return entry.template.instructions;
}

describe('提案链路路径字段与起草状态来源（D9a / D9b）', () => {
    it('spec-propose 技能版与指令版均不引用 actionContext', () => {
        const skill = skillBody('iagent_spec_propose');
        const command = getCommandTemplates().find((entry) => entry.id === 'spec-propose');
        expect(command, 'spec-propose 指令未注册').toBeDefined();
        for (const content of [skill, command!.template.content]) {
            expect(content).not.toContain('actionContext');
        }
    });

    it('spec-propose 不把独立 status --json 当作起草期状态来源', () => {
        for (const content of [skillBody('iagent_spec_propose'), getCommandTemplates().find((entry) => entry.id === 'spec-propose')!.template.content]) {
            expect(content).not.toContain('iagent spec status --change "<name>" --json');
        }
    });
});

describe('调用类白名单与委派齐备', () => {
    it('每个 Skill(...) 条目在正文中被提及（无幽灵条目）', () => {
        const offenders: string[] = [];
        for (const { template } of skills) {
            for (const m of template.allowedTools.matchAll(/Skill\(([a-zA-Z0-9:-]+)\)/g)) {
                const canonical = m[1];
                const internal = `iagent_${canonical.replace(/^iagent-/, '').replaceAll('-', '_')}`;
                if (!template.instructions.includes(internal)) {
                    offenders.push(`${template.name}: Skill(${canonical}) 未在正文提及（${internal}）`);
                }
            }
        }
        expect(offenders).toEqual([]);
    });

    it('auto-workflow 白名单含委派 apply/archive/verify/review/test', () => {
        const aw = skills.find((s) => s.template.name === 'iagent_auto_workflow');
        expect(aw).toBeDefined();
        for (const [bare, canonical] of [
            ['spec_apply', 'iagent-spec-apply'],
            ['spec_archive', 'iagent-spec-archive'],
            ['spec_verify', 'iagent-spec-verify'],
            ['review', 'iagent-review'],
            ['test', 'iagent-test'],
        ] as const) {
            expect(aw?.template.allowedTools, `缺 Skill(${canonical})`).toContain(`Skill(${canonical})`);
            expect(aw?.template.instructions, `正文未提及 iagent_${bare}`).toContain(`iagent_${bare}`);
        }
    });

    it('auto-workflow 正文委派 apply/archive，无内联执行表述', () => {
        const body = skillBody('iagent_auto_workflow');
        expect(body).toContain('iagent_spec_apply');
        expect(body).toContain('iagent_spec_archive');
        expect(body).not.toContain('Execute the apply workflow logic');
        expect(body).not.toMatch(/execute the archive workflow logic/i);
        expect(body).not.toContain('MUST NOT define its own dispatch-instruction format');
    });

    it('workflow 正文无 stale inline generation 残留', () => {
        const body = skillBody('iagent_workflow');
        expect(body).not.toContain('inline generation for artifacts');
        expect(body).not.toContain('Executing inline artifact generation');
        expect(body).not.toContain('no Skill delegation');
        expect(body).not.toContain('Direct transition to inline generation');
    });
});

describe('门控导言单一源', () => {
    it('GATE PROTOCOL 字面量仅出现于 prompt-gate.ts', () => {
        const literal = 'GATE PROTOCOL — ACTIVE';
        const offenders = fs
            .readdirSync(WORKFLOWS_DIR)
            .filter((f) => f.endsWith('.ts'))
            .filter((f) => fs.readFileSync(path.join(WORKFLOWS_DIR, f), 'utf8').includes(literal));
        expect(offenders).toEqual([]);
        expect(fs.readFileSync(PROMPT_GATE_FILE, 'utf8')).toContain(literal);
    });
});

describe('references 无孤儿', () => {
    it('每个声明的 references 文件均被正文或同级 references 引用', () => {
        const offenders: string[] = [];
        for (const { template } of skills) {
            const refs = template.references ?? [];
            const corpus = template.instructions + '\n' + refs.map((r) => r.content).join('\n');
            for (const ref of refs) {
                if (!corpus.includes(ref.path)) {
                    offenders.push(`${template.name}: ${ref.path} 声明未引用`);
                }
            }
        }
        expect(offenders).toEqual([]);
    });
});

describe('提案验证维度契约唯一', () => {
    it('全模板无 D1-D6 / D1-D9 子集表述', () => {
        const offenders: string[] = [];
        for (const { template } of skills) {
            if (/D1[-–]D6|D1[-–]D9/.test(template.instructions)) {
                offenders.push(`${template.name}: 含不一致的维度子集表述`);
            }
        }
        expect(offenders).toEqual([]);
    });

    it('spec-verify-proposal 持有唯一维度契约', () => {
        const body = skillBody('iagent_spec_verify_proposal');
        expect(body).toContain('D1-D5');
        expect(body).toContain('D6-D10');
    });
});

describe('指令正文派生覆盖度可观测', () => {
    it('全部 24 个模板均为 skill 单一源（指令正文等于 deriveCommandContent）', () => {
        const commands = new Map(getCommandTemplates().map((entry) => [entry.id, entry.template.content]));
        const derived: string[] = [];
        for (const { template, commandId } of skills) {
            if (commands.get(commandId) === deriveCommandContent(template.instructions)) {
                derived.push(commandId);
            }
        }
        expect(derived.length).toBe(24);
    });
});

// 变更 fix-multi-agent-skill-command-generation / 任务 1.3 / 1.4：
// frontmatter 元数据不含游离 version（产物版本由 metadata.generatedBy 承载）。
describe('frontmatter 元数据无游离 version', () => {
    it('全部 24 个技能模板的 metadata 不含 version 字段', () => {
        const offenders = skills
            .filter(({ template }) => template.metadata !== undefined && 'version' in template.metadata)
            .map(({ template }) => template.name);
        expect(offenders).toEqual([]);
    });
});

function exploreRefContent(relPath: string): string {
    const explore = skills.find((s) => s.template.name === 'iagent_spec_explore');
    const ref = (explore?.template.references ?? []).find((r) => r.path === relPath);
    return ref?.content ?? '';
}

describe('探索内容分层、门预算与门合并', () => {
    it('spec_explore 主文件声明门预算且 grill ≤2 批量轮次', () => {
        const body = skillBody('iagent_spec_explore');
        expect(body).toContain('门预算');
        expect(body).toMatch(/≤\s*2 批量轮次/);
        expect(body).toContain('默认直通');
    });

    it('grill 合并为 ≤2 批量确认且保留最低深度 L3', () => {
        const g = exploreRefContent('references/grill-playbook.md');
        expect(g).toContain('批量 1');
        expect(g).toContain('批量 2');
        expect(g).toContain('最低深度 L3');
        expect(g).not.toContain('NO multi-question batches');
    });

    it('grill 口径消解：收敛深度不限 + 批量轮数受 ≤2 批规则约束', () => {
        const g = exploreRefContent('references/grill-playbook.md');
        expect(g).toContain('收敛深度不限');
        expect(g).toContain('批量轮数受 ≤2 批规则约束（澄清门不计入流程级门预算）');
        expect(g).not.toContain('不设人为上限');
        expect(g).not.toContain('轮数不限');
        expect(g).toContain('MUST NOT 为此新增第三个用户确认轮次');
    });

    it('聚合一致性门默认直通且未被删除', () => {
        const proto = exploreRefContent('references/exploration-protocol.md');
        expect(proto).toContain('1.6.6');
        expect(proto).toContain('默认直通语义');
        expect(proto).toContain('硬冲突');
    });

    it('workflow 实现阶段单门（实现 + 测试桥）', () => {
        const body = skillBody('iagent_workflow');
        expect(body).toContain('implementation-bridge');
        expect(body).toContain('archive-confirmation');
        expect(body).not.toContain('gate-skip');
    });

    it('spec_explore 专有断言不因下沉丢失', () => {
        const body = skillBody('iagent_spec_explore');
        expect(body).toContain('GATE PROTOCOL');
        expect(body).toContain('提示词校验门');
        expect(body).toContain('功能流程图');
        expect(body).toContain('强制检查点体系');
        expect(body).toContain('references/exploration-protocol.md');
    });

    it('探索指南与当前 iagent 协议对齐', () => {
        const guidance = exploreRefContent('references/exploration-guidance.md');
        expect(guidance).toContain('当前 iagent 适配版');
        expect(guidance).toContain('references/exploration-protocol.md');
        expect(guidance).not.toContain('openspec-explore');
    });
});

describe('需求文档时机跨模板一致（4.1 / 4.3）', () => {
    /** 全部技能正文 + references 的合并语料 */
    const corpus = skills
        .map(({ template }) => {
            const refs = (template.references ?? []).map((ref) => ref.content).join('\n');
            return `${template.name}\n${template.instructions}\n${refs}`;
        })
        .join('\n');

    it('requirement-doc 的调用方说明声明无自动调用方（仅手工调用）', () => {
        const body = skillBody('iagent_requirement_doc');
        for (const name of [
            'iagent_workflow',
            'iagent_auto_workflow',
            'iagent_debug',
            'iagent_spec_propose',
            'iagent_spec_archive',
            'iagent_spec_bulk_archive',
        ]) {
            expect(body, `调用方说明未列 ${name}`).toContain(name);
        }
        expect(body).toContain('无自动调用方');
        expect(body).toContain('MUST NOT 自动调用本技能');
        expect(body).toContain('只由用户手工调用');
        expect(body).toContain('不再随三父流程自动注入安装');
    });

    it('无残留「debug 不生成需求文档」旧口径', () => {
        for (const stale of [
            '需求文档不在范围内（强制禁止）',
            '需求文档不属于本工作流',
            'Phase 7 MUST NOT 生成需求文档',
            'debug 技能 MUST NOT 生成',
        ]) {
            expect(corpus, `模板仍残留旧口径「${stale}」`).not.toContain(stale);
        }
    });

    it('无残留「验证通过后默认自动生成」旧口径', () => {
        expect(corpus).not.toMatch(/验证通过后[^\n]*自动生成需求文档/);
        expect(corpus).not.toMatch(/无需用户确认[^\n]*需求文档/);
    });

    it('migration 不声明归档阶段一律生成需求文档', () => {
        const body = skillBody('iagent_migration');
        expect(body).not.toMatch(/归档[^\n]*需求文档[^\n]*生成/);
        expect(body).not.toMatch(/需求文档[^\n]*归档[^\n]*一律生成/);
    });

    it('三父流程均不再持有需求文档状态（四值模型整体移除）', () => {
        for (const name of ['iagent_workflow', 'iagent_auto_workflow', 'iagent_debug']) {
            const body = `${skillBody(name)}\n${(skills.find((s) => s.template.name === name)?.template.references ?? [])
                .map((ref) => ref.content)
                .join('\n')}`;
            expect(body, `${name} 仍持有 requirementDocStatus`).not.toContain(
                'requirementDocStatus'
            );
            expect(body, `${name} 仍残留 skipped-by-user`).not.toContain('skipped-by-user');
            expect(body, `${name} 仍残留 generation-failed`).not.toContain('generation-failed');
        }
    });
});

// ---------------------------------------------------------------------------
// 变更 improve-orchestration-execution-mode / 任务 5.9
// ---------------------------------------------------------------------------

describe('增量复验、串联回退与用量记录（任务 5.9）', () => {
    it('编排模板要求复验同上下文增量重跑且禁止 resume 充当复验', () => {
        for (const name of ['iagent_auto_workflow', 'iagent_workflow', 'iagent_debug']) {
            const text = skillBody(name);
            expect(text, `${name} 未禁止新开验证代理`).toContain('禁止新开验证代理');
            expect(text, `${name} 未禁止 resume 充当复验`).toContain('禁止 resume 充当复验');
        }
    });

    it('验证类模板标记 contextReplay=true 记 WARN（resume 仅续跑）', () => {
        for (const name of [
            'iagent_spec_verify',
            'iagent_spec_apply',
            'iagent_spec_verify_proposal',
        ]) {
            expect(skillBody(name), `${name} 缺 contextReplay WARN`).toContain(
                'contextReplay=true 记 WARN'
            );
        }
    });

    it('深度复查报告缺失时退化为独立全量复查并记 WARN', () => {
        const review = skillBody('iagent_proposal_review');
        expect(review).toContain('报告缺失');
        expect(review).toMatch(/退化为独立全量复查[^\n]*WARN/);
        expect(review).toContain('dependsOn');
    });

    it('tokens 列恒存在：可用记录、不可得填 —', () => {
        // Given: 写入阶段结论的模板
        for (const name of ['iagent_spec_propose', 'iagent_spec_apply', 'iagent_spec_archive']) {
            expect(skillBody(name), `${name} 缺 tokens 列`).toContain('tokens');
        }
        // Then: 不可得分支以 — 占位且禁止编造
        for (const name of ['iagent_spec_propose', 'iagent_spec_archive']) {
            expect(skillBody(name), `${name} 缺不可得填 —`).toMatch(/tokens[^\n]{0,20}—/);
        }
        expect(skillBody('iagent_spec_propose')).toContain('MUST NOT 编造');
    });
});

// ---------------------------------------------------------------------------
// 变更 inline-orchestration-delegation / 任务 10.4 / 10.8
// 单变更归档内联、批量归档保留并行。
// ---------------------------------------------------------------------------
describe('10.4 / 10.8 归档执行方式（单变更内联 / 批量并行）', () => {
    it('单变更归档内联：workflow / auto-workflow / spec-archive 声明主 agent 内联', () => {
        for (const name of ['iagent_workflow', 'iagent_auto_workflow', 'iagent_spec_archive']) {
            const body = skillBody(name);
            expect(body, `${name} 未声明归档内联`).toContain('主 agent 内联');
            expect(body, `${name} 未标注 executionMode=inline`).toContain('executionMode=inline');
        }
        // 阶段由主 agent 内联；归档技能保留自身回执语义
        expect(skillBody('iagent_workflow')).not.toContain('gate-skip');
    });

    it('批量归档保留并行子代理（≤3 单元，失败隔离）', () => {
        const bulk = skillBody('iagent_spec_bulk_archive');
        expect(bulk).toContain('同时最多 3 个归档子代理');
        expect(bulk).toContain('并行');
        expect(bulk).toContain('失败隔离');
        const template = skills.find((s) => s.template.name === 'iagent_spec_bulk_archive')!;
        expect(template.template.allowedTools).toContain('Agent, Task');
    });

    it('spec-bulk-archive 不由编排技能内联化（正文保持不变）', () => {
        const bulk = skillBody('iagent_spec_bulk_archive');
        expect(bulk).not.toContain('主 agent 内联归档');
    });
});

// 变更 fix-skill-contract-drift / D5：宿主中立与规则基线。
describe('宿主中立与规则基线（fix-skill-contract-drift）', () => {
    it('模板正文不含宿主专属工具名', () => {
        for (const { template } of skills) {
            expect(template.instructions, template.name).not.toContain('AskUserQuestion');
            expect(template.instructions, template.name).not.toContain('Task 工具');
            expect(template.instructions, template.name).not.toContain('Skill 工具');
        }
    });

    it('生成期替换 {{ASK_USER}} 且无残留', async () => {
        const { generateSkillContent } = await import('../src/core/command-generation/index.js');
        for (const { template } of skills) {
            for (const hostId of ['claude', 'pi', 'opencode', 'codex', undefined]) {
                const generated = generateSkillContent(
                    template,
                    'test',
                    hostId === undefined ? {} : { hostId }
                );
                expect(generated.fileContent, `${template.name}/${hostId ?? 'neutral'}`).not.toContain(
                    '{{ASK_USER}}'
                );
            }
        }
    });

    it('review / test 读取项目规则基线', () => {
        const review = skillBody('iagent_review');
        expect(review).toContain('iagent rules --json');
        expect(review).toContain('.iagent/rules/*.md');

        const test = skillBody('iagent_test');
        expect(test).toContain('iagent rules --json');
        expect(test).toContain('.iagent/rules/testing-rules.md');
    });

    it('无相邻重复短语', () => {
        for (const { template } of skills) {
            for (const phrase of ['由主 agent 内联由主 agent 内联', '由主 agent 由主 agent']) {
                expect(template.instructions, `${template.name} 含重复短语「${phrase}」`).not.toContain(
                    phrase
                );
            }
        }
    });

    it('零门技能不出现「本技能包含 GATE」导言', () => {
        for (const name of [
            'iagent_spec_propose',
            'iagent_spec_verify',
            'iagent_spec_archive',
            'iagent_spec_bulk_archive',
        ]) {
            expect(skillBody(name), name).not.toContain(
                '本技能包含以 **⛔ GATE:** 标记的**确认门**'
            );
        }
    });

    it('独立归档技能标注豁免且父流程仍承载', () => {
        for (const name of ['iagent_spec_archive', 'iagent_spec_bulk_archive']) {
            const body = skillBody(name);
            expect(body, name).toContain('独立调用');
            expect(body, name).toContain('archive-confirmation');
            expect(body, name).toContain('父工作流');
        }
    });

    it('spec-apply 设计门使用 ⛔ GATE 标记', () => {
        expect(skillBody('iagent_spec_apply')).toContain('⛔ GATE: 5.5 设计确认门');
    });
});

describe('提示词简化：重复副本收敛与约束不放松（skill-prompt-simplification）', () => {
    const CORE = ['iagent_spec_explore', 'iagent_spec_propose', 'iagent_workflow', 'iagent_auto_workflow'];

    it('Scenario: 新增同类规则时只改一处 —— 核心技能经单一源插值而非复制正文', () => {
        const GATE_WHITELIST_MARKER = '必留门（正向枚举 5 类，缺一即流程安全缺陷）';
        const offenders: string[] = [];
        for (const name of CORE) {
            const entry = skills.find((s) => s.template.name === name);
            const raw = fs.readFileSync(
                path.join(WORKFLOWS_DIR, `${name.replace('iagent_', '').replaceAll('_', '-')}.ts`),
                'utf8',
            );
            // 模板源不得出现门白名单正文（应由 renderGateWhitelistSection 插值）
            if (raw.includes(GATE_WHITELIST_MARKER)) offenders.push(`${name}: 手写门白名单正文`);
            expect(entry, name).toBeDefined();
        }
        expect(offenders).toEqual([]);
        expect(fs.readFileSync(PROMPT_GATE_FILE, 'utf8')).toContain(GATE_WHITELIST_MARKER);
    });

    it('Scenario: 重复副本被识别并收敛 —— 主文件不重复成段承载 references 内容', () => {
        const offenders: string[] = [];
        for (const name of CORE) {
            const entry = skills.find((s) => s.template.name === name);
            const main = entry!.template.instructions;
            for (const ref of entry!.template.references ?? []) {
                // 取 references 中一段 80 字符以上的连续正文，主文件不应原样重复
                const probe = ref.content
                    .split('\n')
                    .find((line) => line.trim().length >= 80 && !line.startsWith('#'));
                if (probe === undefined) continue;
                if (main.includes(probe)) offenders.push(`${name}: 主文件重复 ${ref.path} 正文`);
            }
        }
        expect(offenders).toEqual([]);
    });
});

describe('提示词简化：简化不得放松的约束清单', () => {
    const CORE = ['iagent_spec_explore', 'iagent_spec_propose', 'iagent_workflow', 'iagent_auto_workflow'];

    it('Scenario: 简化后约束等价 —— 门白名单 5 类类别 id 仍齐备', () => {
        for (const name of CORE) {
            const entry = skills.find((s) => s.template.name === name);
            const text = [entry!.template.instructions, ...(entry!.template.references ?? []).map((r) => r.content)].join('\n');
            // 门白名单由 renderGateWhitelistSection 渲染：类别 id 与标签双写
            for (const id of ['prompt-gate', 'flow-final-confirmation', 'implementation-bridge', 'archive-confirmation']) {
                expect(text, `${name} 缺门类别 ${id}`).toContain(id);
            }
            expect(text, `${name} 缺破坏性改动确认门`).toContain('破坏性改动确认');
        }
    });

    it('Scenario: 门结构不变 —— 破坏性改动的不可豁免与 D1-D10 / B1-B7 / 90% 表述仍在', () => {
        const workflow = skills.find((s) => s.template.name === 'iagent_workflow')!.template;
        const auto = skills.find((s) => s.template.name === 'iagent_auto_workflow')!.template;
        for (const template of [workflow, auto]) {
            const text = [template.instructions, ...(template.references ?? []).map((r) => r.content)].join('\n');
            expect(text).toContain('破坏性改动确认');
            expect(text).toContain('不可豁免');
            expect(text).toContain('D1');
            expect(text).toContain('D10');
            expect(text).toContain('B7');
            expect(text).toContain('90%');
        }
    });

    it('allowedTools 未扩大（核心技能委派清单保持原集合）', () => {
        for (const name of CORE) {
            const entry = skills.find((s) => s.template.name === name);
            const tools = entry!.template.allowedTools ?? '';
            // 禁止出现整类放行
            expect(tools, name).not.toContain('Skill(*)');
            expect(tools, name).not.toContain('Bash(*)');
        }
    });
});

function corpusOf(name: string): string {
    const entry = skills.find((s) => s.template.name === name);
    if (!entry) {
        throw new Error(`技能模板缺失: ${name}`);
    }
    return [
        entry.template.instructions,
        ...(entry.template.references ?? []).map((ref) => ref.content),
    ].join('\n');
}

describe('实现细节探索镜头集成（improve-explore-impl-detail）', () => {
    it('维度不适用时显式记「无」且不虚构', () => {
        const text = corpusOf('iagent_spec_explore');
        expect(text).toContain('维度不适用时显式记「无」不虚构');
        expect(text).toContain('纯文档 / 纯配置 / 概念探讨');
    });

    it('存量探索文件无功能实现细节段时 WARN 按「无」处理', () => {
        const text = corpusOf('iagent_spec_explore');
        expect(text).toContain('存量探索文件无该段时记 WARN');
        expect(text).toContain('按「无」处理');
        expect(text).toContain('MUST NOT 阻断或回溯迁移');
    });

    it('workflow / auto-workflow 原样透传功能实现细节段', () => {
        const workflow = corpusOf('iagent_workflow');
        expect(workflow).toContain('## 功能实现细节');
        expect(workflow).toContain('原样透传');
        expect(workflow).toContain('缺失时记 WARN 按「无」处理');
        const auto = skillBody('iagent_auto_workflow');
        expect(auto).toContain('## 功能实现细节');
        expect(auto).toContain('原样透传');
        expect(auto).toContain('缺失时记 WARN 按「无」处理');
    });

    it('门白名单 / 门预算 / 停点不因透传新增', () => {
        expect(GATE_WHITELIST).toHaveLength(5);
        expect(GATE_WHITELIST.map((entry) => entry.id)).toEqual([
            'requirement-clarification',
            'flow-final-confirmation',
            'implementation-bridge',
            'archive-confirmation',
            'destructive-change',
        ]);
        const auto = skillBody('iagent_auto_workflow');
        expect(auto).toContain('implementation-bridge');
        expect(auto).toContain('archive-confirmation');
    });

    it('spec-propose 只读消费功能实现细节段且不改写 / 不新增门', () => {
        const body = skillBody('iagent_spec_propose');
        expect(body).toContain('## 功能实现细节');
        expect(body).toContain('只读证据来源');
        expect(body).toContain('MUST NOT 改写该段或新增确认门');
    });

    it('spec-propose 缺失功能实现细节段时 WARN 按「无」处理', () => {
        const body = skillBody('iagent_spec_propose');
        expect(body).toContain('缺失时记 WARN 并按「无」处理');
    });
});

describe('探索分析关键词与深度分级集成（improve-explore-analysis）', () => {
    it('分级证据不足 / 存量文件无声明时取保守侧与 WARN 兼容', () => {
        const text = corpusOf('iagent_spec_explore');
        expect(text).toContain('证据不足 MUST 取标准或深度保守侧');
        expect(text).toContain('存量探索文件无分级声明时记 WARN 并按「标准」处理');
    });

    it('CodeGraph 不可用 / busy / 锁冲突时既有降级出口保留并被复用规则放行', () => {
        const text = corpusOf('iagent_spec_explore');
        expect(text).toContain('skipped-busy');
        expect(text).toContain('锁冲突');
        expect(text).toContain('MUST NOT 阻塞降级');
        expect(text).toContain('复用规则 MUST NOT 阻塞降级或重复排队');
    });

    it('不新增术语停点，总确认轮次不超过 2 批', () => {
        const text = corpusOf('iagent_spec_explore');
        expect(text).toContain('MUST NOT 为单个术语新增独立确认停顿');
        expect(text).toContain('用户确认轮次总数仍 ≤2 批');
        expect(text).toContain('批量轮数受 ≤2 批规则约束');
    });

    it('纯文档与概念探讨降级为轻量且显式记录「无」', () => {
        const text = corpusOf('iagent_spec_explore');
        expect(text).toContain('纯文档 / 纯配置 / 概念探讨且未命中关键词类目');
        expect(text).toContain('未命中类目时显式记「无」');
    });

    it('门白名单 5 类与 grill ≤2 批不变，既有回归锁断言语义保留', () => {
        expect(GATE_WHITELIST).toHaveLength(5);
        const text = corpusOf('iagent_spec_explore');
        expect(text).toContain('流程最终确认门');
        expect(text).toContain('至多 2 个用户确认轮次');
        expect(text).toContain('收敛深度不限');
    });

    it('下游承接兼容：新增内容仅位于既有 Analysis 容器，spec-propose 不依赖新子节', () => {
        const text = corpusOf('iagent_spec_explore');
        expect(text).toContain('### Exploration Depth');
        expect(text).toContain('## Analysis');
        const propose = corpusOf('iagent_spec_propose');
        expect(propose).toContain('## 功能实现细节');
    });

    it('关键词规则单一源：模板引用共享模块且不含旧英文单表', () => {
        const text = corpusOf('iagent_spec_explore');
        expect(text).toContain('关键词表单一源');
        expect(text).toContain('中英文双写');
        expect(text).toContain('中英文关键词等价命中');
        expect(text).toContain('安全', );
        expect(text).toContain('登录');
        expect(text).not.toContain('| Scope.Modify | modify, update, change, edit, refactor, enhance |');
    });
});

describe('探索分析后续优化：追问口径与深度分级消费（improve-explore-analysis-followup）', () => {
    it('1.3.2 追问原语与批量确认口径一致，无「一次只问一个问题」表述', () => {
        const text = corpusOf('iagent_spec_explore');
        expect(text).not.toContain('一次只问一个问题');
        expect(text).not.toContain('**一次一个**');
        expect(text).toContain('同批逐条列出');
        expect(text).toContain('整批一次确认');
        expect(text).toContain('用户可逐项裁决');
    });

    it('追问 / 术语 / 跟进问题不新增独立停点，总确认轮次 ≤2 批', () => {
        const text = corpusOf('iagent_spec_explore');
        expect(text).toContain('MUST NOT 逐问停顿');
        expect(text).toContain('用户确认轮次总数仍 ≤2 批');
        expect(text).toContain('MUST NOT 为单个术语新增独立确认停顿');
        expect(text).toContain('至多 2 个用户确认轮次');
    });

    it('spec-propose Step 0.7 读取 Exploration Depth 作为参考且不改写 / 不新增门', () => {
        const body = skillBody('iagent_spec_propose');
        expect(body).toContain('## Analysis > ### Exploration Depth');
        expect(body).toContain('`tier`');
        expect(body).toContain('提案规模与验证强度参考');
        expect(body).toContain('MUST NOT 改写该段或新增确认门');
    });

    it('spec-propose 缺失 Exploration Depth 时 WARN 按 standard 不阻断', () => {
        const body = skillBody('iagent_spec_propose');
        expect(body).toContain('缺失时记 WARN 并按 `standard` 处理');
    });
});

describe('探索分析精炼：结构标签与门规则单一源（improve-explore-analysis-refine）', () => {
    it('结构模板无遗留 (NEW) 标签且既有段落名保持', () => {
        const text = corpusOf('iagent_spec_explore');
        expect(text).not.toContain('(NEW)');
        for (const heading of ['## Codebase Findings', '## 术语表', '## 架构决策', '## 边界场景', '## Decision Process', '## 硬约束', '## Scope Changes']) {
            expect(text).toContain(heading);
        }
    });

    it('可选 CodeGraph 工具缺失不判索引不可用', () => {
        const text = corpusOf('iagent_spec_explore');
        expect(text).toContain('codegraph_explore');
        expect(text).toContain('缺失时 MUST NOT 记为索引不可用');
        expect(text).toContain('MUST NOT 反复调用缺失工具');
    });

    it('protocol 1.1.2 提示词门引用共享源 PROMPT_GATE_FULL', () => {
        const proto = exploreRefContent('references/exploration-protocol.md');
        expect(proto).toContain('门细则单一源');
        expect(proto).toContain('references/prompt-gate.md');
        expect(proto).toContain('本协议不再内联全文');
        expect(proto).not.toContain('**提示词校验门**: 探索前强制自检用户输入');
    });

    it('protocol 1.5.5 功能流程图引用共享源 FLOWCHART_FULL 且门预算不变', () => {
        const proto = exploreRefContent('references/exploration-protocol.md');
        expect(proto).toContain('功能流程图规则单一源');
        expect(proto).toContain('references/flowchart-gate.md');
        expect(proto).toContain('本协议不再内联全文');
        expect(GATE_WHITELIST).toHaveLength(5);
        expect(corpusOf('iagent_spec_explore')).toContain('纸迹三项校验');
    });
});

describe('探索分析精炼2：查询复用口径与多项目降级（improve-explore-analysis-refine2）', () => {
    it('任务级上下文复用已有广查询且无旧「再用一次」表述', () => {
        const text = corpusOf('iagent_spec_explore');
        expect(text).not.toContain('届时再用一次 `codegraph_explore` 获取');
        expect(text).toContain('默认复用 1.2.1 的广查询结果');
        expect(text).toContain('仅对未覆盖缺口做增量查询');
    });

    it('单项目失败仅该项目降级且不影响其他项目', () => {
        const text = corpusOf('iagent_spec_explore');
        expect(text).toContain('只有该项目');
        expect(text).toContain('单个项目失败 MUST NOT 影响其他项目');
        expect(text).toContain('仅对该项目降级到 Glob/Grep');
    });
});

describe('探索分析精炼3：指引、指针与聚合门（improve-explore-analysis-refine3）', () => {
    it('指引覆盖当前协议要点且无旧 OpenSpec 探测描述', () => {
        const guidance = exploreRefContent('references/exploration-guidance.md');
        expect(guidance).toContain('规则 / 技能基线');
        expect(guidance).toContain('探索深度分级');
        expect(guidance).toContain('Grill 追问');
        expect(guidance).toContain('1.5.5 纸迹与产物自检');
        expect(guidance).toContain('CodeGraph 查询');
        expect(guidance).not.toContain('OpenSpec 感知');
        expect(guidance).not.toContain('codegraph_files + codegraph_search');
    });

    it('protocol 提示词门只保留指针与本地要求，不再内联 full gate', () => {
        const proto = exploreRefContent('references/exploration-protocol.md');
        expect(proto).toContain('门细则单一源');
        expect(proto).toContain('`PROMPT_GATE_FULL`');
        expect(proto).toContain('执行本门时 MUST 先 Read `references/prompt-gate.md`');
        expect(proto).not.toContain('Step 4 — ⛔ GATE: 确认门');
    });

    it('protocol 功能流程图门只保留指针且无旧词「需求发散」', () => {
        const proto = exploreRefContent('references/exploration-protocol.md');
        expect(proto).toContain('功能流程图规则单一源');
        expect(proto).toContain('执行本步前 MUST 先 Read `references/flowchart-gate.md`');
        expect(proto).not.toContain('Step 2 — ⛔ GATE: 流程最终确认门');
        expect(proto).not.toContain('需求发散');
    });

    it('无硬冲突默认直通且门预算 / 三类硬冲突口径不变', () => {
        expect(GATE_WHITELIST).toHaveLength(5);
        const proto = exploreRefContent('references/exploration-protocol.md');
        expect(proto).toContain('默认直通语义');
        expect(proto).toContain('三类硬冲突');
        expect(proto).toContain('0 个硬冲突');
        expect(proto).toContain('软不一致（风格、命名）不阻塞');
    });
});
