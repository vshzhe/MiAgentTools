/**
 * init 类型技能模板：服务端维度技能蒸馏入口。
 *
 * 协议正文由 dimension-skill-gen.ts 单一生成器渲染；本文件只提供 service 维度配置。
 */
import type { SkillTemplate, CommandTemplate } from '../types.js';
import { buildDimensionSkillGen } from '../dimension-skill-gen.js';

const BUILT = buildDimensionSkillGen({
    skillSuffix: 'backend',
    dimensionId: 'service',
    displayName: '服务端',
    commandName: 'iAgent: 生成服务端维度技能',
    description:
        '生成服务端维度技能（service）。当用户要在目标项目单独生成服务端设计与实现技能，或由 project-init 委派执行 service 维度蒸馏时使用；触发词"后端技能蒸馏 / backend skill gen / 生成后端技能"；NOT for 前端维度（改用 iagent_frontend_skill_gen）、其余跨切维度与整库初始化（改用 iagent_project_init）。',
    commandDescription: '服务端维度技能蒸馏（dimension: service）—— 生成服务端设计与实现技能',
    tags: ['iagent', 'init', 'backend', 'skill-gen'],
    otherOwners: '`frontend` 由 `iagent_frontend_skill_gen` 承担，`domain` / `architecture` / `data-contracts` / `integration` / `testing` / `build-release` 由 `iagent_project_init` 第 11 步内联承担',
    roleGroup: 'backend',
    scope: 'backend',
    frontendTemplates: false,
});

export function getBackendSkillGenSkillTemplate(): SkillTemplate {
    return BUILT.skill;
}

export function getBackendSkillGenCommandTemplate(): CommandTemplate {
    return BUILT.command;
}
