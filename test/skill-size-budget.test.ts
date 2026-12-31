/**
 * 技能渐进披露与尺寸预算。
 *
 * 对应变更 improve-skill-progressive-disclosure 的
 * `template-generation / SKILL.md 渐进披露与尺寸预算`：
 *   1. 主 SKILL.md 行数 ≤ 500（软预算）且全文字符数 ≤ 24,000（双预算取更严格者）
 *   2. 主文件引用的 references/*.md 均存在于 SkillTemplate.references
 *   3. references 内容非空
 *
 * 字符预算的定位是**中文密度护栏**（`skill-size-budget-relax`）：
 * `BUDGET_CHARS / BUDGET` = 48 字符/行。常规密度（低于 48）由行预算绑定，
 * 仅病态中文密度才让字符预算先触发。本文件的 `BUDGET_CHARS` 是该阈值的
 * **唯一可执行落点**（规格与 AGENTS.md 中的数值只作语义陈述）。
 */

import { describe, it, expect } from 'vitest';
import { getSkillTemplates } from '../src/core/templates/index.js';
import { generateSkillContent } from '../src/core/command-generation/index.js';

const BUDGET = 500;
const BUDGET_CHARS = 24000;

/** 字符预算推导出的触发密度（字符/行）；仅高于此密度的技能由字符预算先绑定 */
const DENSITY_THRESHOLD = BUDGET_CHARS / BUDGET;   // = 48

describe('SKILL.md 渐进披露与尺寸预算', () => {
    const skills = getSkillTemplates();

    it(`主 SKILL.md 行数 ≤ ${BUDGET}`, () => {
        const offenders: string[] = [];
        for (const { template } of skills) {
            const lines = generateSkillContent(template, 'snapshot').fileContent.split('\n').length;
            if (lines > BUDGET) {
                offenders.push(`${template.name}: ${lines}`);
            }
        }
        expect(offenders).toEqual([]);
    });

    it(`主 SKILL.md 字符数 ≤ ${BUDGET_CHARS}（含 frontmatter）`, () => {
        const offenders: string[] = [];
        for (const { template } of skills) {
            const length = generateSkillContent(template, 'snapshot').fileContent.length;
            if (length > BUDGET_CHARS) {
                offenders.push(`${template.name}: ${length}`);
            }
        }
        expect(offenders).toEqual([]);
    });

    it('主文件引用的 references/*.md 均在 SkillTemplate.references 中定义', () => {
        const offenders: string[] = [];
        for (const { template } of skills) {
            const refs = new Set((template.references ?? []).map((r) => r.path));
            for (const m of template.instructions.matchAll(/references\/[A-Za-z0-9._-]+\.md/g)) {
                if (!refs.has(m[0])) {
                    offenders.push(`${template.name}: ${m[0]} 未在 references 中定义`);
                }
            }
        }
        expect(offenders).toEqual([]);
    });

    it('references 文件内容非空', () => {
        for (const { template } of skills) {
            for (const ref of template.references ?? []) {
                expect(ref.content.trim().length, `${template.name}/${ref.path}`).toBeGreaterThan(0);
            }
        }
    });

    it('模板正文与 references 无宿主专属工具词', () => {
        const forbidden = ['TodoWrite', 'mcp__codegraph__', 'mcp__plugin_semgrep__', 'AskUserQuestion', 'Task 工具', 'Skill 工具'];
        const offenders: string[] = [];
        for (const { template } of skills) {
            const texts = [template.instructions, ...(template.references ?? []).map((ref) => ref.content)];
            for (const text of texts) {
                for (const word of forbidden) {
                    if (text.includes(word)) {
                        offenders.push(`${template.name}: ${word}`);
                    }
                }
            }
        }
        expect(offenders).toEqual([]);
    });

    it('iagent_spec_explore 主文件 ≤ 250 行（收紧预算）', () => {
        const entry = skills.find((s) => s.template.name === 'iagent_spec_explore');
        expect(entry).toBeDefined();
        const lines = generateSkillContent(entry!.template, 'snapshot').fileContent.split('\n').length;
        expect(lines).toBeLessThanOrEqual(250);
    });

    it('四份核心技能主文件相对 skill-divergence-integrate 基线均下降', () => {
        // 基线 = 变更前的生成产物尺寸（行数 / 字符数）；只允许严格下降
        const BASELINE: Record<string, { lines: number; chars: number }> = {
            iagent_spec_explore: { lines: 179, chars: 18430 },
            iagent_spec_propose: { lines: 367, chars: 34414 },
            iagent_workflow: { lines: 356, chars: 33923 },
            iagent_auto_workflow: { lines: 266, chars: 29262 },
        };
        for (const [name, base] of Object.entries(BASELINE)) {
            const entry = skills.find((s) => s.template.name === name);
            expect(entry, name).toBeDefined();
            const content = generateSkillContent(entry!.template, 'snapshot').fileContent;
            const lines = content.split('\n').length;
            expect(lines, `${name} 行数须低于基线 ${base.lines}`).toBeLessThan(base.lines);
            expect(content.length, `${name} 字符数须低于基线 ${base.chars}`).toBeLessThan(base.chars);
        }
    });

    it('spec_explore 分层 references 齐备且被正确引用', () => {
        const entry = skills.find((s) => s.template.name === 'iagent_spec_explore');
        const refs = new Map((entry?.template.references ?? []).map((r) => [r.path, r.content]));
        for (const p of [
            'references/exploration-guidance.md',
            'references/multi-project-scan.md',
            'references/grill-playbook.md',
            'references/deep-analysis.md',
        ]) {
            expect(refs.has(p), p).toBe(true);
        }
        expect(entry?.template.instructions).toContain('references/exploration-guidance.md');
        const proto = refs.get('references/exploration-protocol.md') ?? '';
        for (const p of [
            'references/multi-project-scan.md',
            'references/grill-playbook.md',
            'references/deep-analysis.md',
        ]) {
            expect(proto, `主协议未引用 ${p}`).toContain(p);
        }
    });
});

describe('字符预算的密度护栏定位（skill-size-budget-relax）', () => {
    const skills = getSkillTemplates();

    it('阈值与行预算的推导关系为 48 字符/行', () => {
        expect(BUDGET).toBe(500);
        expect(BUDGET_CHARS).toBe(24000);
        expect(DENSITY_THRESHOLD).toBe(48);
    });

    it('常规密度技能由行预算绑定（字符预算不先触发）', () => {
        // 只要某技能密度低于 48 且行数未超 500，其字符数必然远低于预算。
        // 这是「字符预算不是第二道行预算」的确定性证据。
        const regular = skills
            .map(({ template }) => {
                const content = generateSkillContent(template, 'snapshot').fileContent;
                const lines = content.split('\n').length;
                return { name: template.name, lines, chars: content.length, density: content.length / lines };
            })
            .filter((item) => item.density < DENSITY_THRESHOLD);
        expect(regular.length).toBeGreaterThan(0);
        for (const item of regular) {
            // 500 行 × 48 = 24000；密度低于 48 时 500 行内字符数必然 < 24000
            expect(item.chars, `${item.name} 密度 ${item.density.toFixed(1)}`).toBeLessThanOrEqual(BUDGET_CHARS);
        }
    });

    it('无技能因本次放宽而增加字符数（放宽不得填充）', () => {
        // 冻结基线 = 各技能当前实测值。若某技能字符数**无正当变更理由**上涨，
        // 说明以「预算还有空间」为由新增了内容 —— 正是规格「放宽不得填充」要拦的。
        //
        // 更新基线的前提：上涨必须来自**有规格依据的功能新增**，且在该变更的
        // tasks 中登记。纯措辞膨胀、格式调整、示例扩充 MUST NOT 更新基线。
        //
        // 基线变更记录：
        //   - 2026-12-13 skill-size-budget-relax：初版基线（放宽前实测值）
        //   - 2026-12-13 archive-docs-sync：spec_archive +1956 / spec_bulk_archive +800，
        //     来源为归档 4.9「docs 对账」与批量归档 10.7「批后单点 docs 对账」两个新步骤
        //   - 2026-12-13 improve-proposal-apply-pipeline：propose +389（design 触发判定）、
        //     proposal_review +78（Phase 8 改为评分结论消费）；均为规格依据的功能新增
        //   - 2026-12-14 add-web-ui-verification：test +1779（1.3 层级扩为三层 + 1.4 UI 自动操作层）、
        //     project_init +1347（Step 0.5 ego lite 环境检查与安装确认门）、
        //     spec_apply +363（Step 9 测试门的 UI 层失败二分口径）；均为规格依据的功能新增
        //   - 2026-12-29 worktree-branch-isolation：debug +948 / spec_propose +340 /
        //     spec_archive +317 / workflow +552 / auto_workflow +510 / spec_explore +215 /
        //     spec_update +256 / spec_apply -11（worktree 隔离协议接入与 worktreePath 工作根；
        //     来自 tasks 3.1-3.5 的规格依据功能新增）
        //   - 2026-12-29 codegraph-state-cleanup：project_init +733 / frontend_skill_gen +173 /
        //     backend_skill_gen +173 / migration +242 / workflow +117 / auto_workflow +117 /
        //     feature_doc +173 / spec_archive +612 / spec_bulk_archive +563（CodeGraph 任务后
        //     状态归还协议接入；来自 tasks 3.2-3.3 的规格依据功能新增）
        //   - 2026-12-29 enhance-review-stack-adaptation：project_init +361（第 10 步 review 规则
        //     蒸馏）、proposal_review +940（项目类型条件化 + 技术栈档案引用 + 措辞修订）、
        //     review +580（步骤 2 技术栈解析）、spec_propose +229（5.1.a.1 全适用维度自检）；
        //     均为规格依据的功能新增，R1-R9 / 阈值 / allowedTools 未变；与 codegraph-state-cleanup
        //     合并后 project_init 实测 22419（两方改动叠加）
        //   - 2026-12-29 improve-explore-impl-detail：auto_workflow +68（Phase 1 实现细节透传口径）、
        //     spec_propose +111（最小只读消费指针）、spec_update +151（Step 3 共享镜头指针）；
        //     来自 tasks 5.1/5.2/5.3 与 4.1 的规格依据功能新增，细则下沉 references 后主文件最小增量；
        //     与 enhance-review-stack-adaptation 合并后 auto_workflow 实测 17817、spec_propose 20738
        //   - 2026-12-29 improve-explore-analysis-followup：spec_propose +175（Step 0.7 增加 Exploration Depth
        //     最小只读消费指针；来自 tasks 2.3 的规格依据功能新增，主文件最小增量）
        //   - 2026-12-29 improve-explore-analysis-refine3：spec_explore +3（清理旧词「需求发散」为「影响面推理镜头」；
        //     来自 tasks 2.1 的规格依据功能新增，主文件最小增量）
        //   - 2026-12-31 add-project-grounding：spec_explore +13 / spec_propose +956 /
        //     spec_verify +485 / spec_verify_proposal +241 / auto_workflow +34
        //     （项目现实承接：知识源路由、约束表、handoff 传播与 D2 约束核对；
        //     来自新增能力规格，细节下沉 references/project-grounding.md 后主文件最小增量）
        //   - 2026-12-31 worktree-create-recovery：iagent_debug +390 / iagent_spec_apply +422
        //     （worktree 准入：失败 MUST 输出 code/reason/hint、状态字段判定、工作根优先
        //     worktreeAbsolutePath；来自 worktree 创建失败加固的规格依据功能新增，主文件最小增量）
        const FROZEN: Record<string, number> = {
            iagent_debug: 21337,
            iagent_spec_apply: 20778,
            iagent_project_init: 22419,
            iagent_spec_propose: 21927,
            iagent_spec_archive: 21213,
            iagent_spec_bulk_archive: 20069,
            iagent_workflow: 19838,
            iagent_auto_workflow: 17851,
            iagent_spec_verify_proposal: 14613,
            iagent_feature_doc: 12737,
            iagent_migration: 12796,
            iagent_proposal_review: 12961,
            iagent_spec_verify: 11562,
            iagent_migration_check: 10560,
            iagent_requirement_doc: 10302,
            iagent_svn_commit: 9401,
            iagent_spec_explore: 9373,
            iagent_test: 10717,
            iagent_review: 8607,
            iagent_frontend_skill_gen: 7450,
            iagent_backend_skill_gen: 6952,
            iagent_spec_update: 5523,
            iagent_commit: 3310,
        };
        const grown: string[] = [];
        for (const { template } of skills) {
            const frozen = FROZEN[template.name];
            if (frozen === undefined) continue;   // 新增技能不在冻结面内
            const length = generateSkillContent(template, 'snapshot').fileContent.length;
            if (length > frozen) {
                grown.push(`${template.name}: ${frozen} → ${length}`);
            }
        }
        expect(grown).toEqual([]);
    });

    it('逐技能更紧预算未被本次放宽波及（spec_explore ≤ 250 行仍生效）', () => {
        // 放宽只动 BUDGET_CHARS；逐技能更紧的行预算 MUST NOT 被移除或上调。
        const entry = skills.find((s) => s.template.name === 'iagent_spec_explore');
        expect(entry).toBeDefined();
        const lines = generateSkillContent(entry!.template, 'snapshot').fileContent.split('\n').length;
        expect(lines).toBeLessThanOrEqual(250);
    });
});

describe('实现细节探索镜头下沉与预算（improve-explore-impl-detail）', () => {
    const skills = getSkillTemplates();

    it('三层镜头细则下沉 references 按需读取，主文件不膨胀', () => {
        const explore = skills.find((s) => s.template.name === 'iagent_spec_explore')!.template;
        expect(explore.instructions).not.toContain('1.3.4.5 实现细节探索镜头');
        const exploreRefs = new Map((explore.references ?? []).map((ref) => [ref.path, ref.content]));
        expect(exploreRefs.get('references/grill-playbook.md')).toContain('1.3.4.5 实现细节探索镜头');
        expect(exploreRefs.get('references/exploration-protocol.md')).toContain('## 功能实现细节');
        expect(exploreRefs.get('references/deep-analysis.md')).toContain('1.3.4.5 共享镜头');

        const debug = skills.find((s) => s.template.name === 'iagent_debug')!.template;
        expect(debug.instructions).not.toContain('三层维度追问清单');
        const debugRefs = new Map((debug.references ?? []).map((ref) => [ref.path, ref.content]));
        expect(debugRefs.get('references/grill-discipline.md')).toContain('业务维度');

        const update = skills.find((s) => s.template.name === 'iagent_spec_update')!.template;
        expect(update.instructions).not.toContain('三层维度追问清单');
        const updateRefs = new Map((update.references ?? []).map((ref) => [ref.path, ref.content]));
        expect(updateRefs.get('references/update-protocol.md')).toContain('实现细节探索镜头');
    });
});

describe('探索分析优化下沉与主文件预算（improve-explore-analysis）', () => {
    const skills = getSkillTemplates();

    it('新增规则全部下沉 references 且 spec_explore 主文件尺寸不变', () => {
        const explore = skills.find((s) => s.template.name === 'iagent_spec_explore')!.template;
        expect(explore.instructions).not.toContain('1.2.2.5 探索深度分级');
        expect(explore.instructions).not.toContain('explore-analysis.ts');
        const content = generateSkillContent(explore, 'snapshot').fileContent;
        expect(content.split('\n').length).toBeLessThanOrEqual(250);
        expect(content.length).toBeLessThanOrEqual(24000);
        const refs = new Map((explore.references ?? []).map((ref) => [ref.path, ref.content]));
        expect(refs.get('references/exploration-protocol.md')).toContain('1.2.2.5 探索深度分级');
        expect(refs.get('references/exploration-protocol.md')).toContain('探索产物自检');
        expect(refs.get('references/deep-analysis.md')).toContain('关键词表单一源');
        expect(refs.get('references/grill-playbook.md')).toContain('术语精确化（批量确认');
    });
});

describe('探索协议渐进披露拆分（improve-explore-analysis-refine2）', () => {
    const skills = getSkillTemplates();

    it('核心协议保留 1.1-1.8 骨架与三份子 references 指针', () => {
        const explore = skills.find((s) => s.template.name === 'iagent_spec_explore')!.template;
        const refs = new Map((explore.references ?? []).map((ref) => [ref.path, ref.content]));
        const proto = refs.get('references/exploration-protocol.md');
        expect(proto).toBeDefined();
        expect(proto).toContain('### 1.1 创建探索文件');
        expect(proto).toContain('### 1.6.6 聚合一致性门');
        expect(proto).toContain('### 1.8 结构化回执与续跑');
        expect(proto).toContain('references/exploration-baseline.md');
        expect(proto).toContain('references/exploration-structure.md');
        expect(proto).toContain('references/exploration-codegraph.md');
    });

    it('三份子 references 装配且内容正确，旧路径兼容、主文件不增长', () => {
        const explore = skills.find((s) => s.template.name === 'iagent_spec_explore')!.template;
        const refs = new Map((explore.references ?? []).map((ref) => [ref.path, ref.content]));
        expect(refs.has('references/exploration-protocol.md')).toBe(true);
        expect(refs.get('references/exploration-baseline.md')).toContain('### 1.1.1 项目规则基线');
        expect(refs.get('references/exploration-baseline.md')).toContain('### 1.1.1.5 项目技能基线');
        expect(refs.get('references/exploration-structure.md')).toContain('## 功能实现细节');
        expect(refs.get('references/exploration-codegraph.md')).toContain('1.2.2.5 探索深度分级');
        expect(refs.get('references/exploration-codegraph.md')).toContain('### 1.2.3 CodeGraph 深度分析');
        expect(explore.instructions.split('\n').length).toBe(164);
        expect(explore.instructions.length).toBe(8498);
        const content = generateSkillContent(explore, 'snapshot').fileContent;
        expect(content.split('\n').length).toBeLessThanOrEqual(250);
    });
});
