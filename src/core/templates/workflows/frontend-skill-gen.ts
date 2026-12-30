/**
 * init 类型技能模板：前端维度技能蒸馏入口。
 *
 * 协议正文由 dimension-skill-gen.ts 单一生成器渲染；本文件只提供 frontend 维度配置。
 */
import type { SkillTemplate, CommandTemplate } from '../types.js';
import { buildDimensionSkillGen } from '../dimension-skill-gen.js';

const BUILT = buildDimensionSkillGen({
    skillSuffix: 'frontend',
    dimensionId: 'frontend',
    displayName: '前端',
    commandName: 'iAgent: 生成前端维度技能',
    description:
        '生成前端维度技能（frontend）。当用户要在目标项目单独生成前端设计与实现技能，或由 project-init 委派执行 frontend 维度蒸馏时使用；触发词"前端技能蒸馏 / frontend skill gen / 生成前端技能"；NOT for 服务端维度（改用 iagent_backend_skill_gen）、其余跨切维度与整库初始化（改用 iagent_project_init）。',
    commandDescription: '前端维度技能蒸馏（dimension: frontend）—— 生成前端设计与实现技能与设计模板',
    tags: ['iagent', 'init', 'frontend', 'skill-gen'],
    otherOwners: '`service` 由 `iagent_backend_skill_gen` 承担，`domain` / `architecture` / `data-contracts` / `integration` / `testing` / `build-release` 由 `iagent_project_init` 第 11 步内联承担',
    roleGroup: 'frontend',
    scope: 'frontend',
    frontendTemplates: true,
});

export function getFrontendSkillGenSkillTemplate(): SkillTemplate {
    return BUILT.skill;
}

export function getFrontendSkillGenCommandTemplate(): CommandTemplate {
    return BUILT.command;
}
