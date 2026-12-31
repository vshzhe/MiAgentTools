/**
 * project-init 模板：声明对账子步骤与写回语义正文断言（11.6 / 11.7）。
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

describe('project-init 声明对账', () => {
    const init = instructionsOf('iagent_project_init');

    it('注册写入为逐条语义，不使用整段替换', () => {
        expect(init).toContain('iagent skills --register');
        expect(init).toContain('逐条追加');
        expect(init).toContain('MUST NOT 重新序列化 YAML');
    });

    it('声明对账位于注册之后、覆盖清单之前', () => {
        const registerIdx = init.indexOf('**单点串行注册**');
        const auditIdx = init.indexOf('**声明对账**');
        const coverageIdx = init.indexOf('**覆盖清单**');
        expect(registerIdx).toBeGreaterThan(-1);
        expect(auditIdx).toBeGreaterThan(registerIdx);
        expect(coverageIdx).toBeGreaterThan(auditIdx);
    });

    it('对账读取 declarationAudit 并区分 missing / undeclared', () => {
        expect(init).toContain('declarationAudit');
        expect(init).toContain('`missing`');
        expect(init).toContain('`undeclared`');
    });

    it('逐份确认两种处置：移除声明 / 保留', () => {
        expect(init).toContain('「移除声明」/「保留」');
        expect(init).toContain('iagent skills --prune <name>');
        expect(init).toContain('记 WARN 并写明理由');
    });

    it('未声明文件仅报告、不自动登记', () => {
        expect(init).toContain('仅报告');
        expect(init).toContain('MUST NOT 自动写入');
    });

    it('对账读取失败记 WARN 且不中断初始化', () => {
        expect(init).toContain('读取 `declarationAudit` 失败记 WARN 并继续');
    });

    it('禁令边界：只约束文件、不约束声明', () => {
        expect(init).toContain('只约束技能文件');
        expect(init).toContain('不约束');
        expect(init).toContain('声明条目');
    });
});

describe('蒸馏协议常量：不删除边界', () => {
    for (const name of ['iagent_project_skill_gen', 'iagent_frontend_skill_gen', 'iagent_backend_skill_gen']) {
        it(`${name} 含「禁令只约束技能文件」边界`, () => {
            const content = instructionsOf(name);
            expect(content).toContain('该禁令**只约束技能文件**');
            expect(content).toContain('MUST NOT 被解读为「声明永不可移除」');
        });
    }
});
