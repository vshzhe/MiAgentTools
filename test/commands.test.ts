/**
 * 命令层测试：init / list / generate 的端到端行为（基于临时目录）。
 */

import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { runInit, resolveChangeArtifactsHint } from '../src/commands/init.js';
import { runUpdate } from '../src/commands/update.js';
import { runList, scanInstalledSkills } from '../src/commands/list.js';
import { runGenerate } from '../src/commands/generate.js';
import { ensureProjectConfig, writeWorkflowsToConfig, readProjectConfig } from '../src/core/project-config.js';
import { getSkillTemplates, getCommandTemplates } from '../src/core/templates/index.js';

let tempRoot: string;

beforeAll(() => {
    tempRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'iagent-test-'));
    // 配置全量 workflows，让 init 装全部 23 个技能（默认集 8 显式 + 生成侧注入 2）
    ensureProjectConfig(tempRoot);
    writeWorkflowsToConfig(tempRoot, getSkillTemplates().map((e) => e.commandId));
});

afterAll(() => {
    fs.rmSync(tempRoot, { recursive: true, force: true });
});

describe('iagent init', () => {
    it('生成 69 个 SKILL.md（3 工具 × 23 模板）与 46 个指令文件（2 适配器 × 23 模板）', () => {
        const result = runInit(tempRoot);
        expect(result.skillsInstalled.length).toBe(69);
        expect(result.commandsInstalled.length).toBe(46);
        expect(result.skipped.length).toBe(0);

        // 技能文件实际存在且内容合法
        const wfFile = path.join(tempRoot, '.claude', 'skills', 'iagent-workflow', 'SKILL.md');
        expect(fs.existsSync(wfFile)).toBe(true);
        const wfContent = fs.readFileSync(wfFile, 'utf8');
        expect(wfContent).toContain('name: iagent-workflow');
        expect(wfContent).toContain('type: impl');
        expect(wfContent).toContain('workflow');

        // 指令文件实际存在（路径统一正斜杠断言，Windows 兼容）
        const cmdFile = path.join(tempRoot, '.claude', 'commands', 'iagent', 'workflow.md');
        expect(fs.existsSync(cmdFile)).toBe(true);
        const cmdFiles = fs.readdirSync(path.join(tempRoot, '.claude', 'commands', 'iagent'));
        expect(cmdFiles.map((f) => f.replaceAll('\\', '/'))).toContain('workflow.md');
    });

    it('重复 init 跳过已存在文件，--force 覆盖', () => {
        const skipped = runInit(tempRoot);
        expect(skipped.skillsInstalled.length).toBe(0);
        expect(skipped.skipped.length).toBe(115); // 69 技能 + 46 指令已存在

        const forced = runInit(tempRoot, { force: true });
        expect(forced.skillsInstalled.length).toBe(69);
        expect(forced.skipped.length).toBe(0);
    });

    it('非法工具 id 抛错', () => {
        expect(() => runInit(tempRoot, { tools: 'not-a-tool' })).toThrow(/未知的工具标识/);
    });

    it('references 文件正确生成且内容完整', () => {
        // references 在前序 init 测试中已生成，直接检查已有文件

        // 验证 Gate 模板的 references 文件存在且非空
        const exploreRefs = path.join(tempRoot, '.claude', 'skills', 'iagent-spec-explore', 'references');
        expect(fs.existsSync(exploreRefs)).toBe(true);
        const promptGateRef = path.join(exploreRefs, 'prompt-gate.md');
        expect(fs.existsSync(promptGateRef)).toBe(true);
        const pgContent = fs.readFileSync(promptGateRef, 'utf8');
        expect(pgContent.length).toBeGreaterThan(200); // 全文版 Gate 应 > 200 字符
        expect(pgContent).toContain('出口有四条'); // 关键语义标识

        const flowchartRef = path.join(exploreRefs, 'flowchart-gate.md');
        expect(fs.existsSync(flowchartRef)).toBe(true);
        expect(fs.readFileSync(flowchartRef, 'utf8').length).toBeGreaterThan(200);

        // 验证 project-init references 存在
        const initRefs = path.join(tempRoot, '.claude', 'skills', 'iagent-project-init', 'references');
        expect(fs.existsSync(initRefs)).toBe(true);
        expect(fs.existsSync(path.join(initRefs, 'doc-architecture.md'))).toBe(true);
    });

    it('跨变更索引已退役：init 不再返回 indexDbStatus，也不创建索引库', () => {
        const result = runInit(tempRoot); // 重复 init（跳过已有文件）
        // 索引能力退役（DEC-2）：InitResult 不再携带 indexDbStatus 字段
        expect('indexDbStatus' in result).toBe(false);
        expect(fs.existsSync(path.join(tempRoot, 'openspec', 'changes', 'archive', '.iagent', 'index.db'))).toBe(
            false
        );
    });
});

// 任务 3.4：iagent init 的提案制品纳管提示（只提示，不改写 .gitignore）
describe('3.4 纳管策略提示', () => {
    /** 造一个独立夹具（不污染共享 tempRoot 的配置） */
    function makeRepo(withGitignore?: string): string {
        const root = fs.mkdtempSync(path.join(os.tmpdir(), 'iagent-manage-hint-'));
        fs.mkdirSync(path.join(root, '.git'), { recursive: true });
        if (withGitignore !== undefined) {
            fs.writeFileSync(path.join(root, '.gitignore'), withGitignore, 'utf8');
        }
        return root;
    }

    it('Git 仓库未放行 openspec/changes/ 时给出提示，且不改写 .gitignore', () => {
        const original = 'node_modules/\nopenspec/\n';
        const root = makeRepo(original);
        try {
            const hint = resolveChangeArtifactsHint(root);
            expect(hint).toBeTruthy();
            expect(hint).toContain('openspec/changes/**');
            expect(hint).toContain('MUST NOT 自动改写');

            const result = runInit(root, { scan: false });
            expect(result.changeArtifactsHint).toBeTruthy();
            expect(fs.readFileSync(path.join(root, '.gitignore'), 'utf8')).toBe(original);
        } finally {
            fs.rmSync(root, { recursive: true, force: true });
        }
    });

    it('已含放行规则 !openspec/changes/ 时不提示', () => {
        const root = makeRepo('openspec/*\n!openspec/changes/\n');
        try {
            expect(resolveChangeArtifactsHint(root)).toBeNull();
        } finally {
            fs.rmSync(root, { recursive: true, force: true });
        }
    });

    it('非 Git 仓库（SVN 等）不提示，也不创建 .gitignore', () => {
        const root = fs.mkdtempSync(path.join(os.tmpdir(), 'iagent-manage-hint-nogit-'));
        try {
            expect(resolveChangeArtifactsHint(root)).toBeNull();
            expect(fs.existsSync(path.join(root, '.gitignore'))).toBe(false);
        } finally {
            fs.rmSync(root, { recursive: true, force: true });
        }
    });
});

describe('iagent list', () => {
    it('扫描结果包含 20 个技能且类型解析正确', () => {
        const skills = scanInstalledSkills(tempRoot);
        expect(skills.length).toBe(23);
        const wf = skills.find((s) => s.name === 'iagent-workflow');
        expect(wf?.type).toBe('impl');
        expect(wf?.description).toBeTruthy();
    });

    it('JSON 输出结构合法', () => {
        const json = JSON.parse(runList(tempRoot, { json: true })) as {
            total: number;
            skills: { name: string; type: string | null }[];
        };
        expect(json.total).toBe(23);
        expect(json.skills.filter((s) => s.type === 'init').length).toBe(3);
    });

    it('文本输出包含全部非空类型分组', () => {
        const output = runList(tempRoot);
        for (const typeId of ['init', 'impl', 'test', 'commit', 'review', 'docs', 'spec']) {
            expect(output).toContain(typeId);
        }
        // release / tools 当前无内置技能，不输出空分组
        expect(output).not.toContain('[release]');
        expect(output).not.toContain('[tools]');
    });
});

describe('iagent generate', () => {
    it('按类型生成骨架并安装', () => {
        const result = runGenerate(tempRoot, {
            type: 'tools',
            name: 'env-check',
            desc: '环境检查',
        });
        expect(result.skillName).toBe('iagent-env-check');

        const sourceFile = path.join(tempRoot, 'skills', 'iagent-env-check', 'SKILL.md');
        const installedFile = path.join(tempRoot, '.claude', 'skills', 'iagent-env-check', 'SKILL.md');
        expect(fs.existsSync(sourceFile)).toBe(true);
        expect(fs.existsSync(installedFile)).toBe(true);

        const content = fs.readFileSync(sourceFile, 'utf8');
        expect(content).toContain('name: iagent-env-check');
        expect(content).toContain('环境检查');
        expect(content).toContain('（待补充技能正文）');
    });

    it('生成的技能能被 list 扫描到（类型为 tools）', () => {
        const skills = scanInstalledSkills(tempRoot);
        const generated = skills.find((s) => s.name === 'iagent-env-check');
        expect(generated?.type).toBe('tools');
    });

    it('重复生成同名技能抛错，--force 覆盖', () => {
        expect(() => runGenerate(tempRoot, { type: 'tools', name: 'env-check' })).toThrow(/已存在/);
        expect(() => runGenerate(tempRoot, { type: 'tools', name: 'env-check', force: true })).not.toThrow();
    });

    it('非法类型与非法命名抛错', () => {
        expect(() => runGenerate(tempRoot, { type: 'tr_unknown', name: 'x' })).toThrow(/未知的技能类型/);
        expect(() => runGenerate(tempRoot, { type: 'tools', name: 'BadName' })).toThrow(/kebab-case/);
    });
});

describe('workflows 过滤（profile 生效）', () => {
    /** 建独立临时项目（隔离主 fixture 的全量配置） */
    function freshRoot(): string {
        return fs.mkdtempSync(path.join(os.tmpdir(), 'iagent-wf-'));
    }

    it('未配置 workflows 时 init 装默认集 10 项（含生成侧注入，每工具）', () => {
        const root = freshRoot();
        try {
            const result = runInit(root);
            expect(result.workflowsSource).toBe('default');
            expect(result.skillsInstalled.length).toBe(30); // 10 templates × 3 tools
            expect(result.commandsInstalled.length).toBe(20); // 10 templates × 2 adapters
            // 默认集含 project-init ⇒ 注入生成侧套件
            expect(result.injectedDeps).toEqual(['frontend-skill-gen', 'backend-skill-gen']);
            // 默认集内技能存在
            expect(
                fs.existsSync(path.join(root, '.claude', 'skills', 'iagent-project-init', 'SKILL.md'))
            ).toBe(true);
            // 非默认集技能不存在
            expect(
                fs.existsSync(path.join(root, '.claude', 'skills', 'iagent-commit', 'SKILL.md'))
            ).toBe(false);
            expect(result.reconcileOrphans.skills).toEqual([]);
            expect(result.reconcileOrphans.commands).toEqual([]);
        } finally {
            fs.rmSync(root, { recursive: true, force: true });
        }
    });

    it('配置子集时装对应项并注入依赖', () => {
        const root = freshRoot();
        try {
            ensureProjectConfig(root);
            writeWorkflowsToConfig(root, ['spec-propose', 'spec-explore']);
            const result = runInit(root);
            expect(result.workflowsSource).toBe('user');
            // spec-propose 注入 spec-verify-proposal：2 项 + 1 注入 = 3（每工具）
            expect(result.skillsInstalled.length).toBe(9); // 3 templates × 3 tools
            expect(result.injectedDeps).toEqual(['spec-verify-proposal']);
            expect(
                fs.existsSync(path.join(root, '.claude', 'skills', 'iagent-spec-verify-proposal', 'SKILL.md'))
            ).toBe(true);
        } finally {
            fs.rmSync(root, { recursive: true, force: true });
        }
    });

    it('reconcile：全量装后缩为默认集，遗留保留不删且列入提示', () => {
        const root = freshRoot();
        try {
            // 先全量安装
            ensureProjectConfig(root);
            writeWorkflowsToConfig(root, getSkillTemplates().map((e) => e.commandId));
            runInit(root);
            // 再缩为单技能配置
            writeWorkflowsToConfig(root, ['spec-explore']);
            const result = runInit(root, { force: true });
            expect(result.workflowsSource).toBe('user');
            // 遗留 22 个技能 × 3 工具 = 66，22 个指令 × 2 适配器 = 44
            expect(result.reconcileOrphans.skills.length).toBe(66);
            expect(result.reconcileOrphans.commands.length).toBe(44);
            expect(
                result.reconcileOrphans.skills.some((s) => s.includes('iagent-workflow'))
            ).toBe(true);
            expect(
                fs.existsSync(path.join(root, '.claude', 'skills', 'iagent-workflow', 'SKILL.md'))
            ).toBe(true);
            expect(
                fs.existsSync(path.join(root, '.claude', 'commands', 'iagent', 'workflow.md'))
            ).toBe(true);
        } finally {
            fs.rmSync(root, { recursive: true, force: true });
        }
    });

    it('update 按配置集过滤刷新（非配置集产物不动）', () => {
        const root = freshRoot();
        try {
            ensureProjectConfig(root);
            writeWorkflowsToConfig(root, ['spec-explore']);
            runInit(root);
            // 手改非配置集技能（模拟旧产物），update 不应碰它
            const orphanFile = path.join(root, '.claude', 'skills', 'iagent-workflow', 'SKILL.md');
            fs.mkdirSync(path.dirname(orphanFile), { recursive: true });
            fs.writeFileSync(orphanFile, 'old orphan content', 'utf8');

            const result = runUpdate(root);
            expect(result.workflowsSource).toBe('user');
            expect(result.commandsWritten).toBe(0); // 配置集内一致，幂等
            // 非配置集产物保留原内容
            expect(fs.readFileSync(orphanFile, 'utf8')).toBe('old orphan content');
            expect(result.reconcileOrphans.skills.some((s) => s.includes('iagent-workflow'))).toBe(true);
        } finally {
            fs.rmSync(root, { recursive: true, force: true });
        }
    });
});

describe('iagent init 旧装机迁移（CLI 端到端）', () => {
    const binPath = fileURLToPath(new URL('../bin/iagent.js', import.meta.url));

    /**
     * 以指定项目目录为 cwd 执行 CLI（子进程的主目录经 USERPROFILE/HOME 注入临时目录，
     * 避免迁移读写真实用户主目录）。
     */
    function execCli(cwd: string, args: string[], home: string): string {
        return execFileSync(process.execPath, [binPath, ...args], {
            cwd,
            encoding: 'utf8',
            stdio: ['ignore', 'pipe', 'pipe'],
            env: { ...process.env, USERPROFILE: home, HOME: home },
        });
    }

    function writeDeep(filePath: string, content: string): void {
        fs.mkdirSync(path.dirname(filePath), { recursive: true });
        fs.writeFileSync(filePath, content, 'utf8');
    }

    /** 旧装机夹具：旧配置目录 + 一个旧技能（cwd 与主目录均为独立临时目录） */
    function makeLegacyFixture(name: string): { root: string; home: string } {
        const root = fs.mkdtempSync(path.join(os.tmpdir(), `iagent-cli-${name}-`));
        const home = fs.mkdtempSync(path.join(os.tmpdir(), `iagent-cli-${name}-home-`));
        writeDeep(
            path.join(root, '.venus', 'config.yaml'),
            ['context: |', '  旧装机背景', '', 'rules:', '  - tr_impl', ''].join('\n')
        );
        writeDeep(path.join(root, '.venus', 'rules', 'tr_impl.md'), '# 旧规则\n禁止跨层调用\n');
        writeDeep(path.join(root, '.claude', 'skills', 'venus_tr_impl_feature', 'SKILL.md'), 'old');
        return { root, home };
    }

    it('默认打印迁移报告段落并清空旧产物', () => {
        const { root, home } = makeLegacyFixture('migrate');
        try {
            const output = execCli(root, ['init', '--tools', 'claude', '--no-scan', '--no-deps'], home);

            expect(output).toContain('旧装机迁移');
            expect(output).toContain('搬运项：');
            expect(output).toContain('删除项：');
            expect(output).toContain('跳过项：');
            expect(fs.existsSync(path.join(root, '.venus'))).toBe(false);
            expect(fs.existsSync(path.join(root, '.claude', 'skills', 'venus_tr_impl_feature'))).toBe(false);
            expect(fs.existsSync(path.join(root, '.iagent', 'config.yaml'))).toBe(true);
            // 迁移产物落点为语义名，且内容逐字保留（首轮按 preserved 跳过常量对齐）
            expect(fs.readFileSync(path.join(root, '.iagent', 'rules', 'coding-rules.md'), 'utf8')).toBe(
                '# 旧规则\n禁止跨层调用\n'
            );
            expect(fs.readFileSync(path.join(root, '.iagent', 'rules', 'testing-rules.md'), 'utf8')).toContain(
                '（待补充）'
            );
        } finally {
            fs.rmSync(root, { recursive: true, force: true });
            fs.rmSync(home, { recursive: true, force: true });
        }
    });

    it('--no-migrate：零搬运零删除且不打印迁移段落', () => {
        const { root, home } = makeLegacyFixture('nomigrate');
        try {
            const output = execCli(root, ['init', '--tools', 'claude', '--no-scan', '--no-deps', '--no-migrate'], home);

            expect(output).not.toContain('旧装机迁移');
            expect(fs.existsSync(path.join(root, '.venus', 'config.yaml'))).toBe(true);
            expect(fs.existsSync(path.join(root, '.claude', 'skills', 'venus_tr_impl_feature'))).toBe(true);
        } finally {
            fs.rmSync(root, { recursive: true, force: true });
            fs.rmSync(home, { recursive: true, force: true });
        }
    });
});

describe('规则文件重建/修复流程（init / update）', () => {
    const binPath = fileURLToPath(new URL('../bin/iagent.js', import.meta.url));

    /** 独立项目根 + 独立主目录（迁移读写主目录，MUST NOT 触碰真实主目录） */
    function makeRoots(name: string): { root: string; home: string } {
        const root = fs.mkdtempSync(path.join(os.tmpdir(), `iagent-fix-${name}-`));
        const home = fs.mkdtempSync(path.join(os.tmpdir(), `iagent-fix-${name}-home-`));
        return { root, home };
    }

    function writeAt(filePath: string, content: string): void {
        fs.mkdirSync(path.dirname(filePath), { recursive: true });
        fs.writeFileSync(filePath, content, 'utf8');
    }

    /** 规则文件绝对路径（语义名） */
    function ruleAt(root: string, fileName: string): string {
        return path.join(root, '.iagent', 'rules', fileName);
    }

    /** 以指定项目目录为 cwd 执行 CLI（主目录经 USERPROFILE/HOME 注入临时目录） */
    function execCli(cwd: string, args: string[], home: string): string {
        return execFileSync(process.execPath, [binPath, ...args], {
            cwd,
            encoding: 'utf8',
            stdio: ['ignore', 'pipe', 'pipe'],
            env: { ...process.env, USERPROFILE: home, HOME: home },
        });
    }

    /** 旧装机夹具：旧配置目录（rules 含 tr_impl）+ 一份旧规则文件 */
    function makeLegacyRules(root: string): void {
        writeAt(
            path.join(root, '.venus', 'config.yaml'),
            ['context: |', '  旧装机背景', '', 'rules:', '  - tr_impl', ''].join('\n')
        );
        writeAt(path.join(root, '.venus', 'rules', 'tr_impl.md'), '# 旧 impl 规则\n禁止跨层调用\n');
    }

    const CLI_ARGS = ['init', '--tools', 'claude', '--no-scan', '--no-deps'];

    it('update 0.3 先于读 config：本轮迁移产物内容逐字保真，不被常量对齐重写', () => {
        const { root, home } = makeRoots('update-order');
        try {
            makeLegacyRules(root);
            const result = runUpdate(root, { homeDir: home, tools: 'claude' });

            // 迁移报告登记本轮写入的规则文件（机读字段，posix 项目相对路径）
            expect(result.legacyMigration.movedRules).toEqual(['.iagent/rules/coding-rules.md']);
            // 修复步骤按 preservePaths 只登记不对齐
            expect(result.ruleRepair.preserved).toEqual(['.iagent/rules/coding-rules.md']);
            expect(result.ruleRepair.aligned).toEqual([]);
            // 同轮内容保真：迁移正文未被常量块重写
            expect(fs.readFileSync(ruleAt(root, 'coding-rules.md'), 'utf8')).toBe('# 旧 impl 规则\n禁止跨层调用\n');
            // 步骤先序：读 config 时规则修复/迁移已完成，内容与缺失均无偏差
            expect(readProjectConfig(root)?.rules.impl).toEqual(['禁止跨层调用']);
            expect(readProjectConfig(root)?.missingRuleFiles).toEqual([]);
            // 缺失的管理型文件同轮重建
            expect([...result.ruleRepair.created].sort()).toEqual([
                '.iagent/rules/review.md',
                '.iagent/rules/spec.md',
                '.iagent/rules/testing-rules.md',
            ]);
        } finally {
            fs.rmSync(root, { recursive: true, force: true });
            fs.rmSync(home, { recursive: true, force: true });
        }
    });

    it('未 init 项目 update：规则修复为空操作，不创建 .iagent/rules 与 config.yaml', () => {
        const { root } = makeRoots('update-noop');
        try {
            const result = runUpdate(root);

            expect(result.ruleRepair).toEqual({
                removedOldName: [],
                created: [],
                aligned: [],
                preserved: [],
                warnings: [],
            });
            // 规则修复步骤不凭空造配置：rules 目录与 config.yaml 均不出现
            // （`.iagent/pi-runtime.json` 为 Pi 运行时诊断的既有行为，与规则修复无关）
            expect(fs.existsSync(path.join(root, '.iagent', 'rules'))).toBe(false);
            expect(fs.existsSync(path.join(root, '.iagent', 'config.yaml'))).toBe(false);
        } finally {
            fs.rmSync(root, { recursive: true, force: true });
        }
    });

    it('init 报告 ruleRepair 明细：迁移产物登记 preserved、缺失文件重建', () => {
        const { root, home } = makeRoots('init-report');
        try {
            makeLegacyRules(root);
            const result = runInit(root, { homeDir: home, tools: 'claude', scan: false });

            // 迁移先落盘 → ensureProjectConfig 走 exists 分支
            expect(result.configState).toBe('exists');
            expect(result.ruleRepair.preserved).toEqual(['.iagent/rules/coding-rules.md']);
            expect([...result.ruleRepair.created].sort()).toEqual([
                '.iagent/rules/review.md',
                '.iagent/rules/spec.md',
                '.iagent/rules/testing-rules.md',
            ]);
            expect(result.ruleRepair.aligned).toEqual([]);
            expect(fs.readFileSync(ruleAt(root, 'coding-rules.md'), 'utf8')).toBe('# 旧 impl 规则\n禁止跨层调用\n');
        } finally {
            fs.rmSync(root, { recursive: true, force: true });
            fs.rmSync(home, { recursive: true, force: true });
        }
    });

    it('旧名规则文件删除并输出丢失风险告警（init 报告明细）', () => {
        const { root, home } = makeRoots('oldname');
        try {
            ensureProjectConfig(root);
            writeAt(ruleAt(root, 'impl.md'), '# 7.x 手写\n禁止跨层调用\n');

            const result = runInit(root, { homeDir: home, tools: 'claude', scan: false });

            expect(result.ruleRepair.removedOldName).toEqual(['.iagent/rules/impl.md']);
            expect(result.ruleRepair.warnings.some((w) => w.includes('整体删除'))).toBe(true);
            expect(result.ruleRepair.warnings.some((w) => w.includes('丢失风险'))).toBe(true);
            expect(result.ruleRepair.warnings.some((w) => w.includes('coding-rules.md'))).toBe(true);
            expect(fs.existsSync(ruleAt(root, 'impl.md'))).toBe(false);
        } finally {
            fs.rmSync(root, { recursive: true, force: true });
            fs.rmSync(home, { recursive: true, force: true });
        }
    });

    it('preserved 首轮提示文案由 CLI 输出承载（迁移报告不含该提示）', () => {
        const { root, home } = makeRoots('preserved-tip');
        try {
            makeLegacyRules(root);
            const output = execCli(root, CLI_ARGS, home);

            expect(output).toContain('保留迁移内容 1');
            expect(output).toContain('.iagent/rules/coding-rules.md');
            expect(output).toContain(
                '迁移规则已原样保留；如需长期保留请将其移入人工域标记区间，否则下次 init/update 的常量对齐会重写该文件'
            );
        } finally {
            fs.rmSync(root, { recursive: true, force: true });
            fs.rmSync(home, { recursive: true, force: true });
        }
    });

    it('CLI 三类分支文案：created / exists 有变更 / exists 无变更', () => {
        const { root, home } = makeRoots('cli-branches');
        try {
            // created 分支
            const created = execCli(root, CLI_ARGS, home);
            expect(created).toContain('配置：.iagent/ 已创建');
            expect(created).toContain('新建 4');

            // exists 无变更分支：规则文件已是最新
            const stable = execCli(root, CLI_ARGS, home);
            expect(stable).toContain('配置：config.yaml 保留，规则文件已按最新常量修复');
            expect(stable).toContain('规则文件已是最新');

            // exists 有变更分支：旧名删除 + 缺失重建
            writeAt(ruleAt(root, 'impl.md'), '旧名内容\n');
            fs.rmSync(ruleAt(root, 'testing-rules.md'), { force: true });
            const changed = execCli(root, CLI_ARGS, home);
            expect(changed).toContain('配置：config.yaml 保留，规则文件已按最新常量修复');
            expect(changed).toContain('规则文件：新建 1 / 删除旧名 1');
            expect(changed).toContain('删除旧名 1');
            expect(changed).toContain('整体删除');
            expect(fs.existsSync(ruleAt(root, 'impl.md'))).toBe(false);
            expect(fs.existsSync(ruleAt(root, 'testing-rules.md'))).toBe(true);
        } finally {
            fs.rmSync(root, { recursive: true, force: true });
            fs.rmSync(home, { recursive: true, force: true });
        }
    });

    it('CLI 输出规则声明对齐结果：缺失类型追加并逐项列出', () => {
        const { root, home } = makeRoots('rules-align-cli');
        try {
            // 已存在 config 只声明 spec（缺 impl / test）
            writeAt(
                path.join(root, '.iagent', 'config.yaml'),
                ['context: |', '  背景', '', 'rules:', '  - spec', ''].join('\n')
            );

            const output = execCli(root, CLI_ARGS, home);

            expect(output).toContain('规则声明已对齐：新增 3 项');
            expect(output).toContain('+ impl');
            expect(output).toContain('+ test');
            expect(output).toContain('+ review');
            const config = fs.readFileSync(path.join(root, '.iagent', 'config.yaml'), 'utf8');
            expect(config).toContain(['rules:', '  - spec', '  - impl', '  - test', '  - review'].join('\n'));

            // 再次执行：已对齐 → 不重复输出对齐行（unchanged 不产生噪声）
            const stable = execCli(root, CLI_ARGS, home);
            expect(stable).not.toContain('规则声明已对齐');
            expect(fs.readFileSync(path.join(root, '.iagent', 'config.yaml'), 'utf8')).toBe(config);
        } finally {
            fs.rmSync(root, { recursive: true, force: true });
            fs.rmSync(home, { recursive: true, force: true });
        }
    });
});

describe('指令白名单继承与会话级权限载体（端到端）', () => {
    // 前置：以全量 20 技能重装一次，使断言不依赖同文件其他用例的执行顺序
    beforeAll(() => {
        runInit(tempRoot, { force: true });
    });

    /** 会话级权限载体的绝对路径 */
    function settingsPath(): string {
        return path.join(tempRoot, '.claude', 'settings.json');
    }

    /** 指令/技能产物的绝对路径 */
    function artifactPath(kind: 'commands' | 'skills', name: string): string {
        return kind === 'commands'
            ? path.join(tempRoot, '.claude', 'commands', 'iagent', `${name}.md`)
            : path.join(tempRoot, '.claude', 'skills', name, 'SKILL.md');
    }

    /** 从产物文件正文中取出 frontmatter 的 allowed-tools 值 */
    function readAllowedTools(content: string): string {
        const matched = content.match(/^allowed-tools: (.*)$/m);
        expect(matched, 'frontmatter 缺少 allowed-tools').not.toBeNull();
        return matched?.[1] ?? '';
    }

    /** 读取会话级放行条目数组 */
    function readAllow(): string[] {
        const settings = JSON.parse(fs.readFileSync(settingsPath(), 'utf8')) as {
            permissions?: { allow?: string[] };
        };
        return settings.permissions?.allow ?? [];
    }

    it('每个指令产物的 allowed-tools 等于其配对技能的白名单', () => {
        const skillWhitelist = new Map(
            getSkillTemplates().map((entry) => [entry.commandId, entry.template.allowedTools])
        );
        const commands = getCommandTemplates();
        expect(commands.length).toBe(23);

        for (const { id } of commands) {
            const commandFile = artifactPath('commands', id);
            expect(fs.existsSync(commandFile), `指令产物缺失：${id}`).toBe(true);
            const allowedTools = readAllowedTools(fs.readFileSync(commandFile, 'utf8'));
            expect(allowedTools, `指令 ${id} 的白名单与其配对技能不一致`).toBe(skillWhitelist.get(id));
            // 旧硬编码值已消除，白名单确实来自配对技能而非常量
            expect(allowedTools, `指令 ${id} 仍为硬编码白名单`).not.toBe('Bash(iagent:*)');
        }
    });

    it('技能产物与指令产物的 frontmatter 白名单逐对一致（20 对）', () => {
        const skills = getSkillTemplates();
        expect(skills.length).toBe(23);
        for (const { template, commandId } of skills) {
            const skillAllowed = readAllowedTools(
                fs.readFileSync(artifactPath('skills', template.name.replaceAll('_', '-')), 'utf8')
            );
            const commandAllowed = readAllowedTools(
                fs.readFileSync(artifactPath('commands', commandId), 'utf8')
            );
            expect(commandAllowed, `技能 ${template.name} 与指令 ${commandId} 白名单不一致`).toBe(skillAllowed);
        }
    });

    it('生成 .claude/settings.json 且含 permissions.allow 段', () => {
        expect(fs.existsSync(settingsPath())).toBe(true);
        const settings = JSON.parse(fs.readFileSync(settingsPath(), 'utf8')) as {
            permissions?: { allow?: unknown };
        };
        expect(Array.isArray(settings.permissions?.allow)).toBe(true);
        expect((settings.permissions?.allow as string[]).length).toBeGreaterThan(0);
    });

    it('会话级条目含 CodeGraph MCP，且已过滤全量放行条目 Bash(*) 与裸 *', () => {
        const allow = readAllow();
        expect(allow).toContain('mcp__codegraph');
        expect(allow).toContain('mcp__codegraph__codegraph_explore');
        expect(allow).toContain('Read');
        // Bash(*) 在技能范围内只作用于该技能，写入会话级载体则放大为全局授权
        expect(allow).not.toContain('Bash(*)');
        expect(allow).not.toContain('*');
        expect(new Set(allow).size).toBe(allow.length);
    });

    it('重复 init 幂等：settings.json 内容不变', () => {
        const before = fs.readFileSync(settingsPath(), 'utf8');
        const result = runInit(tempRoot, { force: true });

        // 每个工具独立合并权限：claude + codex = 2（Pi 不写 Claude 权限载体）
        expect(result.permissionSettings.length).toBe(2);
        // claude 工具 settings.json 内容不变
        expect(result.permissionSettings[0].state).toBe('unchanged');
        expect(result.permissionSettings[0].added).toBe(0);
        expect(fs.readFileSync(settingsPath(), 'utf8')).toBe(before);
    });
});

describe('工具选择持久化与旧位置清理', () => {
    /** 建独立临时项目（隔离主 fixture） */
    function freshRoot(): string {
        return fs.mkdtempSync(path.join(os.tmpdir(), 'iagent-tools-'));
    }

    function configBytes(root: string): string {
        return fs.readFileSync(path.join(root, '.iagent', 'config.yaml'), 'utf8');
    }

    it('init --tools claude 持久化选择；不带 --tools 再次 init 保持且配置幂等', () => {
        const root = freshRoot();
        try {
            const first = runInit(root, { tools: 'claude' });
            expect(first.tools).toEqual(['claude']);
            expect(readProjectConfig(root)?.tools).toEqual(['claude']);
            // 未选择工具不产生产物
            expect(fs.existsSync(path.join(root, '.pi', 'skills'))).toBe(false);

            const afterFirst = configBytes(root);
            const second = runInit(root);
            expect(second.tools).toEqual(['claude']);
            expect(readProjectConfig(root)?.tools).toEqual(['claude']);
            // 配置字节不变（尾部换行不累积）
            expect(configBytes(root)).toBe(afterFirst);
        } finally {
            fs.rmSync(root, { recursive: true, force: true });
        }
    });

    it('update 不带 --tools 不回写；带 --tools 回写', () => {
        const root = freshRoot();
        try {
            runInit(root, { tools: 'claude' });
            const before = configBytes(root);
            runUpdate(root);
            expect(configBytes(root)).toBe(before);

            runUpdate(root, { tools: 'claude,pi' });
            expect(readProjectConfig(root)?.tools).toEqual(['claude', 'pi']);
        } finally {
            fs.rmSync(root, { recursive: true, force: true });
        }
    });

    it('未配置时回退全部工具；非法 id 报错', () => {
        const root = freshRoot();
        try {
            const result = runInit(root);
            expect(result.tools).toEqual(['claude', 'pi', 'codex']);
            // 缺省配置可见性：tools 段存在且带「删除该字段回退全部」用途注释
            const config = configBytes(root);
            expect(config).toContain('tools:');
            expect(config).toContain('回退默认工具集');
            expect(() => runInit(root, { tools: 'not-a-tool' })).toThrow(/未知的工具标识/);
        } finally {
            fs.rmSync(root, { recursive: true, force: true });
        }
    });

    it('init/update 输出 codex degraded 诊断（skills-only，本地执行不构成委派）', () => {
        const root = freshRoot();
        try {
            const initResult = runInit(root, { tools: 'codex' });
            const initDiagnostics = initResult.hostDiagnostics.join('\n');
            expect(initDiagnostics).toContain('Codex 编排：degraded');
            expect(initDiagnostics).toContain('不构成委派');
            expect(initDiagnostics).toContain('delegate');

            const updateResult = runUpdate(root, { tools: 'codex' });
            expect(updateResult.hostDiagnostics.join('\n')).toContain('Codex 编排：degraded');

            // 未纳入 codex 时无该诊断
            const claudeOnly = runInit(root, { tools: 'claude', force: true });
            expect(claudeOnly.hostDiagnostics).toEqual([]);
        } finally {
            fs.rmSync(root, { recursive: true, force: true });
        }
    });

    it('init/update 清理早期错误位置 .pi/commands/iagent/ 且幂等', () => {
        const root = freshRoot();
        try {
            const misplaced = path.join(root, '.pi', 'commands', 'iagent');
            fs.mkdirSync(misplaced, { recursive: true });
            fs.writeFileSync(path.join(misplaced, 'pwd.md'), 'old', 'utf8');

            const initResult = runInit(root);
            expect(initResult.misplacedCommands.removed.length).toBe(1);
            expect(fs.existsSync(misplaced)).toBe(false);

            const updateResult = runUpdate(root);
            expect(updateResult.misplacedCommands.removed).toEqual([]);
        } finally {
            fs.rmSync(root, { recursive: true, force: true });
        }
    });

    it('Pi 指令生成到 .pi/prompts/iagent-<id>.md', () => {
        const root = freshRoot();
        try {
            runInit(root, { tools: 'pi' });
            expect(fs.existsSync(path.join(root, '.pi', 'prompts', 'iagent-project-init.md'))).toBe(true);
            expect(fs.existsSync(path.join(root, '.pi', 'commands', 'iagent'))).toBe(false);
        } finally {
            fs.rmSync(root, { recursive: true, force: true });
        }
    });

    it('opencode 为 opt-in：未配置不生成，显式 --tools 才生成且不写权限载体', () => {
        const root = freshRoot();
        try {
            // 默认工具集排除 opt-in：不创建 .opencode/
            const fallback = runInit(root);
            expect(fallback.tools).toEqual(['claude', 'pi', 'codex']);
            expect(fs.existsSync(path.join(root, '.opencode'))).toBe(false);

            // 显式指定才纳入：生成技能 + 扁平前缀指令
            const withOpenCode = runInit(root, { tools: 'opencode' });
            expect(withOpenCode.tools).toEqual(['opencode']);
            expect(fs.existsSync(path.join(root, '.opencode', 'skills', 'iagent-project-init', 'SKILL.md'))).toBe(true);
            const commandFile = path.join(root, '.opencode', 'commands', 'iagent-project-init.md');
            expect(fs.existsSync(commandFile)).toBe(true);
            // frontmatter 去 Claude 专有字段
            const frontmatter = fs.readFileSync(commandFile, 'utf8').split('---')[1] ?? '';
            expect(frontmatter).toContain('description:');
            expect(frontmatter).not.toMatch(/^\s*allowed-tools:/m);
            // OpenCode 不写会话级权限载体（opencode.json 的 permission 段另行承载）
            expect(fs.existsSync(path.join(root, '.opencode', 'settings.json'))).toBe(false);
            expect(withOpenCode.permissionSettings).toEqual([]);
        } finally {
            fs.rmSync(root, { recursive: true, force: true });
        }
    });
});

// 变更 fix-multi-agent-skill-command-generation / 任务 4.1 / 4.3：
// references 跨宿主改写、手改保护与 codex 引用语法。
describe('4.3 调用方管线：references 改写与手改保护', () => {
    function makeRoot(workflows: string[]): string {
        const root = fs.mkdtempSync(path.join(os.tmpdir(), 'iagent-callers-'));
        ensureProjectConfig(root);
        writeWorkflowsToConfig(root, workflows);
        return root;
    }

    it('codex 生成的 SKILL.md 与 references 均改写为 $iagent-<id>', () => {
        const root = makeRoot(['workflow', 'spec-explore']);
        try {
            runInit(root, { tools: 'codex' });
            const skill = fs.readFileSync(
                path.join(root, '.codex', 'skills', 'iagent-workflow', 'SKILL.md'),
                'utf8'
            );
            // 正文中的规范形引用改写为 Codex 原生技能语法
            expect(skill).toContain('$iagent-workflow');
            expect(skill).not.toMatch(/\/iagent:[a-z]/);

            const refsDir = path.join(root, '.codex', 'skills', 'iagent-spec-explore', 'references');
            const corpus = fs
                .readdirSync(refsDir)
                .map((name) => fs.readFileSync(path.join(refsDir, name), 'utf8'))
                .join('\n');
            expect(corpus).toContain('$iagent-spec-explore');
            expect(corpus).not.toMatch(/\/iagent:[a-z]/);
            expect(corpus).not.toMatch(/\biagent_[a-z]/);
        } finally {
            fs.rmSync(root, { recursive: true, force: true });
        }
    });

    it('pi / opencode 的 references 均改写为 /iagent-<id> 并完成技能 ID 归一化', () => {
        const root = makeRoot(['workflow', 'spec-explore']);
        try {
            runInit(root, { tools: 'pi,opencode' });
            for (const dir of ['.pi', '.opencode']) {
                const refsDir = path.join(root, dir, 'skills', 'iagent-spec-explore', 'references');
                const corpus = fs
                    .readdirSync(refsDir)
                    .map((name) => fs.readFileSync(path.join(refsDir, name), 'utf8'))
                    .join('\n');
                expect(corpus, `${dir} references 仍有规范形引用`).not.toMatch(/\/iagent:[a-z]/);
                expect(corpus, `${dir} references 仍有下划线技能名`).not.toMatch(/\biagent_[a-z]/);
            }
        } finally {
            fs.rmSync(root, { recursive: true, force: true });
        }
    });

    it('update 手改 SKILL.md 时跳过且不覆盖 references/', () => {
        const root = makeRoot(['project-init']);
        try {
            runInit(root, { tools: 'claude' });
            const skillFile = path.join(root, '.claude', 'skills', 'iagent-project-init', 'SKILL.md');
            const refFile = path.join(
                root,
                '.claude',
                'skills',
                'iagent-project-init',
                'references',
                'doc-modules.md'
            );
            expect(fs.existsSync(refFile)).toBe(true);
            // 模拟用户手改主 SKILL.md 与 references
            fs.appendFileSync(skillFile, '\n用户手改标记\n', 'utf8');
            fs.writeFileSync(refFile, '用户手改的参考文件\n', 'utf8');

            const result = runUpdate(root, { tools: 'claude' });

            expect(result.skippedModified.map((p) => p.replaceAll('\\', '/'))).toContain(
                '.claude/skills/iagent-project-init/SKILL.md'
            );
            expect(fs.readFileSync(refFile, 'utf8')).toBe('用户手改的参考文件\n');
            expect(fs.readFileSync(skillFile, 'utf8')).toContain('用户手改标记');
        } finally {
            fs.rmSync(root, { recursive: true, force: true });
        }
    });

    it('update --force 时覆盖并重新写出改写后的 references', () => {
        const root = makeRoot(['project-init']);
        try {
            runInit(root, { tools: 'claude' });
            const skillFile = path.join(root, '.claude', 'skills', 'iagent-project-init', 'SKILL.md');
            const refFile = path.join(
                root,
                '.claude',
                'skills',
                'iagent-project-init',
                'references',
                'doc-modules.md'
            );
            fs.appendFileSync(skillFile, '\n用户手改标记\n', 'utf8');
            fs.writeFileSync(refFile, '用户手改的参考文件\n', 'utf8');

            runUpdate(root, { tools: 'claude', force: true });

            expect(fs.readFileSync(skillFile, 'utf8')).not.toContain('用户手改标记');
            expect(fs.readFileSync(refFile, 'utf8')).not.toBe('用户手改的参考文件\n');
            expect(fs.readFileSync(refFile, 'utf8')).toContain('模块地图');
        } finally {
            fs.rmSync(root, { recursive: true, force: true });
        }
    });

    // references/ 与 SKILL.md 同属一次写入面：SKILL.md 需写入（此处以手改 + force 触发）时
    // 按模板整目录同步，模板已删除的参考文件不得残留（removeDir + writeSkillReferences）。
    it('update 重写 SKILL.md 时清理模板已不存在的陈旧参考文件', () => {
        const root = makeRoot(['project-init']);
        try {
            runInit(root, { tools: 'claude' });
            const skillFile = path.join(root, '.claude', 'skills', 'iagent-project-init', 'SKILL.md');
            const refsDir = path.join(root, '.claude', 'skills', 'iagent-project-init', 'references');
            const staleFile = path.join(refsDir, 'legacy-note.md');
            fs.writeFileSync(staleFile, '陈旧参考文件\n', 'utf8');
            fs.appendFileSync(skillFile, '\n用户手改标记\n', 'utf8');

            runUpdate(root, { tools: 'claude', force: true });

            expect(fs.existsSync(staleFile)).toBe(false);
            expect(fs.readFileSync(path.join(refsDir, 'doc-modules.md'), 'utf8')).toContain('模块地图');
        } finally {
            fs.rmSync(root, { recursive: true, force: true });
        }
    });

    // init / update 透传「基于生效集派生」的 orchestration：产物编排面跟随裁剪后的 workflow 集。
    it('init 按生效集透传 orchestration（仅编排技能注入编排段，原生 agent 委派面同步裁剪）', () => {
        const root = makeRoot(['debug']);
        try {
            runInit(root, { tools: 'claude,opencode' });

            const debugSkill = fs.readFileSync(
                path.join(root, '.claude', 'skills', 'iagent-debug', 'SKILL.md'),
                'utf8'
            );
            expect(debugSkill).toContain('## 宿主编排适配（生成期注入）');
            // 委派目标来自 debug 模板的 Skill(...) 条目（需求文档桥已移除）
            expect(debugSkill).toContain('iagent-test');
            expect(debugSkill).toContain('iagent-spec-verify-proposal');
            // 正文仍可能提示“手工调用 iagent-requirement-doc”，但不得有委派授权条目
            expect(debugSkill).not.toContain('Skill(iagent-requirement-doc)');

            // 被 DEPS 注入的非编排技能（无 Skill(...) 条目）不注入编排段
            const verifySkill = fs.readFileSync(
                path.join(root, '.claude', 'skills', 'iagent-spec-verify-proposal', 'SKILL.md'),
                'utf8'
            );
            expect(verifySkill).not.toContain('## 宿主编排适配（生成期注入）');

            // 未在生效集内的 workflow 不产生产物
            expect(fs.existsSync(path.join(root, '.claude', 'skills', 'iagent-workflow'))).toBe(false);

            // OpenCode worker 的委派面同样按生效集派生
            const debugWorker = fs.readFileSync(
                path.join(root, '.opencode', 'agents', 'iagent-debug.md'),
                'utf8'
            );
            expect(debugWorker).not.toContain('action: subagent');
            expect(debugWorker).toContain('resource: "iagent-spec-verify-proposal"');
            expect(debugWorker).not.toContain('resource: "iagent-requirement-doc"');
            const verifyWorker = fs.readFileSync(
                path.join(root, '.opencode', 'agents', 'iagent-spec-verify-proposal.md'),
                'utf8'
            );
            expect(verifyWorker).not.toContain('action: subagent');
        } finally {
            fs.rmSync(root, { recursive: true, force: true });
        }
    });
});
