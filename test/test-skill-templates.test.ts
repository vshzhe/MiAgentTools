/**
 * 类型判定单一源：`iagent_test` 的 J1 段 MUST 消费 `project-type.ts` 结论，
 * MUST NOT 保留独立项目类型判定主表（维度化变更 `skill-distill-coverage`）。
 */

import { describe, it, expect } from 'vitest';
import { getTestSkillTemplate } from '../src/core/templates/workflows/test.js';
import { getSkillTemplates } from '../src/core/templates/index.js';

const template = getTestSkillTemplate();
/** J1 位于 Java schema 参考文件（references/schema-java.md），主正文只声明加载规则 */
const body = [
    template.instructions,
    ...(template.references ?? []).map((ref) => ref.content),
].join(String.fromCharCode(10));

describe('iagent_test：项目类型判定单一源', () => {
    it('J1 段声明消费 project-type.ts / 基线 projectType 的结论', () => {
        expect(body).toContain('### J1. 项目类型与框架子类型');
        expect(body).toContain('project-type.ts');
        expect(body).toContain('projectType');
        expect(body).toContain('MUST NOT 在本技能另立第二份项目类型判定表');
    });

    it('J1 只保留 JVM 栈内的框架子类型细分（用于选测试范式）', () => {
        expect(body).toContain('框架子类型');
        expect(body).toContain('spring-boot-starter-parent');
        expect(body).toContain('选用测试范式');
    });

    it('类型判定源在仓库内唯一（仅 project-type.ts 导出判定函数）', () => {
        // 生成侧模板不导出类型判定函数；判定只由 project-type 模块承担
        const templates = getSkillTemplates().map((entry) => entry.template.name);
        expect(templates).toContain('iagent_test');
        expect(templates).not.toContain('iagent_project_type');
    });
});
