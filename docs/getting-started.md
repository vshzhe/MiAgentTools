# 快速上手

> 前置条件：Node.js ≥ 20.19，pnpm ≥ 10。安装方式见 [README · 安装](../README.md#安装)。

## 5 分钟走通全流程

**命令在哪输入？** 两个地方，别混淆：

- `iagent ...`（如 `iagent init`）在**终端**输入
- `/iagent:...`（如 `/iagent:workflow`）在 **Claude Code 对话框**输入

```text
终端      $ cd your-project
终端      $ iagent init                    （生成技能 + 指令 + .iagent 配置）
Claude      /iagent:workflow 实现xxx        （一站式引导：探索→提案→验证→实现→归档）
终端      $ iagent list                    （随时查看装了什么）
终端      $ iagent generate --type impl --name my-first-rule
```

## init 之后项目多了什么

```text
your-project/
├── .claude/
│   ├── skills/
│   │   └── iagent_<功能名>/SKILL.md    # 20 个技能（Claude 自动触发）
│   └── commands/iagent/
│       └── <指令 id>.md               # 20 个斜杠指令（/iagent:xxx 手动触发）
├── .pi/                               # Pi 工具（skills + prompts/iagent-<id>.md）
├── .codex/skills/                     # Codex 工具（仅技能）
└── .iagent/
    ├── config.yaml                    # 项目背景 + 规则引用 + workflow 选择
    ├── rules/
    │   ├── coding-rules.md            # 实现类规则（impl 域，每行一条）
    │   ├── testing-rules.md           # 测试类规则（test 域）
    │   └── spec.md                    # 规格驱动规则（spec 域）
    └── lessons/                       # 教训库（技能收尾自评自动写入，按类型加载）
        └── <topic>.md
```

`.iagent/` 建议提交到 git —— 团队成员 init 后即共享同一套项目约束。

## 教训库（自动积累的踩坑记录）

`iagent` 的 `debug` / `spec-apply` / `spec-verify-proposal` / `review` 四个技能在**阶段收尾**时
会自评：本阶段若出现过失败、重试或修复，就经 `iagent lessons add` 自动把「症状 / 根因 / 正确做法 /
证据 / 适用范围」写成一条教训（`.iagent/lessons/<topic>.md`）。后续技能在规则基线之后按类型拉取
相关条目，避免同一个坑反复踩。

```bash
iagent lessons list --type spec        # 查看本类型可加载的教训
iagent lessons verify                  # 健康度：无证据 / 待合并 / 悬空取代 / 超大 topic
iagent lessons add --topic <t> --title "..." --root-cause "..." --fix "..."
```

教训是**运行期反馈**，与 `rules/`（事前约束）互不替代；写入失败只告警，不会阻断技能收尾或归档。

## 定制项目约束

编辑 `.iagent/config.yaml`：

```yaml
context: |                  # 项目背景 → generate 的骨架正文头部
  技术栈：JDK 17 + Spring Boot 3 + MySQL 8
  分层约定：Controller → Service → DAO

rules:                      # 引用 rules/ 下的文件（类型 id 或语义名，两者等价）
  - impl                 # 删除行 = 停用；顺序即注入顺序；等价写法 coding-rules
  - test                 # 等价写法 testing-rules

workflows:                  # 选择要安装的技能（留空/删除 = 默认集）
  - project-init
  - workflow
  - spec-explore
  - spec-propose
  - spec-apply
  - spec-archive

tools:                      # 目标 AI 工具（留空 = 全部）
  - claude
  - pi
```

编辑规则文件（如 `.iagent/rules/coding-rules.md`）：

```markdown
# coding-rules.md 项目规则（impl 域，每行一条，# 开头为注释）
零猜测：未明确的字段、参数与业务规则一律标 [待确认] 并询问用户，禁止猜测或推迟为 todo
严格分层，禁止跨层调用；异常统一走 ErrorCode

<!-- 人工域:开始 -->
# 人工域：可自由增删规则行，自动更新逐字保留
遵循项目分层架构，禁止跨层调用
实现类需补充 JavaDoc/方法注释
<!-- 人工域:结束 -->
```

- **常量域**（头注释 + 蒸馏基线规则行）由 `iagent init` / `iagent update` 维护，手改会在下次对齐时被覆盖
- **人工域**（`<!-- 人工域:开始 -->` 与 `<!-- 人工域:结束 -->` 之间）是手写规则的正确位置：
  `iagent update` 的常量对齐与 `project-init` 的规则蒸馏都**逐字保留**该区间
- 映射外类型（如 `commit`）仍在 `rules/` 下建 `<type>.md`；旧名 `impl.md` / `test.md` 会被整体删除
- `rules:` 条目可写**类型 id**（`impl` / `test` / `spec`）或**语义名**（`coding-rules` / `testing-rules`），两者等价；
  写错或缺条时 `iagent init` / `iagent update` 会把缺失的管理型三类型**追加**到 `rules:` 段（不删既有条目、不重排、不动其它段），
  无法识别的条目由 `iagent config show` 告警

之后 `iagent generate` 生成的骨架自动带上这些约束 —— 填正文时项目约定就在眼前。

## 生成自己的技能

```bash
# 按类型生成骨架（类型见分类表；type 只写入 frontmatter metadata.type，不进技能名）
iagent generate --type tools --name env-check --desc "检查 Node/JDK 版本"
```

生成物：

- `skills/iagent-env-check/SKILL.md` —— 源文件（提交 git，在此填充正文）
- `.claude/skills/iagent-env-check/SKILL.md` —— 安装位置（Claude 即刻可用）

骨架正文是引导结构（功能说明/执行步骤/约束），填完即成正式技能。

## 分类速查

| 类型 | 场景 | 代表技能 / 指令 |
| :--- | :--- | :--- |
| `init` | 建项目、搭结构 | `iagent_project_init` / `/iagent:project-init` |
| `impl` | 一站式工作流与迁移 | `iagent_workflow` / `/iagent:workflow`、`iagent_migration` / `/iagent:migration` |
| `test` | 补测试、跑测试 | `iagent_test` / `/iagent:test`（多 schema：Java/Node） |
| `commit` | 提交代码 | `iagent_commit` / `/iagent:commit`、`iagent_svn_commit` / `/iagent:svn-commit` |
| `review` | 审查变更 | `iagent_review` / `/iagent:review` |
| `docs` | 扫描 / 需求文档 | `iagent_feature_doc`、`iagent_requirement_doc` |
| `spec` | 规格驱动闭环 | `iagent_spec_explore` / `/iagent:spec-explore` 等 8 个（含 `/iagent:spec-update` 增量修订通道） |
| `release` / `tools` | 扩展位 | 当前无内置技能，供 `iagent generate --type` 扩展 |

## 日常维护

```bash
iagent list                # 装了什么（多工具间去重）
iagent show iagent_spec_apply   # 某个技能的详情（支持前缀/片段匹配）
iagent validate            # 规范校验（CI 可用，CRITICAL 时退出码 1）
iagent update              # 升级到最新模板（你手改过的技能会被保护跳过）
iagent uninstall --yes     # 移除（.iagent 配置默认保留）
iagent --version           # 工具版本
iagent version             # 按实现影响面判定下一版本（只读）
iagent version bump        # 写回版本号 + 归档 CHANGELOG（--dry-run 预览）
```

## 下一步

- 全部命令参数：[README · CLI 命令](../README.md#cli-命令)
- 技能导读：[技能使用说明书](skills-manual.md)
- 想给本项目贡献代码：[AGENTS.md](../AGENTS.md)
