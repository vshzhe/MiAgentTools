/**
 * project-init 技能的 config rules 对齐步骤（align-config-rules 任务 5.x / 7.5）。
 *
 * 覆盖：Step 10.5 存在性与其关键要点、Step 10 触发顺序表述、
 * 既有规则蒸馏要点的保留（回归守护）。
 */

import { describe, expect, it } from 'vitest';
import { getProjectInitSkillTemplate } from '../src/core/templates/workflows/project-init.js';

const instructions = getProjectInitSkillTemplate().instructions;

describe('project-init Step 10.5 config rules 对齐', () => {
    it('正文含 Step 10.5 标题与编号', () => {
        expect(instructions).toContain('### 10.5 `config` rules 对齐');
    });

    it('含核对口径：类型 id 与语义名等价', () => {
        expect(instructions).toContain('类型 id（`impl` / `test` / `spec`）与语义名（`coding-rules` / `testing-rules`');
        expect(instructions).toContain('等价');
    });

    it('含对齐动作约束：只追加、不删条目、不重排、不重新序列化', () => {
        expect(instructions).toContain('追加到列表末尾');
        expect(instructions).toContain('MUST NOT 删除用户条目');
        expect(instructions).toContain('MUST NOT 改变既有顺序');
        expect(instructions).toContain('MUST NOT 重新序列化 YAML');
    });

    it('含空操作与缺失文件语义', () => {
        expect(instructions).toContain('三类型已全部覆盖时**不改写文件**');
        expect(instructions).toContain('声明了但文件缺失的类型**保留声明**');
    });

    it('含非阻断与单一实现约束', () => {
        expect(instructions).toContain('MUST NOT 中断初始化');
        expect(instructions).toContain('`writeRulesToConfig`');
        expect(instructions).toContain('MUST NOT 另立一套追加规则');
    });

    it('Step 10 的触发顺序表述含 config rules 对齐', () => {
        expect(instructions).toContain('rules → **config rules 对齐（第 10.5 步）** → 技能蒸馏');
    });
});

describe('既有规则蒸馏步骤保留（回归守护）', () => {
    it('Step 10 仍在，且人工域与零猜测要点未被替换', () => {
        expect(instructions).toContain('### 10. 实现与测试规则蒸馏');
        expect(instructions).toContain('.iagent/rules/coding-rules.md');
        expect(instructions).toContain('.iagent/rules/testing-rules.md');
        expect(instructions).toContain('MUST NOT 编造框架名、版本或不存在的约定');
    });

    it('Step 11 技能蒸馏仍紧随其后', () => {
        expect(instructions).toContain('### 11. 项目前后端技能蒸馏（编排）');
        const step10_5 = instructions.indexOf('### 10.5 `config` rules 对齐');
        const step11 = instructions.indexOf('### 11. 项目前后端技能蒸馏（编排）');
        expect(step10_5).toBeGreaterThan(-1);
        expect(step11).toBeGreaterThan(step10_5);
    });
});
