/**
 * 探索分析共享规则单一源回归锁（变更 improve-explore-analysis）。
 *
 * 覆盖：中英文关键词统一、探索深度分级纯函数、查询复用与产物自检渲染，
 * 以及共享规则在 spec-explore references 中的注入。
 */

import { describe, it, expect } from 'vitest';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { getSkillTemplates } from '../src/core/templates/index.js';
import {
    EXPLORE_CATEGORY_ANALYSIS,
    EXPLORE_DEPTH_TIERS,
    EXPLORE_KEYWORD_CATEGORIES,
    EXPLORE_KEYWORD_MODIFIERS,
    EXPLORE_KEYWORD_SUB_CATEGORIES,
    matchExploreKeywords,
    renderAnalysisReuseRules,
    renderExploreDepthTierSection,
    renderExploreCategoryAnalysisRules,
    renderExploreIntentRules,
    renderExploreKeywordRules,
    renderExploreSelfCheckRules,
    resolveExploreDepthTier,
} from '../src/core/templates/explore-analysis.js';

function exploreCorpus(): string {
    const entry = getSkillTemplates().find((item) => item.template.name === 'iagent_spec_explore');
    if (!entry) {
        throw new Error('iagent_spec_explore 模板缺失');
    }
    return [
        entry.template.instructions,
        ...(entry.template.references ?? []).map((ref) => ref.content),
    ].join('\n');
}

describe('探索分析关键词单一源与中英文覆盖', () => {
    it('关键词表来自共享单一源且模板不另写第二份清单副本', () => {
        const workflowsDir = path.join(process.cwd(), 'src', 'core', 'templates', 'workflows');
        const source = fs.readFileSync(path.join(workflowsDir, 'spec-explore.ts'), 'utf8');
        expect(source).toContain('explore-analysis.js');
        expect(source).toContain('renderExploreKeywordRules()');
        expect(source).toContain('renderExploreIntentRules()');
        expect(source).not.toContain('| Scope.Modify | modify, update, change, edit, refactor, enhance |');

        const corpus = exploreCorpus();
        expect(corpus).toContain('关键词表单一源');
        expect(corpus).toContain('中英文双写');
        for (const group of [
            ...EXPLORE_KEYWORD_CATEGORIES,
            ...EXPLORE_KEYWORD_SUB_CATEGORIES,
            ...EXPLORE_KEYWORD_MODIFIERS,
        ]) {
            expect(corpus, `缺少关键词组 ${group.id}`).toContain(group.id);
        }
    });

    it('中文关键词命中 1.4 类目 / 修饰词并与英文结果一致', () => {
        const zh = matchExploreKeywords('修改登录业务逻辑');
        const en = matchExploreKeywords('update login business logic');
        expect(zh.categories).toContain('Security');
        expect(zh.categories).toContain('Business');
        expect(zh.modifiers).toContain('Scope.Modify');
        expect(zh.categories).toEqual(en.categories);
        expect(zh.subCategories).toEqual(en.subCategories);
        expect(zh.modifiers).toEqual(en.modifiers);

        const zhDeep = matchExploreKeywords('深入优化探索分析');
        expect(zhDeep.modifiers).toContain('Depth.Deep');
        expect(zhDeep.modifiers).toContain('Scope.Modify');
        const zhAdd = matchExploreKeywords('新增导出功能');
        expect(zhAdd.modifiers).toContain('Scope.Add');
    });

    it('既有英文关键词命中行为保留', () => {
        const en = matchExploreKeywords('modify security login');
        expect(en.categories).toEqual(['Security', 'Impact']);
        expect(en.subCategories).toEqual(['Security.Authentication']);
        expect(en.modifiers).toEqual(['Scope.Modify']);

        const add = matchExploreKeywords('add create new user profile');
        expect(add.categories).toContain('Impact');
        expect(add.modifiers).toEqual(['Scope.Add']);
        expect(matchExploreKeywords('unrelated text')).toEqual({ categories: [], subCategories: [], modifiers: [] });
    });

    it('渲染函数输出三类关键词与检测逻辑（中英文等价命中说明）', () => {
        const text = renderExploreKeywordRules();
        expect(text).toContain('Layer 1');
        expect(text).toContain('Layer 2');
        expect(text).toContain('Layer 3');
        expect(text).toContain('中英文关键词等价命中');
        expect(renderExploreIntentRules()).toContain('修改意图');
        expect(renderExploreIntentRules()).toContain('新增意图');
        expect(renderExploreIntentRules()).toContain('优化');
    });
});

describe('探索深度分级与查询复用', () => {
    it('resolveExploreDepthTier 按确定性规则分级并给出依据', () => {
        expect(EXPLORE_DEPTH_TIERS).toEqual(['light', 'standard', 'deep']);
        expect(resolveExploreDepthTier({ clarity: 'clear', intent: 'add', symbolHits: 0 })).toEqual({
            tier: 'light',
            reason: '纯新增功能且无既有符号命中',
        });
        expect(resolveExploreDepthTier({ clarity: 'clear', intent: 'modify', symbolHits: 3 }).tier).toBe('deep');
        expect(resolveExploreDepthTier({ clarity: 'clear', intent: 'add', symbolHits: 0, deepKeyword: true }).tier).toBe('deep');
        expect(resolveExploreDepthTier({ clarity: 'clear', intent: 'add', symbolHits: 0, impactScope: 'cross-module' }).tier).toBe('deep');
        expect(resolveExploreDepthTier({ clarity: 'clear', intent: 'add', symbolHits: 1 }).tier).toBe('standard');
        expect(resolveExploreDepthTier({ clarity: 'ambiguous', intent: 'add', symbolHits: 0 }).tier).toBe('standard');
        expect(resolveExploreDepthTier({ clarity: 'clear', intent: 'unknown', symbolHits: 0 }).tier).toBe('standard');
    });

    it('协议包含 1.2.2.5 深度分级章节与 Exploration Depth 容器', () => {
        const section = renderExploreDepthTierSection();
        expect(section).toContain('### 1.2.2.5 探索深度分级');
        expect(section).toContain('## Analysis > ### Exploration Depth');
        expect(section).toContain('轻量（light）');
        expect(section).toContain('标准（standard）');
        expect(section).toContain('深度（deep）');
        const corpus = exploreCorpus();
        expect(corpus).toContain('### Exploration Depth');
        expect(corpus).toContain('探索深度分级（强制检查点）');
    });

    it('分级证据不足取保守侧，存量无声明 WARN 按标准处理', () => {
        const ambiguous = resolveExploreDepthTier({ clarity: 'ambiguous', intent: 'add', symbolHits: 0 });
        expect(ambiguous.tier).toBe('standard');
        const unknown = resolveExploreDepthTier({ clarity: 'clear', intent: 'unknown', symbolHits: 0 });
        expect(unknown.reason).toContain('保守侧');
        const corpus = exploreCorpus();
        expect(corpus).toContain('存量探索文件无分级声明时记 WARN 并按「标准」处理');
        expect(corpus).toContain('证据不足 MUST 取标准或深度保守侧');
    });

    it('查询复用规则：同一符号不重复查询且保留降级出口', () => {
        const text = renderAnalysisReuseRules();
        expect(text).toContain('1.2.1');
        expect(text).toContain('同一符号 MUST NOT 在 1.2.1 / 1.2.3 / 1.4 重复发起 CodeGraph 查询');
        expect(text).toContain('仅对未覆盖缺口发起增量查询');
        expect(text).toContain('skipped-busy');
        expect(text).toContain('MUST NOT 阻塞降级');
        const corpus = exploreCorpus();
        expect(corpus).toContain('分析结果复用与查询纪律');
        expect(corpus).toContain('复用优先');
    });

    it('探索回执携带 depthTier 且既有回执字段保留', () => {
        const corpus = exploreCorpus();
        expect(corpus).toContain('`depthTier`');
        expect(corpus).toContain('`light` / `standard` / `deep`');
        expect(corpus).toContain('flowBaselineConfirmed');
        expect(corpus).toContain('paperTrailStatus');
    });

    it('新建功能无既有代码不强制深度路径且不编造文件:行', () => {
        const decision = resolveExploreDepthTier({ clarity: 'clear', intent: 'add', symbolHits: 0 });
        expect(decision.tier).toBe('light');
        const corpus = exploreCorpus();
        expect(corpus).toContain('纯新增功能且基础扫描未命中既有符号');
        expect(corpus).toContain('MUST NOT 编造 `文件:行`');
    });
});

describe('探索产物自检与术语批量确认', () => {
    it('自检规则包含结构 / 证据锚点 / 术语同步且不新增阻塞门', () => {
        const text = renderExploreSelfCheckRules();
        expect(text).toContain('探索产物自检');
        expect(text).toContain('D<n>');
        expect(text).toContain('文件:行');
        expect(text).toContain('术语同步');
        expect(text).toContain('MUST NOT 新增阻塞确认门');
        expect(text).toContain('paperTrailStatus');
        const corpus = exploreCorpus();
        expect(corpus).toContain('探索产物自检（1.5.5 前置');
        expect(corpus).toContain('实现细节完整性核对');
        expect(corpus).toContain('纸迹三项校验');
    });

    it('术语精确化并入当前 grill 批量轮次，确认后立即写入 CONTEXT.md', () => {
        const corpus = exploreCorpus();
        expect(corpus).toContain('术语精确化（批量确认 —— 并入当前 grill 批量轮次）');
        expect(corpus).toContain('并入当前 grill 批量轮次随批确认');
        expect(corpus).toContain('MUST NOT 为单个术语新增独立确认停顿');
        expect(corpus).toContain('用户确认后**立即写入 `openspec/CONTEXT.md`**');
    });
});

describe('探索分析后续优化：自检增强与 1.4 清理（improve-explore-analysis-followup）', () => {
    it('自检规则包含硬约束来源 / Pending 呈现 / 流程图-实现细节一致性且不新增阻塞门', () => {
        const text = renderExploreSelfCheckRules();
        expect(text).toContain('硬约束来源');
        expect(text).toContain('`source: D<n>`');
        expect(text).toContain('`无硬约束` 为合法终态');
        expect(text).toContain('Pending 呈现');
        expect(text).toContain('`### Unresolved Decisions`');
        expect(text).toContain('MUST NOT 静默忽略');
        expect(text).toContain('流程图-实现细节一致性');
        expect(text).toContain('`## 功能流程图`');
        expect(text).toContain('`## 功能实现细节`');
        expect(text).toContain('MUST NOT 新增阻塞确认门');
        const corpus = exploreCorpus();
        expect(corpus).toContain('硬约束来源');
        expect(corpus).toContain('Pending 呈现');
        expect(corpus).toContain('流程图-实现细节一致性');
    });

    it('功能流程图节点证据与功能实现细节一致性核对规则存在', () => {
        const corpus = exploreCorpus();
        expect(corpus).toContain('每个节点的证据位置 MUST 非空');
        expect(corpus).toContain('缺对应行须显式声明「无」');
    });

    it('1.4 deep-analysis 无 NEW 标记与伪代码，改为可执行跟进问题清单', () => {
        const corpus = exploreCorpus();
        expect(corpus).not.toContain('（NEW）');
        expect(corpus).not.toContain('Algorithm: generateFollowUpQuestions');
        expect(corpus).toContain('#### 分析驱动的跟进问题');
        expect(corpus).toContain('并入当前已开启的 grill 批量轮次随批确认');
        expect(corpus).toContain('MUST NOT 新增独立确认停顿');
    });
});

describe('探索分析精炼：Pending 语义 / 类目分析清单 / CodeGraph 主通道（improve-explore-analysis-refine）', () => {
    it('自检 Pending 仅列未决项，Phase 2 符号为交接输入', () => {
        const text = renderExploreSelfCheckRules();
        expect(text).toContain('`## Pending` 中未决项');
        expect(text).toContain('`### Unresolved Decisions` 非空');
        expect(text).toContain('`### Business Validation` 存在未回答问题');
        expect(text).toContain('`[待确认]`');
        expect(text).toContain('`### For Phase 2 Impact Analysis` 符号清单是 Phase 2 交接输入');
        expect(text).toContain('不列入未决项');
        expect(text).toContain('不阻断完成判定');
    });

    it('四类目分析清单来自共享单一源且含检查项与证据要求', () => {
        const text = renderExploreCategoryAnalysisRules();
        expect(EXPLORE_CATEGORY_ANALYSIS).toHaveLength(4);
        for (const id of ['Security', 'Architecture', 'Business', 'Impact']) {
            expect(text).toContain(id);
        }
        expect(text).toContain('类目分析可执行清单');
        expect(text).toContain('认证与授权');
        expect(text).toContain('调用链与模块边界');
        expect(text).toContain('业务规则与不变量');
        expect(text).toContain('受影响符号与调用方');
        expect(text).toContain('证据位置');
        expect(text).toContain('MUST NOT 新增独立确认门或确认轮次');
        const corpus = exploreCorpus();
        expect(corpus).toContain('类目分析可执行清单');
        expect(corpus).toContain('业务规则与不变量');
    });

    it('多项目扫描与 deep-analysis 统一使用 codegraph_explore 主通道，旧 CLI 示例已清除', () => {
        const corpus = exploreCorpus();
        expect(corpus).toContain('以 `projectPath` 切换到该项目路径并调用主通道 `codegraph_explore` 一次广查询');
        expect(corpus).toContain('缺失时 MUST NOT 记为索引不可用');
        expect(corpus).toContain('宿主暴露 `codegraph_callers` / `codegraph_callees` / `codegraph_context` 时 MAY 追加');
        expect(corpus).not.toContain('codegraph_context --task');
        expect(corpus).not.toContain('对每个项目执行 `codegraph_files`');
        expect(corpus).not.toContain('运行 CodeGraph 基础扫描（codegraph_files + codegraph_search）');
    });
});

describe('探索分析精炼2：决策证据链 / 多项目主通道 / 协议拆分（improve-explore-analysis-refine2）', () => {
    it('自检要求每条决策带证据位置或推断标记且缺项并入既有门', () => {
        const text = renderExploreSelfCheckRules();
        expect(text).toContain('附证据链');
        expect(text).toContain('无证据且未标注者计缺项');
        expect(text).toContain('`文件:行` 或 类.方法');
        expect(text).toContain('`[推断]` / `[待确认]`');
        expect(text).toContain('MUST NOT 新增阻塞确认门');
        const corpus = exploreCorpus();
        expect(corpus).toContain('附证据链');
    });

    it('多项目扫描不使用目录存在性判可用性，改主通道 projectPath 探测', () => {
        const corpus = exploreCorpus();
        expect(corpus).not.toContain('ls <path>/.codegraph/');
        expect(corpus).toContain('按 CodeGraph 主通道探测');
        expect(corpus).toContain('MUST NOT 用 `.codegraph/` 目录存在性判定可用性');
        expect(corpus).toContain('以 `projectPath` 切换并调用主通道 `codegraph_explore` 一次广查询');
        expect(corpus).toContain('仅对该项目降级到 Glob/Grep');
    });
});

describe('探索分析精炼3：指引对齐与能力记忆注入（improve-explore-analysis-refine3）', () => {
    it('指引保持自由探索立场与「提议保存发现、用户决定」纪律', () => {
        const guidance = exploreCorpus();
        expect(guidance).toContain('好奇，而非规定');
        expect(guidance).toContain('考虑保存发现');
        expect(guidance).toContain('由用户决定');
        expect(guidance).toContain('无固定步骤');
    });

    it('能力记忆注入支持多能力匹配与要点注入（注明能力名/来源路径）', () => {
        const corpus = exploreCorpus();
        expect(corpus).toContain('推断涉及能力**（允许多个命中）');
        expect(corpus).toContain('同时匹配其所属能力目录');
        expect(corpus).toContain('只提取**相关 Decisions / 术语 / 边界场景 / Codebase Findings 要点');
        expect(corpus).toContain('MUST NOT 整文件粘贴');
        expect(corpus).toContain('逐条注明能力名与来源路径 `openspec/specs/<capability>/explorations.md`');
    });
});
