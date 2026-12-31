/**
 * 共享探索镜头单一源回归锁（变更 improve-explore-impl-detail）。
 *
 * 覆盖：
 *   - 业务维度 / 逻辑维度 / 功能实现细节三层维度定义与渲染输出
 *   - 模板层引用共享模块（MUST NOT 在模板正文手写第二份维度清单）
 */

import { describe, it, expect } from 'vitest';
import * as fs from 'node:fs';
import * as path from 'node:path';
import {
    IMPL_DETAIL_BUSINESS_DIMENSIONS,
    IMPL_DETAIL_LOGIC_DIMENSIONS,
    IMPL_DETAIL_ELEMENTS,
    IMPL_DETAIL_LENS_FULL,
    renderImplDetailLensSection,
    renderImplDetailSectionTemplate,
} from '../src/core/templates/grill-impl-detail.js';

describe('共享探索镜头单一源（grill-impl-detail）', () => {
    it('维度清单单一源：业务维度 5 项 / 逻辑维度 6 项 / 实现细节 12 要素', () => {
        expect(IMPL_DETAIL_BUSINESS_DIMENSIONS.map((item) => item.label)).toEqual([
            '业务目标与规则约束',
            '角色与权限',
            '状态机与流转',
            '主流程与分支流程',
            '业务数据与计算规则',
        ]);
        expect(IMPL_DETAIL_LOGIC_DIMENSIONS.map((item) => item.label)).toEqual([
            '处理流程与调用链',
            '数据结构与契约',
            '分支条件',
            '异常与错误路径',
            '并发与幂等、事务与时序',
            '性能与容量边界',
        ]);
        expect(IMPL_DETAIL_ELEMENTS).toHaveLength(12);
        expect(IMPL_DETAIL_ELEMENTS.map((item) => item.label)).toContain('失败处理 / 错误码');
        expect(IMPL_DETAIL_ELEMENTS.map((item) => item.label)).toContain('测试要点');
    });

    it('渲染函数输出三层镜头、落盘段与约束口径', () => {
        const section = renderImplDetailLensSection();
        expect(section).toContain('业务维度');
        expect(section).toContain('逻辑维度');
        expect(section).toContain('功能实现细节');
        expect(section).toContain('MUST NOT 新增第三个确认轮次或阻塞确认门');
        expect(section).toContain('维度不适用时显式记「无」不虚构');
        expect(section).toContain('user-shortened');

        const template = renderImplDetailSectionTemplate();
        expect(template).toContain('## 功能实现细节');
        expect(template).toContain('证据位置');
        expect(template).toContain('[新建]/[推断]/[待确认]');
        expect(template).toContain('## 硬约束');
        expect(template).toContain('source: D<n>');
    });

    it('完整镜头协议包含嵌入方式与降级口径（不新增确认门）', () => {
        expect(IMPL_DETAIL_LENS_FULL).toContain('1.3.4.5');
        expect(IMPL_DETAIL_LENS_FULL).toContain('MUST NOT 触发第三个用户确认轮次');
        expect(IMPL_DETAIL_LENS_FULL).toContain('MUST NOT 编造 `文件:行`');
        expect(IMPL_DETAIL_LENS_FULL).toContain('新建功能无既有代码');
        expect(IMPL_DETAIL_LENS_FULL).toContain('## 功能实现细节');
    });

    it('模板层引用共享模块而非手写第二份维度清单', () => {
        const workflowsDir = path.join(process.cwd(), 'src', 'core', 'templates', 'workflows');
        for (const file of ['spec-explore.ts', 'debug.ts', 'spec-update.ts']) {
            const source = fs.readFileSync(path.join(workflowsDir, file), 'utf8');
            expect(source, `${file} 未引用共享镜头模块`).toContain('grill-impl-detail.js');
        }
        const explore = fs.readFileSync(path.join(workflowsDir, 'spec-explore.ts'), 'utf8');
        expect(explore).toContain('IMPL_DETAIL_LENS_FULL');
        const debug = fs.readFileSync(path.join(workflowsDir, 'debug.ts'), 'utf8');
        expect(debug).toContain('renderImplDetailLensSection()');
        const update = fs.readFileSync(path.join(workflowsDir, 'spec-update.ts'), 'utf8');
        expect(update).toContain('renderImplDetailLensSection()');
    });
});
