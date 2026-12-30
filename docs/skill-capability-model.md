# 技能能力模型

本文说明内置技能的职责划分、运行状态与交互规则。具体实现以代码为准：

- 能力契约：`src/core/skill-contract.ts`
- 门分类：`src/core/gate-policy.ts`
- 运行状态机：`src/core/pipeline/run-state.ts`、`run-store.ts`
- 变更流水线正文：`src/core/templates/change-pipeline.ts`

## 四类职责

| 职责 | 说明 | 例子 |
|:---|:---|:---|
| 编排 | 选择策略、调用阶段、处理门，不重写阶段步骤 | `workflow` / `auto-workflow` / `debug` |
| 阶段 | 拥有一个阶段的输入、产物与局部规则 | `spec-explore` / `spec-propose` / `spec-apply` / `spec-archive` |
| 工具 | 接受明确范围执行，不决定下一步 | `test` / `review` / `commit` / 技能生成 |
| 确定性内核 | 计算事实、写状态、校验迁移 | `iagent spec run` / `validate --ready` / `skills --plan` |

`workflow` 与 `auto-workflow` 使用同一阶段图，只是策略不同；阶段所有者由能力契约唯一确定，测试会拦截一个阶段多个所有者或遗漏契约。

## 运行记录

`iagent spec run` 把流程状态放在项目公共根 `.openspec-tmp/runs/`，不随 worktree 移动。主要字段：

- 工作流、策略（`guided` / `auto`）、当前阶段；
- 阶段状态与尝试次数；
- 门审批（绑定目标制品指纹；制品变化后旧审批不再满足）；
- 证据：区分 `origin=cli` 的观察与 `origin=actor` 的断言；`run exec` 只保存退出码与去敏后的有界摘要。

命令：

```bash
iagent spec run start --workflow workflow --change <name> --profile guided
iagent spec run enter --run <id> --stage explore
iagent spec run complete --run <id> --stage explore --status passed
iagent spec run show --run <id>
iagent spec run approve --run <id> --stage explore --gate flow-final-confirmation
iagent spec run exec --run <id> --stage apply --cmd pnpm --arg test
iagent spec run attach-handoff --run <id> --path <handoff-pack>
iagent spec run attach-branch --run <id> --branch iagent/<change> --mode worktree
iagent spec run gate-condition --run <id> --gate fix-option-confirmation --applicable false
```

编排器是唯一写入者；并行单元只回传结果。取消只结束状态，不回滚文件或分支。

## 门

| 类型 | 例子 | 策略 |
|:---|:---|:---|
| 质量门 | 就绪度、D1-D10 / B1-B7、编译 / 测试 / 一致性 | 始终执行，策略不能自动通过 |
| 同意门 | 设计确认、流程范围确认 | 引导逐次确认；自动策略只能预授权明确列出的例行项（当前 `design-confirmation`） |
| 安全门 | 归档确认、推送、删除 / 覆盖 / 合并 | 每次都需用户确认，不能预授权 |

阶段调用不再携带 `gate-skip` / `auto-mode`：阶段内部确认门通过 `run gate-check` 查询并消费；自动策略的预授权会留下 `actor=policy` 审批。

## 项目技能生成

`iagent skills --plan [--json]` 从扫描基线、覆盖清单与磁盘文件计算：

- 适用性（applicable / conditional / not-applicable）；
- 执行者、关注点、目标路径；
- `action`：`generate` / `needs-evidence` / `generated` / `not-applicable`；
- 存量侧别技能（只报告，不自动删除）。

统一入口 `iagent_project_skill_gen` 消费该计划并在 `.openspec-tmp/skill-gen/` 生成候选，经 `iagent skills --validate-file` 校验后发布、用 `iagent skills --register` 登记，最后评分（`frontend/backend-skill-gen` 仅作维度筛选入口）。

## 兼容边界

技能正文只描述当前规范模型。旧 JSON 制品、旧技能 ID、旧参数由 CLI 入口适配器处理；需要落盘的走显式迁移（如 `iagent spec migrate --from-json`）。技能正文不写兼容分支与历史移除说明。
