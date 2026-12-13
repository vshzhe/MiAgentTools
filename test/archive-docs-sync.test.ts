/**
 * 归档收尾的 docs 对账（archive-docs-sync）。
 *
 * 断言归档技能新增 4.9「docs 对账」步骤与写入面白名单，
 * 以及批量归档的批后单点对账要求。
 */

import { describe, it, expect } from 'vitest';
import { getSkillTemplates } from '../src/core/templates/index.js';

const templates = new Map(
    getSkillTemplates().map((entry) => [entry.template.name, entry.template.instructions]),
);

function instructionsOf(name: string): string {
    const content = templates.get(name);
    expect(content, `${name} 模板缺失`).toBeDefined();
    return content ?? '';
}

const archive = instructionsOf('iagent_spec_archive');
const bulkArchive = instructionsOf('iagent_spec_bulk_archive');

describe('归档技能：docs 对账步骤', () => {
    it('4.9 步骤存在且位于 4.7 之后', () => {
        const ctx = archive.indexOf('4.7 **归档前探索记忆同步');
        const docs = archive.indexOf('4.9 **归档前 docs 对账');
        const exec = archive.indexOf('5. **执行归档**');
        expect(ctx).toBeGreaterThan(-1);
        expect(docs).toBeGreaterThan(ctx);
        expect(exec).toBeGreaterThan(docs);
    });

    it('对账范围为四份文件且逐条列举', () => {
        for (const path of [
            'docs/project/README.md',
            'docs/project/architecture/技术框架.md',
            'docs/project/modules/模块与功能点.md',
            'AGENTS.md',
        ]) {
            expect(archive, path).toContain(path);
        }
    });

    it('对账深度限于可机械验证项', () => {
        expect(archive).toContain('iagent --help');
        expect(archive).toContain('test/*.test.ts');
        expect(archive).toContain('vitest');
        expect(archive).toContain('MUST NOT 做全量语义重扫');
    });

    it('幂等：无差异零改动', () => {
        expect(archive).toContain('幂等');
        expect(archive).toContain('MUST NOT 改写任何文件');
        expect(archive).toContain('包括 MUST NOT 仅因「核对过」而更新时间戳');
    });

    it('docs/project 不存在时跳过且不创建', () => {
        expect(archive).toContain('`docs/project/` 不存在');
        expect(archive).toContain('MUST NOT 创建该目录');
    });

    it('对账失败不阻断归档', () => {
        expect(archive).toContain('不得因对账失败而阻塞归档');
    });

    it('人工域逐字保留', () => {
        expect(archive).toContain('<!-- 人工域:开始 -->');
        expect(archive).toContain('MUST 逐字保留');
    });

    it('AGENTS.md 只补不改', () => {
        expect(archive).toContain('**只补不改**');
        expect(archive).toContain('MUST NOT 改写既有守则句子的措辞');
    });

    it('新增能力条目带 文件:行 证据锚点', () => {
        expect(archive).toContain('新增条目 MUST 带');
    });

    it('无法实测的数字标未确认', () => {
        expect(archive).toContain('未确认');
        expect(archive).toContain('MUST NOT 臆测');
    });
});

describe('归档技能：写入面白名单', () => {
    it('逐条列举且禁用通配', () => {
        expect(archive).toContain('MUST NOT 使用目录通配');
        // 白名单表必须逐条列出（不能出现 docs/project/** 作为允许项）
        expect(archive).toContain('| `docs/project/README.md` |');
        expect(archive).toContain('| `docs/project/architecture/技术框架.md` |');
        expect(archive).toContain('| `docs/project/modules/模块与功能点.md` |');
        expect(archive).toContain('| `AGENTS.md` |');
    });

    it('白名单外路径仍被排除', () => {
        expect(archive).toContain('其余 `docs/project/**`');
        expect(archive).toContain('仍**排除**在写入面之外');
    });

    it('既有四类写入位置保留', () => {
        expect(archive).toContain('`openspec/specs/**`');
        expect(archive).toContain('`openspec/CONTEXT.md`');
        expect(archive).toContain('ARCHIVE-INDEX.md');
        expect(archive).toContain('ARCHIVE-INDEX-YYYY-MM.md');
    });
});

describe('批量归档：批后单点 docs 对账', () => {
    it('10.7 批后单点步骤存在且位于索引更新之后', () => {
        const index = bulkArchive.indexOf('10. **批量归档索引更新');
        const docs = bulkArchive.indexOf('10.7 **批后单点 docs 对账');
        expect(index).toBeGreaterThan(-1);
        expect(docs).toBeGreaterThan(index);
    });

    it('由主代理单点执行，并行单元不写 docs', () => {
        expect(bulkArchive).toContain('由主代理单点执行');
        expect(bulkArchive).toContain('MUST NOT 委派给归档子代理');
        expect(bulkArchive).toContain('并行归档单元 MUST NOT 写入');
    });

    it('口径与单变更归档一致', () => {
        expect(bulkArchive).toContain('口径与 `iagent_spec_archive` 的 Step 4.9');
    });

    it('对账失败不阻断整批、不回滚', () => {
        expect(bulkArchive).toContain('MUST NOT 阻断整批');
        expect(bulkArchive).toContain('MUST NOT 回滚已归档的变更');
    });

    it('写入面与单变更归档一致（四份）', () => {
        for (const path of [
            'docs/project/README.md',
            'docs/project/architecture/技术框架.md',
            'docs/project/modules/模块与功能点.md',
            'AGENTS.md',
        ]) {
            expect(bulkArchive, path).toContain(path);
        }
    });
});
