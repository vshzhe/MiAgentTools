# AGENTS.md

面向 AI 编码代理（Claude Code 等）的仓库导航。人类读者请从 [README.md](README.md) 开始。

## 这是什么项目

AI Agent 技能生成与管理 CLI：按技能类型（`init` / `impl` / `test` / `commit` / `review` / `release` / `tools` / `docs` / `spec`）生成 `iagent_` 前缀的 SKILL 与斜杠指令，安装到目标项目的 `.claude/` 目录。技能名以功能命名，类型只写入 frontmatter `metadata.type`。TypeScript + Commander.js + ESM，参考 [OpenSpec](https://github.com/Fission-AI/OpenSpec) 的三层架构。

技术栈：TypeScript 5.9 + Node.js 20+ + pnpm 10 + Commander.js 14 + Vitest 3

## 仓库地图

```text
src/
├── cli/index.ts                      CLI 入口（Commander 程序，全部 17 个命令注册处）
├── commands/                         命令实现（每个命令一个文件）
│   ├── init.ts                       iagent init
│   ├── list.ts                       iagent list（scanInstalledSkills 被 show 复用）
│   ├── validate.ts                   iagent validate
│   ├── update.ts                     iagent update（内容指纹 + 手改保护）
│   ├── generate.ts                   iagent generate（骨架 + .iagent 配置注入）
│   ├── uninstall.ts                  iagent uninstall（dry-run 预览 + 安全边界）
│   ├── show.ts                       iagent show（模糊匹配 + 详情）
│   ├── completion.ts                 iagent completion（bash/pwsh 补全脚本生成与安装）
│   ├── skills.ts                     iagent skills（项目技能枚举 + 完整性校验）
│   ├── git.ts                        iagent git（status / init / branch / merge / worktree）
│   ├── rules.ts                      iagent rules（项目规则源枚举）
│   ├── knowledge.ts                  iagent knowledge（项目知识源枚举：README/CLAUDE/AGENTS/docs/project/项目技能）
│   ├── lessons.ts                    iagent lessons（教训库：add / list / verify）
│   ├── onboarding.ts                 init 后的引导提示
│   ├── spec.ts                       iagent spec 子命令组（new / status / fingerprint / migrate / validate / conformance / instructions / archive / render / sidecar / sync / run）
│   ├── spec-run.ts                   iagent spec run（start / show / set-change / enter / complete / gate-check / approve / gate-condition / attach-handoff / attach-branch / exec / cancel）
│   ├── doctor.ts                     iagent doctor（只读体检：配置/制品/技能/孤立产物/Git/依赖）
│   ├── codegraph.ts                  iagent codegraph（status / cleanup：锁状态查询与陈旧锁产物清理）
│   ├── config.ts                     iagent config（交互式 workflow 配置）
│   └── version.ts                    iagent version（按实现影响面判定并递增版本）
├── core/
│   ├── config.ts                     常量中心：SKILL_PREFIX、9 类 SKILL_TYPES、AI_TOOLS
│   ├── project-config.ts             .iagent/ 配置读写（config.yaml + rules/）
│   ├── rule-selection.ts             规则三层归类内核（always/phase/on-demand + 技能阶段/范围筛选，纯函数）
│   ├── project-knowledge.ts          项目知识源枚举内核（README / CLAUDE / AGENTS / docs/project 五类 / 项目技能，只读）
│   ├── git-capability.ts             Git 能力内核（检测只读 / 执行注入 runner：安装、init、精确暂存提交、推送、分支创建/合并/删除、worktree 创建/合并/移除与种子化）
│   ├── templates/
│   │   ├── types.ts                 SkillTemplate / CommandTemplate 接口
│   │   ├── registry.ts              模板注册表 + deriveCommandId 派生规则 + 指令白名单回填
│   │   ├── tool-whitelist.ts        白名单共享常量（CodeGraph MCP 双写 / CodeGraph CLI / 派发条目 / 委派条目生成）
│   │   ├── codegraph-protocol.ts    CodeGraph 探测顺序 + 锁阶梯单一源（两形态渲染）
│   │   ├── change-pipeline.ts       变更流水线共享编排正文（guided / auto 策略）
│   │   ├── run-record-protocol.ts   运行记录命令与阶段门检查的共享渲染
│   │   ├── command-references.ts    指令引用单一源（规范形 /iagent:<id> + 按工具布局改写 + KNOWN id 派生）
│   │   ├── derive-command.ts        spec 模板 command 压缩版派生（CMD:SKIP 标记裁剪）
│   │   ├── prompt-gate.ts          提示门控逻辑
│   │   ├── flowchart-gate.ts       流程图门控
│   │   ├── skill-distill.ts        项目技能蒸馏共享协议（C1-C6 / 证据判定 / 证据采集深度 / 维度关注点 / 产物形态，四模板同一真源）
│   │   ├── verify-checklist.ts     验证清单单一源（D1-D10 + B1-B7 + 压缩自检变体，五技能共同引用）
│   │   ├── branch-isolation.ts     分支隔离协议单一源（分支状态段 / 准入 / 实现期提交 / 归档合并 / 自动合并 / 非目标）
│   │   ├── divergence.ts           影响面推理镜头单一源（五维定义 / 结论落点 / 承接锚点）
│   │   ├── grill-impl-detail.ts     实现细节探索镜头单一源（业务 / 逻辑 / 功能实现细节三层 + 渲染函数）
│   │   ├── explore-analysis.ts       探索分析规则单一源（中英文关键词 / 深度分级 / 查询复用 / 产物自检）
│   │   ├── rule-loading-protocol.ts 规则三层加载细则单一源（always/phase/on-demand 共用正文）
│   │   ├── review-dimensions.ts    审查维度单一源（R1-R9 + P0/P1/P2 分级 + 三阶段阈值 + 适用性判定）
│   │   ├── lessons-protocol.ts     教训协议单一源（写侧捕获 / 加载指针 / 收尾指针）
│   │   ├── dimension-skill-gen.ts  维度技能蒸馏模板的唯一生成器（frontend/backend 入口共享）
│   │   ├── project-grounding.ts    项目现实承接协议单一源（知识源路由 / 复用优先 / 证据表 / 四阶段职责）
│   │   └── workflows/              技能模板（中文正文）：功能名命名的 *.ts + spec-*.ts 共 24 个模板
│   │                               （project-init 第 11 步为编排：委派 project-skill-gen 统一生成）
│   ├── permissions.ts               会话级权限载体（settings.json 的 permissions.allow 非破坏合并）
│   ├── command-artifacts.ts         指令产物布局与归属识别单一源（namespace-dir / prefixed-file）
│   ├── skill-id.ts                  宿主技能 ID 派生单一源（iagent_<name> → iagent-<name>）
│   ├── skill-id-migration.ts        旧下划线技能 ID 迁移
│   ├── project-skills.ts            项目技能载体（路径解析 / frontmatter / 完整性校验单一源）
│   ├── project-type.ts              项目类型确定性判定（纯函数：基线 → 类型 / 置信度 / 证据）
│   ├── skill-coverage.ts            8 维度定义 + 覆盖矩阵 + 覆盖清单读写与复核
│   ├── skill-generation-plan.ts     项目维度技能的确定性生成计划（--plan）
│   ├── skill-contract.ts            内置技能能力契约（角色 / 阶段所有权 / 产物）
│   ├── gate-policy.ts               质量 / 同意 / 安全三类门与自动策略预授权判定
│   ├── pipeline/
│   │   ├── run-state.ts             运行记录纯状态机（阶段、门审批、证据、完成/取消）
│   │   ├── run-store.ts             运行记录落盘、公共根定位、锁与原子更新
│   │   └── command-evidence.ts      CLI 代执行命令并记录可核对证据
│   ├── skill-score.ts               维度技能生成后确定性自校验（计数声明 / 锚点内容 / 覆盖矩阵 / 负向断言，评分单一源）
│   ├── codegraph-state.ts           CodeGraph 锁判定（六态）+ 陈旧锁产物清理内核（纯函数 / 可注入 fs 与存活探测）
│   ├── command-generation/
│   │   ├── types.ts                 ToolCommandAdapter 接口（多工具扩展点）
│   │   ├── generator.ts             generateSkillContent / generateCommand
│   │   ├── fingerprint.ts           产物内容指纹（手改保护判定信号）
│   │   ├── host-refs.ts             宿主技能引用归一化
│   │   ├── yaml.ts                  YAML 转义
│   │   ├── reference-paths.ts       指令形态 references 路径重写（指令单文件无同名目录）
│   │   └── adapters/                指令适配器（claude / pi / opencode / inject-args；codex 无适配器）
│   ├── host-orchestration/          宿主原生编排（协议 / 能力协商 / 门台账 / 宿主渲染）
│   │   ├── protocol.ts              能力顺序 / 门白名单 / 回执校验
│   │   ├── hosts.ts                 宿主能力档案与协商
│   │   ├── workflows.ts             工作流阶段协议表
│   │   ├── actions.ts               renderDelegate / renderLoadSkill
│   │   ├── transition.ts            阶段迁移阻断（evaluatePhaseTransition）
│   │   ├── render.ts                宿主正文适配（adaptSkillContentForHost）
│   │   ├── delegation-contract.ts   委派契约解析
│   │   ├── delegation-execution.ts  委派执行策略单一源（默认 inline，fail-safe）
│   │   ├── receipt-store.ts         阶段回执落盘单一源（pipeline 工作区 receipts/）
│   │   └── workspace.ts             流程级临时工作区路径
│   ├── spec/                        规格驱动工作流
│   │   ├── schema.ts               内置 spec-driven 依赖图（Markdown 输出路径）
│   │   ├── status.ts               Markdown 状态查询（done/ready/blocked/invalid）
│   │   ├── archive.ts              变更归档
│   │   ├── instructions.ts         Markdown 模板分发
│   │   ├── new-change.ts           新变更创建
│   │   ├── parser/                 Markdown 解析（公共 + proposal/design/spec/tasks）
│   │   ├── model/artifact-model.ts 运行时类型（Markdown 唯一真源）
│   │   ├── validation/             结构校验 + Scenario→Task 追溯
│   │   │   ├── anchors.ts          验证锚点单一源（Impact Analysis / 架构影响 / Caller Updates / [N<id>]）
│   │   │   ├── divergence-check.ts 影响承接判定实现（proposal Impact 非占位承接，纯函数，就绪门第 5 判定）
│   │   │   ├── readiness.ts        提案就绪门（结构 + 覆盖 + 锚点 + 能力对齐，确定性纯函数）
│   │   ├── migration.ts            显式 JSON → OpenSpec Markdown 迁移
│   │   ├── fingerprint.ts          变更制品内容指纹（sourceFingerprint）
│   │   ├── legacy-artifacts.ts     历史 JSON 只读兼容边界
│   │   ├── sidecar-schema.ts       历史 JSON schema（@deprecated，仅兼容读取）
│   │   ├── specs-apply.ts          delta → 主规格确定性合并内核（spec sync 单一实现）
│   │   ├── sidecar-writer.ts       历史 JSON 读写 / tasks.md 渲染（@deprecated，仅兼容）
│   │   └── templates/index.ts      规格模板
│   ├── profiles.ts                  框架档案
│   ├── dependencies.ts              依赖检测（codegraph 自动安装 / ego lite 只检测）
│   ├── child-process.ts             子进程执行（Windows shell 兼容 + Node DEP0190 规避）
│   ├── project-scan.ts              项目预扫描（scan-baseline.json v3：无上限 + 忽略规则 + 软超时 + 语言分布 + 项目类型）
│   ├── doctor.ts                    项目只读体检内核（config/changes/skills/orphans/git/lessons/deps，只报不修）
│   ├── lessons.ts                   教训库内核（条目模型 / 指纹去重 / 三态机 / 按类型与 glob 筛选 / 健康度校验）
│   ├── scan-ignore.ts               忽略规则解析（固定清单 + .gitignore/自定义 ignore，fail-open）
│   ├── reconcile.ts                 孤立产物协调
│   ├── version-bump.ts              版本递增判定（SemVer + 实现影响面信号，纯函数）
│   ├── shell-completion.ts          shell rc/profile 路径解析与标记块增删（补全与迁移共用）
│   ├── opencode-v2.ts               OpenCode V2 项目产物（agents / opencode.jsonc permissions）
│   ├── pi-runtime.ts                Pi 编排运行时（@tintinweb/pi-subagents 检测与安装）
│   ├── pi-native.ts                 Pi 原生 agent 定义生成（.pi/agents/iagent-*.md）
│   └── legacy-migration.ts          旧装机一次性迁移（旧标识常量 + 映射表的唯一落点）
└── utils/file-system.ts             文件系统工具

test/                                vitest（124 个测试文件 + setup）
test/setup-home-sandbox.ts           vitest setupFiles：把主目录沙箱到临时目录
skills/                              静态快照（勿手编，pnpm generate:skills 生成）
scripts/generate-skills.mjs          快照生成脚本
docs/project/                        项目知识文档（五类语义扫描产物）
```

## 常用命令

```bash
pnpm install            # 安装依赖
pnpm build              # 构建（tsc → dist/）
pnpm test               # 全量测试
pnpm lint               # eslint（src/ + test/）
pnpm generate:skills    # 重新生成 skills/ 快照（改模板后必须运行）
node bin/iagent.js <cmd> # 直接运行 CLI
node bin/iagent.js skills        # 枚举项目技能并校验完整性（--json 供程序处理；--score 输出维度自校验评分）
node bin/iagent.js skills --sync-coverage   # 由扫描基线与技能枚举对账并落盘 .iagent/skill-coverage.json
node bin/iagent.js rules         # 枚举项目规则源（config.yaml / rules/*.md / CLAUDE.md / AGENTS.md）
node bin/iagent.js lessons list --json --type <id>   # 按技能类型加载教训（规则基线之后执行）
node bin/iagent.js lessons verify                     # 教训库健康度（无证据 / 待合并 / 悬空取代 / 超大 topic）
node bin/iagent.js doctor        # 项目只读体检（只报不修；--json 供程序处理）
node bin/iagent.js spec sync --change <name> --dry-run   # delta→主规格合并预检（会拒绝的 delta 此刻暴露）
node bin/iagent.js version       # 查看版本判定（只读）
node bin/iagent.js version bump  # 递增版本并写回 package.json / CHANGELOG / README
```

`pnpm test` 经 `test/setup-home-sandbox.ts`（vitest `setupFiles`）把用户主目录指向临时目录：
`init` / `update` 内置的旧装机迁移会读写主目录下的旧补全产物与 rc/profile，测试不得触碰
开发者本机的真实主目录。需要指定主目录的用例请显式注入 `homeDir`（迁移接口）或 `env`
（CLI 子进程）。CLI 端到端用例跑的是 `bin/iagent.js` → `dist/`，改 CLI 行为后须先 `pnpm build`。

## 旧装机升级（venus → iagent）

2.0.0 的破坏性改名后，既有装机的清理与配置搬运由 `src/core/legacy-migration.ts` 承担，
内置于 `init` / `update` 入口。两条边界（用户可见的行为契约）：

- **旧产物一律删除**：各工具目录下旧前缀技能与旧命名空间指令整体删除，**不区分是否被手工修改过**
  （丢失风险以报告告警对冲，不做备份——备份目录需用户手动清理且会在下次 init 造成重复备份）
- **配置内容保真搬运**：`context`、自写规则行、注释行、未知段与自定义字段逐字保留；只有类型
  （`rules:` 列表与 `rules/*.md` 文件名）与 `workflows:` 列表按映射改名。搬运走 `project-config.ts`
  的逐行段替换，**MUST NOT** 重新序列化 YAML

告警含义、`--no-migrate` 用法、升级前动作与边界场景表见 [docs/upgrade-guide.md](docs/upgrade-guide.md)。

## 修改守则

1. **改技能模板**（`src/core/templates/workflows/`）后必须依次：
   `pnpm build && pnpm generate:skills` —— 否则 `test/skills-parity.test.ts` 失败
2. **改模板正文的命令**时同步更新 `allowedTools` 字段 —— 否则技能在 Claude Code 中被权限拦截
   （`test/allowed-tools.test.ts` 会拦截部分回归）。白名单按**三层**组合，新增条目必须走
   `src/core/templates/tool-whitelist.ts` 的共享常量，不得逐模板手写：

   | 层 | 内容 | 约束 |
   |---|---|---|
   | 只读检索 | `Read` / `Glob` / `Grep` | 按正文实际使用，不无差别补齐 |
   | 调用类 | CodeGraph MCP、CodeGraph CLI（`Bash(codegraph:*)`）、`Skill(iagent-<workflowId>)`、`Agent, Task` | 见下列四条规则 |
   | 技能专有 | `Bash(...)` / `Write` / `Edit` | 只增不减地维持现状，MUST NOT 扩大 |

   - **MCP 双写**：用 CodeGraph 的技能同时写 `${CODEGRAPH_MCP}`（裸服务器形式 + 9 个具名工具）——
     服务器级形式有失效报告，双写使任一路径生效；CLI 形态条目经 `${CODEGRAPH_CLI}`
     （`Bash(codegraph:*)`，仅放行 `codegraph` 子命令）构造，与 MCP 工具名是**两套命名**，互不覆盖；
     正文确有 CLI 调用的技能 MUST 同时持两者，MUST NOT 手写字面量
   - **委派逐技能枚举**：写 `${skillDelegation([...])}` 产出 `Skill(iagent-<workflowId>)` 精确条目
     （入参为裸名 `spec_apply` / `spec-apply` 等价，函数内部统一归一化为 canonical 宿主技能 ID；
     裸名 `Skill(spec_apply)` 与下划线 `Skill(iagent_spec_apply)` 都是永不放行的死条目），**禁用** `Skill(*)`；
     清单须逐条读正文核准，**MUST NOT 采信 grep 结果**（散文提及他技能名不构成委派）
   - **派发按实放行**：仅正文**确有派发动作**的技能写 `${SUBAGENT_DISPATCH}`（`Agent, Task` 新旧名双写）
     ——授权面向子代理传递，不整类放行；仅错误处理段落提及「子代理失败」不构成派发
   - **指令白名单派生自配对技能**：斜杠指令的白名单与其配对技能**完全一致**（由 `getCommandTemplates()`
     单点回填），不得硬编码或另立第二份真源。`CommandTemplate.allowedTools` 为**可选**（工厂不知配对技能），
     `CommandContent.allowedTools` 为**必填**（作为存在性强制点）

   **会话级载体**：技能 frontmatter 的授权仅覆盖调用当轮，跨轮次管线需会话级放行 —— `iagent init` /
   `iagent update` 会把本工具集条目**非破坏合并**进 `.claude/settings.json` 的 `permissions.allow`
   （见 `src/core/permissions.ts`：不删既有条目、不碰 `deny`、过滤 `Bash(*)`、非法 JSON 保留原文件、幂等）
3. **新增 CLI 命令**：`src/commands/<name>.ts` + `src/cli/index.ts` 注册 +
   `src/commands/completion.ts` 的 `IAGENT_COMMANDS` 表同步（补全覆盖）
4. **新增技能类型**：`src/core/config.ts` 的 `SKILL_TYPES` 加条目，类型体系即 9→N 类
5. **YAML 转义**：含冒号/引号的 frontmatter 值必须走 `escapeYamlValue`
5.1 **config `rules:` 条目形态**：列表项接受类型 id（canonical）与语义名（`coding-rules` / `testing-rules`，等价），
   解析统一走 `project-config.ts` 的 `normalizeRuleEntry`（MUST NOT 另立归一化）；无法识别的条目只告警不删除。
   init / update 对已存在 config.yaml 只做 `rules:` 段的非破坏对齐（`alignRulesInConfig`，只追加缺失的管理型三类型，
   保留既有条目顺序、注释与其它段），**MUST NOT** 重新序列化 YAML
6. Windows 兼容：路径断言用 `replaceAll('\\', '/')` 归一化；`path.join` 不硬编码分隔符
7. **验证清单与锚点单一源（已落地）**：D1-D10 + B1-B7 清单正文只在
   `src/core/templates/verify-checklist.ts` 维护（`renderVerifyChecklist()`，含 `orchestrator` /
   `propose-selfcheck` 两个变体）；验证锚点（`### Impact Analysis` / `### 架构影响` /
   `### Caller Updates` / `[N<id>]`）只在 `src/core/spec/validation/anchors.ts` 定义。
   五个编排/验证技能 MUST 插值引用，MUST NOT 各自手写清单或锚点副本 —— 清单/锚点改动只改一处。
   就绪门 `src/core/spec/validation/readiness.ts` 是唯一判定实现（`iagent spec validate --ready`），
   propose 终检顺序固定为 partial → ready → strict → handoff 包（MUST NOT 重排）。
8. **规则三层加载（已落地）**：技能读取 `.iagent/rules` / `.iagent/skills` 时 MUST 按三层（`always` 常驻基线 /
   `phase` 阶段相关 / `on-demand` 按需点读），MUST NOT 启动期全量读取。筛选由 CLI 确定性计算：
   `iagent rules --json --type <id>`（走 `project-config.ts` 的 `RULE_FILE_NAMES` 单一源）、
   `iagent skills --json --phase/--scope`（走 `project-skills.ts` 的 `phases` / `scope`）。
   判定内核为 `src/core/rule-selection.ts`；未读须逐源声明理由（`| 源 | 相关性 | 读取 | 理由 |`），
   漏读计 `rules-not-read`，声明不需要读不 fail（`conformance --rules-skip`）。细则正文只在
   `src/core/templates/rule-loading-protocol.ts` 维护，MUST NOT 在多模板手写副本。
9. **spec 模板单一源（已落地）**：`workflows/spec-*.ts` 的正文仅维护 skill 版
   `getSpecXxxSkillTemplate().instructions`（唯一源），command 版 content 由
   `derive-command.ts` 的 `deriveCommandContent()` 从唯一源派生 —— 禁止直接编辑
   派生产物或另立手工字符串。裁剪段落用 `<!-- CMD:SKIP -->` / `<!-- /CMD:SKIP -->`
   成对标记（仅 skill 版可见）；未标记段落默认进入 command 版（fail-safe：漏标
   只会让 command 更长，不会缺失防护语句）；Guardrails 段永不标记。改动模板后
   仍须依次 `pnpm build && pnpm generate:skills`（见第 1 条）
10. **归档自动提交窄通道**：`iagent_spec_archive` / `iagent_spec_bulk_archive` MAY 在归档收尾自动执行本地 commit，
    但 MUST 同时满足：① 只暂存固定清单（MUST NOT `git add -A` / `git add .` / `git add openspec`）；
    ② 推送前 MUST 经推送确认门（`destructive-change`，不可豁免、不能被自动策略预授权）；
    ③ 提交失败 MUST NOT 阻断归档。除该窄通道外任何调用方 MUST NOT 自动 `git commit`。
    Git 相关白名单条目统一走 `tool-whitelist.ts` 的 `GIT_CLI`（`Bash(git:*)`），MUST NOT 逐模板手写。
10.5 **worktree 分支隔离与合并**：实现期写操作落在独立 worktree `.worktrees/<name>` 与工作分支
    `iagent/<change-name>`（协议单一源 `src/core/templates/branch-isolation.ts`；内核
    `src/core/git-capability.ts` 的 `createWorktree` / `mergeWorktreeBranch` / `removeWorktree`）。
    硬约束：① worktree 在各流程实现入口创建（`workflow` / `auto-workflow` Phase 2 propose 起点、
    `debug` Phase 4 前、`spec-update` 第 5 步前、独立 `spec-propose` / `spec-apply` 对应入口），
    同一流程跨阶段复用同一 `worktreePath`，流程内读写与命令 cwd 以 `worktreePath` 为根；主工作区
    存在未提交改动 MUST NOT 阻断；`spec-explore` 独立调用不创建 worktree；② 归档默认自动合并并移除
    worktree（不再设合并确认门），用户显式指令优先；debug / spec-update 验证 PASS 后自动合并移除并以
    回执 `mergeAuthorized` 表达（MUST NOT 写 `## 已确认门`）；合并前校验主工作区当前分支 = `baseBranch`；
    ③ 合并冲突 / 分支漂移 MUST NOT 自动 `git stash` / `git merge --abort` / `reset --hard` / 强制
    `git checkout` / 丢弃产出，合并失败 MUST NOT 回滚归档。无 Git / 非仓库 / detached HEAD / 创建失败 →
    `branchMode=none` + WARN 在主工作区照常。分支状态写入 handoff 包并列节 `## 分支状态`
    （五字段 `branch` / `baseBranch` / `worktreePath` / `branchMode` / `createdAt`，首个创建者写、
    其余只读；旧 `work-branch` 仅兼容读 + WARN）。
10.6 **影响面推理与就绪门第 5 判定**：五维（直接 / 间接 / 契约 / 同类 / 非功能）是**推理镜头**，
    不再是独立制品 —— 探索 MUST NOT 产出 `## 需求发散` 段或独立检查点编号，结论分别落入
    `## Decisions` / `## 边界场景` / proposal `### Impact Analysis`（单一源
    `src/core/templates/divergence.ts`）。就绪门第 5 判定 `id='divergence'`（历史字面量，MUST NOT
    更名）、`label='影响承接'`（`divergence-check.ts`，纯函数、无 AI 语义）校验 proposal
    `## Impact` 下存在非占位承接内容，**不读 `exploration.md`**。存量旧段与旧 `### 需求发散承接`
    小节静默忽略。MUST NOT 改变 D1-D10 维度编号、90% 阈值或总分公式。
10.7 **主规格合并确定性内核**：delta → 主规格合并 MUST 经 `iagent spec sync`
    （`src/core/spec/specs-apply.ts` 单一实现），MUST NOT 由技能手工改写 `openspec/specs/`：
    - 归档前先 `sync --dry-run` 预检（会拒绝的 delta 此刻暴露），归档技能只处理确定性内核报出的冲突；
    - **主匹配永远精确**（大小写敏感）；fold（lower + 空白折叠）只用于 near-miss 检测；
    - **MODIFIED 不新建块**、**场景比较是多重集**（防静默丢场景）、**ADDED 同内容为 early-sync no-op**；
    - **全量构建 → 校验 → 指纹复核 → 才写**；任一 capability 有 error 则一个字节不写（exit 1）；
    - 合并门仍归 `destructive-change`（rule 10.5 ② 不变），sync 本身不弹门、不提交。
10.8 **归档收尾的 docs 对账**：`iagent_spec_archive` 的 Step 4.9 与 `iagent_spec_bulk_archive` 的
    Step 10.7 会在归档收尾对 `docs/project/README.md`、`docs/project/architecture/技术框架.md`、
    `docs/project/modules/模块与功能点.md` 与 `AGENTS.md` 做**轻量、幂等**的对账 —— 只核可机械验证项
    （`iagent --help` 命令数 / `test/*.test.ts` 文件数与 vitest 用例数 / 模块与命令清单条目 / 本次新增
    能力条目），MUST NOT 重跑 `project-init` 的语义扫描。归档写入面为**九条逐条列举**（含上述四份），
    MUST NOT 使用 `docs/project/**` 通配；`database/` / `api/` / `security/` 仍排除。无差异时 MUST NOT
    改写任何文件；失败记 WARN 不阻断归档；`AGENTS.md` **只补不改**既有守则措辞。批量归档由主代理
    在批后**单点**执行一次，并行单元 MUST NOT 写 docs。
11. **版本号更新**：完成功能变更时同步更新版本号与变更日志，二者**随本次功能提交一并提交**
   （不再单独提交 `chore: 版本号`）。以 `package.json` 当前 `version` 为基线，用
   `node bin/iagent.js version` 只读判定、`node bin/iagent.js version bump` 写回；
   判定输入是**实际实现影响面**（基线之后的提交 + Git diff + CHANGELOG `[Unreleased]`），
   冲突取较大者：

   | 等级 | 自动信号（任一命中） |
   |---|---|
   | major（大版本） | `feat!:` / `BREAKING CHANGE:` / `Release-Level: major`；`### BREAKING` 条目；删除技能模板或 CLI 命令、移除 CLI 注册或 `SKILL_TYPES` 条目、移除 `package.json` 的 `bin` / `exports` / `main` / `module` / `types`、提高 `engines.node` 下限 |
   | minor（次版本） | `feat:` 提交 / `Release-Level: minor`；`### Added` 条目；新增技能模板、CLI 命令或技能类型；新增包契约字段 |
   | patch（小版本） | 其余（fix / docs / refactor / test / build / chore），无信号时默认 |

   - 自动判定有歧义时取**较大**递增位；确需人工纠正用 `--level major|minor|patch`
     （低于自动判定时命令会告警）；提交正文写 `Release-Level: <level>` 可显式声明等级，
     与自动信号冲突时同样取较大者
   - `version bump` 负责：`package.json` 的 `version`、把 `[Unreleased]` 归档为
     `## [<新版本>] - YYYY-MM-DD` 小节（Keep a Changelog 格式；为空时按提交自动合成并提示复核）、
     保留空的 `[Unreleased]`、同步底部 `[Unreleased]` / `[<新版本>]` 链接与 `README.md` 版本示例；
     `--dry-run` 只预览，`--no-changelog` / `--no-readme` 可关闭对应写回
   - 基线默认取同版本 tag 或「引入当前版本号的提交」，可用 `--from <ref>` 覆盖；
     工作区版本号尚未提交时 `bump` 拒绝执行（防止重复递增）
   - 版本号写入生成产物 frontmatter 的 `generatedBy`（供 `iagent show` 展示），
     **不参与**手改保护判定 —— 保护由 `generatedFingerprint`（内容指纹，见
     `src/core/command-generation/fingerprint.ts`）承担
   - `.claude/` dogfood 产物**不入库**（见「项目约定」）—— 刷新与否不影响提交，
     故递增版本号无需同步刷新它；本机需要刷新时也没有操作顺序要求（旧实现只用
     `generatedBy` 推断手改，导致"模板正文变更但版本号未递增"时产物被误判手改、
     只能 `--force`；改用内容指纹后，未被改动的产物无论版本号是否递增都能安全升级）
12. **教训库与规则三层分离（已落地）**：`docs/lessons/<topic>.md` 承载**运行期实然反馈**，
   MUST NOT 并入 `iagent rules` 的 `always` / `phase` / `onDemand` 任一层 —— `classifyRuleSources`
   与 `rules --json` 的形状不变（`test/lessons-protocol.test.ts` 守护）。加载经独立入口
   `iagent lessons list --json --type <id> [--scope <glob>]`，时机固定为**规则基线之后**；
   协议正文单一源 `src/core/templates/lessons-protocol.ts`（加载指针 `renderLessonLoadingPointer` +
   收尾指针 `renderLessonProtocolPointer`），MUST NOT 在多模板手写副本。代入技能时**两个指针都要接**：
   只在收尾段放指针会让「后续技能自动加载」失效（`test/lessons-protocol.test.ts` 的「加载动作落在
   实质工作之前」用例守护）。写侧状态严格（非三态 → `invalid-lesson-status` 不落盘）、读侧宽容
   （回落 `active` + 告警），MUST NOT 把一侧的规则套到另一侧。**落点在 `docs/lessons/`（入库、可随仓库分发）
   而非 `.iagent/lessons/`（该目录被 `.gitignore` 整体忽略）**；旧落点由 `migrateLessonsToDocs` 在
   `iagent init` / `iagent update` 中一次性迁移（冲突不覆盖 + WARN），读取侧保留过渡期回退
13. **审查维度单一源（已落地）**：审查维度 R1-R9、分级 P0/P1/P2、三阶段阻断阈值与适用性判定只在
   `src/core/templates/review-dimensions.ts` 维护；技能 MUST 插值引用，MUST NOT 各自手写维度清单或
   分级语义副本。三阶段接入位置由 `renderReviewSection(stage)` 单点渲染，设计 / 实现阶段新增审查
   **MUST NOT 引入新的用户停点**。
14. **维度技能评分单一源（已落地）**：`iagent skills --score`（`src/core/skill-score.ts`，`scoreSkill`）
   是生成后确定性自校验的唯一实现 —— 计数声明核对 / 锚点内容核对 / 覆盖矩阵一致性 / 负向断言反向核实；
   阈值 `SCORE_THRESHOLD = VERIFY_THRESHOLD = 90`，MUST NOT 另立第二个及格线；`skipped` 不进分母，
   全部项 skipped 时评分记「无法评估」而非 100。自校验只读产物与源码，MUST NOT 修改产物，
   修复亦 MUST NOT 通过放宽检查项、删除锚点或缩小结论范围来「凑分」。
15. **CodeGraph 锁判定单一源（已落地）**：锁状态判定与清理只在 `src/core/codegraph-state.ts`
   （`readCodegraphSnapshot` + `evaluateCodegraphLock` + `cleanupCodegraphStaleArtifacts`，纯函数）实现，
   `iagent codegraph` 子命令、`doctor` 与技能参考文献复用同一判定，MUST NOT 另立第二份。`unlock` 只在
   `stale-recoverable` 执行恰一次；`iagent codegraph cleanup` 只在 `stale-cleanable` 或任务收尾执行恰一次
   （仅删可证明已死 PID 的锁产物，存活 / 不可解析产物保留，不发送终止信号）；`sync` 只在 `no-lock` 按需恰一次；
   `healthy-writer` / `stale-suspect` / `rebuild-in-progress` MUST NOT unlock，也 MUST NOT 删除任何锁产物。

16. **项目现实承接（已落地）**：探索 / 提案 / 实现 / 验证 MUST 消费项目知识源（`README.md` / `CLAUDE.md` / `AGENTS.md` /
    `docs/project/**` 五类文档 / 项目技能，含 `phases: implement` 的实现约定），入口为 `iagent knowledge --json`
    与共享协议 `src/core/templates/project-grounding.ts`。文档是声明、代码是事实：每条约束须有 `path:line` 代码证据，
    漂移以代码为准并记 WARN；项目已有统一入口（SQL 查询封装 / 事务 / 分页 / 鉴权 / 错误码 / 日志等）时 MUST 复用，
    绕过须在设计决策 `DD<n>` 中写明理由。proposal 的 `## 项目约束`（C 表）→ design `## 项目约束落实` →
    tasks `约定：C<n>` → handoff `## 项目约束` → 验证报告 `## 项目约束落实核对` 全链路可追溯；
    就绪门第 6 判定 `project-grounding`（`src/core/spec/validation/project-grounding.ts`）校验来源 / 代码锚点 /
    任务落点 / DD 映射，无知识源的未初始化项目 skipped，存量变更记 WARN 不阻断。

## 项目约定

- **技能 ID 双形态**：内部技能名（`SkillTemplate.name`，`iagent_<功能名>`）是模板注册与 `deriveCommandId` 的源；
  宿主技能 ID 由 `src/core/skill-id.ts` 的 `deriveSkillId` 派生为 canonical kebab-case `iagent-<workflowId>`
  （目录名与 frontmatter `name`）。旧下划线形态仅作 **legacy alias** 解析（list/validate/show/uninstall/reconcile 双前缀，
  `runSkillIdMigration` 在 init/update 生成前自动迁移，冲突保留不覆盖）。canonical `workflowId` = 既有 commandId
  （如 `spec-explore`），config workflows / 依赖注入 / 指令引用均以它为准
- 技能名强制内部前缀 `iagent_`（`SKILL_PREFIX`，派生源）。功能名 MUST NOT 含生命周期类型段；
  承载「依赖 openspec/ 与 openspec CLI」的技能保留 `spec_` 领域段（如 `iagent_spec_propose`）。
  类型只出现在 frontmatter `metadata.type`（必须是 `SKILL_TYPES` 之一）、`.iagent/rules/<type>.md`
  文件名与 `iagent generate --type` 参数中，不进技能名
- 类型体系（9 类）：`release` / `tools` 为**预留类型**（`SkillTypeMeta.reserved`，当前无内置技能，仍可用于
  `iagent generate --type`）；`impl` 语义为「实现域编排」；`review` 语义为「审查 / 检查」（含
  `iagent_review` / `iagent_proposal_review` / `iagent_migration_check`）；`spec` 兼具类型 id 与名称领域段
- 技能 `description` 统一结构：**中文一句话用途 + 触发词（中英）+ `NOT for …（改用 X）` 排歧**；长度
  ≤ 1024（硬，Agent Skills 上限）、≥ 800 视为过长并软告警；英文化改写 MUST 保留原英文触发关键词
- 技能主 `SKILL.md` 渐进披露：行数 ≤ 500 **且字符数 ≤ 24,000**（`test/skill-size-budget.test.ts` 守护，阈值唯一可执行落点）；字符预算是中文密度护栏（24,000 ÷ 500 = 48 字符/行，常规密度由行预算绑定），放宽不得被用作填充内容的理由；主文件保留触发/阶段骨架/
  确认门/委派清单/护栏，参考性明细下沉 `references/*.md` 并以 `Read references/...` 引导按需加载
- 模板正文中的指令引用以**规范形** `/iagent:<id>` 书写（单一源 `command-references.ts`），生成期按工具
  布局改写（Pi 为 `/iagent-<id>`）；未注册 id 由 `test/command-reference-refs.test.ts` 拦截
- `iagent generate` 组合规则为 `<技能前缀><name 参数>`，类型仅写入 `metadata.type`
- `.iagent/` 在本工具中有两处独立含义，改动时勿混为一谈：① 项目配置目录（`config.yaml`、`rules/`、
  `scan-baseline.json`、`skill-coverage.json`、`lessons/`）；② 变更目录下的遗留 sidecar 目录（`SIDECAR_DIR`，@deprecated 布局）。
  历史上的「跨变更索引目录（`INDEX_DB_PATH`）」已随索引能力退役（DEC-2），不再存在
- 品牌标识 vs 产品领域名：`venus`（小写品牌 token：`venus_` / `.venus` / `/venus:` / `commands/venus` /
  `VenusAgentTools`）属本工具品牌；`Venus4A` / `Venustech` / SVN 仓库路径 `/svn/venus/` /
  `E:\WorkSpaces_ahdx\Venus4A` 属产品与仓库领域名，仅作历史 / 示例语境出现，**MUST NOT**
  当作旧品牌 token 替换，也**不得进入技能模板的条件分支**。
  Venus4A 专用能力（`frontend` JSP 前端、`package` auto-package 打包及其运行时
  `vendor/auto-package-svn/`）已移除；`feature-doc` 的框架档案与 `proposal-review` 的
  语言/框架专项检查改为**运行时按项目实际信息探测**（读 `.iagent/config.yaml` 的 context/rules
  与既有源码 / 构建文件），**不内置产品 / 内部框架预设**；通用技术栈检查项由确定性信号
  （`signals.languages` / `build[].facts`）与项目实际信息驱动（单一源 `src/core/templates/review-stacks.ts`，
  按需加载 `references/review-dimensions.md` 的「技术栈审查档案」）
- 旧品牌 token（`venus_` / `.venus` / `commands/venus` / `VENUS-COMPLETION` 等）的唯一代码落点是
  `src/core/legacy-migration.ts`（旧值常量与「旧新标识映射表」），**MUST NOT** 在其它生产代码中新增
  旧 token 字面量。`LEGACY_WORKFLOW_ID_MAP` 是该映射表的唯一真源：新增/改名技能后若映射目标与注册表
  的 `commandId` 集不一致，`test/legacy-migration.test.ts` 立即失败（映射不可能静默漂移）
- 旧装机迁移内置于 `init` / `update` 入口（无独立命令），**必须最先执行**：先于配置读取与产物生成，
  也先于 reconcile 扫描 —— 否则旧产物会被误报为「不在生效 workflows 配置中」的孤立产物。
  改动 `init` / `update` 的步骤顺序时须保持这一前置关系
- 指令产物布局（`namespace-dir` / `prefixed-file`）与归属识别 MUST 走单一来源
  `src/core/command-artifacts.ts`：适配器取落点，reconcile / uninstall / 旧位置清理做识别与删除。
  Pi 的指令目录是 `.pi/prompts/`（扁平 `iagent-<id>.md`，与 OpenSpec 的 `opsx-*` 共目录），
  OpenCode 的指令目录是 `.opencode/commands/`（扁平 `iagent-<id>.md`），
  **MUST NOT** 退回 `.pi/commands/` 子目录；`prefixed-file` 删除只认 `iagent-` 前缀、不删承载目录
- **宿主原生编排**（`src/core/host-orchestration/`）：共享工作流协议（阶段/回执/门/能力）与宿主适配器分离。
- **运行记录与门分类**（`src/core/pipeline/`、`src/core/gate-policy.ts`）：阶段状态、审批与证据以 `iagent spec run` 记录为准；门分质量 / 同意 / 安全三类，自动策略只能预授权明确列出的例行同意门（当前仅 `design-confirmation`），质量与安全门不可被策略通过。阶段调用不携带 `gate-skip` / `auto-mode`；命令证据由 `run exec` 产生，执行者断言不能替代质量门证据。
- **技能能力契约**（`src/core/skill-contract.ts`）：每个内置技能登记角色、拥有阶段与主要产物；工作流阶段的拥有者唯一。新增技能/阶段同步契约并运行 `test/skill-contract.test.ts`。
- **兼容退出技能正文**：旧 JSON 制品与旧 ID 只由 CLI 入口适配（`legacy-artifacts.ts` / 迁移模块）处理；技能正文不写兼容分支、历史移除说明或跳过参数。需要迁移时提示 `iagent spec migrate`。
- **变更流水线单一正文**（`src/core/templates/change-pipeline.ts`）：`workflow` / `auto-workflow` 只按策略渲染共享阶段图，不各自复制阶段步骤；阶段细节留在对应技能。
  技能正文 MUST NOT 硬编码 Claude 专属委派机制词（`经 Skill 工具` / `Agent 工具` 等）——机制由生成期按宿主渲染
  （`renderDelegate` / `adaptSkillContentForHost`）。能力缺失时 strict MUST 阻断（`evaluatePhaseTransition`），
  degradation 由 `negotiateCapabilities` 显式标记，MUST NOT 把本地执行伪装为委派完成
- **分级执行（inline-propose-apply-parallel）**：**全部编排阶段默认主 agent 内联** ——
  `propose` / `apply` / `verify` / `archive` / `debug fix` / `migration`（source-scan、Phase 3、Phase 4）。
  子代理仅用于 `spec-bulk-archive` 的内部并行单元（≤3）、`migration` 的上下文阈值降级逃生口，以及
  **`spec-apply` 的条件多 agent 派发**（仅当宿主声明 `delegate`、本批单元数 ≥3、各单元目标文件两两不相交
  三者同时满足；任一不满足 / 派发失败 / 能力降级即回退内联，`apply.maxParallelSubagents` 缺省 1 时完全不派发）。
  `propose` / `apply` / `verify` / `archive` / `fix` / `migration` 的 `execution.allowed` 为
  `['inline','subagent']` 兼容窗，`subagent` 回执记 deprecation WARN（下个 major 收紧为 `['inline']`）；
  inline 阶段 `requiredCapabilities` MUST NOT 含 `delegate`。
  **propose / apply 为单 agent 分批**：同一 `group` 聚为单元；批内独立只读调用可并行，写同一文件串行；
  进度落盘 `.openspec-tmp/pipeline-<change>/apply-progress.md`；`apply.concurrency` 语义为「每批单元数」。
  **批计划由 CLI 确定性派生**：`iagent spec instructions apply --json` 返回可选 `batchPlan`（按 group 聚合、
  按 `依赖:` 与文件集合冲突划批），技能消费而非从 design 文本推断；缺失时回退按 group 串行。
  **批调度配置载体**：`.iagent/config.yaml` 的 `apply:` 段（`concurrency` / `mergeAdjacent` / `maxParallelSubagents`），
  `openspec/config.yaml` 的同名字段已弃用（只读一次 WARN，不采用其取值）。
  「单 agent 并行」MUST NOT 被表述为独立上下文的并行代码生成。
  验证内联以**固定清单（D1-D10 + B1-B7）+ 每条结论 `文件:行` 证据 + 报告落盘
  `.openspec-tmp/pipeline-<change>/verify-report.md`** 承担可信度（`independence=self` 记 WARN）；FAIL 后在同一
  主上下文按 `fixDiff` 重跑（≤3），MUST NOT 新开验证代理或全量重读。迁移内联阈值：计划读取文件数 > 300 或
  制品总行数 > 15k → 降级子代理 + WARN
- **OpenCode V2 项目产物**（`src/core/opencode-v2.ts`）：`iagent` 在项目 `.opencode/` 下生成
  `agents/iagent-orchestrator.md`（primary）与 `agents/iagent-<workflowId>.md`（subagent）、以及
  `opencode.jsonc` 的 V2 `permissions`（动作 `skill` / `subagent`，**非** V1 的 `permission` / `task`）。
  指令产物含 V2 `agent` / `subagent` 元数据。默认 **MUST NOT** 修改用户根目录配置；
  `.opencode/settings.json` MUST NOT 生成（Claude 权限载体不适用于 OpenCode）
- **Pi 编排运行时**（`src/core/pi-runtime.ts` / `src/core/pi-native.ts`）：默认 provider 为 npm 包 `@tintinweb/pi-subagents`（latest）。
  `init` 默认尝试项目级安装，失败不阻断并落 `degraded` + `.iagent/pi-runtime.json` 诊断；`update` 仅检测不安装。
  `init` / `update` 还会生成 `.pi/agents/iagent-orchestrator.md` 与 `.pi/agents/iagent-<workflowId>.md`
  （`tools` 只写上游内置名；嵌套派发由 `allowed_subagents` 授予）。Pi strict 需同时满足
  「版本兼容 + 运行时已安装 + 所需 agent 定义可解析」；`nativeEntries` 诊断区分缺包 / 版本不兼容 / 缺定义 / 定义不可解析。
  `.pi/agents/iagent-*.md` 为纯生成物（每轮重建、清理 orphan，不设指纹保护），用户自建 agent 不受影响。
  `init` 不覆盖既有技能/指令，升级后用 `update` 刷新。
  命令执行器 MUST 由 CLI 显式注入（`defaultPiCommandRunner`），缺省为空执行器（测试与库调用不产生真实进程/网络副作用）；
  运行时包名可替换为未来 iagent 自有 npm 包，不改变共享协议
- OpenCode 为**可选（opt-in）工具**：`AI_TOOLS` 条目带 `optIn: true`，未配置 `tools` 的默认回退集不含它，
  仅 `--tools opencode` 或 `config.yaml` 的 `tools` 显式列出时生成；其 `sessionPermissions: false`
  （权限走项目级 `.opencode/opencode.jsonc` 的 V2 `permissions` 段，不写 `.opencode/settings.json`）
- 工具选择持久化：`iagent init` 回写 `config.yaml` 的 `tools` 字段，`iagent update` 仅显式 `--tools` 时回写
- **项目预扫描（scan-baseline v3）**：`iagent init` 的确定性预扫描 MUST NOT 设目录深度或文件数上限；
  有界性只由「内置固定忽略清单 + `.gitignore`/自定义 ignore（`src/core/scan-ignore.ts`，fail-open）
  + 30s 软超时」承担。基线 `limits` 为 v2 形状（`hit` / `detail` / `reasons` / `softTimeout` / `skipped`
  三分类计数），v3 追加 `signals.languages` 与 `projectType`；`iagent init` 写入恒为 v3，读取侧按
  `version` 兼容 v1（只读 `hit`/`detail`）与 v2（缺 `projectType` 时降级 `unknown` 回退通用维度集）。
  跳过三个计数与 `failures` MUST 由消费侧（`project-init`）呈现；`IAGENT_SCAN_SOFT_TIMEOUT_MS`
  与 `--no-scan-ignore` 是注入 / 逃生路径，`config.yaml` MUST NOT 新增 `scan` 段
- **变更制品纳管策略**：`.gitignore` 采用规则链 `openspec/*` → `!openspec/changes/` →
  逐个再排除（`openspec/changes/archive/.iagent/`、`openspec/changes/**/attachments/`）；
  父目录排除时 `!` 不生效，**MUST NOT** 写成 `openspec/` + `!openspec/changes/**`。
  `openspec/specs/**`、`explorations/**`、`devdocs/**`、`rules/**`、`config.yaml`、`CONTEXT.md`
  仍由 `openspec/*` 忽略（`openspec/docs/adr/**` 例外放行 —— 决策记录随仓库走）；`.openspec-tmp/`（含 handoff 包）永不进提交面。`iagent init` 只提示该策略，
  MUST NOT 改写业务 `.gitignore`
- **决策编号分域**：变更制品的决策编号 MUST 按文档分域且不得同形 —— 探索决策 `D<n>`（`exploration.md` §Decisions）与设计决策建议用独立前缀 `DD<n>`（`design.md` §Decisions）；跨文档引用 MUST 写明 `(探索 D<n>)` / `(设计 DD<n>)`，MUST NOT 以裸 `D<n>` 指代另一文档的决策。已归档变更只读（MUST NOT 为改编号回写 `openspec/changes/archive/`）
- 自定义 iagent 流程为 **Markdown-first**：新变更以 `proposal.md`、`design.md`、
  `specs/<capability>/spec.md`、`tasks.md` 为唯一可编辑真源；CLI `--json` 仅为机器响应，不写回制品。
  技能逐个任务在 `tasks.md` 上勾选；`iagent spec render` 仅保留渲染兼容提示（不再生成/覆盖 tasks.md）。
  历史 `change.json` / `tasks.json` 只读兼容，通过 `iagent spec migrate --from-json` 显式迁移。
  跨变更 SQLite 索引能力已整体退役（索引命令、索引模块与 SQLite 依赖一并移除），代码与生成快照
  MUST NOT 重新引入索引 API 或相关字样（`test/markdown-first-regression.test.ts` 回归锁）。
  **跨阶段上下文**：`iagent_spec_propose` 在 `.openspec-tmp/pipeline-<change>/handoff-pack.md`
  产出变更级 handoff 包（六节 + 并列节 `## 制品清单` / `## 硬约束` + 可选 `## 阶段结论`），
  `spec-verify` / `spec-apply` / `spec-archive` 只读复用包内 `## 硬约束`，MUST NOT 重产整包；
  `## 阶段结论` 仅由具备 `Write` 权限的 apply / archive 追加（`spec-verify` 只读，不声称已追加）；
  流程收尾清理该工作区（迁移期同时识别旧 `apply-` 前缀）
- SKILL 正文中文；代码注释中文；标识符英文
- `update` 的手改保护依赖 frontmatter `generatedFingerprint`（内容指纹）—— 生成路径必须写全该字段；
  无该字段的存量产物回退到 `generatedBy` 版本号判定
- 指令 id 派生：`iagent_spec_apply` → `spec-apply`（下划线转连字符，去前缀）
- 版本递增判定单一源：`src/core/version-bump.ts`（纯函数：信号 → 等级 → 版本与 CHANGELOG 正文）
  + `src/commands/version.ts`（Git 采集 / 文件写回）；MUST NOT 在其它命令或脚本中另立等级规则。
  新增公共能力面（CLI 命令 / 技能模板 / 技能类型 / 包契约字段）时同步在 `collectFileSignals`
  增加对应信号，避免只靠提交信息判定
- 本机产物均**不入库**（`.gitignore` 忽略）：`.iagent/`（本项目配置）、`.claude/`（dogfood 产物）、
  `.codegraph/`、`.openspec-tmp/`；`openspec/` 仅放行 `changes/**` 的提案制品（见「变更制品纳管策略」），
  其余（`specs/`、`explorations/`、`devdocs/`、`config.yaml` 等）仍忽略。模板的可提交真源是
  `skills/` 静态快照；`.claude/` 仅供本机 Claude Code 使用，其旧内容曾入库、现由 `.gitignore` 整体排除
- 提交信息：Conventional Commits 一行式，中文描述
- **项目技能（project skills）**：`.iagent/config.yaml` 的 `skills:` 段（`frontend` / `backend` / `project`
  三组）声明项目技能；文件默认 `.iagent/skills/<name>.md`，缺失时按生效 `tools` 顺序回退宿主
  `<skillsDir>/skills/<name>/SKILL.md`（`.iagent` 优先、不合并）。`iagent skills --json` 是枚举、完整性校验
  与维度覆盖复核的单一来源；技能 frontmatter 为 `phases: design|implement|both`、`scope`、
  `dimension`（8 维度之一，可选）、`frameworks`、`source`，且 `name` 必须等于文件名主干。
  探索 / 排查**设计阶段**只加载 `design|both`，实现阶段（apply / debug fix）只加载 `implement|both`；
  `skills-not-read` 仅统计 implement|both（design-only 不要求），`skills-incomplete` 为 WARN
- **维度化技能蒸馏（维度优先于侧别，见 `openspec/docs/adr/0005-*.md`）**：8 维度单一源
  `src/core/skill-coverage.ts`（`domain` / `architecture` / `data-contracts` / `frontend` / `service` /
  `integration` / `testing` / `build-release`）；项目类型由 `src/core/project-type.ts` 确定性判定
  （扫描基线 v3 写入 `projectType`，v2 读取兼容 → `unknown` 回退通用维度集）；覆盖矩阵
  `resolveCoverage(projectType)` 决定适用性与执行者（所有维度 `owner=project-skill-gen`；`project-init` 第 11 步只委派统一入口，**每维度恰好一个写入者**；`frontend/backend-skill-gen` 保留为维度筛选入口）；`monorepo-multi-app`
  须传入 `apps` 取各 app 判定的**并集**（任一 app 适用即适用，冲突取较强判定并记 `warnings`；未传时退化静态
  矩阵并记 WARN）；蒸馏落盘 `.iagent/skill-coverage.json`，`iagent skills --json` 输出 `coverage` 使覆盖可核对
  （`missing` WARN 不阻断、存量侧别技能归 `legacy` 不删除）。**归类判据**：以 frontmatter `dimension` 为权威，
  无字段的 `frontend-design` / `backend-design` 等历史侧别产物一律归 `legacy`，MUST NOT 按文件名推断为维度
  （否则刚升级的项目会谎报维度已覆盖）。**覆盖清单对账**由 `reconcileCoverage` 承担
  （`iagent skills --sync-coverage`）：`generated` 以磁盘为准（产物消失即撤销），`not-applicable` 等证据类
  状态只继承既有清单理由，MUST NOT 由代码凭空合成。`iagent_project_init` 第 11 步写入前执行 C1-C6 自检
  （frontmatter 含 `dimension`、必需章节含 `## 维度关注点` 且逐条回答 `focusPoints`、证据锚点 / 无占位符 /
  冲突标注 / 超长拆分 ≤300 行），无法补齐时 MUST NOT 写入该维度；`iagent_test` 的 J1 不再持有独立项目类型
  判定表（消费 `project-type.ts` 结论）。`SkillValidation` 的 `lines` / `uncoveredFocusPoints` 是上述两项
  在 `iagent skills` 输出中的确定性核对结果（存量技能无 `dimension` 时不施加此约束）