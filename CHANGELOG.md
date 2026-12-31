# Changelog

本项目的全部显著变更记录在此文件中。

格式基于 [Keep a Changelog](https://keepachangelog.com/zh-CN/1.1.0/)，
版本号遵循 [Semantic Versioning](https://semver.org/lang/zh-CN/)。

## [Unreleased]

## [5.29.0] - 2026-12-31

### Added

- **`iagent knowledge` 项目知识枚举命令**：只读枚举 `README.md` / `CLAUDE.md` / `AGENTS.md` / `docs/project/**` 五类文档与项目技能（含 `phases: implement` 的实现约定），输出标题大纲与索引用性状态（`--json` 供程序消费）。
- **项目现实承接协议**（`src/core/templates/project-grounding.ts`）：统一知识源路由、代码事实核对、复用优先（SQL 查询封装 / 事务 / 分页 / 鉴权 / 错误码 / 日志等）与 C 编号证据表，渲染为探索 / 提案 / 实现 / 验证共用的 `references/project-grounding.md`。
- **就绪门第 6 判定 `project-grounding`**：校验 proposal `## 项目约束` 的来源声明、代码锚点、任务落点，以及 design `## 项目约束落实` 到 `DD<n>` 的映射；无知识源项目 skipped，存量变更记 WARN 不阻断。

### Changed

- **项目现实承接落地**：探索新增 1.1.1.6 项目现实基线检查点；proposal 增加 `## 项目约束` / `### 已核对未采用`，design 增加 `## 项目约束落实` 与 `## 实现设计细节`，tasks 标注 `约定：C<n>`，handoff 新增并列节 `## 项目约束`；apply 每批前核对约束与代码锚点；verify 输出 `## 项目约束落实核对`。
- **探索指南与当前协议对齐**：重写 `references/exploration-guidance.md`（立场式探索 + 当前规则/技能基线、提示词门、深度分级、CodeGraph 复用、grill ≤2 批与术语批量、产物自检、功能流程图门、聚合门），移除旧 OpenSpec/旧 CodeGraph 探测描述。
- **协议门规则按需指针**：`exploration-protocol.md` 1.1.2 / 1.5.5 移除内联 `PROMPT_GATE_FULL` / `FLOWCHART_FULL` 全文，改为共享源 + Read `references/prompt-gate.md` / `flowchart-gate.md` 指针；清理「需求发散」旧词为「影响面推理镜头」。
- **能力级探索记忆注入增强**：多能力匹配（主题关键词 + 变更涉及文件）、要点注入（不整文件粘贴）、过时记忆仅参考、与代码事实冲突入 `## Pending` 待裁决并注明能力名/来源路径。
- **聚合一致性门扩展**：1.6.6 增加 `## 硬约束` 来源一致性、硬约束互斥与来源决策矛盾检查（默认直通语义不变）。
- 同步回归测试、`skills/` 快照、项目文档与 AGENTS 守则。

## [5.28.0] - 2026-12-30

### Added

- **阶段上下文查询**：新增 `iagent spec context`，按阶段和任务单元返回原文片段、行范围与指纹，超预算明确截断；`spec-propose` / `spec-apply` / `spec-verify` 改用有界上下文。
- **隔离工作区并行**：新增 `iagent spec workspace create|inspect|integrate|discard`，按任务写集复制当前状态、校验越界与主工作区漂移后再整合，并行派发以隔离能力为前提。

### Changed

- **任务级批调度**：apply 按任务依赖与写集分批，写集冲突进入不同批次；缺写集、通配路径和未知依赖降为独占任务，依赖环与重复编号阻断实现。
- **验证与审查证据**：硬错误独立于评分，PASS 需可查证据；审查发现按根因合并，未覆盖范围记为未验证。

## [5.27.0] - 2026-12-30

### Added

- **运行记录补强**：新增 `run gate-condition`（阶段事实产生后设置条件门）、`run attach-handoff` / `run attach-branch`（登记引用）、活动阶段命令执行前预检与写入前复核；同一变更拒绝多条活跃运行。
- **项目技能发布入口**：`iagent skills --register` 复用保序配置写入，`--validate-file` 对候选技能做确定性自校验；生成流程改为候选校验后再发布、登记与评分；`skills --plan` 会识别宿主回退目录中已存在的维度技能，避免重复生成。
- **apply 质量证据约束**：`run exec --name compile|test` 记录带标签的 CLI 证据；`completeStage(apply, passed)` 缺少必需证据时拒绝通过，`spec-apply` 的编译 / 测试改走该入口。

### Fixed

- **跨阶段指纹变化导致门失效**：阶段退出门只在离开该阶段时检查并消费，进入后续阶段/完成时不再重检历史门。
- `debug` 的 `fix-option-confirmation` 在进入 fix 前确认，避免顺序错误。
- 门白名单按同意 / 安全语义展示；删除旧 gate-ledger 模块与 `gate-skip` / `auto-mode` 参数解析，清理相关提示词与过时的项目技能生成入口说明。
- 引导与自动工作流共享 apply / archive 阶段定义，自动入口只覆盖实现桥门；运行记录拒绝 `auto` 与非 `auto-workflow` 的不匹配组合，并支持运行期条件门。

## [5.26.0] - 2026-12-30

### Added

- **运行记录（`iagent spec run`）**：以版本化记录保存阶段、门审批、命令证据与进度；支持 `start` / `show` / `set-change` / `enter` / `complete` / `gate-check` / `approve` / `exec` / `cancel`，工作流不再靠手写门账本推进。
- **门分类与技能契约**：新增质量 / 同意 / 安全三类门（自动策略只预授权 `design-confirmation`）与内置技能能力契约，校验阶段唯一所有者。
- **项目技能生成计划与统一入口**：`iagent skills --plan [--json]` 输出适用维度、关注点、执行者与目标路径；新增 `iagent_project_skill_gen` 统一生成全部维度，`project-init` 只委派该入口，`frontend/backend-skill-gen` 保留为维度筛选入口。
- **调试与迁移接入运行记录**：`debug` 的 `investigate / fix / verify-close` 与 `migration` 的 `source-scan / implement-and-check` 通过 `iagent spec run` 推进并记录门确认。

### Changed

- `workflow` / `auto-workflow` 改用共享阶段图渲染（`change-pipeline.ts`），策略差异只影响同意门与停顿；阶段步骤留在各自技能，不再互相复述。
- `spec-apply` 的设计确认改由运行记录授权（`gate-check` / `approve`），移除 `gate-skip` / `auto-mode` 调用参数与门账本分支。
- 技能正文移除兼容窗、历史 JSON 降级与已移除占位等历史叙述；兼容读取留在 CLI 边界。

## [5.25.0] - 2026-12-29

### Changed

- **查询复用与深度分级口径统一**：1.2.1 任务级上下文默认复用已有广查询（仅缺口增量）；1.2.2 / 1.2.3 触发由 1.2.2.5 深度分级决定（轻量跳过并记录原因）。
- **多项目扫描改主通道探测**：删除 `ls <path>/.codegraph/` 目录存在性判可用性；每个项目以 `projectPath` 调用 `codegraph_explore`，失败/busy/锁冲突仅该项目降级 Glob/Grep + WARN。
- **决策证据链自检**：`## Decisions` 每条 `D<n>` 需带 `文件:行` / 类.方法 证据或 `[推断]` / `[待确认]` 标记；缺失并入既有门呈现。
- **探索协议渐进披露拆分**：新增 `references/exploration-baseline.md`、`references/exploration-structure.md`、`references/exploration-codegraph.md`；`references/exploration-protocol.md` 保留 1.1-1.8 骨架与指针（739 行 / 29,122 字符 → 422 行 / 15,391 字符）。
- 同步回归测试、`skills/` 快照与规格变更。

## [5.24.0] - 2026-12-29

### Changed

- **Pending 未决语义消歧**：1.6 完成检测与 1.5.5 自检仅将 `### Unresolved Decisions` 非空、未回答的 `### Business Validation`、未消解 `[待确认]` 视为未决项；`### For Phase 2 Impact Analysis` 符号清单是 Phase 2 交接输入，不要求回答、不阻断完成。
- **遗留标签与 CodeGraph 口径清理**：移除探索结构模板 7 处 `(NEW)` 标签；`multi-project-scan` / `exploration-guidance` / `deep-analysis` / 协议 1.2.1.5 统一为 `codegraph_explore` 主通道（含 `projectPath`）+ 可选具名工具（缺失不判索引不可用）。
- **1.4 类目分析可执行清单**：新增共享 `renderExploreCategoryAnalysisRules()`，为 Security / Architecture / Business / Impact 四类目提供检查项与证据要求，结果入既有容器。
- **门规则单一源去重**：`exploration-protocol.md` 的 1.1.2 提示词门与 1.5.5 功能流程图改为引用共享 `PROMPT_GATE_FULL` / `FLOWCHART_FULL`，主文件既有 compact 摘要不变。
- 同步回归测试、`skills/` 快照与规格变更。

## [5.23.0] - 2026-12-29

### Changed

- **grill 追问口径统一**：`spec-explore` 1.3.2 由「一次一个」改为「同批逐条列出、可逐项裁决、整批一次确认」，与 1.3.4 两批批量确认一致（仍 ≤2 批）。
- **1.5.5 探索产物自检增强**：新增 `## 硬约束` `source: D<n>` 来源校验、`## Pending` / `### Unresolved Decisions` 未决项门呈现、功能流程图节点与 `## 功能实现细节` 证据一致性核对；`无硬约束` 为合法终态，缺项并入既有门。
- **1.4 分析驱动跟进规则清理**：移除 `（NEW）` 标记与 `Algorithm: generateFollowUpQuestions(...)` 伪代码，改为可执行跟进问题清单并并入当前 grill 批量轮次。
- **`spec-propose` 消费探索深度分级**：Step 0.7 只读读取 `## Analysis > ### Exploration Depth` 的 `tier` 作为提案规模与验证强度参考；缺失 WARN 按 `standard`。
- 同步注册 `spec-propose` 冻结字符基线（+175）、`skills/` 快照与回归测试。


## [5.22.0] - 2026-12-29

### Added

- **Rust 技术栈审查档案补全**（`src/core/templates/review-stacks.ts`）：新增 `rust` 通用档案（R1-R9：`unwrap` / `expect` panic 路径、`Result` / `thiserror`、`unsafe` / FFI、`tokio::select!` 取消与 `spawn_blocking`、`askama` / `tera` 模板转义、`tower` 中间件 / `IntoResponse` / `TimeoutLayer`、`sqlx` 参数化与事务、`serde` 脱敏、`Command` / 路径穿越 / SSRF / `cargo audit` / zip slip、async 阻塞与连接池、`clippy` / `rustfmt`、MSRV / edition / `Cargo.lock`）及 `axum` / `actix-web` / `rust-sqlx` / `diesel` / `sea-orm` 档案。
- **`Cargo.toml` 扫描事实**（`src/core/project-scan.ts`）：识别 `Cargo.toml` 并解析 `dependencies` / `dev-dependencies` / `build-dependencies` / `workspace.dependencies` / target 依赖为 `dep:` facts（下划线归一化）；`project-type.ts` 的 `buildKinds` 与 `SERVER_DEPS` 同步支持 Cargo 与 Rust 框架。
- 派生信号与 context 回退扩展：`.rs` 语言、`axum` / `actix-web` / `sqlx` / `diesel` / `sea-orm` 依赖识别；修复 Go context 的 `sqlx` 跨语言误匹配（Rust SQLx 与 Go sqlx 分离）；新增 5 个回归用例（124 文件 / 2714 用例全通过）。
- 同步 `skills/**` references 快照与 `docs/project` 文档锚点 / 测试规模。

## [5.21.0] - 2026-12-29

### Added

- **共享探索分析规则模块**（`src/core/templates/explore-analysis.ts`）：中英文关键词表（Layer 1/2/3）、`resolveExploreDepthTier` 探索深度分级纯函数、查询复用与 1.5.5 产物自检渲染函数。
- **探索深度分级**（轻量 / 标准 / 深度）：分级结论写入 `## Analysis > ### Exploration Depth`，探索回执携带 `depthTier`；证据不足取标准/深度保守侧，存量探索文件无声明 WARN 按标准。
- **1.5.5 探索产物自检增强**：在纸迹三项校验与实现细节完整性核对基础上补充 Decisions `D<n>` / 关键结论 `文件:行` 证据锚点 / 术语同步自检，并入既有流程最终确认门。

### Changed

- `spec-explore` 的 1.2.2 与 1.4 统一引用共享中英文关键词源；1.2.3 / 1.4 复用 1.2.1 广查询结果，同一符号不重复查询；1.3.3 术语精确化并入当前 grill 批量轮次随批确认，确认后立即写入 `CONTEXT.md`。
- 主 SKILL 尺寸不变（规则全部下沉 references）；刷新 `skills/` 快照，补充 `explore-analysis.ts` 至项目文档模块清单。


## [5.20.0] - 2026-12-29

### Added

- **Go 技术栈审查档案补全**（`src/core/templates/review-stacks.ts`）：新增 `go` 通用档案（R1-R9：错误包装 / goroutine 与 channel、`html/template` 转义、HTTP 中间件 / 超时 / 优雅退出、`database/sql` 参数化 / 事务 / 连接池 / 迁移、日志与 JSON tag 脱敏、`os/exec` / SSRF / 弱加密 / `govulncheck`、pprof / 连接池、`cmd/internal/pkg` 分层与 lint、`go.mod` / 构建标签兼容）及 `gin` / `echo` / `fiber` / `gorm` / `sqlx` 框架 / ORM 档案。
- **`go.mod` 扫描事实**（`src/core/project-scan.ts`）：识别 `go.mod` 为构建设施，解析 `require` 块 / 单行依赖为 `dep:` facts；`project-type.ts` 的 `buildKinds` 与 `SERVER_DEPS` 同步支持 Go 模块与主流框架。
- 派生信号与 context 回退扩展：`.go` 语言、`github.com/gin-gonic/gin` / `echo` / `fiber` / `gorm.io/gorm` / `sqlx` 模块路径识别；新增 7 个回归用例（123 文件 / 2682 用例全通过）。
- 同步 `skills/**` references 快照与 `docs/project` 文档锚点 / 测试规模。

## [5.19.0] - 2026-12-29

### Added

- **Python 技术栈审查档案补全**（`src/core/templates/review-stacks.ts`）：新增 `fastapi`（`APIRouter` / `Depends` / OAuth2 / CORS / `UploadFile` / 异步）、`drf`（serializer 校验、认证 / 权限 / 限流、对象级权限）、`sqlalchemy`（`text()` / `bindparams`、Session / 事务、`joinedload` / `selectinload`、Alembic）、`celery`（幂等、`transaction.on_commit`、JSON 序列化、worker 并发）、`pydantic`（`field_validator`、`response_model`、`Field(exclude=True)`）档案；加厚 `django` / `flask` / `python` 档案至 R1-R9（模板转义、安全配置、ORM 注入、Cookie / HSTS、`raw()` / `extra()`、文件上传、Werkzeug debugger 等）。
- **Python 依赖事实抽取修复**（`src/core/project-scan.ts`）：支持 PEP 621 `pyproject.toml`（`dependencies` / `optional-dependencies` 多行数组）与 Poetry（`tool.poetry.dependencies` / group）键名；`requirements.txt` 支持 extras 行（`uvicorn[standard]>=0.29`）、下划线名归一化并跳过注释 / 选项行。
- 派生信号与 context 回退扩展：`fastapi` / `starlette` / `djangorestframework` / `sqlalchemy` / `flask-sqlalchemy` / `sqlmodel` / `alembic` / `celery` / `pydantic` 等识别；新增 9 个回归用例（123 文件 / 2675 用例全通过）。
- 同步 `skills/**` references 快照与 `docs/project` 文档锚点 / 测试规模。

## [5.18.0] - 2026-12-29

### Added

- **Node 技术栈审查档案补全**（`src/core/templates/review-stacks.ts`）：新增 `angular`（`[innerHTML]` / `DomSanitizer.bypassSecurityTrustHtml`、路由守卫、DI 作用域、`RxJS` 订阅释放）、`nextjs`（`Server Components` / `Server Actions`、API Routes、`NEXT_PUBLIC_`、`middleware.ts`）、`nuxt`（`server/api`、`runtimeConfig`、`NUXT_PUBLIC_`）、`svelte`（`{@html}`、`use:` 指令）前端框架档案，以及 `prisma`（`$queryRawUnsafe`）、`typeorm`（`QueryBuilder`、`QueryRunner`）、`sequelize`（`Sequelize.literal`、`include`）、`mongoose`（操作符注入、`populate`、`bulkWrite`）ORM 档案。
- **Node 通用检查项扩展**：R1 相等比较 / `NaN` / 日期时区 / `JSON.parse`；R3 CORS / `helmet` / Cookie 安全标志 / 优雅退出 / 限流；R5 公开环境变量与日志脱敏；R6 NoSQL 注入 / JWT `alg` / `node-serialize` / `js-yaml` / `vm2` / 文件上传 / ReDoS；R7 内存泄漏 / 流背压 / 连接池 / `worker_threads`；R8 `tsconfig` 严格模式 / 循环依赖 / monorepo 边界；R9 `exports` / `peerDependencies` 兼容。
- 派生信号扩展：`.vue` / `.svelte` 关联 `node-typescript`；`next` / `nuxt` / `@angular/core` / `svelte` / ORM 依赖与 context 关键词识别；新增 9 个回归用例（123 文件 / 2666 用例全通过）。
- 同步 `skills/**` references 快照与 `docs/project` 文档测试规模/锚点。

## [5.17.0] - 2026-12-29

### Added

- **共享实现细节探索镜头**（`src/core/templates/grill-impl-detail.ts`）：业务维度 / 逻辑维度 / 功能实现细节三层清单与渲染器，作为 `spec-explore` / `debug` / `spec-update` 的单一源引用。
- **探索产物 `## 功能实现细节` 段**：按功能点逐项捕获触发入口、输入输出、核心处理、失败处理、边界与并发等 11 类要素；1.5.5 前置完整性核对并入既有流程最终确认门（不新增阻塞门 / 确认轮次）。
- **`spec-propose` 最小只读消费指针**：生成 specs / design / tasks 时读取 `## 功能实现细节` 作为证据来源；缺失 WARN 按「无」处理。

### Changed

- `spec-explore` grill-with-docs 追问在既有两批确认内叠加三层镜头；`debug` §2.3 与 `spec-update` Step 3 接入同一镜头；`workflow` / `auto-workflow` 纸迹衔接口径透传 `## 功能实现细节` 段。
- 既有回归锁保持原断言语义；字符冻结基线按规格依据登记更新，并刷新 `skills/` 快照。


## [5.16.2] - 2026-12-29

### Added

- **Java 专项检查项补全**（`src/core/templates/review-stacks.ts`）：R2 新增 Thymeleaf（`th:text` / `th:utext` / `th:inline`）与 FreeMarker / Velocity 模板转义检查；R3 新增 `@Async` / `@Scheduled` 线程池与事务边界、`Spring Bean` 循环依赖、统一响应体与错误码；R4 新增批量 DML、`EXPLAIN` 执行计划与 MyBatis 缓存 / 乐观锁；R6 新增 `SpEL` / `OGNL` 表达式注入、Spring Security CSRF / 会话固定、模板路径穿越；R7 新增连接池（`HikariCP`）与并行流风险；Spring Boot R6 新增错误页堆栈信息泄露检查。
- 新增 5 个 Java 专项检查项回归用例（122 文件 / 2637 用例全通过）；同步 references 快照与文档测试规模；版本 5.16.1 → 5.16.2。

## [5.16.1] - 2026-12-29

### Fixed

- **Java 技术栈派生漏判**（`src/core/templates/review-stacks.ts`）：`spring-boot` 识别改为覆盖面扩展 —— 前缀匹配 `spring-boot-*` / `spring-boot-starter-*`、后缀匹配第三方 `*-boot-starter`，并纳入 `spring-boot-dependencies`（BOM）与 `spring-boot-starter-parent`；JPA 纳入 `spring-boot-starter-data-jpa` / `hibernate-entitymanager` / `eclipselink`，MyBatis 纳入 `mybatis-*` 同族 starter；新增回归测试（starter-data-jpa / BOM / webflux / starter-security / mybatis starter / `hibernate-validator` 不误判）。
- 同步 `skills/**` 的 `references/review-dimensions.md` 快照（技术栈映射表信号说明）。

## [5.16.0] - 2026-12-29

### Added

- **技术栈审查档案单一源**（`src/core/templates/review-stacks.ts`）：由扫描基线 `signals.languages` / `build[].facts`（`.iagent/config.yaml` 的 `context` 回退）确定性派生 Java（Spring Boot/MVC、MyBatis、JPA、JSP/Struts）、Node/TS（Express/Nest、Vue/React）、Python（Django/Flask）等语言/框架画像与逐维附加检查项；`resolveReviewPlan` 合并项目类型适用性与技术栈档案，`not-applicable` 维度过滤栈检查项，未知栈回退通用 R1-R9。
- **review 受管规则文件**：`.iagent/rules/review.md` 默认通用审查规则 + 人工域；`iagent init` 创建（受管类型由 3 类扩为 4 类）、`iagent update` 对齐；`project-init` 第 10 步按技术栈蒸馏 review 规则。
- **设计阶段审查技术栈深化**：`spec-explore` 1.5.5 与 `spec-propose` 5.1.a.1 按适用性 + 技术栈检查设计面（不新增用户停点 / 确认门）。
- **提案验证门技术栈检测统一**：`spec-verify-proposal` 改读 `.iagent/config.yaml` + `.iagent/scan-baseline.json`，细则下沉 `references/review-dimensions.md`。

### Changed

- `iagent-review` 步骤 2 同时解析适用性与技术栈画像，按 references 的栈附加检查项审查，未知栈回退通用 R1-R9 并记 WARN。
- `iagent-proposal-review` 8 组检查清单按 `projectType` 条件化（`legacy-web` 专属项仅传统 Web 触发），修正 `openspec/config.yaml` → `.iagent/config.yaml`，接入技术栈档案引用。
- `AGENTS.md` 与 `proposal-review` 的「不内置任何框架预设」措辞修订为「不内置产品 / 内部框架预设；通用技术栈检查项由确定性信号 + 项目实际信息驱动」。
- 受管规则默认配置的 `rules:` 列表追加 `review`。

### Documentation

- 新增 `openspec/docs/adr/0008-review-stack-profile.md`；同步 `skills/` 快照与 `docs/project/modules/模块与功能点.md` 锚点。

## [5.15.0] - 2026-12-29

### Added

- 新增 `iagent codegraph` 子命令（`status` / `cleanup`，支持 `--json` / `--dry-run`），作为锁状态判定与陈旧锁产物清理的唯一 CLI 入口。
- `codegraph-state.ts` 新增第六态 `stale-cleanable` / `cleanup-once` 与 `cleanupCodegraphStaleArtifacts` 清理内核：仅删除可证明已死 PID 的锁产物，存活 / 不可解析产物保留，删除前复核内容防竞态。
- `codegraph-protocol.ts` 新增任务后状态归还协议（`renderCodegraphReleaseProtocol` / `CODEGRAPH_RELEASE_PROTOCOL`），锁阶梯与 CLI 边界同步第六态及 `iagent codegraph` 入口。

### Changed

- 8 个 CLI 型 CodeGraph 消费技能（spec-explore / debug / spec-archive / spec-bulk-archive / project-init / migration / workflow / auto-workflow）在任务收尾执行状态归还；3 个只读 MCP 技能声明只读降级且不扩白名单。
- `iagent doctor` 报告 `stale-cleanable` 并给出 `iagent codegraph cleanup` 建议；`writer.pid` 的 `ready:false` 判 `stale-suspect`。
- 同步 `codegraph-lock-state` / `codegraph-call-protocol` / `spec-workflow-skills` / `codegraph-state-cli` 规格、`AGENTS.md`、`docs/project/` 文档、补全表与 `skills/` 静态快照。

## [5.14.0] - 2026-12-29

### Added

- **`iagent git worktree` 子命令**（`src/commands/git.ts`）：`--create` / `--remove` / `--merge`（`--branch` / `--base` / `--into` / `--json`），提供 worktree 创建复用、移除与分支合并。
- **worktree 能力内核**（`src/core/git-capability.ts`）：`deriveWorktreePath` / `validateWorktreeName` / `createWorktree`（种子化 `.iagent/`、`openspec/` 与依赖目录链接、`.gitignore` 追加 `.worktrees/`）/ `mergeWorktreeBranch`（基分支校验、冲突不 abort）/ `removeWorktree`。
- **worktree 分支隔离协议**（`src/core/templates/branch-isolation.ts` 与相关技能模板）：全流程 worktree 隔离；handoff `## 分支状态` 新增 `worktreePath`（`branchMode=worktree|none`，旧 `work-branch` 兼容读 + WARN）；归档默认自动合并并移除 worktree。

### Changed

- 分支隔离由主工作区 `git checkout -b` 改为独立 worktree `.worktrees/<name>`；主工作区未提交改动不再阻断流程；`spec-propose` / `spec-apply` / `spec-update` / `debug` / `workflow` / `auto-workflow` 接入 worktree 创建入口，`spec-explore` 独立调用不创建 worktree。
- 同步 `AGENTS.md` 守则 10.5、`.iagent/rules/coding-rules.md`、`docs/project` 文档与 `skills/` 快照。

### Removed

- 归档合并确认门取消，改为默认自动合并并移除 worktree（用户显式指令优先）。

## [5.13.0] - 2026-12-14

### Added

- **`iagent_test` 新增第三个测试层级「UI 自动操作层」**（`src/core/templates/workflows/test.ts`）：与单元 / 功能级并列，经 ego lite 的 `ego-browser` 在真实浏览器中执行导航、填表、点击与可见结果断言，产出逐条「步骤 / 操作 / 预期 / 实际 / 证据」，写入 `test-report.md` 的独立小节（`**summary**:` 口径不变）。技能只读 `ego-browser skill` 输出的版本匹配指南，不内联其工具正文。细则下沉 `references/ui-automation.md`。
- **`testGate.uiVerification` 配置项**（`src/core/project-config.ts`）：缺省 `false`；`tasks.md` 含 `[UI测试]` 任务或项目显式开启时才执行。非法值回退默认并告警，`iagent config show` 同步展示生效值。
- **`iagent_project_init` Step 0.5「ego lite 环境检查」**（`src/core/templates/workflows/project-init.ts`）：检测 → 运行时探针 → 缺失且平台受支持（macOS / Windows）时呈现 `destructive-change` 安装确认门 → 引导官方安装并复检 → 拒绝 / 不支持 / 失败记 WARN 并继续；全程非阻断。
- **`iagent init` 依赖报告新增 ego lite 行**（`src/core/dependencies.ts`）：只检测不安装，报告「已就绪 / 未安装（由 project-init 引导）/ 跳过」。
- **`EGO_BROWSER_CLI` 白名单共享常量**（`src/core/templates/tool-whitelist.ts`）：`Bash(ego-browser:*)`，由 `iagent_test` 与 `iagent_project_init` 插值引用。

### Changed

- **`iagent_test` 测试层级路由**由两层扩为三层，层级判定链新增「页面级用户操作且 UI 层条件齐备 → UI 自动操作层」。
- **`iagent_spec_apply` Step 9 测试执行门**补充 UI 层失败二分口径：环境不可用记 `blocked` / `not-applicable` 放行，环境就绪但断言失败视为范围内失败阻断（重试预算 ≤3）。
- **`parseTestGate`** 改为按 `TEST_GATE_KEYS` 表解析字段，未知字段忽略并告警；空值按非法取值回退。
- **`README.md` / `AGENTS.md`** 依赖自检表述更新为 codegraph（自动安装）/ ego lite（只检测）。

## [5.12.1] - 2026-12-13

### Added

- **`apply` 批调度配置契约**（`src/core/project-config.ts`）：`.iagent/config.yaml` 新增 `apply:` 段（`concurrency` / `mergeAdjacent` / `maxParallelSubagents`），与 `compileCheck` 同模式解析 —— 缺段取默认值、非法值回退并告警。修复此前模板读取本工具从不生成的 `openspec/config.yaml`、配置永远取默认值的确定性缺陷；旧位置字段只读一次 WARN 且不采用其取值。
- **`iagent spec instructions apply --json` 结构化任务上下文**（`src/commands/spec.ts`）：`taskList` 在 `text`/`checked`/`indent` 之外增补 `id` / `kind` / `testLevel` / `priority` / `specRefs` / `scenarioRefs` / `dependencies` / `files` / `outputs` / `group` / `nodeRefs`（全部可选，缺省不报错）。
- **确定性 `batchPlan`**（`deriveBatchPlan`）：按 `group` 聚合、按 `依赖:` 与文件集合冲突划批，快照式不动点迭代传播依赖（依赖方先声明也正确分批，循环依赖批次有界）；派生失败字段缺省。
- **变更级「不测清单」**（`src/core/spec/parser/untested-list-parser.ts` + `conformance.ts`）：不可测 Scenario 汇总到 `tasks.md` 末尾段落，命中者作为 `scenario-without-test` 的合法覆盖证据；矩阵行新增 `coverageSource`，报告注明「不测清单豁免」；无清单时行为完全不变。
- **条件多 agent 派发**（`spec-apply`）：仅当宿主声明 `delegate`、本批单元数 ≥3、各单元目标文件两两不相交时按单元派发子代理（Stage Envelope + 四列回执）；任一条件不满足 / 派发失败 / 能力降级立即回退内联，`maxParallelSubagents` 缺省 1 时完全不派发。
- **`renderVerifyThreshold()`**（`verify-checklist.ts`）：90% 阈值经单一源插值渲染。

### Changed

- **内审职责收敛**：`iagent_spec_verify_proposal` 收敛为纯语义评分层 —— 结构 / 覆盖 / 锚点 / 能力 / 影响承接 / 三层一致性全部下沉 `--ready` 与 `--conformance`，冲突以 CLI 确定性结论为准；`iagent_proposal_review` 删除 Phase 8 量化评分，改为只读消费 `reportPath`，报告缺失时降级全量语义复查 + WARN。
- **阈值去字面量**：workflow / auto-workflow / debug / verify-proposal / proposal-review 的 `90%` 手写副本改为 `VERIFY_THRESHOLD` 插值；守护测试扫描 `[≥<]\d+%` 形态并断言等于常量。
- **design 触发收紧 + 职责去重**（`artifact-generation-protocol`）：仅跨模块契约 / 数据迁移 / 性能并发 / 依赖变化才产 design，判据不可得 fail-safe 产；proposal 的 `### Impact Analysis` 为唯一符号级影响表，design 的 `### 架构影响` 只写模块职责 / 影响 / 断裂风险并引用 proposal。
- **`spec-propose` 测试规划**：不可测场景改为汇总不测清单，不再逐条产出 `[测试]` 占位任务。
- **`spec-apply` 批计划**：改为消费 CLI `batchPlan`，MUST NOT 从 design 文本推断依赖；配置改读 `.iagent/config.yaml` 的 `apply:` 段。

### Fixed

- **批调度配置不可配**：`apply.concurrency` / `apply.mergeAdjacent` 读一个不存在的文件，用户无任何可配置面。
- **批计划非确定性**：`taskList` 丢弃 parser 已解析的结构化字段，apply 只能靠 AI 从 design 推断依赖。
- **内审自相矛盾**：`proposal-review` 自称「不重复量化评分」却定义完整 Phase 8 评分。
- **批调度依赖传播漏判**：`deriveBatchPlan` 单趟传播在依赖方先声明时批次相等，改为快照式不动点迭代（新增 3 条回归测试）。

## [5.12.0] - 2026-12-13

### Changed

- **教训库落点由 `.iagent/lessons/` 迁至 `docs/lessons/`**（`src/core/lessons.ts`）：`.iagent/` 整目录被 `.gitignore` 忽略，教训因此无法入库、无法随仓库分发给团队；`docs/` 已纳管，改落点即可入库，**无需修改 `.gitignore`**。`iagent lessons` 的命令选项与 `--json` 字段形状不变，仅 `path` 字段值变为 `docs/lessons/<topic>.md`。
- **新增一次性迁移 `migrateLessonsToDocs`**：内置 `iagent init` / `iagent update`（位于配置读取之前，与既有旧装机迁移同一前置纪律）。整文件搬运（不重新序列化条目）、冲突不覆盖（保留两侧 + WARN）、幂等（旧落点不存在即返回）、失败保留源文件且不阻断。
- **过渡期读取回退**：`docs/lessons/` 缺失某 topic 时，若 `.iagent/lessons/` 存在同名文件（尚未迁移）仍读取并记 WARN 提示运行 `iagent update`；新位置**优先**，同一 topic 两侧并存时只取新位置，不合并。
- **协议与文档表述同步**：`rule-loading-protocol.ts` 的教训库路径、`AGENTS.md` 规则 12 一并更新为新落点。

## [5.11.0] - 2026-12-13

### Added

- **`iagent doctor` 新增 `docs` 检查面**（新模块 `src/core/docs-drift.ts`）：对 `docs/project/README.md`、`docs/project/architecture/技术框架.md`、`docs/project/modules/模块与功能点.md` 与 `AGENTS.md` 中的机械事实声明做**只读**比对，不一致时输出 `docs-fact-drift` warning（含声明值、实测值与原文片段）。
  - 只核**可确定性复算**的三项：CLI 命令数、`test/**/*.test.ts` 文件数、内置技能模板数
  - **不核测试用例数** —— 需运行 vitest，且 `it.each` 使静态计数不准（实测静态 2382 vs 运行 2428）；体检不为一项数字启动测试进程
  - 命令数由命令层注入（`src/core/` 不得依赖 `src/cli/` / `src/commands/`），与 `IAGENT_COMMANDS` 同源，并由测试断言 `listIagentCommandNames()` ≡ `buildProgram().commands`
  - 未注入命令数 → `docs-check-skipped`（info）；文档缺失 → `no-docs-claims`（info）；读取失败 → `docs-unreadable`（info）；均为非阻断降级
- **`listIagentCommandNames()`**（`src/commands/completion.ts`）：导出与 `IAGENT_COMMANDS` 同源的命令名清单，供 doctor 的 docs 检查取命令数。

### Changed

- **`docs-fact-drift` 与归档 docs 对账的关系**：doctor 是**体检口径**（只报不改），归档 Step 4.9/10.7 是**主动对齐口径**（可写）；两者共用同一组机械项定义，定位互补。

### Fixed

- **文档漂移在日常开发中不可见**：此前 `doctor` 七个检查面不含 docs，测试文件数声明（109）与实测（113）脱节只能靠人工发现；现由 `docs-fact-drift` 覆盖，本次上线即检出并修正 4 处漂移。

## [5.10.0] - 2026-12-13

### Added

- **归档收尾的 docs 对账**（`src/core/templates/workflows/spec-archive.ts` 新增 Step 4.9）：归档前对 `docs/project/README.md`、`docs/project/architecture/技术框架.md`、`docs/project/modules/模块与功能点.md` 与 `AGENTS.md` 做**轻量、幂等**的增量核对，只核可机械验证项（`iagent --help` 命令数 / `test/*.test.ts` 文件数与 vitest 用例数 / 模块与命令清单条目 / 本次新增能力条目）。无差异时零改动；`docs/project/` 不存在时跳过且不创建；对账失败记 WARN 不阻断归档；人工域标记区间逐字保留。
- **批量归档的批后单点 docs 对账**（`spec-bulk-archive` 新增 Step 10.7）：并行归档单元 MUST NOT 各自写 docs，全部变更归档完成后由主代理统一对账一次，口径与单变更归档完全一致。
- **归档写入面白名单逐条化**（`spec-archive`）：由原来的四类路径扩展为九条逐条列举（新增三份 docs 与 `AGENTS.md`），并明确 MUST NOT 使用 `docs/project/**` 通配；`database/` / `api/` / `security/` 仍排除在外。

### Changed

- **`AGENTS.md` 纳入归档可写范围**：仅用于补充仓库地图的模块清单与守则覆盖面条目，MUST NOT 改写既有守则措辞。
- **`doctor-health-check` 规格补充边界说明**：明确 `iagent doctor` 的「文档事实与实测一致」是**体检口径**（只报），归档的 docs 对账是**主动对齐口径**（可写），两者互补而非重复实现。

## [5.9.1] - 2026-12-13

### Changed

- **主 `SKILL.md` 字符预算由 20,000 放宽至 24,000**（`test/skill-size-budget.test.ts`）：500 行预算保持不变。实测 23 个技能快照显示行预算从未触发（最大 498/500），而字符预算绑定（7 个 ≥91%，3 个恰好 100%）—— 全量平均 43.6 字符/行，500 行等效约 21,800 字符，字符预算比行预算提前约 9% 生效，已退化为「第二道行预算」。新阈值 24,000 ÷ 500 = 48 字符/行，使其恢复「中文密度护栏」的原始定位。
- **规格与文档同步**（`openspec/specs/template-generation/spec.md` / `AGENTS.md`）：明确字符预算为密度护栏、阈值的唯一可执行落点在测试常量、逐技能更紧预算（如 `iagent-spec-explore ≤ 250 行`）不得因放宽而移除；`AGENTS.md` 补齐此前缺失的字符预算表述。

### Added

- **「放宽不得填充」守护**（`test/skill-size-budget.test.ts`）：新增密度护栏推导、常规密度由行预算绑定、以及 23 个既有技能的字符数冻结基线三组断言，防止后续以「预算还有空间」为由向技能正文新增内容。

## [5.9.0] - 2026-12-13

### Added

- **项目技能声明对账**（`src/core/project-skills.ts`）：新增 `scanSkillFiles()` 扫描 `.iagent/skills/` 顶层 `*.md`（排除 `README`），新增 `auditSkillDeclarations()` 纯函数求双向差集 —— `missing`（声明了但文件不存在）与 `undeclared`（文件存在但未声明）。`iagent skills --json` 增补 `declarationAudit` 增量字段，文本模式新增「声明对账」段。
- **受守护的声明移除**（`iagent skills --prune <names>`）：只接受解析为 `exists=false` 的声明；有效声明、未声明名称或混合批次一律**整批拒绝**且不写盘。底层新增 `removeSkillFromConfig()`，与 `registerSkillInConfig()` 对称：只删条目行、保留组头与段外注释、逐行段替换、幂等。
- **doctor 双向漂移告警**（`src/core/doctor.ts`）：新增 `skill-declaration-drift` warning（文件存在但未声明），与既有 `missing-project-skill` 并列；两者均只报不修，判定复用 `auditSkillDeclarations` 单一实现。
- **project-init 第 11 步声明对账子步骤**：注册之后、覆盖清单之前读取 `declarationAudit`，对 `missing` 逐份确认（移除声明 / 保留），`undeclared` 仅报告不登记；读取失败记 WARN 不中断。
- **ADR-0006**（`openspec/docs/adr/0006-skill-file-declaration-boundary.md`）：澄清「存量侧别技能 MUST NOT 删除或改写」只约束技能**文件**，不约束 `skills:` **声明条目**。

### Changed

- **project-init 11.6 写回语义**：明确为「注册 = 逐条追加、移除 = 逐条删除」，均走逐行段替换，MUST NOT 用整段替换丢弃未参与本次操作的既有条目 —— 修正此前模板同时暗示整段替换与追加的措辞矛盾。
- **`SKILL_DISTILL_EXISTING_HANDLING`**：补充「禁令只约束技能文件、不约束 config 声明」的边界说明（project-init / frontend-skill-gen / backend-skill-gen 三模板共享同一常量）。

### Fixed

- **config 声明与磁盘文件长期漂移不可见**：此前 `collectAllEntries` 只遍历 config 声明，`reviewCoverage` 把缺失文件归入 `legacy`，`missing` 恒为空；现由 `declarationAudit` 双向暴露，`doctor` 也覆盖反向方向。
- **本机残留声明收敛**：经逐份确认后以 `--prune` 移除 `backend-design` / `backend-implement` 两条无对应文件的声明（`iagent doctor` 由 2 warning 降为 0）。

## [5.8.0] - 2026-12-12

### Added

- **审查维度单一源**（新增 `src/core/templates/review-dimensions.ts`）：审查维度由五维扩展为 R1-R9 九维 ——
  正确性 / 前端实现 / 后端服务 / 数据库 / 数据安全 / 通用安全 / 性能 / 可维护性与规范 / 兼容性；每维含覆盖范围、
  逐条检查项与默认分级（P0/P1/P2）。维度定义、分级规则与三阶段渲染函数均只在此处维护，任一技能正文
  MUST NOT 另写副本。
- **维度适用性判定**（`resolveReviewApplicability()`，纯函数）：按扫描基线 `projectType` 判定每维
  `applicable` / `not-applicable` / `conditional`；基线缺失回退配置 `context` 关键词，两者皆无则全部
  `conditional` 并记 WARN；monorepo 取各 app 并集。`not-applicable` 维度不计入分母、不判缺陷。
- **三阶段审查接入**：设计阶段（探索流程最终确认门同轮 + 提案压缩自检，**不新增用户停点**）、
  实现阶段（apply 批后增量审查，仅覆盖本批改动文件）、代码阶段（实现验证桥后 9 维全量终审，
  保留既有变更关联检测与提案↔实现一致性检查）。
- **分级阻断阈值**：设计 / 实现阶段阻断 P0（实现期阻断本批且不勾选任务），代码阶段阻断 P0+P1；
  P2 全程仅记录；修复在同一主上下文按 `fixDiff` 进行，循环 ≤3。

### Changed

- **`review-report.md` 证据形态**：新增 `stage` 列（`design` / `implement` / `code`），汇总行扩展为
  `**summary**: status=pass|not-applicable|fail, stage=..., p0=<n>, p1=<n>, p2=<n>`；**status 仍为首值**，
  既有归档就绪检查按首值解析的口径不变，旧报告缺 `stage` 列按 `code` 阶段处理。
- **`iagent_review` 维度与分级**：正文五维清单改为引用 R1-R9 单一源；分级由 `CRITICAL` / `WARNING` /
  `SUGGESTION` 统一为 `P0` / `P1` / `P2`（语义一一对应）；逐维检查项细则下沉 `references/review-dimensions.md`。
- **`iagent_proposal_review` 维度来源**：Phase 3 的八维检查段改为「引用 R1-R9 单一源 + 保留框架专项检查」，
  既有检查场景与报告模板十节全部保留。
- **`spec-explore` / `spec-propose` / `spec-apply`**：分别接入设计阶段审查镜头、设计阶段审查自检、
  批后增量审查；`workflow` / `auto-workflow` 的 review 汇总行口径对齐新形态。

## [5.7.0] - 2026-12-12

### Added

- **CodeGraph 锁判定内核**（`src/core/codegraph-state.ts`，新模块）：把占用判定从「只读 `writer.pid`」
  扩展为**四类锁产物 + 日志时间戳三元一致性**。`readCodegraphSnapshot` 采集 `codegraph.lock`（裸 PID）、
  `writer.pid` / `rebuild.pid` / `daemon.pid`（JSON）与 `daemon.log` 尾部（有界 200 行，MUST NOT 全量读取）；
  `evaluateCodegraphLock` 是纯函数，输出 `lockState`（`no-lock` / `healthy-writer` / `stale-suspect` /
  `stale-recoverable` / `rebuild-in-progress`）、`action` 与三元一致性证据。`fs` 与存活探测可注入，
  判定可单测。
- **`iagent doctor` CodeGraph 锁健康检查**（`src/core/doctor.ts`）：deps 区新增只读 finding ——
  死 PID 写锁残留、三元不一致（疑似 PID 复用 / 历史残留）、`rebuild.pid` 进行中、`daemon.pid` 不可解析；
  全部为 warning / info，不阻断放行，且只报不修。

### Changed

### Changed

- **CodeGraph 锁阶梯升级为四类锁产物 + 三元一致性**（`src/core/templates/codegraph-protocol.ts`）：
  `CODEGRAPH_LOCK_LADDER` 改由 `renderCodegraphLockLadder({ withCli })` 渲染（保留同名常量导出，既有调用点不变）；
  新增 `CODEGRAPH_LOCK_CONFLICT_PATTERNS` 集中登记锁冲突文案。判定「活跃写者」现须同时满足
  PID 存活、`daemon.log` 同 PID 记录存在、时间戳差 ≤ 60 秒；任一不满足判 `stale-suspect` 只读降级。
- **`unlock` 语义纠正**：`codegraph unlock` 只删 `codegraph.lock` 并清理陈旧 daemon 产物，
  **不删除 `writer.pid`**；MUST NOT 再把「`writer.pid` 不存活」当作 unlock 触发条件。
- **锁冲突与 busy 分流**：`CodeGraph database is locked by another process` /
  `CodeGraph index rebuild is in progress` 现进入锁阶梯重新判定，MUST NOT 被判为 busy 而走「重试 2 次后静默降级」。
- **锁阶梯接入 6 个技能**：`spec-explore` / `debug` / `project-init` 用完整形态，`migration` 用无 CLI 形态
  （仍不要求 `Bash(codegraph:*)`）；`spec-archive` / `spec-bulk-archive` 的 daemon 感知段改为五态分流表，
  细则下沉 `references/codegraph-lock.md` 以守住主 SKILL 字符预算。
- **版本判定新增 core 内核信号**（`src/core/version-bump.ts`）：`src/core/` 顶层新增模块记为 minor
  （`core-module-added`），避免新增公共能力面只靠提交信息判定。

### Fixed

- **PID 复用被误判为健康 daemon**：裸 `process.kill(pid, 0)` 只能证明 PID 有人在用；历史残留的
  `writer.pid` 一旦指向被系统复用的无关进程，技能会永久只读降级。现由三元一致性识别为 `stale-suspect`。
- **历史日志误导判定**：`daemon.log` 不轮转（本机已 201KB，含数月前旧 `Listening` 行），
  现按 PID 过滤取最近一条，MUST NOT 取全文件最后一行。
- **探索/排查缺少锁阶梯**：最常读索引的 `spec-explore` / `debug` 此前无锁恢复路径，历史残留锁会让其
  长期 `skipped-*`；现已接入五态分流。

## [5.6.0] - 2026-12-12

### Fixed

- **教训加载未接线**（`src/core/templates/lessons-protocol.ts` 及各技能模板）：`lesson-loading-contract`
  要求的「规则基线之后、实质工作之前」加载动作此前没有落到任何技能上 —— 4 个接入技能只在**收尾段**
  放了写教训的指针，而协议全文（含加载段）要等收尾才被读取，导致「后续技能自动加载教训」实际不生效。
  新增单一源 `renderLessonLoadingPointer(type)`，四处按各自的规则基线位置接线：`debug` 接在 2.1.6 的
  失败处置之后（`references/gates-and-rules.md`）、`spec-apply` 接在 `references/rule-loading.md` 的
  边界小节（两者主文件均已处于 20,000 字符预算边缘，细则走既有强制阅读的参考文件，不增主文件体积）、
  `review` / `spec-verify-proposal` 接在各自规则基线段之后。新增回归用例「加载动作落在实质工作之前」。
- **`lessons add` 缺少状态校验**（`src/core/lessons.ts` / `src/commands/lessons.ts`）：规格要求提交
  三态之外的状态必须被拒且不落盘，实际没有写侧校验，`invalid-lesson-status` 诊断码全仓不存在。
  现区分**写侧严格 / 读侧宽容**：`appendLesson` 对非法 `status` 返回 `outcome='invalid-status'` 并拒绝
  写盘，CLI 增加 `--status`（缺省 `active`）与 `invalid-lesson-status` 信封（exit 1）；解析侧保持原有
  宽容回落（回落 `active` + 告警），避免一条坏数据冻住整个 topic。
- **`possible-rule-duplicate` 级别与规格不符**（`src/core/lessons.ts`）：规格口径为 `warning`，实现是
  `info`；已按规格改为 `warning`（仍不阻断，`ok` 语义不变）。
- **`lessons add` 缺 `--change` 参数**：规格列出 `--change <name>`，实现只有 `--found-in`。现两者等价
  （`--change` 为 `--found-in` 的简写），契约表与补全表同步。
- **`lessonsRead` / `lessonsWritten` 回执字段不存在**（`src/core/host-orchestration/protocol.ts`）：
  规格承诺的两个可选字段在 `Receipt` 上缺失。现补入类型与形状校验（缺失视空集合，**空数组合法**，
  与 `readScope` / `dependsOn` 的「非空数组」约束刻意不同），旧回执不受影响。
- **文档计数与台账漂移**：`AGENTS.md` 顶层命令 15→16、测试文件数；`docs/project/architecture/技术框架.md`
  用例规模（105 文件 / 2277 用例）；`docs/agent-contract.md` 同步 `--status` / `--change` /
  `invalid-lesson-status` 与 `possible-rule-duplicate` 级别。

### Added

- **`AGENTS.md` 第 12 条守则**：教训库与规则三层分离的落地约束 —— 含「接入技能时两个指针（加载 + 收尾）
  都要接」这条此前被漏掉的要求，避免同类接线缺失再次发生。
- **测试补正**：`test/lessons.test.ts` 补写侧状态约束、`与探索记忆互不写入`、`并发追加不丢条目`；
  `test/lessons-command.test.ts` 补 `invalid-lesson-status` 信封与 `--change` 等价性；
  `test/lessons-protocol.test.ts` 补加载接线与按类型取值；`test/host-orchestration.test.ts` 补回执字段。

## [5.5.0] - 2026-12-12

### Added

- **C3 证据锚点确定性校验**（`src/core/project-skills.ts`）：`SkillValidation` 新增
  `unresolvableAnchors` / `outOfRangeAnchors`，`validateProjectSkill` 增加可选 `projectRoot` 参数，
  对维度技能正文中反引号包裹的 `文件:行` 锚点做两级确定性核对：
  ① 文件必须能在项目内解析（项目相对路径 → 路径后缀 → 裸文件名三级，多义时任一候选命中即通过）；
  ② 行号不得超过文件总行数。新增导出 `auditAnchors`。
  此前 C3「每条规则必须带证据锚点」只是散文约定，`iagent skills` 完全不校验锚点是否真实存在 ——
  knowledge-hub 实跑的 8 份产物中 `retrieval.py:45-700`（文件仅 689 行）仍被判「完整」。
  边界：只对声明 `dimension` 的技能生效，存量侧别技能不回溯施加；只判「是否越过 EOF」不判语义指向，
  因此正常的行号漂移不会误报。

### Fixed

- **裸文件名多义锚点的行号判定取首个候选**（`src/core/project-skills.ts`）：`resolveAnchorPath` 在
  `README.md` 这类同名文件存在多个时取字典序首个，会把指向根 README（521 行）的 `README.md:300`
  与 `apps/codegraph/README.md`（40 行）比较而误判越界。现返回全部候选，行号「任一候选可容纳即通过」。
- **HTML / JSX 标签被误判为占位符**（`src/core/project-skills.ts`）：占位符模式的 `<...>` 分支把技能正文里的
  `<div className="page-head">`、`<table>`、`<Shell>` 等内联标签也算作占位符（knowledge-hub 的
  `frontend-design.md` 11 处误报，判「不完整」）。现以「已知 HTML 标签名 + 空白/`/`/`>`」区分代码标签与
  真正的尖括号占位（如 `run <change-name>`、`src/<module>/` 仍判占位）。

## [5.4.0] - 2026-12-12

### Fixed（目标项目实测再补充）

- **关注点核对关键词切分过窄**（`src/core/project-skills.ts`）：`focusPointKey` 原先只按 `（` / `(` 切分，
  对「标题：说明」形态的关注点会退化为整句匹配，把「已正确回答但措辞不同」误判为未覆盖。
  现同时按 `：` / `:` 切分取标题段。该缺陷在 knowledge-hub 实跑蒸馏时由 `uncoveredFocusPoints` 暴露

### Fixed

- **存量侧别技能被误判为「维度已生成」**（`src/core/skill-coverage.ts`）：`frontend-design` / `backend-design`
  与维度化拆分形态同名，此前按文件名计入 `expected`，导致刚升级的项目谎报该维度已覆盖。现以 frontmatter
  `dimension` 字段为权威判据，无字段的历史侧别产物归入 `legacy`（`LEGACY_SIDE_SKILL_NAMES`），
  MUST NOT 计入 `expected` / `missing`
- **monorepo 覆盖矩阵未按 app 取并集**：`resolveCoverage(projectType, apps?)` 新增 `apps` 入参，逐维度取各 app
  判定的并集（任一 app 适用即适用），冲突取较强判定并记 `warnings`；未传 `apps` 时退化为静态矩阵并记 WARN
  （此前静态表被当作已按 app 判定）
- **关注点覆盖与 300 行上限无确定性校验**：`SkillValidation` 增 `lines` / `uncoveredFocusPoints`，
  `validateProjectSkill` 现在核对维度 `focusPoints` 是否逐条回答（含「不适用项」兜底）且维度技能 ≤300 行；
  存量技能（无 `dimension`）不受这两项约束
- **编排层丢弃覆盖缺口**：`iagent_workflow` / `iagent_auto_workflow` 的 Phase 1 回执改为 MUST 透传
  `coverage.missing` / `coverage.legacy` 计数（非阻断但须在后续阶段可见）

- **`skills:` 路径形态条目被当成裸名**（`src/core/project-config.ts`）：历史 AI 蒸馏把条目写成
  `.iagent/skills/frontend-design.md`，解析侧却按裸名拼成 `.iagent/skills/.iagent/skills/...md.md`，
  导致文件明明存在却报「不存在」、覆盖复核全程失明。新增 `normalizeSkillEntry`（唯一归一化落点）：
  读取、写回与 `registerSkillInConfig` 统一收敛为裸名，存量路径形态在读取时即被兼容
- **`--sync-coverage` 会把已知项目类型降级为 unknown**（`src/core/project-skills.ts`）：旧 v2 基线无
  `projectType`，直接写 `unknown` 会覆盖清单里已有的 `web-fullstack` 等确定性判定，复核结论随之失真。
  现类型来源优先级为「基线确定性判定 > 既有清单 > unknown」，MUST NOT 用 unknown 覆盖已知类型
- **模板未约束 `skills:` 条目形态**：`project-init` 第 11 步注册段补明「MUST 写裸名，MUST NOT 写路径形态」
  （根因防护，避免新蒸馏再产出路径形态）

### Added

- **`iagent skills --sync-coverage`**：由扫描基线 + 技能枚举 + 既有清单**对账**并落盘
  `.iagent/skill-coverage.json`（`reconcileCoverage`）。语义边界：`generated` 以磁盘为准（产物消失即撤销），
  `not-applicable` / `skipped` / `failed` 只继承既有清单的理由，MUST NOT 由代码凭空合成 —— 使覆盖清单不再
  仅靠蒸馏技能正文的 AI 约定
- `CoveragePlan.warnings`：判定期非阻断告警（monorepo 并集冲突、并集输入缺失降级）

### Changed

- `openspec/specs/project-skill-distillation/spec.md` 退役与维度化冲突的旧形态场景（`默认单文档` /
  `复杂时拆分` / `多侧同文档分节` / `逐侧报告`），改为维度粒度；新增 `旧形态不再产出` 场景

## [5.3.0] - 2026-12-10

### Added

- 新增能力 `skill-prompt-simplification`：跨模板重复表述的收敛、简化不得放松的约束清单、技能体积验收口径
- 新增 `docs/impact-handoff.md`（影响面推理镜头与就绪门判定的读者版说明）
- 新增 ADR `openspec/docs/adr/0004-retire-standalone-divergence-artifact.md`

### Changed

- **「需求发散」不再作为独立制品存在**（`skill-divergence-integrate`）：删除探索产物 `## 需求发散` 段与
  1.5.6 独立检查点编号，五维（直接 / 间接 / 契约 / 同类 / 非功能）降级为**推理镜头**，嵌入 grill L4/L5
  两个既有追问批次；结论归入既有容器（`## Decisions` / `## 边界场景` / proposal `### Impact Analysis`）。
  存量变更的旧段与旧 `### 需求发散承接` 表**静默忽略**，不产生诊断、不阻断就绪门。
- **就绪门第 5 判定语义变更**：`id='divergence'` 保留（避免下游断链，`checks` 仍为 5 项），`label` 由
  「需求发散」改为「影响承接」，判定对象由探索段改为已解析 proposal（不读 `exploration.md`）；诊断码
  `divergence-incomplete` → `impact-handoff-missing`。存量变更缺项仍记 WARN 降级，不阻断。
- 四份核心技能提示词去重与合并同类门（不降低任何 MUST 强度，门白名单 5 类不减）：
  `spec-explore` 18430 → 8855 字符（−52%）、`spec-propose` 34414 → 19380（−44%）、
  `workflow` 33923 → 18925（−44%）、`auto-workflow` 29262 → 16861（−42%）；行数亦均下降
- `divergence.ts` 改为「影响面推理镜头单一源」，新增 `IMPACT_LENS_TARGETS`
- `divergence-check.ts` 改为 `findImpactHandoffGaps(proposal)` / `hasHandoffContent`；
  表格表头识别改为结构判断（下一行是分隔行即表头），不再依赖中文列名硬编码
- `PROPOSAL_TEMPLATE` 删除 `### 需求发散承接` 小节，`### Impact Analysis` 成为唯一承接锚点
- `debug` 信号 (d)「需求面扩展」证据源改为 proposal `### Impact Analysis` 与 `### 直接影响的文件`
- 五判定文案统一为「影响承接」（`status.ts` / `project-config.ts` / `commands/spec.ts` / `.iagent/rules/spec.md` / `AGENTS.md` 10.6）

## [5.2.0] - 2026-12-10

### Added

- **项目类型确定性判定**（`src/core/project-type.ts`）：纯函数从扫描基线判定 `cli-tool` / `library` /
  `frontend-app` / `backend-service` / `web-fullstack` / `monorepo-multi-app` / `legacy-web` / `unknown`，
  输出置信度与逐条证据；依赖候选不参与判定，类型未知降级 `unknown` 且不阻断
- **渐进披露**：技能正文按需加载 references（既有机制扩展到维度关注点与证据采集深度常量）
- **维度覆盖矩阵与覆盖清单**（`src/core/skill-coverage.ts`）：8 维度定义（`domain` / `architecture` /
  `data-contracts` / `frontend` / `service` / `integration` / `testing` / `build-release`）+ 项目类型到
  适用性/执行者/关注点的确定性映射；蒸馏落盘 `.iagent/skill-coverage.json` 供复核
- **扫描基线 v3**：新增 `signals.languages`（扩展名计数，不读内容）、`build[].facts`（bin / workspaces /
  依赖名）与 `projectType`；v1 / v2 基线仍可读（缺字段归一为空值）
- **`iagent skills --dimension <id>`** 与 `--json` 输出顶层 `coverage`
  （`projectType` / `expected` / `missing` / `notApplicable` / `legacy`）
- **`skills:` 段新增 `project` 角色组**；项目技能 frontmatter 新增可选 `dimension`
- `apply` / `debug` 回执新增 `skillsReadDimensions`（已读维度去重升序）

### Changed

- **技能蒸馏改为维度优先**（取代「前端 / 后端两侧」）：`frontend-skill-gen` 只负责 `frontend` 维度、
  `backend-skill-gen` 只负责 `service` 维度，其余 6 个跨切维度由 `project-init` 第 11 步内联；每个维度恰好一个执行者
- **产物形态**：每维度一份 `.iagent/skills/<dimension>.md`（`phases: both`），某阶段 >150 行拆
  `-design` / `-implement`，单文件 ≤300 行
- **C1-C6 自检**：C1 增 `dimension` 必填、C2 增 `## 维度关注点` 章节
- **证据采集深度**（吸收 `iagent_feature_doc`）：分层扫描 / 字段级契约 / 全覆盖（含 private 方法）/
  反幻觉四条写入蒸馏共享真源
- **`iagent_project_init` 第 11 步**：读基线 → 项目类型 → 覆盖矩阵 → 按执行者分派 → 单点注册 → 落盘覆盖清单 → 汇总报告
- **`iagent_test` 的 J1**：改为消费 `project-type.ts` 的结论，仅保留 JVM 栈内框架子类型细分
- **消费侧**：探索技能基线增维度列与覆盖缺口呈现；propose 技能要点按维度分组；`skills-not-read` 口径不变
- `src/core/templates/workflows/spec-apply.ts` 正文压缩以维持 SKILL.md 20k 字符预算

### 文档

- 新增 `openspec/docs/adr/0005-dimension-first-skill-distillation.md`
- `README.md` / `docs/skills-manual.md` / `docs/agent-contract.md` / `AGENTS.md` / `docs/project/README.md` 同步维度化说明

## [5.1.0] - 2026-12-10


### Added

- **教训沉淀（lesson capture）闭环**：使用过程中踩过的问题可被记录，后续技能按类型自动加载，防止重复犯错。
  - **教训库**（新增 `src/core/lessons.ts`）：`.iagent/lessons/<topic>.md`，每主题一文件；条目录
    `## L-<n> <标题>` + 症状 / 根因 / 正确做法 / 证据 / 适用范围 / 发现于 / 状态七个字段。
  - **CLI 命令组**（新增 `src/commands/lessons.ts`）：`iagent lessons add|list|verify`
    - `add`：以「标题 + 根因」指纹（sha256 前 12 位）去重；完全一致返回 `duplicate` no-op，
      内容不同则新增并把旧条目标「待合并」——**不覆盖、不删除**历史条目
    - `list --type/--scope`：按技能类型与路径 glob 筛选，默认只返 `active`，单次 ≤50 条（超出置 `truncated`）
    - `verify`：无证据 / 待合并 / 悬空取代 / 取代环 / 超大 topic / 与 `rules/` 重复，只报不修
  - **阶段收尾自评**（新增协议单一源 `src/core/templates/lessons-protocol.ts`）：`debug` /
    `spec-apply` / `spec-verify-proposal` / `review` 四个技能在收尾段自评，有教训则经
    `Bash(iagent:*)` 执行一次 `iagent lessons add`；无教训直通。失败只 WARN，**不阻断收尾与归档**
  - **`iagent doctor` 增 `lessons` 检查面**：健康度发现与 `lessons verify` 同源，全部 warning/info 级，
    `ok` 语义不变
  - **`iagent rules --json` 输出形状不变**：教训**不**并入规则三层（`always` / `phase` / `onDemand`），
    加载走独立入口并在规则基线之后发生

## [5.0.0] - 2026-12-09

### BREAKING

- **`spec-update` 改为既有提案的增量修订通道**（`src/core/templates/workflows/spec-update.ts`）：
  从「四环节闭环（含归档复活复制 + 能力对比）」改为六步内联流程 —— 前置校验 → 读取既有提案与实现 →
  偏差定位（三出口）→ ⛔ 破坏性改动确认门 + 章节级回写 → 分支准入 + 内联修复 + 编译与受影响测试 →
  修订记录 + 自动合并 + 回执。主 SKILL.md 由 150 行收紧至 73 行。
  - **移除已归档变更的复活复制**：目标位于 `openspec/changes/archive/` 时阻断并提示新建提案；
    不再执行 `cpSync` 与 `update-<原名>-<YYYYMMDD>` 命名（归档目录只读不变）
  - **移除 `capability-comparison.md`**：修复前后证据改写入 `revision.md` 条目的「回归证据」行
  - **随装依赖 4 → 0**：`DEPS['spec-update']` 与 `CONDITIONAL_DELEGATIONS['spec-update']` 清空，
    不再注入 `spec-apply` / `spec-verify` / `test` / `debug`（实现与验证全部内联）

### Changed

- `spec-update` 白名单去掉全部 `Skill(...)` 委派条目，补入编译 / 测试命令（`Bash(pnpm:*)` / `Bash(tsc:*)` 等）
- `revision.md` 条目字段扩充「回归证据」（编译 + 受影响测试结论），替代原能力对比制品
- 与 `iagent-debug` 的边界保持不变（更新提案 vs 孤立缺陷）；仅去掉「无结论时降级委派 debug」，
  改为三出口（补充证据 / 改用 debug / 返回）

### Added

- `spec-update` 行为变更强制补回归测试（`tasks.md` `[测试]` 任务 + 测试代码）

## [4.25.0] - 2026-12-07

### Added

- **文档锚点校验测试**（`test/doc-anchors.test.ts`）：把 `docs/project/` 与根文档中的
  `` `文件:行`（符号） `` 证据锚点变成可机械校验的契约 —— 带符号锚点由符号名反查
  真实定义行并要求**完全一致**（无容差），纯行号锚点校验区间落在文件实际行数内；
  同时校准了 23 条已漂移锚点（JSDoc 行、错误行号、歧义文件名）

## [4.24.1] - 2026-12-07

### Fixed

- **`iagent doctor` 孤儿误报**（`src/core/doctor.ts`）：孤儿判定误用工具 id 列表
  （`resolveActiveTools(...)`）而非生效 workflow 集，导致全部已装产物被判为孤儿
  （本仓 172 项）。现与 `iagent init` / `update` 同源，使用
  `resolveWorkflows(config?.workflows).workflows`；config 缺失时回退默认集而非空集。
  实测本仓 172 → 12（仅剩真实的 migration / svn-commit 遗留）
- 补 4 条回归用例：生效集产物不判孤儿 / 非生效集判孤儿 / config 缺失回退默认集 /
  doctor 与 init 口径一致

### Docs

- `docs/project/` 五类文档增量对齐至当前实现：命令数 13→15、测试文件 74→96、
  补 `spec sync`/`retire`（12 子命令）、`git` 4 子命令与 `doctor` 命令、
  模块表补 `doctor.ts` / `specs-apply.ts` / `retire.ts` / `divergence-check.ts`、
  行号锚点由 `cli/index.ts:112-447` 修正为 `127-478`
- `AGENTS.md` / `README.md` 同步命令数与测试规模（2032 用例）

## [4.24.0] - 2026-12-07

### Added

- **config `rules:` 非破坏对齐**（`src/core/project-config.ts`）：新增 `normalizeRuleEntry` /
  `writeRulesToConfig` / `alignRulesInConfig`；`iagent init`（exists 分支）与 `iagent update`
  只把**未被任一形态覆盖**的管理型三类型（impl / test / spec）追加到 `rules:` 段末尾，
  保留既有条目、顺序、注释与其它段；三类型已覆盖时零写入（幂等）
- `iagent_project_init` 新增 Step 10.5「config rules 对齐」（规则蒸馏之后、技能蒸馏之前），
  失败 WARN 非阻断
- `iagent config show` 输出 `rules:` 条目归一化告警（`ResolvedProjectConfig.ruleWarnings`）

### Changed

- `rules:` 列表项接受**语义名**（`coding-rules` / `testing-rules`，带 `.md` 亦可）作为
  类型 id 的等价写法，经 `ruleFileTypeFor` 归一化并按首次出现去重；行内注释
  （`- impl  # 说明`）在归一化前剥离
- 列表段扫描口径统一为 `isListEntryLine` + `findListBodyEnd`：读取与回写同时支持
  零缩进条目、段内空行与段内注释（修复对齐对合法 YAML 形态产生重复条目的缺陷）
- `ensureProjectConfig` 的 config.yaml 保留语义收窄为「除 `rules:` 段外逐字保留」

### Fixed

- 规则声明写作语义名时被 `parseProjectConfig` 静默丢弃（本仓 `coding-rules` / `testing-rules`
  不生效、`config show` 只显示 `spec`）；无法识别的条目现由 `config show` 告警而非静默忽略

## [4.23.0] - 2026-12-06

### Added

- **`iagent spec retire`**（`src/core/spec/retire.ts`）：capability 退休机制，对齐 OpenSpec #1484。
  `.openspec.yaml` 声明 `retire_capabilities: true` 时，删除**已清空**的主规格；
  四条安全约束：仅显式授权（未声明只列候选不删）/ 主规格非空拒绝 / 路径词法+realpath 双重围栏
  （防 `../` 与符号链接逃逸）/ 只删 `spec.md` 保留父目录。支持 `--dry-run` 与 `--json`
- `test/retire-capability.test.ts`（14 用例，逐条断言安全约束）
- `spec-archive` 新增 Step 4.4（退休接入，先 dry-run 核对）+ `references/spec-sync-playbook.md`
  （sync 诊断码逐码修复指引，从主文件下沉以守住体积预算）

### Docs

- `docs/openspec-comparison.md`：6.6 标记已补齐（含安全约束落地细节）；
  6.7 五条格式细节逐项核实（3 条早已具备、1 条 P3 已补、1 条实测通过）

## [4.22.1] - 2026-12-06

### Fixed

- **代码围栏遮蔽（fence-aware）缺陷两处 + 重复实现收敛**：新增 `markFencedLines()`
  （`src/core/spec/parser/markdown-parser.ts`）作为围栏状态机单一源（对齐 CommonMark：
  关闭标记必须同字符且不短于开启标记），四类消费方全部改走它：
  - `parseHeadings`：原简易翻转在混合 ` ``` ` / `~~~` 下错位 → **围栏内 `##` 被误识别为标题**（已修复）
  - `parseTasks`：原先**完全没有围栏处理** → 代码示例里的 `- [ ]` 被当作真实任务，
    污染 tasks 进度统计（已修复）
  - `specs-apply` 段/requirement 扫描、`divergence-check` 段定位：各自实现收敛为同一状态机
- 保健覆盖：`test/fence-awareness.test.ts`（14 用例）

### Docs

- `docs/openspec-2.3-optimization-plan.md` 3.3 标记为已补全（含缺陷说明与实测影响面）

## [4.22.0] - 2026-12-06

### Added

- `spec-propose` Step 2 新增「仓库根护栏（强制）」：创建变更前 MUST 确认当前目录是目标项目根，
  根不可确认时先询问用户，**MUST NOT 静默创建 `openspec/`**（防误初始化业务仓库；
  此前仅有规划期写边界的 `editBoundary.constraints`，缺"创建前"前置检查）

### Changed

- `spec-propose` Step 0（探索文件关联）压缩为等价精简版（原 0.1–0.7 约 1.5k 字符 → 约 0.8k），
  保持全部语义要点与既有编号契约（0.2–0.7 仍完整出现在指令版），为新增护栏腾出预算
- `docs/openspec-2.3-optimization-plan.md`：P0/P1/P2 标记已完成（含提交号与版本），
  P3 三项全部给出实测结论 —— 1.5 lifecycle / 2.3 router+references 下沉 **不实施**（附依据），
  1.4 project-root guard 已补护栏

## [4.21.0] - 2026-12-06

### Added

- `iagent doctor`（`src/core/doctor.ts` + `src/commands/doctor.ts`）：项目只读体检 ——
  config / 变更制品 / 项目技能 / 孤立产物 / Git / 依赖六个检查面，每条发现带 snake_case `code`
  与可粘贴 `fix`；**只报不修**（不修改任何文件），有 error 时 exit 1
- `instructions <id> --json` 新增 `partialArtifact{expectedPattern,existing[],partial}`：
  中断续写的部分完成检查（glob 制品已有部分输出时提示先补齐）
- spec 未知 / 缺失子命令统一诊断：`unknown-subcommand` / `missing-subcommand` + 最近候选（编辑距离 ≤2）
  + `iagent spec --help` 指引，`--json` 走诊断信封

### Changed

- `spec-propose` 起草步骤新增「中断续写检查（强制）」：`partialArtifact.partial=true` →
  先补齐缺失 capability 的 delta spec 再继续
- `docs/agent-contract.md` 与 `AGENTS.md` 同步 doctor / partialArtifact / 未知子命令契约

## [4.20.0] - 2026-12-06

### Added

- `src/core/spec/specs-apply.ts`：delta spec → 主规格**确定性合并内核**（对齐 OpenSpec 2.3.0 `specs-apply.ts` 语义）——
  主匹配精确（大小写敏感）、fold 仅用于 near-miss、MODIFIED 不新建块、场景多重集防漂移、
  early-sync 幂等（ADDED 同内容 / REMOVED 源缺失 / RENAMED 源缺目标在 / MODIFIED 内容相等 → no-op）、
  保序重组（RENAMED 原地改键、ADDED 追加尾部）、全量构建 → 校验 → 指纹复核 → 才写
- `iagent spec sync --change <name> [--dry-run] [--json]`：CLI 入口；任一 capability 有 error 则
  `ok=false` + 一个字节不写 + exit 1；`--json` 路径字段归一为项目相对 posix
- `status --json` 新增 `nextSteps[{command,sentence}]`（同一函数构造，双表面永不指认不同步骤）与
  `editBoundary{allowedEditRoots,constraints}`（可编辑边界契约）
- `test/specs-apply.test.ts`（27 用例）+ `test/spec-sync-cli.test.ts`（5 用例 e2e）

### Changed

- `spec-archive` Step 4 改为「确定性内核优先」：先 `sync --dry-run` 预检 → 按诊断 `code` 修正 delta →
  `sync` 执行；**MODIFIED 目标缺失 MUST NOT 静默按 ADDED 追加**（改为内核报 `modified-not-found`），
  撤销原「按 ADDED 追加并告警」语义（与 OpenSpec 2.3.0 对齐）
- `spec-bulk-archive` 同步采用同一内核（逐变更 dry-run 预检 + 执行）
- `status` 的 `nextSteps`/`editBoundary` 与 `agent-contract.md` §3.1/§4 契约同步；新增 §5.1 sync 诊断码目录
- `AGENTS.md` 新增守则 10.7（主规格合并确定性内核：MUST 经 sync，MUST NOT 手工改写 `openspec/specs/`）
- 补全表 `IAGENT_COMMANDS` 增加 `spec sync` 子命令与 `--change/--dry-run/--json` 标志

## [4.19.0] - 2026-12-06

### Added

- `docs/agent-contract.md`（agent 协作契约单一源）：`--json` 字段级形状（spec 10 子命令 + rules/skills/git）、
  诊断信封 `{status:[SpecDiagnostic]}`、exit code 表、诊断码目录、"何时调哪条命令"协作流程
- `src/core/spec/diagnostics.ts`：spec 统一诊断类型 `SpecDiagnostic {severity, code, message, filePath?, line?, fix?}` 与信封渲染
- `iagent spec sidecar init --json`：成功输出 `{changeName, changeDir, created}`，错误走诊断信封
- `docs/openspec-2.3-optimization-plan.md`：OpenSpec 2.3.0 对标优化方案（设计/流程/功能三层 + P0-P3 实施批次）

### Changed

- `docs/openspec-comparison.md` 基线刷新：反向差距 6.1–6.4 状态标注（已回填/已补齐）、6.5 承接于 P1、
  新增 §8「OpenSpec 2.3.0 增量对照」；总表 D1-D9 → D1-D10
- `spec status --json` 变更不存在时的错误输出归一为诊断信封（`missing-change`，附 `fix: iagent spec new <name>`）
- 模板文案滞后修正：`spec-propose` / `debug` 就绪门「四类判定」→「五类判定（+ 需求发散）」；
  `src/cli/index.ts` 与 `src/commands/spec.ts` 头注释补齐 rules/skills/git 与 spec 全部 10 个子命令

### Fixed

- `RULE_CONSTANT_LINES.spec` 补三行协议要点（验证锚点产出 / 就绪门 / partial→ready→strict→handoff 终检顺序），
  修复 `test/proposal-readiness-chain.test.ts`「规则源文件同步」断言（本地 dogfood 规则文件重建后丢失要点）
- `spec-apply` 移除未使用的 `renderApplyBranchCommit` 导入（lint error；实现期提交全文已由 `BRANCH_ISOLATION_FULL` 承载）

## [4.18.0] - 2026-11-23

### Added

- `src/core/templates/branch-isolation.ts`（分支隔离协议单一源）：`## 分支状态` 载体 + apply 准入 + 实现期提交 + 归档合并 + 验证后自动合并 + 非目标声明，四个技能共用
- `src/core/templates/divergence.ts` + `src/core/spec/validation/divergence-check.ts`（需求发散单一源与判定实现）：五维定义（直接影响 / 间接影响 / 契约影响 / 同类场景 / 非功能影响）与纯函数存在性判定
- `git-capability.ts` 新增分支能力：`isWorkingTreeClean`（只读）/ `createWorkBranch`（幂等，复用既有分支时切换过去）/ `mergeWorkBranch`（`--no-ff`，冲突返回清单不 abort）/ `deleteMergedBranch`（`-d` 非 `-D`）
- `iagent git branch`（`--create` / `--delete` / `--base`）与 `iagent git merge <branch>`（`--into`）子命令，均支持 `--json`；补全表同步
- 能力规格：`git-branch-capability` / `branch-isolated-workflow` / `divergence-analysis` 三项

### Changed

- `spec-apply`：Step 5.5 之后新增**分支准入**（脏工作区三出口，MUST NOT 自动 stash）；Step 10.5 在 `branchMode=work-branch` 时升级为**精确提交到工作分支**
- `spec-archive`：新增 **Step 7.6 归档合并**——合并门归 `destructive-change`（不可豁免、不可 `gate-skip`、与推送一次确认），冲突暂停不 abort，合并失败不回滚归档
- `debug` Phase 7 与 `spec-update` Step 8：验证 PASS 后**自动合并**工作分支，授权以回执 `mergeAuthorized` / `mergeResult` 表达（MUST NOT 写 `## 已确认门`）
- `spec-explore` 新增 **1.5.6 需求发散**（与流程最终确认门合并呈现，不新增用户停点）；`spec-propose` 产出 `### 需求发散承接` 表；`workflow` / `auto-workflow` 的 Phase 2.0 改为**一次广查询 + 分维归集**；`debug` 2.2.3.5 新增「需求面扩展」信号
- 就绪门由四判定扩为**五判定**（新增 `divergence`）；D1-D10 维度编号、90% 阈值与总分公式不变
- `AGENTS.md` 新增守则 10.5（分支隔离与合并门）/ 10.6（需求发散与就绪门第 5 判定）；`openspec/CONTEXT.md` 新增七条术语

## [4.17.0] - 2026-11-22

### Added

- `src/core/git-capability.ts`（Git 能力内核）：检测函数纯只读（`detectGit` / `isGitRepository` / `findParentRepository` / `probeInstallers`），执行函数接受注入的 `CommandRunner`（`installGit` / `initRepository` / `stagePathsAndCommit` / `push`）；`initRepository` 双幂等（已有 `.git/` 或位于上级仓库内 → `skipped`）
- `iagent git status|init` 命令：状态快照（`installed` / `version` / `isRepo` / `parentRepo` / `installers`）与幂等初始化，均支持 `--json`；status 未装 Git 仍退出码 0
- `tool-whitelist.ts` 新增 `GIT_CLI`（`Bash(git:*)`）共享常量

### Changed

- `project-init` 新增 **Step 0 前置环境检查**：检测 Git → 未装时呈现安装确认门（逐条列出安装器与将执行的确切命令，`destructive-change` 不可豁免）→ 已装时幂等 `git init`；全程非阻断
- `spec-archive` 新增 **Step 7.5 归档自动提交**：只暂存固定清单 + Conventional Commits 尾行 `提案:`；失败不阻断归档；推送须过确认门（`destructive-change`，不可豁免、不可 skip）
- `spec-bulk-archive` 新增 **Step 10.5 批量归档自动提交**：整批一次提交（不逐变更），部分失败只提交成功者
- `commit.ts` 的「MUST NOT 自动 commit」**收窄作用域**到交互式调用，并新增归档自动提交的窄通道例外（三项硬性前提），交互式语义不变
- 三个技能的 `allowedTools` 补齐 `Bash(git:*)`（经 `GIT_CLI` 共享常量）
- `AGENTS.md` 与 `openspec/CONTEXT.md` 同步 Git 能力单一源说明与四条新术语

## [4.16.0] - 2026-11-22

### Added

- `src/core/rule-selection.ts`（动态加载内核，纯函数）：`classifyRuleSources` 把规则源分为三层——`always`（`config.yaml` context / `CLAUDE.md` / `AGENTS.md`，恒读）/ `phase`（按技能类型命中的 `.iagent/rules/<type>.md`，走 `RULE_FILE_NAMES` 单一源）/ `on-demand`（其余，按需点读）；`selectSkillEntries` 按 `phases` 与 `scope` 筛选技能。`phase` 层为空时回退常驻基线并标记 `fallback`，MUST NOT 回退全量
- `iagent rules --json --type <id[,id...]>`：按技能类型筛选并输出分层结果（`classification` / `classifications`）；无参输出逐字段不变
- `iagent skills --json --phase <design|implement> --scope <backend|frontend>`：按阶段与范围筛选；无参输出逐字段不变；`scope` 为空的存量技能不排除
- `iagent spec conformance --rules-skip <paths>`：声明为「不需要读」的规则源不参与漏读判定
- `src/core/templates/rule-loading-protocol.ts`（细则单一源）：三层加载细则、相关性判据、未读声明格式、fallback 处置、与 handoff 规范要点的关系

### Changed

- `spec-explore` / `debug` / `spec-apply` / `spec-verify` / `review` / `proposal-review` 的规则与技能基线由「读取全部 `exists=true`」改为**三层读取**，并新增未读声明（`| 源 | 相关性 | 存在 | 读取 | 理由 |`）；来源 12 个全量读取点清零
- `spec-propose` 的 handoff `## 规范要点` 由「全部存在源蒸馏」改为「按相关性分层蒸馏 + 指针保留」——`always` / `phase` 层蒸馏要点，`on-demand` 层留「指针 + 一行摘要」；原「MUST NOT 只蒸馏 coding-rules.md」改写为「MUST NOT 静默丢弃任一存在源」
- `spec-apply` 回执新增 `rulesSkipped` / `skillsSkipped`；`project-skill-consumption` 新增 `scope` 维度消费
- `test.ts` 标注为三层契约的最小范例（读取范围不变，避免退化为全量）
- `.iagent/rules/spec.md` 增「规则三层加载」要点；`AGENTS.md` 与 `openspec/CONTEXT.md` 同步单一源说明与新术语

## [4.15.0] - 2026-11-22

### Added

- `src/core/spec/validation/anchors.ts`（唯一源）：验证锚点常量（`### Impact Analysis` / `### 架构影响` / `### Caller Updates` / `[N<id>]`）——生成模板与验证技能共同引用，消除「生成侧不产出、验证侧却要求」的结构错配
- `src/core/spec/validation/readiness.ts` + `iagent spec validate --ready`：提案就绪门（结构 / 覆盖 / 锚点 / 能力对齐四类确定性判定，纯函数无 I/O）；新变更缺项记 `error`、存量变更记 WARN + SKIP（按 `.openspec.yaml` 的 `created` 判定）
- `src/core/templates/verify-checklist.ts`（唯一源）：D1-D10 + B1-B7 清单正文（`renderVerifyChecklist()`，含 `orchestrator` / `propose-selfcheck` 两个变体），五个编排/验证技能共同引用
- `parseProposal` 新增 `whatChanges` / `capabilities` 结构化解析；`parseTasks` 新增 `nodeRefs`（`[N<id>]` 多节点）与兼容字段 `nodeRef` —— D1 / D3 / D10 的关键判定从 AI 语义变为确定性

### Changed

- `spec-propose` 终检顺序固定为 partial → 就绪门（`--ready`）→ strict → handoff 包（MUST NOT 重排）；新增压缩自检清单（与验证清单同源、不构成用户门）；delegated 回执新增 `readiness` 字段
- `workflow` / `auto-workflow` 的 Phase 2→3 推进新增 `readiness.status=pass` 门控（缺字段须自行复核，MUST NOT 默认通过）
- `debug` Phase 6 同步提案后复用同一就绪门（MUST NOT 另立判定口径）
- `spec-verify-proposal` D2 新增 `design.md` 缺失分支（从 specs / proposal 取替代证据，双无则 SKIP 排除分母）；D3 改为确定性优先（冲突时以结构化解析结论为准并记 WARN）；影响面锚点改为引用 `anchors.ts`
- 生成模板（proposal / design / tasks）新增验证锚点小节，锚点文本由 `anchors.ts` 插值
- `.iagent/rules/spec.md` 增「验证锚点」与「终检顺序」两条要点；`AGENTS.md` 与 `openspec/CONTEXT.md` 同步单一源说明与新术语

## [4.14.1] - 2026-11-16

### Added

- `src/core/templates/codegraph-protocol.ts` 新增 `CODEGRAPH_SKIP_POLICY`（唯一源）：明确 CodeGraph 步骤可跳过——`skipped-busy`（busy 阶梯耗尽）/ `skipped-lock`（锁阶梯不可解）/ `skipped-unavailable`（三通道全失败）三类跳过 MUST 留痕、不阻断主流程，且同一会话内同类步骤不重复排队
- CodeGraph busy 阶梯新增跳过出口：重试 ≤2 次后该步骤记 `skipped-busy`，改用 Glob / Grep 补足并继续流程，MUST NOT 据此停止或反复重试

### Changed

- `spec-archive` 6.5 的 CodeGraph 验证由多次串行查询合并为**一次**广查询（busy 最大放大源）；归档 CodeGraph 步骤接入统一跳过出口
- `spec-explore` 1.2 扫描改为单次广查询；1.2.3 深度分析的 `codegraph_impact` 标为可选增强，缺失 / busy 时跳过并以 Grep 引用计数估算影响半径（标注「估算」），不阻塞探索
- `spec-bulk-archive` 的 CodeGraph 协议块下沉为 `references/codegraph-protocol.md`（内容仍由 `codegraph-protocol.js` 共享常量渲染，非第二份手写源）：主 SKILL 20,312 → 17,742 字符，回到 20,000 字符预算内
- `spec-explore` 的 Semgrep 段由 ```bash 代码块改为 MCP 工具调用说明——`semgrep_scan` / `semgrep_findings` 是 MCP 工具而非 Bash 命令
- `auto-workflow` 正文明确「全自动」语义：提案 / 验证 / 实现 / 自动归档之间无额外停点，但流程仍有两道用户停点（探索需求澄清、Phase 5 归档确认门）

### Fixed

- `test/allowed-tools.test.ts` 扫描器精度：修复三类误报（下划线 MCP 具名工具被当作 bash 命令、否定语境中的禁用示例、散文名词引用），告警由 6 条清零；已用正负例验证真实执行命令仍可检出，未放宽授权面
- `openspec/CONTEXT.md` 按当前代码事实重写：删除 10 条已移除能力的术语条目（蒸馏确认门 / 升级文档 / 打包运行时路径 / SQLite 索引族等），`venus` 品牌统一为 `iagent`，旧 `iagent_tr_*` 技能名映射为现行 23 个技能名，`gate-policy` 更正为「概念轴名、非参数键」

## [4.14.0] - 2026-11-15

### Added

- 新增 spec 类技能 `iagent-spec-update`（指令 `/iagent:spec-update`）：承载「变更已提案 → 已实现 → 用户已测试」之后**发现问题**的修复闭环，四环节顺序固定（探索分析 → 更新提案 → 再实现优化 → 能力测试对比，MUST NOT 重排）。探索分析按 ADR-0003 双轨（默认轻量差异定位，无结论降级委派 `iagent-debug`，两者皆无结论则输出「根因未定位」且不改任何制品）；更新提案在**同一变更身份**内原地改写 Markdown 制品并追加 `revision.md`（改写前设不可豁免的破坏性改动确认门，归门白名单第 5 类 `destructive-change`；部分失败整体回滚）；再实现委派 `iagent-spec-apply`；能力测试对比产出 `capability-comparison.md`（修复前 / 修复后 / 证据 / 结论，与 `spec-verify` 三维度口径互补）并委派 `iagent-spec-verify` 做一致性验证，结论 FAIL 时不进入归档出口。已归档变更先复制为 `update-<原名>-<YYYYMMDD>`，原归档目录保持不动
- `src/core/profiles.ts` 新增 `DEPS['spec-update'] = ['spec-apply','spec-verify','test','debug']`（随装补全，委派面与依赖面一致）；`src/core/legacy-migration.ts` 的 `LEGACY_WORKFLOW_ID_MAP` 登记同名透传条目以维持「映射目标集合 == 注册表指令 id 集」不变量
- `iagent-debug` description 补反向排歧句（NOT for 已实现变更的提案修订，改用 `iagent-spec-update`），仅改路由描述、不改行为
- 新增 `test/spec-update-skill.test.ts`（27 用例：注册与派生形态 / 旧标识映射表对齐 / 前置阻断 / 复活复制 / 双轨根因 / 破坏性门 / 改写与回滚 / 能力对比 / 四环节顺序与回执 / 依赖注入一致）；`test/profiles.test.ts` 补 `spec-update` 注入断言

### Changed

- 技能与指令总数 22 → 23，既有计数断言同步（templates / template-derivation / template-consistency / skills-parity / commands / config-command / validate-update / generation / uninstall-show / legacy-migration；只改计数与固定文案，不改测试语义）
- 新增技能不进入 `DEFAULT_WORKFLOWS` 与 `WORKFLOW_PROTOCOLS`，默认安装集规模不变；门白名单仍为 5 类
- `CONDITIONAL_DELEGATIONS` 登记 `spec-update: ['debug']`（宿主运行时表 + 测试镜像表 `test/command-reference-refs.test.ts`）：Pi 嵌套派发在缺 `debug` 时走正文声明的「根因未定位」降级路径（WARN）而非能力阻断，`spec-apply` / `spec-verify` / `test` 保持无条件必需委派
- `AGENTS.md` 新增「决策编号分域」约定：探索决策 `D<n>` 与设计决策建议 `DD<n>` 不得同形，跨文档引用须写明 `(探索 D<n>)` / `(设计 DD<n>)`；已归档变更只读，不得为改编号回写 `archive/`

## [4.13.0] - 2026-11-14

### Added

- 三父编排技能（`iagent-workflow` / `iagent-auto-workflow` / `iagent-debug`）实现后链路统一强制化（能力规格 `workflow-implementation-chain`）：实现后测试调用为显式强制子阶段（`iagent-test` 不可用 → strict 阻断并报告、`testGate.autoGenerate=false` → 显式 degraded 留痕 + WARN，MUST NOT 表述为「已测试」；`spec-apply` Step 8.11 旧「WARN 继续」口径同步收紧）；实现后 review 环节（实现验证桥通过后、归档门前内联 `iagent-review`，报告落盘 `.openspec-tmp/pipeline-<change>/review-report.md` 并纳入归档就绪检查，P0/P1 回修复循环共用 ≤3 预算、未收束不进归档门、P2 记录不阻断、无代码改动 `not-applicable` 直通）；auto-workflow Phase 5 归档确认门（⛔ GATE：呈现实现摘要 + 三类证据 + 测试结果 + review 结论，用户确认功能完成后再归档，拒绝/含糊 = 返回实现阶段、不提供「跳过归档」选项，协议层 `AUTO_ARCHIVE_PHASE` 声明 `archive-confirmation` 阻塞门）
- 三模板 `skillDelegation([...])` 委派清单同步追加 review 条目（共享常量派生、无通配）；`CONDITIONAL_DELEGATIONS`（宿主运行时表 + 测试本地表）补 review 条件委派；workflow 新增 `references/review-protocol.md` 细则下沉、debug 细则并入 `references/gates-and-rules.md`
- 新增 `test/workflow-implementation-chain.test.ts`（19 用例：委派白名单 / 归档门四出口 / 测试降级二分 / review 段落 / 既有语义回归核对）

### Changed

- workflow / auto-workflow 模板 Phase 3 TodoWrite 代码块压缩为引用（清单下沉 `references/verification-protocol.md`）；debug Guardrails 末段合并压缩（行数预算 ≤500）

## [4.12.0] - 2026-11-13

### Added

- 验证链三类一致性检查点并入既有维度（不新增 D 编号，总分公式与 90% 统一阈值不变）：`spec-verify-proposal` 新增「待实现功能覆盖检查点」（What Changes → specs Requirement → tasks 承接任务逐级核查，并入 D3）与「影响面制品存在性判定 + 影响范围一致性检查」（N3/N5，并入 D2/D3，细则下沉 `references/impact-consistency.md`）；`spec-verify` Correctness 并入「实现影响面 vs 提案声明影响面对比」（N12）并显式化执行方式双语义（编排内联合并清单 vs 独立三维度 report-only）；`review` 新增变更关联检测（N17）→ 提案与实现一致性检查（N19，语义层结论与 conformance 结构层结论并列）
- 边界处置六条（BS-1..BS-6）：影响面制品缺失 → SKIP 排除分母（对齐 D10 先例）、脱节 → FAIL 逐条可定位、review 无变更关联不触发且五维度行为不变、实现越出声明影响面 → WARNING 逐条列出（结构层由 `iagent spec conformance` 硬拦）、存量 JSON-only 降级 → SKIP + WARN、「评估后不改」以 design.md 评估记录留痕

## [4.11.0] - 2026-11-12

### Added

- 前后端生成侧技能（`iagent-frontend-skill-gen` / `iagent-backend-skill-gen`）：可独立调用或由 project-init 委派执行单侧技能蒸馏；生成范围细化为前端 8 维 / 后端 6 维扫描清单，前端侧按 UI 证据产出 `.iagent/templates/frontend/` 设计模板（页面骨架 / 弹窗骨架 / 数据交换约定）
- project-init 第 11 步改为编排：具备子代理能力时并发派发两侧生成侧技能，派发失败重试一次后该侧降级内联（标注「降级路径（非并发）」）、config 注册单点串行、单侧失败隔离与汇总报告
- 蒸馏协议共享真源 `src/core/templates/skill-distill.ts`（C1-C6 自检 / 证据判定 / 产物形态，project-init 与两生成侧模板同一真源）；选装 project-init 自动注入两生成侧技能（默认安装集 8 显式 + 2 注入 = 10）

## [4.10.2] - 2026-11-11

### Fixed

- `iagent version bump --dry-run` 在显式 `--from` 基线无变更时不再抛错；错误消息使用实际基线标签（`fix-skill-contract-drift`）
- 门词汇单一源：`design-confirmation` 纳入白名单锚点；`auditGateWhitelistAlignment` 覆盖账本门 id
- 归档确认门按调用上下文分层：独立 `spec-archive` / `spec-bulk-archive` 显式豁免，父工作流仍阻塞
- 委派执行策略单一源：内联阶段不再生成 Agent 子代理指令；迁移复查保留超阈降级；生成物与 `allowedTools` 双向一致
- 指令形态的 `references/*.md` 重写为配对技能目录路径，Claude / Pi / OpenCode 指令可解析
- 模板正文移除 `AskUserQuestion` / `Task 工具` 等宿主工具名，改由生成期按宿主渲染
- `review` / `test` 接入 `.iagent/rules` 规则基线
- 清理 4 处相邻重复短语；修正文档测试计数与技能手册版本

## [4.10.1] - 2026-11-11

### Fixed

- 归档目标名冲突（同日同名 / 变更名自带日期前缀）不再阻断归档：`iagent spec archive` 在 `resolveTargetPath` 单点生成 `-2`、`-3`… 唯一化后缀（上限 99 次），预览与执行目标一致，既有归档不覆盖、不删除（`improve-archive-name-collision`）
- `spec-archive` / `spec-bulk-archive` 技能以实际归档目录为事实来源：同名冲突不再中止单变更归档、批量单元不再标 Failed；月度索引「变更名称」保留后缀、模块提取先剥离后缀

## [4.10.0] - 2026-11-11

### Added

- 新增 `codegraph-call-protocol` 能力：`codegraph_explore` 为主通道、其余具名工具为可选通道；串行调用纪律（同一时刻只发一个调用）；busy 阶梯（等待 5–10s、重试 ≤2 次后降级内置工具并 WARN）；CLI 子命令边界（仅 `status` / `unlock` / `sync`）
- 新增阶段回执落盘 `receipt-store.ts`（`.openspec-tmp/pipeline-<change>/receipts/<phase>.json`）与推进解析纯函数 `resolveNextPhase`

### Changed

- 编排器身份提示词与跨宿主委派语句改为续跑语义：`status=ok` 后在同一用户回合内继续，只有门白名单内的 5 类门是合法停点
- 续跑断言收敛为单一源 `renderContinuationContract()`，并补充回执内部化（不作为面向用户的最终消息）与停点门自检（接受类别 id 或锚点 id）
- 回执校验判定顺序固定为「能力 → 门 → 回执（门优先）」，自动重试仅当 `blockedBy` 恰为 `['invalid-receipt']`

### Fixed

- 修复阶段回执后偶发停住、需要人工确认的问题（编排器提示词曾显式授权「汇总回执后再决定推进、回退或停止」）
- 修复 CodeGraph busy 时被误判为索引不可用、以及 `codegraph search` 等不存在的 CLI 子命令导致的失败

## [4.9.0] - 2026-11-09

### Added

- 项目技能接入：`.iagent/config.yaml` 新增 `skills:` 段（`frontend` / `backend` 分组）与 `.iagent/skills/<name>.md` 载体（缺失时按生效工具回退宿主技能目录），新增 `iagent skills --json` 枚举与完整性校验（`project-skill-config`）。
- `iagent_project_init` 第 11 步技能蒸馏：按框架证据生成前后端设计 / 实现技能，C1-C6 内容完整性自检、人工域保护、自动注册与完整性报告（`project-skill-distillation`）。
- 探索 `## 项目技能基线`、handoff「技能要点」、apply / debug 回执 `skillsRead` / `skillsIncomplete` 与 `skills-not-read` / `skills-incomplete` 诊断（`project-skill-consumption`）。

### Changed

- `iagent_spec_explore` / `iagent_debug` / `iagent_spec_propose` / `iagent_spec_apply` / `iagent_workflow` / `iagent_auto_workflow` / `iagent_spec_verify` 接入项目技能基线，按 `phases` 做阶段感知加载（设计 design|both / 实现 implement|both）。

## [4.8.0] - 2026-11-09

### Added

- 实现一致性三层判定（Requirement/Scenario → 任务、勾选任务 → 产出证据、Scenario → 测试任务），新增 `iagent spec conformance` 覆盖矩阵命令与 `conformance-report.md` 证据（`spec-conformance`）。
- `iagent spec validate --conformance` 严格模式：未覆盖 Requirement / Scenario 与缺测试任务升级为 error；默认模式行为不变。
- 自动单测补齐（apply Step 8.11）与 `test-report.md` 测试证据；debug Phase 5.5 范围内测试执行（`test-evidence-gate`）。
- 规则源枚举 `iagent rules --json`、探索 / 排查起点 `## 项目规则基线`、handoff 多源 `## 规范要点` 与回执 `rulesRead` 完整性校验（`rule-baseline`）。
- `testGate.autoGenerate` 配置（默认 true）；`iagent config show` 展示生效值。

### Changed

- `iagent_spec_apply` 在测试门前后新增自动补测与实现一致性门；`iagent_spec_verify` 消费一致性与测试证据，缺失判 CRITICAL。
- `iagent_workflow` / `iagent_auto_workflow` / `iagent_debug` 归档前只读 compile / test / conformance 三类证据；debug 新增范围内测试执行。
- `iagent_test` 自动管线调用语义：接收改动文件与已覆盖 Scenario，计划门自动采用并记 WARN；独立调用保持阻塞。
- `iagent_spec_propose` 的 handoff `## 规范要点` 扩为多源，并强化可测场景的 `[代码]` / `[测试]` 任务配对。

## [4.7.0] - 2026-11-09

### Added

- 提交前自动检测 `openspec/changes/archive/` 下存在未提交制品的归档提案，候选标注「已归档」；活跃与归档同名并存分别列出，部分提交只纳入未提交部分，无 VCS 变更不列候选（`iagent_commit` / `iagent_svn_commit`）。
- SVN 归档提案的未纳管（`?`）制品经环节 2 清单确认后纳入并归文档类，其他未点名未纳管制品仍默认排除。

### Changed

- `iagent_svn_commit` 移除知识库推送（环节 3 / 执行阶段第 6 步），确认体系由四环节收敛为三环节（提交范围 → 清单与描述 → 最终确认）。
- 三类提交说明统一「对象 + 改动」规范；文档类禁止「更新文档 / 修改文档 / 更新提案」等泛化表述（SVN 与 Git 两侧一致）。
- 归档提案溯源尾行使用去掉日期前缀的变更名（`2026-11-08-add-x` → `提案: add-x`）。
- `commit-push-skill` 规格同步：修正「点名已归档提案报错」为「归档提案正常处理」，移除知识库推送 Requirement。

### Removed

- `iagent_svn_commit` 的 llm-wiki 知识库推送能力；需要推送时请改用独立工具。

## [4.6.0] - 2026-11-08

### Added

- tasks.md 追溯引用新增 `scenario-ref-missing-context` / `ambiguous-scenario-ref` 两类 fail-safe 诊断；`--partial` 起草期一并降级为 `pending-ref` warning。
- 新增 `src/core/spec/parser/reference-resolver.ts`：场景叶子名判定与同任务 Spec Ref 补全（纯函数、无 I/O）。

### Changed

- `Scenario Ref` 规范形态改为场景叶子名（`Spec Ref` 两段 + `Scenario Ref: <Scenario>`），消除与 Spec Ref 重复的路径前缀；历史全路径 / HTML 注释式 / 一行双引用继续兼容。
- `TASKS_TEMPLATE`、`spec-propose`、`spec-verify-proposal` 同步新形态与诊断说明；格式真源保持单点。
- `matchesScenarioRef` 移除「裸场景名全局相等」兜底，改为按同一任务 Spec Ref 绑定，避免跨 Requirement / capability 误匹配。

## [4.5.0] - 2026-11-08

### Added

- `propose` / `apply` 改为主 agent 内联：单 agent 分批（同 `group` 聚单元、批内并行只读、写同一文件串行），进度落盘 `apply-progress.md`；`apply.concurrency` 语义改为每批单元数。
- `migration` Phase 3 同步内联；上下文阈值（300 文件 / 15k 行）保留为唯一子代理降级逃生口。

### Changed

- 全部编排阶段默认内联；仅 `spec-bulk-archive` 内部并行单元保留子代理（≤3）。
- `propose` / `apply` 进入兼容窗 `['inline','subagent']`，`subagent` 回执记 deprecation WARN；inline 阶段移除 `delegate` 能力要求。
- `workflow` / `auto-workflow` / `debug` 的 `allowedTools` 移除 `Agent` / `Task`；`migration` 仅阈值降级保留。

## [4.4.0] - 2026-11-08

### Added

- 归档索引分片：新增月度索引 `openspec/changes/archive/ARCHIVE-INDEX-YYYY-MM.md`（当月归档条目 + 当月模块统计），根入口 `openspec/changes/archive/ARCHIVE-INDEX.md` 保留为月份导航 + 全局模块统计的入口。

### Changed

- `spec-archive` Step 7 与 `spec-bulk-archive` Step 10 改为月度纯追加 + 根入口单点更新：月份取归档目录名 `YYYY-MM-DD-` 前缀前 7 位（不读本地时间、不做时区换算）；任何索引文件 MUST NOT 全量重建；月度索引缺失按标准结构创建，损坏时保留原文 + 最小追加 + WARN；根入口只更新缺失月份链接与确定性重算的全局统计；失败/跳过变更不入索引。
- `workflow` / `auto-workflow` 的归档阶段索引表述同步为「根入口 + 月度索引」，`debug` 保持不写索引。
- 一次性历史迁移：既有 45 条归档条目按归档日期拆入 2026-09（17）/ 2026-10（18）/ 2026-11（10）三个月度文件，条目文本逐字保留，根入口改写为入口形态。

## [4.3.0] - 2026-11-08

### Changed

- 编排执行方式分级反转：`verify` / `archive` / `debug fix` / `migration source-scan` 与迁移 Phase 4 复查改为主 agent 内联；`propose` / `apply` / `spec-bulk-archive` 并行单元保留子代理。
- 验证内联契约：单轮内联、固定清单（D1-D10 + B1-B7）、每条结论带 `文件:行` 或章节锚点、无证据不计分、报告落盘 `.openspec-tmp/pipeline-<change>/verify-report.md`、FAIL 同上下文按 `fixDiff` 重跑（≤3）。
- 阶段协议兼容窗：`verify` / `archive` / `fix` / `migration` 的 `execution.allowed` 为 `['inline','subagent']`（旧 `subagent` 回执记 deprecation WARN，下个 major 收紧）；inline 阶段移除 `delegate`；`VERIFY_PHASE.independence` 改 `self-allowed`。
- migration 上下文阈值降级：计划读取文件数 > 300 或制品总行数 > 15k → 降级子代理 + WARN；Phase 3 实现保留子代理（apply 语义）。

## [4.2.0] - 2026-11-08

### Added

- 探索纸迹三项校验（Decisions / 术语表 / ADR 的存在性或固定字面量「无」）并入既有流程最终确认门，结果记入回执 `paperTrailStatus`（`complete` / `incomplete` / `skipped`）；不新增确认门。
- `exploration.md` 新增 `## 硬约束` 段，逐条记录不可改写片段并带 `source: D<n>`；handoff 包新增并列节 `## 硬约束`，消费方（verify / apply / archive）只读复用。
- 决策可追溯链路：探索 Decisions 使用稳定 `D<n>`，specs / design 在约束处标注 `(D<n>)`，`[测试]` 任务覆盖相关硬约束。
- `debug` 排查期补齐术语冲突检测、ADR 三条件判定与边界场景构造（下沉 `references/grill-discipline.md`）。

### Changed

- 消除 grill 口径矛盾：改写为「收敛深度不限，批量轮数受 ≤2 批规则约束（澄清门不计入流程级门预算）」，并同步主规格与回归断言。
- 统一六处 `CONTEXT.md` 写入者为「先读后写 + 同名冲突显式裁决」；归档类写入者只同步 `exploration.md` 术语表，禁止从制品正文反向抽取。
- 批量归档 a.5 并行写入串行化，避免同一 `CONTEXT.md` 丢失更新。
- `spec-verify` 只读消费 handoff 包且不追加 `## 阶段结论`（无 `Write` 权限）；阶段结论仅由 apply / archive 追加。

## [4.1.0] - 2026-11-08

### Added

- 新增 `iagent spec fingerprint --change <name> [--json]`：按与 handoff 包一致的算法复算制品内容指纹（排序后单换行连接、末尾无换行），并支持 bash / PowerShell 三级参数补全。
- 阶段回执新增 `executionMode` / `independence` / `usage` / `readScope` / `dependsOn` / `contextReplay`；`PhaseSpec.execution` 声明阶段允许的执行方式，`evaluatePhaseTransition` 据此校验。
- handoff 包新增 `## 制品清单`（路径 / 大小 / sha256 / 章节锚点），子代理按锚点增量读取并回执 `readScope`。

### Changed

- 分级执行：探索与 debug investigate / verify-close 内联；propose / apply / archive / fix 与 `iagent_test` 子阶段经子代理；只读验证允许内联但须非作者（`independence=independent`）+ 检查清单；inline 阶段不要求 `delegate`。
- 修复后复验改为增量新代理（`fixDiff` + 上轮 `reportPath`），禁止以 resume 重放上下文充当复验；proposal-review 串联 verify-proposal 报告并标 `dependsOn`。
- `## 阶段结论` 扩为 5 列（含 `tokens`，不可得填 `—`）；模板同步 `residual` 清单与读取范围。

## [4.0.1] - 2026-11-08

### Changed

- 需求文档生成改为评审导向：新增评审摘要（结论 / 范围 / Top3 风险 / 待拍板问题 / 评审要点建议 / 待确认计数）、需求拆解的「验收标准」「来源」列、7.6 风险与 7.7 待确认集中表、结构化评审记录与生成元信息块。
- 目标文档已存在时保护人工域（`## 基本信息` 已填值 + `## 八、评审记录` 全文）并就地增量对齐，替代静默覆盖；人工域解析失败不写入并报错。
- 伪代码降噪：仅当表格或流程图无法表达判定逻辑时使用，上限降为 ≤2 块/文档、≤12 行/块。
- 同步 `workflow-suite-skills` 能力规格：废止「八章节 / 伪代码规则保持不变」表述，明确 DDL 提取规则保持不变。

## [4.0.0] - 2026-11-08

### Changed

- **BREAKING —— 委派续跑**：Claude 交互阶段（`spec-explore`）保留 `Skill` 内联；自动阶段（`spec-propose` / `spec-verify-proposal` / `proposal-review` / `test` / `spec-apply` / `spec-verify` / `spec-archive`）改用**前台 Agent 子代理**。父编排在 `status=ok` 且回执校验通过后**在同一用户回合内**继续下一阶段；只有门白名单内的确认门是合法停点。`workflow` / `auto-workflow` / `debug` 同步接入。
- **子代理数据共享与 token 预算**：新增 Stage Envelope（路径 + 结构化字段，不内联制品正文/完整 SKILL.md）与 Stage Receipt（≤40 行 / ≤2KB）；handoff 包每节 ≤120 行；blocked 用 `blockedGate` / `blockedReason` + `resume=true` 幂等恢复；禁止后台 Agent 与同制品重复全量读取。
- **auto-workflow 门账本双条件**：仅在流程基准确认 **且** 验证 PASS + 深度复查收束后写入 `design-confirmation`；未满足不写、不传 `gate-skip` 并暂停。
- **workflow 实现 + 测试桥**：由五出口收缩为三出口（确认 / 修改 / 拒绝）；移除「仅生成文档」出口。
- **跨宿主**：OpenCode / Pi / Codex 保持既有委派机制，统一注入续跑契约；Codex 仍为显式 degraded 本地执行。

### Removed

- **BREAKING —— 需求文档桥与状态整体移除**：删除 `workflow` Phase 3.5/3.5.1、`auto-workflow` Phase 3、`debug` 7.3 的生成桥与状态持久化；删除 `RequirementDocStatus` / `RequirementDocStatus` helper / `Receipt.requirementDocStatus` / `requirement-doc-bridge` 门与白名单锚点；删除 `spec-archive` / `spec-bulk-archive` 的需求文档只读报告；删除 `DEPS` 与三父流程 `allowedTools` 中的 `requirement-doc`。`iagent-requirement-doc` 仅保留独立 / 手工调用，不再随三父流程自动注入安装。
- 历史变更中的 `需求文档.md` 与 `## 需求文档状态` 段原样保留；归档不读取、不报告、不生成、不迁出。

### Added

- `Receipt` 可选字段 `blockedGate` / `blockedReason` / `resumeHint` / `reportPath` / `reviewSummary`（不进入 `DEFAULT_RECEIPT_FIELDS`，出现时校验）；token 预算常量 `STAGE_*` / `HANDOFF_PACK_SECTION_MAX_LINES`。
- `test/stage-continuation.test.ts` 覆盖交互/自动阶段、续跑契约、回执校验、token 预算、模板移除与 internal test 续跑。

## [3.3.0] - 2026-11-03

### Fixed

- **`iagent version bump` 的同名选项被父命令吞掉**：`--level` / `--from` / `--json` 同时定义在
  `version` 与 `version bump` 上，Commander 把子命令名之后的同名选项解析到父命令，导致
  `version bump --level minor` 静默退化为自动判定、`--json` 也不生效。现由 `bump` 的 action
  显式合并父级 opts（子级优先），并补 3 条 CLI 回归用例（`--level` / `--from` / 父命令未回归）。
- **`ARCHIVE-INDEX.md` 两条归档记录错位**：`improve-template-dual-layer-optimization`（2026-10-10）
  与 `improve-artifact-full-json-primary`（2026-10-12）曾被追加在「模块统计」之后形成孤立表块，
  现移入归档变更列表的时间序位置，孤立块删除。
- **`workflow-suite-skills` 规范场景重名**：`白名单无幽灵条目` 在两个 Requirement 下同名，
  后者改名为 `白名单无幽灵条目（auto-workflow 委派授权）`，消除场景名冲突。
- **handoff 包 `sourceFingerprint` 派生规则缺失**：`iagent_spec_propose` 的 5.5 节现显式声明
  唯一派生算法（排序后的 `<相对路径>:<sha256>` 连接串再取 sha256 前 16 字符）与参考实现命令，
  消费方据此可确定性复算，避免每阶段无据 WARN。

### Added

- **门账本（gate ledger）与阶段回执确认门字段**：新增 `src/core/host-orchestration/gate-ledger.ts`
  （`gateLedgerPath` 确定性派生 `.openspec-tmp/pipeline-<change>/handoff-pack.md`、`parseGateLedger`
  跳过表头/分隔行、`renderGateLedgerEntry` 拒绝父级阶段门 id、`resolveGateLedgerConfirmation`
  以回执为上游真源）；`Receipt.confirmedGates` 为可选字段（**不进入** `DEFAULT_RECEIPT_FIELDS`，
  缺失即无账本、门照常触发），`validateReceipt` 校验其形状与取值域（`GATE_SKIP_IDS`），
  非法即 `invalid-receipt` 阻断推进。
- handoff 包新增并列段 `## 已确认门`（不计入六节、不改变 `## 阶段结论` 只追加语义），
  spec-apply / spec-verify / spec-archive 只读复用。
- **`iagent spec validate` 起草期模式**：新增 `--partial`（缺失制品记 `incomplete` 而非 `error`，
  支持 specs / design / tasks 并行起草）与 `--artifact <id>`（单制品校验；未知 id 返回
  `valid:false` 并列出合法 id、退出码 1）；strict 模式保留全量终检语义，新增 `missing-specs`
  诊断并**带 `skip_specs` 豁免**（与既有 `missing-design` 同口径）。
- **Spec Ref 多形态解析**：`tasks.md` 的 `Spec Ref` / `Scenario Ref` 规范形态为
  `capability / Requirement` 与 `capability / Requirement / Scenario`，解析器同时兼容
  `- 字段：` 行式、`<!-- 字段: ... -->` HTML 注释式、`→` 箭头 + `Requirement:` / `Scenario:`
  标签与一行双引用；`TASKS_TEMPLATE` 补规范示例。
- **CLI JSON 契约补齐**：`instructions apply --json` 与 `status --json` 返回
  `planningHome` / `artifactPaths`，并新增 `artifacts` / `applyRequires` / `isPlanningComplete`；
  `instructions <id>.resolvedOutputPath` 的 specs 路径改为**可直接写入的目录**（不再是 glob 字面量）。
- **追溯诊断细分**：新增 `spec-ref-missing-requirement`（含「缺少 Requirement」提示）/
  `scenario-ref-missing-scenario` / `pending-ref`（`--partial` 且 specs 未完成时降级为 warning）。

### Changed

- **workflow 交付桥合并**：原 Phase 3.5 需求文档桥并入「实现 + 测试桥」，一次呈现「提案摘要 +
  验证评分 + 深度复查结论 + 实现方案 + 测试计划预告 + 是否生成需求文档」，五出口为
  确认（实现 + 生成文档）/ 确认（仅实现）/ **仅生成文档（停在规划边界）** / 修改 / 拒绝；
  `WORKFLOW_PROTOCOLS.workflow` 的 VERIFY 退回无门（文档选项由 APPLY 的 `implementation-bridge`
  承载），`requirement-doc-bridge` 锚点与 `PHASE_GATE_CATEGORY` 保留给 auto-workflow / debug，
  5 类白名单与锚点集合逐字不变。
- **auto-workflow 保留文档桥为唯一门并接账本**：桥收束后写 `design-confirmation`、
  委派前校验存在，`gate-skip` 主通道 + 账本兜底，两者皆缺时设计门照常触发。
- **spec-apply 门承载三级降级链**：`gate-skip`（主通道，权威）→ handoff 包门账本（兜底，
  记 WARN「使用了门账本兜底通道」）→ 两者皆缺时 Step 5.5 照常执行；账本与回执不一致视为未确认。
- `APPLY_PHASE.handoff` 新增 `confirmedGates`；`DELEGATION_PARAMETERS` 仅加注释声明账本通道
  （MUST NOT 新增第三参数键）
- **`design` 改为可选制品**：`tasks.requires` 由 `['specs','design']` 改为 `['specs','design?']`，
  `design` 仅在存在时校验、不参与 `isPlanningComplete` 与必需闭包；`getBuildOrder` 只按必需依赖
  排序，`missingDeps` 只含必需依赖，`previewArchive` 排除可选制品。
- **spec-propose 起草循环收敛**：改由 `instructions apply` 初检 → 每制品 `instructions <id>` →
  `instructions apply` 终检驱动，去除独立 `status --json` 调用与每制品重复调用。
- **模板路径字段去耦**：删除 6 个模板中不存在的 `actionContext` 引用（含 workspace 范围
  IMPORTANT 句），`grep -rn actionContext src/` 归零；修正 `formatValidationResult` 的字面
  `\n`，文本校验报告正确换行。
- **debug 双轨入口与门合并（D7 / D6 / U7 / U9）**：Phase 1 新增**复现契约** ——
  `reproductionStatus`（`reproduced` / `not-reproduced` / `intermittent` / `static-only`）与
  `evidenceType`（`failing-test` / `manual-steps` / `log-trace` / `static-proof` / `review-finding`）；
  **复现优先仍是默认轨道**（「复现步骤 Repro」维与 `reproductionStatus` 联合判定，无法判定 → 复现优先），
  证据优先仅在无复现条件且具备 `文件:行` / 日志 / 测试硬证据时启用（`intermittent` 须 ≥ 1 条可重复证据），
  两轨均无硬证据时只报告候选、不修复；变更归属判定**前移**到 2.4 之前，2.4 扩为「诊断 + 方案」
  **单次确认包**，4.0 降级为**回退路径**条件门（仅多方案触发），概览「每次修复后询问」降级为
  **非阻塞提示**（N35 自造门），Guardrails 三行按双轨 / 合并包口径改写
- **debug 门合并的协议与规范同步**：`DEBUG_INVESTIGATE.handoff` 追加 `fixDecision`（既有四项顺序不变），
  `DEBUG_FIX` 门声明与 `protocol.ts` 的 `GATE_WHITELIST` / `GATE_WHITELIST_ANCHORS` /
  `PHASE_GATE_CATEGORY` **零改动**（5 类白名单与锚点集合逐字不变）；同步 `workflow-suite-skills` 的
  「debug 强制复现与根因确认门」（20 Scenario）与「debug 修复方案确认与回归测试职责」（9 Scenario）
  及 `host-orchestration` 的「debug host protocol 拆分 fix 与 verify-close」（9 Scenario）。

## [3.2.0] - 2026-11-02

### Added

- `CommandLayout` 新增 `'skills-only'` 布局并配置给 `codex`：技能正文中的已知 `/iagent:<id>`
  在 Codex 产物中改写为宿主原生技能引用 `$iagent-<id>`；`layout === undefined` 仍原样返回
  （兼容既有单测）。
- 新增 `src/core/command-generation/host-refs.ts`，作为 `normalizeHostSkillRefs` 的单一实现
  （generator / opencode-v2 / pi-native 共用）。
- 新增 `src/core/command-generation/adapters/inject-args.ts`，作为 Pi / OpenCode 参数占位符
  注入的共享实现（围栏代码块感知 + 中英 Input 段 + 幂等跳过）。
- OpenCode / Pi 阶段 worker agent 正文新增技能规程加载引导（`skill` 工具 / `read SKILL.md`）；
  `scanReconcileOrphans` 扩展为同时扫描 `.opencode/agents/`。

### Changed

- `generateSkillContent` 无条件对 `description`、`compatibility`、`instructions` 与
  `references[].content` 执行 `iagent_<id>` → `iagent-<id>` 归一化（不再依赖 `hostId`）。
- `init` / `update` / `generate` 对 `references/*.md` 同步执行指令引用改写；`update` 在
  `SKILL.md` 手改跳过时不再覆盖该技能 `references/`。
- `init` / `update` 向 `adaptSkillContentForHost` 显式传入按生效集计算的 `orchestration`，
  使编排注入面遵循 `workflows` 裁剪。
- OpenCode worker 权限改为最小权限：仅含 `Write` / `Edit` 的阶段授予 `edit`，全员补
  `question`；`description` 先归一化再 YAML 转义。
- Codex 能力档案与 `README.md` 口径统一为 `$iagent-<id>`（`capabilities` 仍不含
  `delegate` / `gate`）。

### Fixed

- 修复 Pi / OpenCode 指令适配器在中文模板下丢失 `$ARGUMENTS` 注入（12/20 指令参数丢失），
  以及 `spec-bulk-archive` 无参指令被误注入的问题。
- 修复 OpenCode V2 `Bash(git <subcmd>:*)` 权限全部漏提（`collectShellPrefixes` 不支持
  含空格的子命令前缀）。
- 修复 `iagent uninstall` 无法清理 `.opencode/opencode.jsonc`（行注释正则截断 `$schema`
  中的 `https://`）。
- 修复 `references/*.md` 完全绕过指令引用改写与技能 ID 归一化。
- 修复模板正文硬编码 `.claude/skills/` 路径与 `经 Skill 工具` 等 Claude 专属措辞。
- 修复 `deriveCommandContent` 裁剪边界越界：`spec-explore` 指令版重复 `Input` 段、
  `spec-archive` 丢失归档标签白名单防护句、`spec-propose` 丢失探索文件扫描步骤。
- 清理 4 个模板残留的废弃 `metadata.version` 字段。
- 修复 OpenCode `.opencode/agents/` 缺少 orphan agent 清理与 reconcile 扫描。

## [3.1.0] - 2026-11-01

### Added

- 新增 `iagent version` / `iagent version bump`：以「同版本 tag 或引入当前版本号的提交」为基线，
  读取基线之后的提交、Git diff 与 `CHANGELOG.md` 的 `[Unreleased]`，按实际实现影响面判定
  major / minor / patch，并写回 `package.json`、归档变更日志、同步 README 版本示例。
- 版本判定纯函数层 `src/core/version-bump.ts`（提交 / 文件 / 注册表 / CHANGELOG 四类信号，
  冲突取较大者）与 `test/version-bump.test.ts`（25 用例，含临时 Git 仓库端到端）。

### Changed

- `AGENTS.md` 版本号守则由人工查表改为「命令判定 + 信号表」：提交正文的
  `Release-Level: major|minor|patch` 可显式声明等级，与自动信号冲突时取较大者；
  `README.md` 补充判定规则与命令用法。
- `src/commands/completion.ts` 补全表新增 `version` 与 `bump` 子命令。

### Fixed

- 修复 npm 全局安装后 `iagent` 命令不可用（`package.json` 的 `bin` 路径指向不存在的入口）。

## [3.0.0] - 2026-11-01

### BREAKING

- **编译检查配置载体迁移**：`compileCheck` 只在 `.iagent/config.yaml` 生效；`openspec/config.yaml`
  的同名段与 `apply.incrementalCheck` 不再被读取（仅输出一次 WARN 指向迁移目标）。
  缺省语义固定为「启用」（`enabled: true`），「默认禁用」表述已删除。
- **默认安装集 9 → 8**：`DEPS` 移除 `spec-archive` / `spec-bulk-archive ⇒ requirement-doc`，
  未配置 `workflows` 的项目默认安装由 9 项降为 8 项（不再随装 `requirement-doc`）；
  `workflow` / `auto-workflow` 显式声明该依赖，其安装集不变。
- **归档能力收缩**：归档不再生成、不就地增量对齐、不迁出 `openspec/devdocs/` 需求文档；
  `需求文档.md` 随变更目录留在 `archive/` 内，归档只报告存在性；两个归档技能不再委派
  `iagent_requirement_doc`（`allowed-tools` 取值随之变化，退出宿主编排派生面）。
- **编译门收紧**：`spec-apply` Step 8 删除会话级跳过出口（`[3] 跳过并记录警告` 与
  「跳过检查并归档」），终态只允许 `pass` / `not-applicable` / `disabled`（仅配置）/ `fail`；
  自动修复 `maxRetries`（默认 3）耗尽后暂停，不进入测试门、不建议归档。

### Added

- `.iagent/config.yaml` 新增 `compileCheck` 段（`enabled` / `command` / `timeoutMs` /
  `incremental` / `autoFix` / `maxRetries`），默认值单一源在 `src/core/project-config.ts`；
  `iagent config show` 展示生效值、来源（用户配置 / 默认值 / 含回退字段）与逐字段回退 WARN。
- 编译证据契约：`.openspec-tmp/pipeline-<change-name>/compile-report.md`（九字段表格 +
  `**summary**:` 汇总行）与 handoff 包 `## 阶段结论` 的 `compile` 行；由 `spec-apply` 产出，
  `workflow` / `auto-workflow` 只读消费（父流程不执行编译、不扩张编译权限）。
- `spec-apply` 的 Step 8 细则下沉 `references/compile-check.md`（描述符探测矩阵、命令构造、
  monorepo 归组去重、证据模板、终态判定表），主 SKILL 保持 ≤500 行。
- 归档收尾清理流程级工作区 `.openspec-tmp/pipeline-<change-name>/`（单变更与批量单元成功时清理；
  失败 / 跳过单元保留供诊断；清理失败仅 WARN，不阻断归档）。

### Changed

- `compileCheck.incremental`（默认 true）成为批后增量检查唯一开关，复用收尾全量同一命令；
  `apply.incrementalCheck` 的语义收敛至该字段。
- `spec-apply` 的变更范围识别改为降级链（`tasks.md` 产出 → `git diff` 含未跟踪 → 状态 JSON 的
  `contextFiles` / `changeRoot`），不再依赖不存在的 `allowedEditRoots`；Step 2 的 workspace 护栏同步放宽。
- `ARCHIVE-INDEX.md` 改为纯追加：结构损坏时保留原文 + 仅追加本批最小条目 + WARN，不再全量重建；
  两个归档技能补「归档只读」护栏（整目录移动不属于改写）。
- `debug` Phase 5 的编译检查载体与缺省语义对齐（`.iagent/config.yaml`、缺省启用），并声明
  `command` / `timeoutMs` / `maxRetries` / `autoFix` / `incremental` 仅约束 `spec-apply`。
- 归档类技能退出宿主编排派生面（无 `Skill(...)` 条目 ⇒ 不注入编排段、不生成 `allowed_subagents`），
  委派技能回归锁由 9 个收敛为 7 个。

### Fixed

- 修复「编译检查标强制却存在三条跳过通道」的根因：终态改为可机器校验的证据文件，
  父流程就绪检查读证据而非自由文本报告。
- 修复 `spec-apply` 8.3 解析不存在字段、8.4 固化本仓库命令、`apply.incrementalCheck`
  有配置无步骤三处脱节。
- 修复归档侧缺少「归档只读」护栏、`ARCHIVE-INDEX.md` 损坏时全量重建的问题。

## [2.1.0] - 2026-11-01

### Added

- **技能委派条目 canonical 化（M1，P0）**：`skillDelegation()` 输出由裸名
  `Skill(<name>)` 改为 `Skill(iagent-<workflowId>)`（与技能目录名 / frontmatter `name`
  逐字一致）；入参仍接受裸名（`spec_apply` / `spec-apply` 等价），内置归一化。修复
  「技能间每次委派都触发宿主权限审批」的权限层主因；不双写、不通配。
- **委托模式双轴词汇单一源（M2，P0）**：新增 `src/core/host-orchestration/delegation-contract.ts`
  （叶依赖）——轴一 `mode=interactive|delegated`（执行归属），轴二 `gate-skip=<gate-id>`
  （门承载，当前唯一 `design-confirmation`）。`auto-mode=true` **仅**映射门承载轴
  （≡ `gate-skip=design-confirmation`），不再被声明为 `mode=delegated` 的等价别名；
  未知 gate id / 未知参数键（含 `gate-policy=`）忽略并记 WARN。
- **运行表面（surface）维度（M3，P1）**：`negotiateCapabilities` 支持
  `interactive-ui` / `interactive-cli` / `headless`；headless 下 `gate` 不可用并写 notes。
  `evaluatePhaseTransition` 消费缺失 `gate` 能力：条件门记录决策并继续并记 WARN，
  不可豁免门以 `status=blocked` 回执中止。第三形参保持「能力数组或选项对象」联合，
  既有位置化调用不变。
- **Codex 显式 degraded 档案（M4，P0）**：`HostId` 增 `codex`；
  `negotiationForHost('codex')` 返回 degraded 协商结果（不再 `null`），产物显式声明
  「本地执行，不构成委派」；`init` / `update` 输出 codex degraded 诊断。
- **OpenCode 权限翻译完整性（M5，P1）**：`permissions` 补齐 `shell`（按
  `Bash(<cmd>:*)` 前缀派生，动作名与资源语法以 OpenCode V2 Permissions 文档核实）、
  worker 的 `skill`（自身 + 实际委派目标）与条件 `subagent`（仅派发型阶段）；
  MCP 缺口进入诊断 WARN；规则合并保持幂等且保留用户规则。
- **Pi 门声明收窄（M6，P1）**：Pi strict 的 `gate` 显式限定为**阻塞回执形态**
  （非交互式门工具），notes 与 `pi-native.ts` 诊断措辞对齐；`tools` 保持 7 个内置名不变。
- **编排注入面按模板派生（D9）**：新增纯函数 `deriveOrchestrationDelegations()`；
  `ORCHESTRATING_WORKFLOW_IDS` / `ORCHESTRATION_DELEGATIONS` 改由模板 `Skill(...)`
  派生（覆盖 9 个委派技能），`DELEGATION_PARAMETERS` 显式声明委派参数；
  `CONDITIONAL_DELEGATIONS` 增列 `project-init → feature-doc`。
- **协议与模板对齐（D8）**：`auto-workflow` 的 APPLY / ARCHIVE 阶段不再声明阻塞门，
  VERIFY 阶段显式声明 `requirement-doc-bridge`；`workflow` 的 verify 与 `debug` 的
  `verify-close` 同声明该门；白名单仍为 5 类（`requirement-doc-bridge` 挂在
  `requirement-clarification` 锚点下）。
- `docs/host-permission-verification.md`：Claude UI / CLI / headless 手工验证清单
  （含权限姿态记录规则与「bypassPermissions 下无弹窗不构成证据」判定准则）。

### Changed

- `spec-propose` / `spec-apply` / `spec-explore` / `workflow` / `auto-workflow`
  模板正文插值引用双轴词汇；编排器委派 apply 改传 `gate-skip=design-confirmation`
  （`auto-mode=true` 为兼容等价写法）；`spec-explore` 的 `Input` 补齐模式与回执契约。
- 回归锁同步 canonical 形态（`allowed-tools` / `command-reference-refs` /
  `template-consistency` / `tool-whitelist-constants` / `host-orchestration` /
  `artifact-dataflow` / `project-init-scan` 等）。
- 文档与能力记忆同步：`AGENTS.md` 守则 2、`openspec/CONTEXT.md` 术语、
  `docs/skills-manual.md`、`docs/migration-guide.md`；旧裸名结论标注
  「已过时（由本变更取代）」并保留历史。

### Fixed

- 修复「`auto-mode` 仍要求二次确认 / `delegated` 可跳过」的语义根因：权限层
  （canonical 条目）与语义层（双轴词汇）分开修复，验收可区分两类停止点。
- 修复 Codex 静默伪 strict（`negotiationForHost → null`）与 headless 伪可交互 gate。
- 修复 OpenCode 权限只翻译 `skill` / `subagent` 导致 worker 委派面与命令面缺失。

## [2.0.0] - 2026-10-26

### BREAKING

- 移除 `iagent spec reindex` 子命令与跨变更 SQLite 索引能力（`sqlite-cross-change-index` 整体退役）：
  索引模块 / 命令与全部索引辅助 / `init` 建库段 / 归档索引重建步骤 / shell 补全候选一并删除，
  `sql.js` 依赖移除；历史 `index.db` 不由本工具删除（清理指引见 `docs/upgrade-guide.md`）
- 扫描基线产物升级为 v2（`limits` 改为 `hit` / `detail` / `reasons` / `softTimeout` / `skipped`）：
  删除目录深度与文件数上限，有界性改由「固定忽略清单 + `.gitignore`/自定义 ignore + 30s 软超时」承担；
  v1 基线仍可只读解析（读取侧按 `version` 分支），`iagent init` 写入恒为 v2
- `openspec/changes/**` 提案制品纳入版本控制（`.gitignore` 规则链 `openspec/*` → `!openspec/changes/`
  → 逐个排除缓存目录）；`openspec/specs/**` / `explorations/**` / `config.yaml` 等仓库级产物仍保持忽略
- CodeGraph 探测不再绑定单一工具名（MCP 具名工具 → 时效横幅 → CLI `status --json` 三通道），
  锁阶梯读 `.codegraph/writer.pid`；daemon 存活时不再显式 `sync` / `unlock`

### Added

- 扫描跳过分类统计（`limits.skipped` 的 `ignored` / `timeout` / `unreadable`）与终端报告「跳过」段；
  新增 `IAGENT_SCAN_SOFT_TIMEOUT_MS` 与 `iagent init --no-scan-ignore` 注入 / 逃生路径
- 新模块 `src/core/scan-ignore.ts`（忽略规则解析，fail-open）与
  `src/core/templates/codegraph-protocol.ts`（探测顺序 + 锁阶梯单一源）
- `CODEGRAPH_CLI` 白名单常量；`spec-archive` / `spec-bulk-archive` / `spec-explore` / `debug` /
  `project-init` 引用 CLI 条目（`migration` 仅两通道、不持 CLI 权限）
- 确认门白名单 `GATE_WHITELIST`（5 类 + `anchors` + `conditional`）与「MUST NOT 请求确认」负向清单；
  `workflow` 四处阶段委派点补直通句
- Git 侧提案制品纳管：`commit` 按固定清单精确暂存并加尾行 `提案: <change-name>`；
  `spec-apply` 收尾提示暂存（不自动提交）
- debug 修复循环按 bug 派发子代理（四列回执 + EXIT GUARD）；变更级 handoff 包
  `.openspec-tmp/pipeline-<change-name>/handoff-pack.md`（propose 产出，verify/apply/archive 只读并追加阶段结论）

### Changed

- 调用类白名单条目统一经 `tool-whitelist.ts` 共享常量构造（MCP / CLI / 技能委派 / 子代理派发）
- `spec-apply` 的 `[测试]` 任务改为委派 `iagent_test`（不再在 apply 内另立测试规则）
- `iagent init` 提示提案制品纳管策略（只提示，不改写业务 `.gitignore`）

### Fixed

- 归档链路删除与 daemon 争锁的无条件 `codegraph sync`；锁冲突按阶梯处置，失败降级 Grep + WARN
- `sqlite3` / `reindex` / `index.db` 残留字样清理（`src/**` 与生成快照零引用，白名单限迁移说明）

## [1.0.2] - 2026-10-26

### Fixed

- 修复 Windows 下执行外部命令时出现 Node DEP0190 弃用告警（`Passing args to a child process with
  shell option true ...`）：`init` 的依赖自检与 Pi 运行时安装原先以 `spawnSync(cmd, args, { shell: true })`
  调用 npm / claude / pi 等 `.cmd` shim，现统一走 `src/core/child-process.ts` 的 `spawnCommand`
  ——Windows 上自行拼装并按 cmd.exe 规则转义命令行，其它平台不启用 shell，语义不变且不再触发告警

## [1.0.1] - 2026-10-25

### Changed

- 包元信息：`package.json` 补 `repository` / `homepage` / `bugs` 指向 GitHub 仓库，
  npm 包页面显示源码仓库与 issue 入口
- 文档：README 安装章节以 npm 全局安装（`npm install -g mi-agent-tools`）为首选方式，新增 `npx` 免安装
  试用与"从 npm 安装固定版本"的项目内依赖用法；原源码 `pnpm link --global` 顺延为方式二

## [1.0.0] - 2026-10-25

npm 公开首发版本。版本号自此重新起算为 1.0.0（此前 8.x 为内部开发期版本号，
历史记录见下方小节，不随后续发布递增）。

### Added

- 全部 20 个内置技能：`iagent_workflow` / `iagent_auto_workflow` / `iagent_debug` /
  `iagent_project_init` / `iagent_test` / `iagent_commit` / `iagent_svn_commit` / `iagent_review` /
  `iagent_feature_doc` / `iagent_requirement_doc` / `iagent_migration` / `iagent_migration_check` /
  `iagent_proposal_review` 与 7 个 `iagent_spec_*` 规格驱动技能，每条技能同时生成配套斜杠指令
- 多宿主产物生成：Claude Code（`.claude/`）、Pi（`.pi/`，含原生 agent 定义与 strict/degraded 编排）、
  Codex（`.codex/`，skills-only）、OpenCode V2（`.opencode/`，opt-in）
- CLI 11 个命令：`init` / `list` / `show` / `validate` / `update` / `generate` / `uninstall` /
  `completion` / `spec` / `config` / `--version`，含 shell 补全与 `.iagent/` 项目级配置（`config.yaml` + `rules/`）
- 宿主原生编排协议：共享阶段/回执/门/能力模型 + 宿主适配器，能力缺失时按 strict 阻断、degraded 显式降级
- Markdown-first 规格工作流：`proposal.md` / `design.md` / `specs/<capability>/spec.md` / `tasks.md`
  为唯一可编辑真源，SQLite 索引与渲染为派生能力

## [8.1.1] - 2026-10-25

### Changed

- 仓库卫生：`.github/workflows/` 解除 Git 跟踪并加入 `.gitignore` —— 工作流仅保留在本机，
  不随仓库分发或推送（`git rm -r --cached .github/workflows`）
- 文档：README 移除旧 `.venus` 品牌升级章节及其全部指引链接，按新项目使用说明改写；
  "工程保障"段由 GitHub Actions CI 描述改为本地校验链（`build` → `lint` → `test`）

## [8.1.0] - 2026-10-25

### Added

- 需求文档业务桥：`iagent_workflow`（Phase 3.5）、`iagent_auto_workflow`（Phase 3）与
  `iagent_debug`（Phase 7.3 verify-close）在提案验证 PASS **且**深度复查收束后，各展示**一次**
  "生成 / 跳过"桥；确认生成后直接非交互委派 `iagent_requirement_doc`（不再追问是否调用该技能），
  跳过后继续原流程。独立 `iagent_spec_verify_proposal` 仍只做只读验证
- 需求文档四值状态模型 `absent` / `skipped-by-user` / `generation-failed` / `generated`：
  持久写入变更 `exploration.md` 的 `## 需求文档状态` 段（字段 `requirementDocStatus`），
  经 verify → apply → archive 的 handoff 传递；`VERIFY_PHASE` / `APPLY_PHASE` / `ARCHIVE_PHASE` 与
  debug `verify-close` 回执携带同一状态。`protocol.ts` 新增
  `RequirementDocStatus` / `normalizeRequirementDocStatus` / `PERSISTED_REQUIREMENT_DOC_STATUSES` /
  `REQUIREMENT_DOC_STATUS_IO_ATTEMPTS`（语义为"失败 → 重试同一操作一次 → 停止"）
- 条件确认门：`GateSpec.condition`（首个取值 `multiple-fix-options`）与
  `PhaseTransitionInput.gateConditions`；`evaluatePhaseTransition` 在 `condition` 未声明时保持既有静态门行为，
  `gateConditions[condition] === false` 视为门不适用（跳过门确认要求），`true`/缺失视为适用（fail-safe）
- debug 宿主协议拆为 `investigate` → `fix` → `verify-close` 三阶段（仍为单一 `iagent_debug` 技能）；
  `investigate` handoff 增补 `defectChain` / `changeName`，`fix` 门绑定条件 `multiple-fix-options`
- Pi 编排阶段 agent 生成 `allowed_subagents`（= 该 workflow 的委派清单 ∩ 已安装阶段），
  声明但未安装的目标记入 `nestingGaps` 并 WARN；`CONDITIONAL_DELEGATIONS` 单点声明"正文已声明
  fallback / degraded 路径"的条件委派，无条件必需委派缺口按能力阻断

### Changed

- debug 流程：高置信根因与缺陷链路**合并为一次诊断确认包**（多候选仍先选根因再确认链路，
  拒绝 = 终止修复并输出诊断报告）；变更归属收束明确 `changeName`；新增可行修复方案数量判定 ——
  多方案必须等待确认、唯一且证据充分时说明依据后直通（数据库/schema 独立确认保留）
- debug 回归测试编写统一**委派 `iagent_test`**（测试规则唯一来源），debug 只提供缺陷链路/复现上下文并
  验收"修复前 FAIL、修复后 PASS + 异常/根因节点覆盖"；Phase 1 内联临时测试不构成回归测试；
  strict 缺委派能力阻断，仅显式 degraded 允许本地编写
- debug 白名单补 `Skill(requirement_doc)` 与 `Skill(test)` 精确条目（共享 `skillDelegation`）；
  `DEPS.debug` 补 `requirement-doc`（无条件委派随装，消除死引用）；
  `ORCHESTRATION_DELEGATIONS.debug` 补齐 `proposal-review` / `requirement-doc` / `test`
- `iagent_spec_archive` 4.8 与 `iagent_spec_bulk_archive` a.6 改为**文件存在优先 + 状态裁决缺失分支**：
  已存在（任何状态）就地增量对齐并保护人工域；缺失时 `skipped-by-user` 不生成、
  `generation-failed` 与 `generated` 仅 WARN 不重试/不重建、仅 `absent` 走历史兼容生成；
  状态或文件存在性读取失败重试一次仍失败时不视为 `absent`、不生成、不阻断归档
- `iagent_spec_propose` 独立调用在验证 PASS 后**停止**：不再自动生成需求文档、不提供文档桥，
  白名单移除 `Skill(requirement_doc)`；`iagent_requirement_doc` 的 Caller note 改为
  "三父流程文档桥生成分支 + 归档 `absent` 兼容分支"
- `iagent_auto_workflow` 的 description 与 Phase 3 / Phase 4 说明披露唯一的需求文档桥，
  不再声称该阶段"无需任何用户确认"


## [8.0.0] - 2026-10-25

### BREAKING

- `.iagent/rules/` 规则文件名改为**类型→语义名映射**：`impl` → `coding-rules.md`、
  `test` → `testing-rules.md`、`spec` → `spec.md`（映射外类型仍回退 `<type>.md`，如
  `commit.md`）。读取链、列表函数、旧装机迁移落点与重建/修复路径统一经同一派生函数取名，
  MUST NOT 再直拼文件名
- 旧名规则文件 `.iagent/rules/impl.md` / `test.md` 由 `iagent init` / `iagent update`
  **整体删除**（不做兼容读取、不合并内容），删除时逐文件输出丢失风险 WARN。升级前请把旧名
  文件里的手写规则迁入新名文件的人工域标记区间
- `iagent init` 不再对已存在的规则文件「一律跳过」：`config.yaml` 已存在时规则文件转入
  **重建/修复**语义（缺失重建、旧版常量对齐、旧名清理）；created 分支也不进入常量对齐，
  既有语义名文件字节不变但记 WARN 提示改用 `iagent update` 修复

### Added

- `src/core/project-config.ts` 新增规则文件契约层：`RULE_FILE_NAMES` / `ruleFileNameFor` /
  `ruleFileTypeFor` / `LEGACY_RULE_FILE_NAMES` / `MANUAL_DOMAIN_MARKS` 单一源常量，
  `removeLegacyRuleFiles` 旧名删除单步，以及幂等的
  `repairRuleFiles(projectRoot, { preservePaths })`（`RuleRepairReport`：
  removedOldName / created / aligned / preserved / warnings）
- 规则文件**人工域**：`<!-- 人工域:开始 -->` / `<!-- 人工域:结束 -->` 区间内容由自动更新
  逐字保留；常量域（头注释 + 蒸馏规则行）由 init/update 确定性维护；读取链过滤标记行本身，
  区间内规则行照常注入
- `defaultRuleFileContent` 重写为蒸馏基线：`coding-rules.md` 蒸馏零猜测 / 设计先行 + 确认门 /
  数据与分层 / UI 四状态 / 生成交付要点；`spec.md` 蒸馏 Markdown-first 制品协议要点
  （真源 / 依赖序 / 写后校验循环 / JSON 弃用 / 评分门）；`testing-rules.md` 为占位兜底并保留
  人工域骨架
- `iagent update` 新增 0.3 规则重建/修复步骤（legacy 迁移之后、读 config 之前）；`InitResult`
  与 `UpdateResult` 新增 `ruleRepair`，CLI 按「新建 / 对齐 / 保留迁移内容 / 删除旧名」渲染
  明细（四类全零时输出「规则文件已是最新」）
- 旧装机迁移报告新增机读字段 `movedRules`：搬运落点直达语义名（`tr_impl.md` →
  `coding-rules.md`、`tr_test.md` → `testing-rules.md`），内容逐字保留；本轮迁移产物按
  `preservePaths` 跳过常量对齐、只登记 `preserved`，并提示移入人工域
- 项目预扫描新增第六维信号 `signals.tests`：测试目录探针（`test/` / `tests/` /
  `__tests__/` / `e2e/` / `spec/`）与测试文件名模式计数（`*.test.*` / `*.spec.*` /
  `*Test.java` / `*Tests.java` / `*_test.go`），只记事实、不读内容、不推断框架
- `iagent_project_init` 技能新增第 10 步「实现与测试规则蒸馏」：以基线 signals / candidates、
  五类文档、`AGENTS.md` 与 `config.yaml` 为输入，把项目特异性约定写入两个语义名规则文件的
  人工域区间（目标文件缺失则补建、无人工域区间则追加骨架，失败 WARN 非阻断）

### Changed

- 15 个技能模板共 25 处 `openspec/rules/ai-coding.md` / `openspec/rules/artifact-generation.md`
  引用改为项目侧 `.iagent/rules/coding-rules.md` / `.iagent/rules/spec.md`：目标项目无需
  `openspec/` 目录即得护栏基线，文件缺失时沿用内联要点降级 + WARN
- `listRuleFiles` 改为双形态识别（语义名 + 映射外类型回退名）；`readProjectConfig` 与写入
  路径统一走映射，`missingRuleFiles` 不因语义名生效而误报
- `ensureProjectConfig(projectRoot, { preservePaths })` 返回体扩展 `ruleRepair`，两分支均
  透传本轮迁移产物的跳过集合

## [7.1.0] - 2026-10-18

### Added

- Pi 原生编排产物 `src/core/pi-native.ts`：`init` / `update` 生成
  `.pi/agents/iagent-orchestrator.md` 与 `.pi/agents/iagent-<workflowId>.md`，使
  `@tintinweb/pi-subagents` 的 `Agent` 能按 `subagent_type` 解析阶段委派；`tools` 只写
  上游内置名，嵌套派发由 `allowed_subagents` 授予，`prompt_mode: append`。
- Pi strict 判定收紧为「版本兼容 + 运行时已安装 + 所需 agent 定义可解析」；
  `.iagent/pi-runtime.json` 新增 `nativeEntries`（`required` / `resolvable` / `missing` /
  `invalid` / `issues`），诊断码区分 `runtime-missing` / `runtime-incompatible` /
  `entry-missing` / `entry-invalid`。
- `.pi/agents/` 纳入 uninstall 与 reconcile：只处理 `iagent-` 前缀，清理生效集缩小后的
  orphan，用户自建 agent 不受影响。

### Changed

- Pi 的 `sessionPermissions` 设为 `false`，不再向 `.pi/settings.json` 写入 Claude 风格的
  `permissions.allow`（Pi 不读取该段）。
- Pi strict 的阶段委派改为可执行形态 `Agent({ subagent_type, prompt })`，类型名与生成的
  agent 定义一致。
- `init` 跳过既有产物时输出刷新提示（指向 `iagent update`）；README / AGENTS 补充升级刷新
  语义与 `.pi/agents/` 说明。

### Fixed

- 修正 `iagent-workflow` 指令 description 中“提案内联生成”的过期表述。
- Pi degraded 诊断保留安装尝试的手动命令，修复 `init` 复检后丢失 `pi install` 提示的问题。

## [7.0.1] - 2026-10-18

### Changed

- 新增 `.npmignore` 并收紧 `package.json` 的 `files` 负向清单：发布包剔除 `dist/**/*.js.map` 与
  `*.d.ts.map`（source map 指向未随包发布的 `src/*.ts`），包体由 283 个文件 / 441 kB 降至
  190 个文件 / 377 kB；`.npmignore` 同时排除源码、测试、CI、文档与本机产物目录
  （`.iagent/`、`.claude/`、`.pi/`、`.opencode/`、`.codegraph/`、`openspec/` 等）。
  注：npm 的 `files` 白名单优先级高于根 `.npmignore`，故产物侧剔除必须写在 `files` 的 `!` 条目中。
- 整理 `.gitignore`：按「依赖/构建产物、iagent 本机产物、运行与发布临时产物、日志、环境变量、编辑器与系统文件」
  分区分组，新增 `*.tgz`（npm pack 产物）、`coverage/` 与 `.nyc_output/`、`*.orig` / `*.rej`（补丁与合并残留）、
  `.env` / `.env.*`（保留 `!.env.example`）、`.idea/` / `*.iml` / `._*` / `.Spotlight-V100/` / `.Trashes/` /
  `ehthumbs.db` / `desktop.ini` 等预防性条目；已跟踪文件无一被新规则误伤（`git ls-files -i -c` 为空）。

## [7.0.0] - 2026-10-18

### BREAKING

- 宿主技能 ID 由下划线形态 `iagent_<name>` 改为 canonical kebab-case `iagent-<workflowId>`
  （目录名与 frontmatter `name`，如 `iagent-spec-explore`）。canonical `workflowId` 沿用既有指令 id
  （`spec-explore`）。旧下划线形态仅作兼容解析，`iagent init` / `update` 在生成前自动迁移既有产物
  （冲突保留不覆盖），旧名查询经 `list` / `show` / `validate` 仍可解析。
- 共享工作流模板正文不再硬编码 Claude 专属委派机制词（`经 Skill 工具` / `Agent 工具` 等）；
  委派机制由生成期按目标宿主原生渲染。

### Added

- 新增宿主无关工作流协议 `src/core/host-orchestration/`：阶段/能力/回执/门契约（`protocol.ts`，
  `validateReceipt`）、宿主能力协商与 strict/degraded（`hosts.ts`，`negotiateCapabilities` /
  `negotiationForHost`）、阶段推进判定（`transition.ts`，`evaluatePhaseTransition`）、
  协议动作宿主渲染与适配段注入（`render.ts` / `actions.ts`）。
- 新增技能 ID 单一源 `src/core/skill-id.ts`（`deriveSkillId` / `isManagedSkillDirName` /
  `toCanonicalSkillId` / `skillIdToWorkflowId`）与迁移模块 `src/core/skill-id-migration.ts`。
- 新增 OpenCode V2 项目级编排产物 `src/core/opencode-v2.ts`：生成 `.opencode/agents/`
  （primary orchestrator + 阶段 subagent）与项目级 `.opencode/opencode.jsonc` 的 V2 `permissions`
  （动作 `skill` / `subagent`）；指令 frontmatter 含 `agent` / `subagent` 元数据。
- 新增 Pi 编排运行时 provider `src/core/pi-runtime.ts`：默认 npm 包 `@tintinweb/pi-subagents`（latest），
  版本兼容检测、项目级安装、失败降级与 `.iagent/pi-runtime.json` 诊断；provider 可替换为未来 iagent 自有包。
- Pi 指令适配器新增 `$ARGUMENTS` 参数注入（修复 `/iagent-xxx <参数>` 主题参数丢失）。
- 新增回归测试：`test/skill-id-migration.test.ts`、`test/host-orchestration.test.ts`、
  `test/opencode-v2.test.ts`、`test/pi-runtime.test.ts`、`test/claude-host-adapter.test.ts`、
  `test/host-smoke.test.ts`（跨宿主冒烟）。

## [6.4.0] - 2026-10-17

### Added

- 新增语言回归锁 `test/template-language.test.ts`：扫描全部技能正文、references 与 Claude/Pi/OpenCode 三类适配器产物的指令正文，扣除白名单（围栏/行内代码、标识符、路径、协议词、固定标记、英文触发词）后，同一行出现 ≥3 个连续英文单词即判违规；并附「已定中文译法术语禁止残留英文形」的禁用短语表。
- `test/template-derivation.test.ts` 的派生一致性覆盖由 7 个 spec 模板扩展至**全部 20 个**配对；`test/template-consistency.test.ts` 的派生调用计数断言提升为 `= 20`。
- `test/generation.test.ts` 新增用户自定义 `--desc` 原文保持测试（中英混排逐字写入 frontmatter，生成器不翻译用户输入）。

### Changed

- 全部 20 个内置技能模板的生成产物改为**中文自然语言**：普通解释性英文（流程说明、阶段与错误处理描述、解释性术语）翻译为中文，仅保留承载契约与机器语义的「特定描述」—— 命令、路径、文件名、标识符、`/iagent:<id>`、`$ARGUMENTS`、工具/协议名（`OpenSpec`/`CodeGraph`/`MCP`/`Skill`）、规范词（`MUST`/`MUST NOT`/`SHALL`）、制品标记（`ADDED`/`MODIFIED`/`REMOVED`/`RENAMED`）、协议标题（`Input`/`Output`/`Phase`/`Step`/`Guardrails`）、英文触发词与 `NOT for`、代码块/正则/JSON-YAML 示例。
- 统一并固化重复术语译法：`Prompt Validation Gate` → 提示词校验门、`Functional Flowchart` → 功能流程图、`Checkpoint Enforcement` / `MANDATORY CHECKPOINT` → 强制检查点、`hard conflict` → 硬冲突、`Standalone mode` → 独立模式、`Non-interactive mode` → 非交互模式、`output ledger` → 产出登记表、`minimal receipt` → 最小回执、`Pre-Archive ... Checkpoint` → 归档前...检查点 等。
- 其余 12 个手工双写模板（`auto-workflow`、`workflow`、`debug`、`migration`、`migration-check`、`proposal-review`、`test`、`commit`、`svn-commit`、`review`、`feature-doc`、`requirement-doc`）的指令正文改为经 `deriveCommandContent()` 从技能正文派生，command 不再维护独立完整正文，只保留 `name`/`description`/`category`/`tags` 元数据 —— 至此全部 20 个内置配对均为 **skill 单一源**；仅技能版内容以成对 `CMD:SKIP` 标记安全裁剪（未标记段落默认进入指令版）。
- 技能 `description`（`iagent_auto_workflow`、`iagent_workflow`、`iagent_debug`）改为中文用途表述，保留英文触发关键词与 `NOT for` 排歧结构。

## [6.3.0] - 2026-10-17

### Added

- 新增 **OpenCode** 目标工具适配（`opencode`）：技能生成到 `.opencode/skills/<name>/SKILL.md`，斜杠指令生成到 `.opencode/commands/iagent-<id>.md`（扁平前缀，调用形式 `/iagent-<id>`）。
- 新增 `opencodeAdapter`（`src/core/command-generation/adapters/opencode.ts`）：frontmatter 仅 OpenCode 官方契约的 `description` + 记账 `metadata`；正文在无参数占位符且 `**Input**:` 非 `None required` 时注入 `**Provided arguments**: $ARGUMENTS`（移植自 OpenSpec 的 OpenCode 适配器）。
- 新增 `AIToolOption.optIn` 与 `AIToolOption.sessionPermissions` 两个能力开关；OpenCode 标记为可选（opt-in）且不写会话级权限载体。
- 新增回归测试：OpenCode 适配器路径/frontmatter/参数注入/指纹、opt-in 默认回退与显式启用、指令产物归属与删除边界。

### Changed

- `resolveActiveTools` 的未配置回退改为**默认工具集**（排除 opt-in 工具）；`iagent generate` 的安装目标改用 `resolveActiveTools`，使 opt-in 语义对生成骨架同样生效。
- `iagent init` / `iagent update` 的会话级权限合并按 `sessionPermissions` 跳过 OpenCode（其权限走 `opencode.json` 的 `permission` 段且默认宽松，`.opencode/settings.json` 为不被读取的惰性文件）。
- `project-scan` 排除清单增 `.opencode`；`LEGACY_COMMAND_DIRS` 增 `opencode: ''`；`.gitignore` 增 `.opencode/`；CLI `--tools` 帮助文案与 `config.yaml` 注释区分默认工具集与可选工具。
- 文档（README / AGENTS.md）同步 OpenCode 布局、opt-in 语义与适配器清单。

## [6.2.0] - 2026-10-16

### Added

- `iagent_spec_explore` 新增 `references/exploration-guidance.md`（上游衍生的探索指南）与三个协议子 references（`multi-project-scan.md` / `grill-playbook.md` / `deep-analysis.md`）；主协议按需 `Read` 加载。
- 新增回归锁定：探索主文件 ≤ 250 行、分层 references 齐备且被引用、门预算与门合并、专有断言不因下沉丢失、探索指南标注上游来源。

### Changed

- `iagent_spec_explore` 主 SKILL.md 渐进披露：上游衍生探索散文下沉 `references/exploration-guidance.md`，主文件从 409 行缩减至 ≤ 250 行（实际 125 行）。
- `exploration-protocol.md` 按关注点分层：多项目 CodeGraph 扫描 / grill 问题库 / 深度分析 拆为独立子 references。
- grill L1-L5 由逐决策增量门合并为 **≤ 2 批量确认轮次**（L1-L3、L4-L5），保留最低确认深度 L3；L4 无矛盾时自动直通。
- 定义门预算：每阶段至多 1 个流程级阻塞确认门；探索阶段以功能流程图门为唯一流程级阻塞门。
- `iagent_workflow` 实现确认桥与测试计划确认门合并为单一「实现 + 测试桥」（含 `Implementation + Test Bridge` 标题）；实现阶段仅一个阻塞门。
- 聚合一致性门（1.6.6）显式声明默认直通（non-blocking）：无硬冲突自动通过并继续，仅硬冲突暂停；门保留作为 L4 增量检查的兜底。

### Fixed

- 消除探索协议单文件巨石（874 行）与主 SKILL.md 上游散文复制面带来的上下文膨胀与静默漂移风险。

## [6.1.0] - 2026-10-16

### Added

- 新增跨切面一致性回归锁 `test/template-consistency.test.ts`：锁定「调用类白名单与正文委派双向一致」「门控导言单一源」「references 无孤儿」「提案验证维度契约唯一」。
- 加宽 `test/markdown-first-regression.test.ts`：扫描全部技能模板、指令模板与 references 正文中 `tasks.json` / `change.json` 的写动词（legacy 只读句式白名单豁免）。

### Changed

- `iagent_auto_workflow` Phase 4/5 由内联执行改为经 Skill 工具委派 `iagent_spec_apply`（`auto-mode=true`）/ `iagent_spec_archive`（`change-name`），条件委派 `iagent_test`；白名单补齐 `Skill(spec_apply/spec_archive/spec_verify/test)`。
- `DEPS['auto-workflow']` 移除冗余 `workflow` 依赖，改为直接列出其阶段技能；`auto-workflow` 不再连带安装 `workflow`。
- 提案验证维度契约统一为 `iagent_spec_verify_proposal` 唯一源（D1-D5 核心 + D6-D10 条件，统一 90% 阈值）；删除 `workflow` / `debug` 等技能中的 `D1-D6` / `D1-D9` 子集表述。
- `iagent_proposal_review` 定位为评分门 PASS 后的非重叠深度层；Phase 5-8 下沉 references 的指针明确化。
- `iagent_workflow` / `iagent_auto_workflow` / `iagent_debug` 的门控导言改用共享 `GATE_PROTOCOL_PREAMBLE` 常量。
- `iagent_workflow` / `iagent_auto_workflow` 增加实现验证桥接：apply→archive 之间委派 `iagent_spec_verify`，不可用时显式声明省略理由。
- 全部技能 description 统一为「中文用途 + 触发词（中英）+ `NOT for` 排歧」结构。
- `docs/skills-manual.md` 版本号（4.0.0 → 6.1.0）、类型表（impl 4 / review 3 / docs 2 / spec 7）与 workflow 描述同步。

### Fixed

- 修复 `iagent_migration` Phase 4 修复循环把 `tasks.json` 当任务真源并重渲染的反 Markdown-first 残留：改为直接编辑 `tasks.md`。
- 修复 `iagent_spec_explore` 残留的 JSON 捕获指引：制品捕获目标由 `change.json 的 design/proposal 段` 改为 `design.md` / `proposal.md`。
- 修复 `iagent_workflow` 与 Phase 2.3 委派相矛盾的 stale Examples 与 Guardrail（`MUST use inline generation for artifacts` / `Executing inline artifact generation`）。
- 修复 `prompt-gate.ts` / `flowchart-gate.ts` 文档注释把 `iagent_workflow` 重复计两次的 typo。
- 修复 `iagent spec` shell 补全缺 `migrate` / `validate` 子命令。

### Removed

- 删除 `iagent_workflow` / `iagent_auto_workflow` 携带但从未被正文引用的孤儿 `references/prompt-gate.md` / `references/flowchart-gate.md`。

## [6.0.0] - 2026-10-16

### BREAKING

- 移除产物 frontmatter 的遗留字段 `metadata.version`（只写不读）：产物版本统一由 `metadata.generatedBy`
  承担；`iagent update` 的手改保护基于内容指纹，存量产物升级无需 `--force`。
- 检查类技能的 `metadata.type` 由 `impl` 归位为 `review`（`iagent_proposal_review` / `iagent_migration_check`）；
  `review` 类型语义扩展为「审查 / 检查」。

### Added

- 新增模板正文指令引用单一源 `src/core/templates/command-references.ts`（`commandRef` / `KNOWN_COMMAND_IDS` /
  `rewriteCommandRefs`）：引用以规范形 `/iagent:<id>` 书写，生成期按工具布局改写（Claude 保持不变、Pi 改写为
  `/iagent-<id>`），仅改写已知 id，未知名原样保留。
- 新增死引用回归锁 `test/command-reference-refs.test.ts`：未注册指令 id、未注册委派技能、无条件委派未经 `DEPS`
  覆盖均失败。
- 新增 `test/tool-whitelist-constants.test.ts`（调用类白名单条目必须经共享常量构造）、
  `test/description-format.test.ts`（description 结构与长度约束）、`test/skill-type-taxonomy.test.ts`。
- 新增 `test/skill-size-budget.test.ts`（主 SKILL.md ≤ 500 行 + references 引用存在性）。
- `SkillTypeMeta` 新增 `reserved` 标记，`release` / `tools` 标为预留类型。
- `iagent_spec_propose` 新增 `delegated` 执行模式：跳过 Step 0 用户提示（直接迁移 `exploration-file`）、
  抑制自身 Phase 3 验证（由编排器超集承担）、抑制结尾规划边界停点并输出结构化回执；`interactive` 默认行为不变。
- `DEPS` 注入 `workflow` / `auto-workflow` ⇒ `spec-propose` 与 `spec-explore`；两编排器白名单补 `Skill(spec_propose)`。
- `iagent_spec_explore` 新增 `delegated` 执行模式，承接 Phase 1 强制 checkpoint 体系（强制建探索文件、提示词校验门、
  CONTEXT.md 检查、CodeGraph 基础扫描含多项目派发与深度分析、L1-L5 grill 追问、功能流程图与流程最终确认门、
  聚合一致性门、探索完成检测）与结构化 handoff；`interactive` 保持立场式。

### Changed

- 渐进披露：6 个技能主 `SKILL.md` 下沉细则至 `references/`（`spec_explore` 探索协议、`proposal_review` 细节检查与报告模板、
  `debug` 排查协议、`spec_verify_proposal` D6-D10 条件维度、`spec_apply` 批调度协议、`workflow` 验证协议），
  主文件均 ≤ 500 行；主文件保留触发/阶段骨架/确认门/委派清单/护栏，以 `Read references/<topic>.md` 引导按需加载。
- `iagent_workflow` / `iagent_auto_workflow` 的 Phase 2（提案生成）改为经 Skill 工具委派 `iagent_spec_propose`
  （`mode=delegated` + `exploration-file`），删除两份内联提案生成真源；编排器保留 Phase 2.0 预迁移验证与影响分析、
  Phase 3 验证超集（`spec_verify_proposal` + `proposal_review` + 非交互 `requirement_doc`）。
- `iagent_workflow` / `iagent_auto_workflow` 的 Phase 1（探索）改为经 Skill 工具委派 `iagent_spec_explore`
  （`mode=delegated`），删除两份内联探索真源；强制 checkpoint 体系（强制建探索文件 / 多项目 CodeGraph 扫描 /
  L1-L5 grill / 聚合一致性门 / 完成检测）统一由 `iagent_spec_explore` 的 delegated 模式承载。
- `workflow` / `auto-workflow` / `debug` 的调用类白名单条目改经 `tool-whitelist.ts` 共享常量构造（值等价，
  消除手写字面量漂移）。
- 4 个纯英文技能 description（feature-doc / migration / migration-check / requirement-doc）规范化为中文优先并
  保留英文触发关键词。
- `iagent validate` 非法类型文案区分在用 / 预留类型。

### Fixed

- 修复两处指令引用断链：`commit` 指令正文 `/iagent:commit-change` → `/iagent:commit`；`review` 指令正文
  `/iagent:review-code` → `/iagent:review`（旧品牌改名遗留）。

### Removed

- 移除 `metadata.version`（`SkillTemplate.metadata` 不再含该字段；生成器不再写入）。

## [5.0.0] - 2026-10-16

### BREAKING

- 变更制品由 JSON-first 切换为 **Markdown-first**：新变更以 `proposal.md` / `design.md` /
  `specs/<capability>/spec.md` / `tasks.md` 为唯一可编辑真源，不再创建 `change.json` / `tasks.json`。
- `iagent spec render` 不再生成或覆盖 `tasks.md`（仅保留兼容提示）；`iagent spec` 新增
  `validate` 与 `migrate` 子命令。
- `iagent spec status` 新增 `invalid` 状态与文件路径 / 行号诊断。

### Added

- `iagent spec validate --change <name>`：校验 Markdown 结构、任务依赖与 Scenario→Task 追溯。
- `iagent spec migrate --from-json --change <name>`：显式将历史 JSON 制品转换为 OpenSpec Markdown
  （默认保留 JSON，`--delete-legacy` 才删除）。
- Markdown 解析层（parser / model / validation）与 Markdown→SQLite 索引（含内容指纹缓存）。

### Changed

- 生成 / 实现 / 验证 / 复查 / 归档 / 需求文档技能与共享生成协议统一改为直接读写 OpenSpec Markdown。
- `iagent spec reindex` 以 Markdown 为主来源，历史 JSON 仅只读降级并 WARN。

### Removed

- 移除 `json-only-artifacts` 回归锁，新增 `markdown-first-regression.test.ts`。

## [1.17.0] - 2026-10-12

### Changed

- **Commands 指纹保护**：`venus update` 指令生成循环从 2 路判定（相同跳过/不同覆盖）
  扩展为完整 6 路指纹决策树（对齐 SKILL.md 保护），用户手动修改的 `.claude/commands/`
  文件不再被静默覆盖。存量无指纹指令文件首次升级时自动获得指纹。
- **writeJsonFile 原子写入**：`change.json` 写入从裸 `fs.writeFileSync` 改为原子五步法
  （序列化 try-catch → 写 .tmp → 验证 JSON.parse → 备份 .bak → rename 原子替换），
  写入失败不损坏原文件。`readChangeJson` 增加 .bak 自动回退恢复。

### Fixed

- **spec-propose 模板 render 指令矛盾**：Step 4.a 第 3 节 Bash 命令从 `venus spec render <type>`
  （枚举全部 4 种类型）修正为仅 `venus spec render tasks`，消除 AI agent 误调用
  产生多余 .md 副本，对齐正文"仅 tasks 渲染 MD"约束。
- **initChangeJson TOCTOU 竞态**：写入失败时重新读取已有文件，避免并发场景下丢失数据。
- **`venus spec render` 非 tasks 类型提示**：添加非阻断提示，告知 change.json 才是
  proposal/specs/design 的唯一结构化真源。

### Added

- **`UpdateResult.commandsSkippedModified`**：新增字段记录因用户手改而跳过的指令文件路径。
- **`.bak` 备份恢复**：writeJsonFile 原子写入前自动创建 .bak 备份，readChangeJson
  损坏时自动回退恢复。

## [1.16.0] - 2026-10-12

### Added

- **spec-propose 需求文档生成**：`venus_spec_propose` 提案校验通过（≥90%）后，深度复查收束后
  自动以非交互模式调用 `venus_tr_docs_requirement_doc` 生成需求文档到
  `openspec/changes/<change-name>/需求文档.md`。生成失败不阻塞（WARN + 继续）。

### Fixed

- **tr-impl-workflow / tr-impl-auto-workflow 探索→提案自动过渡修复**：Phase 1 完成检测段
  缺少显式"立即执行 Phase 2"指令，AI 在探索完成后宣布完成即停止而不自动进入提案生成。
  - auto-workflow：1.6 step 4 从 `ANNOUNCE` 改为 `AUTO-PROCEED (MUST NOT pause)`，
    Phase 2 头部增加 `AUTO-EXECUTE: MUST begin immediately...in the SAME response` 强约束；
    command 模板 completion check 同步强化。
  - workflow：移除 1.6 `Do not transition to Phase 2 on completion detection alone` 矛盾句，
    改为 `Run both checkpoints, then auto-transition...do NOT stop between phases`；
    Phase 2 进入指令从 `enter Phase 2 immediately` 强化为 `immediately execute all Phase 2 steps...in the SAME response`。
- **tr-impl-debug Phase 3 自动创建变更**：Phase 3.2 独立 bug 分支从 `Create a new change`
  改为 `AUTO-CREATE without asking the user`，防止 AI 在关联合适变更后暂停询问而非自动创建；
  command 模板同步强化。
- **tr-impl-workflow 需求文档生成矛盾修复**：Guardrails 与输出示例中的"需求文档延迟到归档阶段"
  表述与 Phase 3.5 Step 5 实际执行"验证通过后立即生成"矛盾，已统一改为验证阶段生成；
  输出示例同步修正。
- **tr-impl-genfull 需求文档生成矛盾修复**：command 模板 Stage 2.3 声明
  `MUST NOT 生成需求文档`，与 skill 模板 Stage 2.3 实际生成需求文档矛盾，且与同模板
  Bridge 2 的"需求文档已在 Stage 2.3 生成"自相矛盾，统一改为验证后生成、归档阶段对齐。
  同步修正 description 与 Guardrails 中的过时表述。

## [1.15.0] - 2026-07-16

### Changed

- **门控协议导言（Gate Protocol Preamble）**：在全部含确认门的技能模板正文开头引入
  `⛔ GATE PROTOCOL` 行为契约段，明确告知 AI Agent 门控标记 `⛔ GATE:` 为强制停止点，
  必须结束响应并等待用户输入。覆盖 7 个模板：`tr-impl-auto-workflow`、`tr-impl-workflow`、
  `tr-impl-genfull`、`tr-impl-debug`、`tr-impl-auto-migration`、`spec-explore`、`spec-propose`。
- **提示词校验门与流程图确认门标记强化**：`buildPromptGateBlock` / `buildPromptGateCompact` /
  `buildFlowchartBlock` / `buildFlowchartCompact` 中的确认门文本从"阻塞等待"改为
  `⛔ GATE:` 强制停止标记，增加 `THIS IS A CONFIRMATION GATE. Your response MUST END here.`
  块引用提示，消除 Agent 跨门控继续执行的"执行分离"问题。

## [1.14.0] - 2026-10-12

### Added

- **Pi/Codex 多工具适配**：`AI_TOOLS` 新增 `pi`（pi.dev）和 `codex`（OpenAI Codex CLI）工具条目，
  `venus init` / `venus update` 现在为三种工具统一生成技能文件（`.claude/skills/`、`.pi/skills/`、
  `.codex/skills/`），Pi 额外生成指令文件（`.pi/commands/venus/`），Codex 为 skills-invocable 模式
  不生成指令文件。
- **Pi 指令适配器**：新建 `piAdapter`（`src/core/command-generation/adapters/pi.ts`），
  格式与 `claudeAdapter` 同构，写入 `.pi/commands/venus/<id>.md`。

### Changed

- **技能-指令生成解耦**：`init.ts` 和 `update.ts` 将技能生成与指令生成分离为独立循环，
  技能遍历全部 `AI_TOOLS` 生成，指令仅遍历有适配器的工具生成。`list.ts`、`validate.ts`、
  `show.ts` 的扫描逻辑加入多工具间去重。

## [1.10.0] - 2026-10-10

### Changed

- **`venus_tr_commit_push` 放宽归档提案提交限制**：提案已在 `openspec/changes/archive/`
  （归档）时不再报错拒绝，改为同样读取归档提案内容并按分类提交流程推进；归档提案关联
  文件仍有未提交变更时可正常提交（溯源标注不变），无变更时提示无需提交并终止。
  消除「提案已归档但内容尚未提交」的阻断死锁。

## [1.12.0] - 2026-10-10

### Changed

- **需求文档生成时机前移**：需求文档生成从归档阶段（Phase 5 / Stage 4）提前到提案验证通过后
  （Phase 3 / Stage 2 收束阶段），使用户在实现开始前就能获得结构化需求文档便于对照排查。
  涉及 8 个模板文件。归档阶段改为"对齐为主"（已存在则增量对齐保留人工域，
  不存在则后向兼容生成）。同步更新 artifact-dataflow.test.ts 测试断言。

## [1.12.1] - 2026-10-10

### Added

- **SKILL 模板 references 机制启用**：5 个 Gate 注入模板（spec-explore / tr-impl-workflow /
  tr-impl-auto-workflow / tr-impl-genfull / tr-impl-debug）的提示词校验门和功能流程图从内联
  全文（~320 行/个）改为 compact 紧凑版（~20 行）+ references 引用文件（`references/prompt-gate.md`、
  `references/flowchart-gate.md`），AI 在 Gate 实际触发时按需读取全文细则。其余模板同步启用
  references 机制。`venus init` / `venus update` 自动管理 references 文件生命周期。
- **JSON Sidecar schema 类型定义**：`src/core/spec/sidecar-schema.ts`（新文件），定义
  manifest / tasks / decisions / capabilities 四类 JSON sidecar 的 TypeScript 接口，
  为后续 artifact 结构化加速奠定基础。

### Changed

- **Guardrails 护栏文本统一化**：全部 26 个模板的开头护栏从多行 "Before proceeding..." 改为
  单行 "适用 openspec/rules/ai-coding.md 全域护栏。未定义项标 [待确认]，禁止猜测。"
- **Compact Gate 语言一致性**：`buildPromptGateCompact` 与 `buildFlowchartCompact` 中的
  "出口四条" 统一为 "出口有四条"，与全文版表述对齐。

### Fixed

- 修复 Gate 紧凑版缺失"出口有四条"关键标识句导致 `templates.test.ts` 的
  "对话级确认门未被白名单改动侵蚀" 测试失败
- **JSON sidecar 数据流接通**：`improve-template-dual-layer-optimization` 提案的 Layer B
  （JSON Sidecar + SQLite 索引）代码基础设施已就位但从未实际生效——模板用散文指令驱动 AI 产出
  JSON，AI 从不执行。本次修复将 JSON sidecar 从"AI 散文指令驱动"改为"代码级主产物 + AI 内容填充"：
  - **NEW** `src/core/spec/sidecar-writer.ts`：代码级 JSON sidecar 写入/校验/渲染函数
  - **CHANGED** `spec-propose.ts`：JSON 侧车生成从 ~20 行散文改为显式 Write + Bash 步骤；
    tasks.json 成为主任务产物，tasks.md 由 `venus spec tasks render` 代码渲染
  - **CHANGED** `spec-apply.ts`：消费 tasks.json（结构化 status）替代解析 tasks.md checkbox
  - **CHANGED** `spec-archive.ts`：归档后 MUST 运行 `Bash(venus spec reindex --force)` 重建索引
  - **CHANGED** `tr-docs-requirement-doc.ts`：优先读取 decisions.json 渲染决策表
  - **NEW** `venus spec tasks render` / `venus spec sidecar init` / `venus spec sidecar manifest`
    三个 CLI 子命令，实现代码级 JSON 文件管理与 MD 确定性渲染
  - **NEW** `test/sidecar-writer.test.ts`：26 个测试用例覆盖写入/校验/渲染全路径

## [1.13.0] - 2026-10-12

### Added

- **合并 JSON 主产物 `.venus/change.json`**（schema `venus/change/v1`）：proposal / design / specs
  三段结构化数据合并存储（吸收旧 manifest / decisions / capabilities 侧车字段），
  `src/core/spec/sidecar-schema.ts` 新增 `ChangeSchema` / `ProposalSection` / `DesignSection` /
  `SpecsSection` 类型与 `createEmptyChange` 工厂；旧 3 类 schema 标 `@deprecated` 保留降级读取；
  tasks.json 保持独立（变更目录根）。
- **统一渲染命令 `venus spec render <type>`**（type = proposal / specs / design / tasks）：从 JSON
  真源确定性渲染对应 MD（`renderProposalMd` / `renderDesignMd` / `renderSpecsMd` 与 `renderTasksMd`
  并列，纯函数）；读取时校验，失败报字段路径且退出码非零；`venus spec sidecar init` 改为生成
  change.json 骨架（幂等），移除 `spec sidecar manifest`（信息吸收进 change.json 根字段）。
- **`venus spec instructions` 新增 `jsonTemplate` 字段**：按 artifact 返回 JSON 段 schema 示例
  （机器源），AI 写 JSON 不猜字段；MD `template` 保留供降级手写参照。

### Changed

- **JSON-first 生成协议单一源**：`openspec/rules/artifact-generation.md` G2 重写为 JSON-first 步骤
  （写 change.json 段 / tasks.json → `venus spec render` → 失败修正 / 降级手写 MD + WARN），
  由 spec-propose / tr-impl-workflow / tr-impl-auto-workflow 三条生成路径共享；spec-propose 与
  tr-impl-auto-workflow 的 JSON 生成段同步重写并显式引用协议。
- **下游消费全链路 JSON 优先**（均保留 change.json 缺失时 MD 降级 + WARN）：需求文档生成章节映射
  改 change.json 段 + tasks.json（决策表直接遍历 `design.decisions[]`）；归档主 spec 同步按结构化
  operations 应用（spec-archive / spec-bulk-archive，含 REMOVED 的 reason/migration 与 RENAMED 的
  from/to）；验证与复查结构化对比（spec-verify / spec-verify-proposal / tr-impl-review-proposal）；
  调试同步改 JSON 真源 + 重渲染（tr-impl-debug）。
- **`reindex` 读取链更新**：优先 change.json（changes / capabilities / requirements_fts /
  decisions_fts / exploration_memory 全表填充）→ 旧 3 文件 → MD 散文降级解析（新增 specs/*.md /
  design.md / exploration.md 降级解析，存量变更全量可检索）。

### Fixed

- 修复 `reindex` 归档目录扫描误把 `.venus/` 点目录当变更条目、导致命令恒 exit 1 的缺陷。
- 修复 `renderTasksMd` 对带方括号 label（存量 `"[代码]"` 写法）渲染出 `[[代码]]` 的问题：
  渲染前归一化剥离括号（新 jsonTemplate 约定 label 值不带方括号）。
- 修复 `test/sqlite-index.test.ts` 清理逻辑在临时路径含正斜杠时越界指向系统目录的缺陷。

## [Unreleased]

## [4.0.0] - 2026-10-13

### BREAKING

- **技能集精简：27 → 20 个技能**。移除 `iagent_feature`（直接实现，由 `iagent_workflow` /
  `iagent_spec_apply` 引导路径覆盖）、`iagent_pwd`（AI 直接执行 `pwd`）、`iagent_skills`（改用
  `iagent list`）、`iagent_version`（改用 `iagent --version`）与 `iagent_package`（Venus4A 专用打包）；
  同名斜杠指令与工作流条目一并移除。
- **`iagent_full_workflow` 并入 `iagent_workflow`**：保留单一引导式端到端技能
  （探索→提案→验证→实现→归档）。旧配置中的 `full-workflow` 与 `tr-impl-genfull` 经
  `LEGACY_WORKFLOW_ID_MAP` 迁移到 `workflow`。
- **移除 Venus4A 专用领域内容**：`iagent_frontend`（JSP 前端）、`iagent_package` 及其运行时
  `vendor/auto-package-svn/`、`.iagent/config.yaml` 的 `auto_package` 段全部删除。
- **框架专项检查去 Venus4A 硬编码**：`iagent_feature_doc` 移除内置框架档案预设（改为源项目结构
  自动探测 + 用户确认）；`iagent_proposal_review` / `iagent_spec_verify_proposal` 的语言/框架专项检查
  改为**运行时按项目实际信息**判定（读 `.iagent/config.yaml` 的 context/rules 与既有源码 / 构建文件，
  探测结论标 [待确认] 后写回 context），移除硬编码包名、JDK 7 / Log4j / Oracle 11g / IE / DataStore /
  DWR 等特定框架模板，**不内置任何框架预设**。

### Changed

- **`iagent_workflow` 扩展为端到端引导管线**：内联探索/提案/验证保持不变，验证收束后新增
  Phase 3.7 实现桥、Phase 4 委派 `iagent_spec_apply`（`[测试]` 任务存在时条件委派 `iagent_test`）、
  Phase 5 委派 `iagent_spec_archive` 与归档桥。依赖注入同步更新为
  `spec-verify-proposal + proposal-review + spec-apply + spec-archive`。
- `release` / `tools` 类型保留在类型体系中（供 `iagent generate --type` 扩展），当前无内置技能；
  `iagent list` 不再输出空类型分组。
- 文档与测试同步：README / AGENTS.md / 技能说明书 / 各测试断言对齐 20 个技能。

### Removed

- 技能模板文件：`workflows/feature.ts`、`workflows/tools.ts`、`workflows/version.ts`、
  `workflows/package.ts`、`workflows/frontend.ts`、`workflows/full-workflow.ts`，
  以及一次性拆分脚本 `scripts/split-frontend-skill.mjs`。

## [3.0.0] - 2026-10-13

### BREAKING

- **移除 `iagent spec render proposal|specs|design`**：`render` 仅支持 `tasks`（从 `tasks.json` 渲染
  `tasks.md`）。删除 `renderChangeSection` 与 `renderProposalMd` / `renderDesignMd` / `renderSpecsMd`；
  调用这三个类型的脚本/自动化将报错并退出码非零。

### Changed

- **自定义 iagent 流程 JSON-only**：新变更仅产出 `<changeRoot>/change.json`（proposal / specs / design
  三段）+ `tasks.json`；`tasks.md` 仍由 `iagent spec render tasks` 渲染，是唯一 MD 出口。
- **单一源协议重写** `openspec/rules/artifact-generation.md`：旧 CLI 名 `venus` → `iagent`（含 schema id
  `venus/change|tasks/v1` → `iagent/...`），并明示 proposal / design / specs 无 MD 产物、无 MD 降级。
- **读取侧 JSON-first**：实现（apply）/ 一致性校验（verify）/ 归档（archive）/ reindex / 需求文档统一读
  `change.json` + `tasks.json`；MD 降级**仅限存量 / 已归档变更**（只读 + WARN）。
- **状态判定**：`detectCompleted` 的 specs 以 `change.json` 段为主，`specs/**/*.md` 仅作**存量变更识别**
  （无 `change.json` 时）；`skip_specs` 冲突检测改用独立的 `hasDeltaSpecFiles` 信号，与完成判定**解耦**；
  `iagent spec instructions` / `instructions apply` 口径对齐 JSON（outputPath 指向
  `change.json`、contextFiles 指向 `change.json`/`tasks.json`、progress/taskList 来自 `tasks.json`）。
- **模板归零**：debug / proposal-review / spec-verify / spec-verify-proposal / workflow / auto-workflow /
  full-workflow / spec-archive / spec-bulk-archive / spec-apply / spec-explore / package / svn-commit /
  migration / requirement-doc 不再指示渲染或依赖 proposal / design / specs MD。

### Added

- **`test/json-only-artifacts.test.ts`**：模板回归锁（正文不得含 `iagent spec render proposal|specs|design`）、
  CLI render 类型收窄、`detectCompleted` / `instructions` / `apply` 的 JSON 口径。
- 同步主规格 `spec-workflow-cli`（render 仅 tasks；instructions / apply / reindex 以 JSON 为准）、
  `artifact-json-sidecar`（仅 tasks.md 渲染）、`artifact-generation-protocol`、`spec-workflow-skills`、
  `workflow-suite-skills`（编排技能 MD 禁令）。

## [2.1.0] - 2026-10-13

### Added

- **指令产物布局单一源**：新增 `src/core/command-artifacts.ts`，统一「落点解析 / 归属识别 / 删除」
  （`namespace-dir` 与 `prefixed-file` 两种布局），供适配器、reconcile、uninstall 与旧位置清理复用。
- **Pi prompt 布局适配**：Pi 指令产物从 `.pi/commands/iagent/<id>.md` 改为 Pi 实际加载的
  `.pi/prompts/iagent-<id>.md`（扁平、命名空间前缀，与同目录 OpenSpec 的 `opsx-*` 同构）；
  frontmatter 去除 Claude 专有字段（name/allowed-tools/category/tags），保留 `description` 与
  iagent 记账字段（`metadata.generatedBy`/`generatedFingerprint`，保证 update 手改保护）。
- **`ai-tool-selection` 能力规格**：工具选择解析与持久化语义（见 openspec 规格）。

### Changed

- **工具选择持久化**：`iagent init` 将本次生效工具集回写 `.iagent/config.yaml` 的 `tools` 字段；
  `iagent update` 仅在显式传入 `--tools` 时回写，避免常规刷新意外改动持久选择。
- **reconcile / uninstall 布局感知**：按工具布局只识别本工具命名产物；Pi 场景仅处理 `iagent-` 前缀
  文件，保留同目录 `opsx-*` 与用户自建 prompt，不删除承载目录。
- **旧装机迁移定位解耦**：`legacy-migration.ts` 用显式旧指令根常量（claude→`.claude/commands`、
  pi→`.pi/commands`）取代对当前 `commandsDir` 的依赖，Pi 目录变更后旧 venus 产物清理仍生效。

### Fixed

- **旧位置 Pi 指令清理**：`init` / `update` 顺带清理早期版本错误生成到 `.pi/commands/iagent/` 的
  产物（幂等、失败仅告警）。
- **config.yaml 回写尾部空行累积**：段替换统一以单个换行结尾，修复每次回写累积一个空行、破坏
  幂等的既有缺陷。

## [2.0.0] - 2026-10-12

### BREAKING

- **工具与品牌全面改名**：项目名 `VenusAgentTools` → `MiAgentTools`，包名 `venus-agent-tools` →
  `mi-agent-tools`，CLI 二进制 `venus` → `iagent`，技能名前缀 `venus_` → `iagent_`，
  斜杠指令命名空间 `/venus:` → `/iagent:`，工具指令子目录 `commands/venus/` → `commands/iagent/`。
- **27 个技能与 27 条斜杠指令重命名**：去掉生命周期类型段（`tr_*`），改为以功能命名，
  保留 `spec_` 领域段用于标记「依赖 openspec/ 与 openspec CLI」这一真实差异。
  指令 id 派生规则不变（去前缀 + 下划线转连字符）。
- **类型体系去 `tr`**：`tr_init` / `tr_impl` / `tr_test` / `tr_commit` / `tr_review` / `tr_release` /
  `tr_tools` / `tr_docs` → `init` / `impl` / `test` / `commit` / `review` / `release` / `tools` / `docs`
  （`spec` 不变）。连带 `.iagent/rules/<type>.md` 文件名与 config.yaml 的 `rules:` 列表改名。
- **项目配置目录 `.venus/` → `.iagent/`**。
- **`iagent generate` 名称组合规则变更**：由 `${SKILL_PREFIX}${type}_${name}` 改为
  `${SKILL_PREFIX}${name}`；`--type` 仅写入 frontmatter `metadata.type`，不再进入技能名。
- **旧装机需执行一次迁移**：`iagent init` / `iagent update` 内置一次性迁移（搬运旧配置内容并做类型
  与 workflow id 改名、删除全部旧 `venus_*` 技能与指令、清理旧补全产物），详见伴生变更
  `iagent-legacy-migration` 与 [旧装机升级指引](docs/upgrade-guide.md)。

### Changed

- 技能与指令元数据：27 条指令展示名 `Venus: xxx` 改为 `iAgent: xxx`；tags 的品牌标签与类型标签
  改用新名；模板 `metadata.author` 改为 `mi-agent-tools`。
- 品牌命名的磁盘产物随工具改名：变更目录下的遗留 sidecar 目录、跨变更索引库
  （`changes/archive/.iagent/index.db`）、补全脚本（`~/.iagent-completion.sh`、
  `IagentCompletion.ps1`）与 rc/profile 标记块（`IAGENT-COMPLETION:START/END`）。
- 产物 `$schema` 标识由 `venus/change|tasks|manifest|decisions|capabilities/v1` 改为 `iagent/...`。
- 4 个自带 `tr-` 前缀的规格 id 改名（`workflow-suite-skills`、`commit-push-skill`、
  `migration-skills`、`test-generate`）。

### Added

- **旧装机一次性迁移**（伴生变更 `iagent-legacy-migration`）：`iagent init` / `iagent update` 入口
  最先执行，自动完成升级。
  - 配置搬运：`.venus/` → `.iagent/`，`context` 多行块、自写规则行、注释行、未知段与自定义字段
    逐字保留（逐行段替换，不重新序列化 YAML）；`rules:` 列表与 `rules/*.md` 文件名按类型映射成对
    改名，`workflows:` 列表按旧→新指令 id 映射改名（旧 id 无法匹配任何技能模板，不改名则升级后
    首次 init 装 0 个技能），扫描基线随目录搬移；内容全部搬运完成后旧目录移除
  - 旧产物清理：各工具目录下 `venus_*` 技能与 `commands/venus/` 指令一律删除（含手工修改过的），
    另清理旧补全脚本与 rc/profile 旧标记块、变更目录下旧 sidecar 目录、旧跨变更索引库
    （提示可用 `iagent spec reindex` 重建）；非旧前缀产物完全不触碰
  - 迁移报告：搬运项 / 删除项 / 跳过项三段计数与明细 + 删除破坏性告警、未搬运原因、标记块不成对
    告警；无旧物时静默跳过，重复执行无副作用（幂等依据取「旧物是否存在」，不维护状态文件）
  - `--no-migrate`（`init` / `update`）：跳过迁移，零搬运零删除且不输出报告
  - 安全边界：删除前校验目标位于工具目录对应子目录之下、不跟随符号链接、空 `commandsDir` 工具
    跳过指令侧清理；迁移任何异常降级为告警，不阻断主流程
  - 详见 [docs/upgrade-guide.md](docs/upgrade-guide.md)（自动行为、告警含义、升级前动作、边界场景）
- **读取端兼容旧 `$schema` 值**：`iagent/...` 与历史 `venus/...` 均通过校验，历史变更文件无需改写。

### Fixed

- **空 `commandsDir` 的指令侧越界**：`iagent uninstall` 与 reconcile 对 `commandsDir` 为空的工具
  （codex，skills-only 模式）跳过指令侧遍历 —— 原先 `path.join` 会退化为项目根下的同名目录，
  改名后该语义变化会放大为误删用户目录的风险；同时为删除目标增加「必须位于该工具 skills 子目录
  之下」的边界校验。
- **文档不准确修正**：AGENTS.md 中委派白名单条目写法由 `Skill(iagent_xxx)` 更正为 `Skill(<裸名>)`
  （写成全名会产出永不放行的死条目）。

## [1.18.1] - 2026-10-12

### Changed

- **`.gitignore` 补齐 AI 工具产物目录**：新增 `.pi/`、`.codex/`（原先仅忽略 `.claude/`），
  与「本机产物均不入库」的约定一致。

### Fixed

- **文档与技能模板中的机器专有路径**：`README.md` 安装指引（3 处）与 `venus_tr_tools_pwd`
  技能模板示例输出中硬编码的 `E:\github\VenusAgentTools` 替换为通用占位符 —— 前者会把读者
  带向本机不存在的路径，后者与技能自身「始终报告命令实际返回的路径，不做推断」的约束矛盾。
- **README 全局链接前置条件缺失**：补充 `pnpm link --global` 要求 `PNPM_HOME` 已设置且在
  PATH 中，以及必须重开终端 / 编辑器才能让新写入的环境变量生效（否则分别报
  `ERR_PNPM_NO_GLOBAL_BIN_DIR` 与 `The configured global bin directory ... is not in PATH`）。
- **门标识句测试判据与内联门文本脱节**：`test/templates.test.ts` 的提示词校验门 / 功能流程图门
  判据仍要求全文版字面量（`出口有四条`、`流程最终确认门（阻塞）`），而内联进 5 个技能的是
  紧凑版文本（`出口：确认 / 修改 / 拒绝 ...`、`流程最终确认门（强制停止）`），导致 2 个用例恒失败；
  标识句改为紧凑版实际措辞（同时修正判据拦截力用例的篡改目标串），保留四条出口与最终确认门的语义校验。

## [1.18.0] - 2026-10-12

### Changed

- **多 Agent 模式四项优化**：对 explore / workflow / auto-workflow / debug / apply
  五个流程模板统一实施四项改进，降低 token 消耗、消除委派链路断裂风险：
  - **子代理退出守卫**（防 Plan 模式）：所有子代理派发指令末尾强制加入 EXIT GUARD，
    完成分配任务后 MUST 立即停止返回回执，MUST NOT enter plan mode / design mode /
    propose next steps；编排器是唯一有权判停与推进阶段的角色。
  - **数据共享强制执行**：子代理 MUST FIRST 读共享上下文包再做增量查询，
    MUST NOT 绕过包重读 proposal/specs/design 或重跑已覆盖的 CodeGraph 查询；
    `tr-impl-debug.ts` 的调查摘要从可选提升为强制优先读。
  - **测试内联实现**（裁 `venus_tr_test_generate` 委派）：apply 与 debug 中的
    `[测试]` 任务不再委派外部技能，改为内联测试编写规则（框架检测 → 风格对齐 →
    BCDE 边界覆盖 → 反模式防护），消除委派链路断裂导致流程丢失的风险。
    `venus_tr_test_generate` 技能保留供独立手动调用。
  - **allowedTools 同步修订**：`spec-apply.ts` 移除 `skillDelegation(['tr_test_generate'])`；
    `tr-impl-debug.ts` 同步移除；测试回归锁更新。
  - **移除 `Bash(codegraph:*)` 白名单误导**（10 个模板）：CodeGraph 仅有 MCP 工具形态，
    不存在 CLI 命令；`Bash(codegraph:*)` 在 allowedTools 中的存在暗示 AI agent
    可使用不存在的 Bash 命令，导致 MCP 工具异常时误回退到永远失败的 CLI 路径。
    全数替换为已有的 `mcp__codegraph` MCP 双写覆盖；测试断言同步更新。
  - **Auto-workflow 过渡指令防跳过**：Phase 1→Phase 2 的 "Announce then execute" 措辞
    改为 "Execute first, announce later"，消除宣告作为响应自然终止点导致 Phase 2
    被跳过的风险。skill 版与 command 版同步修订。

## [1.9.0] - 2026-09-30

### Added

- **`venus init` 确定性预扫描**（变更 `improve-init-project-scan`，新增模块
  `src/core/project-scan.ts`）：`venus init` 新增由纯 Node 代码执行的**确定性预扫描**，
  提取机器可判定事实（标志文件 / 构建设施 / 目录骨架 / 依赖清单 / 配置键名 / 路由声明位置），
  导出 `scanProject()` 与 `renderScanReport()`，在 `runInit()` 中于依赖自检语义位置之后接入，
  报告与 `renderDependencyReport()` 并列打印。新增 `--no-scan` 逃生阀
  （Commander 的 `--no-scan` → `scan: false`）；`InitResult` 追加 `scanReport` 字段
  （`--json` 契约无破坏）。**非阻断**：扫描任何失败仅 WARN + 记入 `failures`，
  MUST NOT 抛异常中断 init、MUST NOT 使退出码非零。
- **扫描基线 `.venus/scan-baseline.json`**：确定性预扫描的落盘产物（本机产物，不入库，
  整体覆盖写），含 `version` / `scannedAt` / `scope` / `limits` / `signals` / `candidates` /
  `failures`。定位为**给技能读的脚手架** —— 免去技能重复机械探测，非交付物；
  写入失败只落入 `failures` + WARN 文本，不抛异常。
- **`venus_tr_init_project` 项目知识文档生成能力**：技能正文扩写为
  「读基线 → 五类语义扫描 → 逐份确认 → 落盘 → 回写 context」；五类文档落
  `docs/project/<类型>/`（中文文件名：技术框架 / 模块与功能点 / 数据库 / API规范 / 安全规范）
  + 索引 `docs/project/README.md`；某类无内容则**不生成**该文档，索引仍列出全部五类并对
  未生成者标「不适用 + 探测依据」。委派 `venus_tr_docs_feature_doc`（可选降级，
  **不注入 DEPS**，默认安装集维持 **9 项**）。
- **`writeContextToConfig()`**（`src/core/project-config.ts`）：只替换 `context:` 段
  （`context: |` + 缩进块），其余逐行保留；MUST NOT 重新序列化整个 YAML（会丢注释与未知段）；
  与 `writeWorkflowsToConfig()` 共用抽出的段替换实现。
- **能力规格 `init-project-scan`**：为上述能力链新增规格，锁定契约 C1–C5 ——
  `ProjectScanReport` 形状、CLI 增量契约、五类文档路径契约、人工域标记契约与
  「信号 / 候选」判定层级。
- **人工域标记契约**：`<!-- 人工域:开始 -->` … `<!-- 人工域:结束 -->` 成对注释界定文档中
  逐字保留的段落，未标记段落一律可重派生；机制与 `derive-command.ts` 的 `<!-- CMD:SKIP -->`
  同构。破损情形一律取**保留侧**（未闭合保留至文末、嵌套乱序保留最外层最大连续区间，均记 WARN）。
- **`CONTEXT.md` 术语**（`openspec/CONTEXT.md`）：新增 6 条 —— 项目扫描 / 确定性预扫描 /
  扫描基线 / 信号与候选 / 人工域标记 / 不适用类。

### Changed

- **`tr-init.ts` 的 command content 改为单一源派生**：由手工双写改为
  `deriveCommandContent()` 按 `<!-- CMD:SKIP -->` 标记从 skill instructions 派生，
  消除「双模板漂移」在该技能上的最后一处存量；7 个 `spec-*.ts` 已用同一机制。
- **白名单随委派面同增**：`venus_tr_init_project` 写入 `CODEGRAPH_MCP`（裸服务器 + 9 具名
  工具）与 `Skill(venus_tr_docs_feature_doc)`；**禁用 `Skill(*)`**，**不加**
  `SUBAGENT_DISPATCH`（正文无派发动作）。两处回归锁同步：CodeGraph 技能数 10 → 11、
  经 `Skill` 委派的技能清单 9 项 → 10 项。
- **敏感值零外泄与框架结论不外推**（硬约束）：`signals.config` 条目**只有 `keys` 无 value
  字段**（类型层杜绝取值外泄，提取函数内即丢弃取值）；jar / 依赖只进 `candidates`
  并带「候选」note，MUST NOT 进 `signals` ——「jar 存在 ≠ 框架在用」（实测某项目有
  spring jar 但源码仅 1 处 import，机械判定必误报）。排除清单含 venus 自身产物目录
  （`.claude/` / `.venus/` / `.codegraph/` / `openspec/` / `node_modules/` / `dist/` 等），
  否则 `.claude/skills/` 下 27 个技能目录会被误报为项目信号。
- 版本号 1.8.0 → 1.9.0

### 说明

- **非破坏性，无迁移动作**：`venus init` 既有 option（`--tools` / `--force` / `--no-deps` /
  `--onboarding`）行为**逐字不变**；默认安装集维持 9 项（8 显式 + 1 注入），**无 BREAKING**。
  既有项目执行一次 `venus init` 即可获得扫描基线与项目知识文档骨架。

## [1.8.0] - 2026-09-30

### Changed

- **探索文件改为提案生成时移动并删除源件**（变更 `improve-workflow-artifact-dataflow`）：
  `openspec/explorations/*.md` 由「持久化探索记录」改为探索期的**暂存**文件 —— 提案生成
  时**移动**（非复制）为变更目录的 `exploration.md`，移动成功且目标校验通过后删除暂存区
  源件，**流程中只保留一份**；移动失败保留源件。规则**不追溯**搬迁或删除生效前的历史文件。
- **评审需求文档改为归档时生成**：`需求文档.md` 不再由提案校验后的各工作流生成，改由
  `venus_spec_archive` 的**预归档检查点（步骤 4.8）**与 `venus_spec_bulk_archive` 的
  平行步骤（a.6）从**最终制品**生成，随后随归档目录迁移至 `openspec/devdocs/`。原 4 条
  「校验通过后生成」链路（`tr-impl-workflow` / `tr-impl-auto-workflow` / `tr-impl-genfull` /
  `tr-impl-debug`）全部移除；故提案校验通过、甚至实现完成后该文件可能尚不存在，属预期行为。
- **调试侧「生成 / 就地增量对齐」双分支能力整体迁移至归档侧**：原 `venus_tr_impl_debug`
  Phase 7.3 的存在性判定与**人工域保护**（`## 基本信息` 与 `## 八、评审记录` 逐字保留，
  一~七按当前制品重新派生）迁为归档生成的「已存在」分支，调试流程不再触碰需求文档。
- **依赖注入调整，默认生效集由 8 项变为 9 项**：`spec-archive` / `spec-bulk-archive` 新增
  依赖 `tr-docs-requirement-doc`，故 `resolveWorkflows()` 在默认显式集（8 项）之外注入
  该技能，生效集为 **9 项**。未配置 `workflows` 的项目执行 `venus update` 后自动补齐并提示。
- **白名单随委派面同增同减**：`spec-archive` / `spec-bulk-archive` 各补
  `Skill(tr_docs_requirement_doc)`；`tr-impl-workflow` / `tr-impl-debug` /
  `tr-impl-genfull` 剔除该条目；`tr-impl-auto-workflow` 因 Phase 5 内联归档步骤仍委派而保留。
- **术语同步**（`openspec/CONTEXT.md`）：「探索文件」「人工域」「就地增量对齐」
  「工作流技能套件」改写触发主体与语义，新增「归档生成制品」。

## [1.7.0] - 2026-09-28

### Added

- **工具调用白名单的调用类扩展**（变更 `improve-skills-tool-whitelist`）：技能与指令在
  Claude Code 中运行时，除对话级确认门之外的调用不再逐次弹权限窗 —— 补齐了三类此前完全
  缺失的放行条目，管线可连续自动执行。
- **CodeGraph MCP 条目双写**：使用 CodeGraph 的 10 个技能同时写入裸服务器形式
  `mcp__codegraph` 与 9 个具名工具条目。此前白名单只有 CLI 形态 `Bash(codegraph:*)`，
  而正文实际调用的是 MCP 工具 —— **两者是两套工具名，互不覆盖**。整服务器形式存在
  「不自动放行」的失效报告，双写使任一路径生效。
- **技能间委派条目**：7 个技能写入 `Skill(venus_xxx)` 精确条目（genfull 8 个、debug 4 个、
  auto-workflow / workflow 各 3 个、auto-migration 2 个、spec-propose / spec-apply 各 1 个）。
  **禁用 `Skill(*)` 通配**（不可靠且会一次性放行全部技能）。
- **子代理派发条目**：6 个确有派发动作的技能写入 `Agent, Task`（新旧工具名双写，兼容
  派发工具更名）。授权面向子代理传递，故**不整类放行** —— 仅错误处理段落提及「子代理失败」
  不构成派发。
- **会话级权限载体**（`src/core/permissions.ts`）：`venus init` / `venus update` 额外把本工具集
  条目**非破坏合并**进 `.claude/settings.json` 的 `permissions.allow`。存在的理由：frontmatter
  的授权**仅覆盖调用当轮**、用户下一条消息即释放，跨轮次长管线需要会话级放行。语义为
  「不删既有条目、不碰 `deny`、过滤 `Bash(*)` 一类全量放行条目、既有文件非法 JSON 时保留原文件
  仅告警、幂等」；写入失败不阻断安装。
- **白名单共享常量模块**（`src/core/templates/tool-whitelist.ts`）：`CODEGRAPH_MCP` /
  `SUBAGENT_DISPATCH` / `skillDelegation()`，供模板以拼接方式引用，避免 27 份手写漂移。

### Changed

- **指令白名单由硬编码改为派生自配对技能**（**核心修复**）：适配器此前对全部 27 个斜杠指令
  一律写死 `allowed-tools: Bash(venus:*)`，无视配对技能已有的完整白名单 —— 经 `/venus:*`
  执行时文件读取、检索、图谱查询、技能委派全部弹窗。现由 `getCommandTemplates()` 单点回填
  配对技能的白名单（`CommandTemplate.allowedTools` 为**可选**，因 27 个指令模板工厂彼此不知道
  配对技能、设必填会迫使白名单复制 27 份；`CommandContent.allowedTools` 为**必填**，作为
  「白名单必须存在」的强制点）。删除 `VENUS_CLI_ALLOWED_TOOLS` 常量。
- **存量漂移修复**：`venus_tr_impl_auto_workflow` 正文的 1.2.1.5 多项目扫描与 Phase 4 批调度
  均要求派发子代理，白名单却无对应条目（历史决策已与实际产物脱节）—— 随本版修复。
- **`venus_spec_bulk_archive`**：由仅 `Task` 改为 `Agent, Task` 双写。
- **术语修正**：`openspec/CONTEXT.md` 的 workflow 计数 23 → 27（实测值）；补入「工具调用白名单」
  与「会话级权限载体」两条术语，并与「归档标签白名单」明确区分。
- **文档同步**：`docs/skills-manual.md`（25 处白名单列举 + 新增白名单组合规则小节）、
  `docs/genfull-guide.md`、`docs/migration-suite-guide.md`、`AGENTS.md` 修改守则与仓库地图。

### 说明

- **非破坏性，无迁移动作**：frontmatter 字段名与语法格式完全沿用，仅值域扩大；下游消费方
  （`show` 详情展示、`validate` 字段校验）不受影响。存量项目执行一次 `venus update` 即可获得
  新白名单，**无需 `--force`**（手改保护由「文件内记录指纹 vs 文件内容指纹」判定，模板变更不触发误判）。
- **明确不做**：`src/commands/generate.ts` 骨架技能的裸 `Bash` 白名单（等价全量放行）维持现状，
  属存量行为，留作后续单独评估；本次**不扩大**任何技能的 `Write` / `Edit` / `Bash(...)` 授权面。

## [1.6.0] - 2026-09-28

### Changed

- **多子代理派发的共享资源协议**（变更 `improve-workflow-subagent-resource-sharing`）：
  派发多子代理时的 token 消耗从「随派发单元数成倍放大」改为「与单元数解耦」——
  协调者一次性产出共享制品，子代理只读共享制品而非各自重读全量变更制品。
- **共享上下文包**（`spec-apply.ts` Steps 6，单一源）：首次派发前**一次性**产出
  `context-pack.md` 于流程级临时工作区，含六节 —— `## 变更摘要` / `## 契约` /
  `## 规范要点` / `## 文件归属表` / `## Codebase 摘要` / `## 已产出（跨单元可见）`；
  此后每批**只追加**产出登记，不重产整包。包是子代理的**唯一必读制品**。
- **产出登记表**：每批完成后协调者把该批产出文件与公开签名追加进包，使后续批次子代理
  无需重扫代码库即可获知前序产出（消除跨波次重复探索）。
- **回执最小化**：子代理回执固定四列 `<任务 id> | <状态> | <产出文件> | <公开签名>`，
  **MUST NOT 粘贴代码正文**（失败任务仍须含失败原因摘要）；「公开签名」定义为该单元产出中
  可被其他单元引用的符号签名，无则记「无」（不留空、不编造）。
- **共享指令前缀**：调度指令固定为「共享前缀（包路径 / 规范要点引用 / 回执格式 / 禁止项）
  → 单元差异（本单元任务清单）」，同一流程内前缀**字节一致**。
- **调度指令瘦身**：`ai-coding.md` 规范摘要从指令内联**移出**（改引用包 `## 规范要点` 节）；
  任务细节**保持内联**（使子代理无需读 tasks.md）。分界为「跨单元不变量共享、单元变量内联」。
- **禁止项与包缺口回执**：子代理 MUST NOT 重读 proposal/specs/design、MUST NOT 重跑包已覆盖的
  CodeGraph 查询；MAY 对包未覆盖内容补查，但回执 MUST 附**包缺口回执**，协调者据此回填。
  包是制品的**蒸馏视图而非替代品** —— 缺项时须补查制品本身，MUST NOT 凭包猜测字段或契约。
- **派发协议规格化**（补齐既有规格缺口）：派发单元 / 并发上限（缺省 3、非法值回退）/ 滑动窗口
  派发 / 跨单元同文件拆出并发组 / 任务勾选与失败重试由协调者集中管理 / 无子代理能力时全串行降级 ——
  首次写入规格。
- **批次形态豁免与 auto-mode**：批次含 <2 派发单元时协调者直接实现且**不产出包**；
  `auto-mode=true` 只跳过设计确认门，共享资源协议**不豁免**。
- **fail-safe 降级**：工作区不可写 → 回退系统临时目录；包产出失败或项目无
  `openspec/rules/ai-coding.md` → **退化为既有内联注入 + WARN，绝不阻断实现**。
- **多项目扫描单代理化**：`venus_tr_impl_auto_workflow` 与 `venus_tr_impl_workflow` 的 1.2.1.5
  由「每项目一个子代理」改为「**单个子代理内串行扫描全部待查项目**」——原实现为顺序派发
  （无并行收益却有 N 次子代理冷启动），合并为 1 次为严格改进；降级仍保持**项目粒度**。
- **auto-workflow 显式继承声明**：Phase 4 明文声明继承 `venus_spec_apply` 的派发与共享资源
  协议四载体，MUST NOT 另立派发指令格式或重复协议文本。
- **debug 流程级探查摘要**（`venus_tr_impl_debug`）：新增
  `.openspec-tmp/debug-<keyword>/investigation-digest.md`（keyword 为调试主题的 kebab-case
  关键词，与探索文件同规则）；Phase 2 起始**先读复用**、仅做**增量查询**、逐步骤**增量写入**；
  新增**失效规则**（修复改动代码后受影响范围标记失效并重新查询）；调试循环回边同样先读；
  Phase 7 收尾**统一清理**（含非缺陷与中途退出路径）。摘要**仅为流程内缓存**，不替代诊断记录
  与 Phase 6 对 `exploration.md` 的持久化。
- **auto-migration 规范要点改写入包**（`venus_tr_impl_auto_migration`）：Phase 3 由「每个子代理
  指令内联注入目标项目规范要点」改为「**写入包的 `## 规范要点` 节**」（BINDING 约束地位不变）；
  包不可用时退化为内联注入 + WARN。
- **结构指标断言**：新增 `test/subagent-resource-sharing.test.ts`（18 用例）锁定 A1–A8 —— 包六节
  与路径、一次性产出与追加规则、规范摘要移出、禁止项与缺口回执、共享前缀字节一致、两技能
  四处单代理化、debug 七串两处、auto-migration 三串两处；并含反向断言（旧内联表述与
  「每项目一个子代理」残留不得回归）。

### 已知落差

- `venus_spec_propose`（按能力派发子代理生成 delta spec）与 `venus_spec_bulk_archive`
  （按变更派发子代理）存在同类冗余，但派发粒度不同，**本次未同步**，待后续单独变更处理。
- 真实 token 计量无法在自动化测试中复现，本次以**可断言的结构指标**替代，未追加实测比对。

## [1.5.0] - 2026-09-28

### Added

- **测试用例生成能力优化与四模式接入**（变更 `improve-tr-test-generate-case-rationalize`）：
  `venus_tr_test_generate` 从"独立可用"升级为"被编排链路消费"。
- **测试层级路由**（`tr-test.ts` 阶段一 1.3）：在语言/框架 schema 路由之外新增**测试层级**
  维度（单元测试 / 功能级测试），二者正交；按被测对象粒度与变更性质自动判定；项目缺功能级
  工具链时降级为单元测试并提示（MUST NOT 生成无法运行的测试代码）。`SCHEMA_JAVA` 新增
  J6.5 功能级小节（`@SpringBootTest` / `@WebMvcTest` + 模板 G），`SCHEMA_NODE` 新增 N2.5
  功能级小节（supertest）。
- **该不该测闸门与不测清单**（阶段二 2.1）：纯数据类的取值读写方法、无分支的转发方法、
  私有方法、框架生命周期回调、自动生成的代码不进入场景设计；落入清单必须输出"已评估、
  判定不生成"的结论与依据，**不得静默跳过**——使"没写测试"与"没评估过"可区分。
- **用例优先级分级**（阶段二 2.4）：P0 核心业务链路必生成 / P1 默认生成 / P2 边界补充
  需显式确认才生成；分级**影响生成决策**，而非仅作标注。
- **用例去重与合并规则**（阶段二 2.5）：同构输入强制合并为参数化用例，跨方法重复断言
  提取为共享断言。
- **FIRST 原则补回**（「强制约束」区）：Fast / Independent / Repeatable / Self-validating /
  Timely 五要素及违例特征。该约束在能力 spec 中已声明为 SHALL，但 v3.0 重构时实现丢失
  （`grep -c FIRST` 结果为 0），本次补回实现。
- **覆盖度度量**（阶段五 5.1）：优先实测（Java JaCoCo / Node c8 或 `--coverage`），
  无工具链时降级为「规格场景 → 用例」静态映射矩阵并**强制标注"未实测覆盖度"**；
  两种方式都必须列出未覆盖清单，不得仅给百分比。
- **`[测试]` 任务类型标签**（并列第五类）：`TASKS_TEMPLATE` 与 tasks artifact 生成指令
  扩为并列四类（`[代码]` / `[测试]` / `[DB脚本]` / `[使用说明]`），`[测试]` 带层级
  （`[单元]`/`[功能]`）与优先级（`[P0]`/`[P1]`/`[P2]`）子标注。`tr-commit-push` 早已按
  该标签工作，但此前没有任何模板会产出它——三处口径不齐本次拉通。
- **apply 测试执行关卡**（`spec-apply.ts` 新增 Step 9）：编译检查之后独立运行，**仅限
  变更范围**（`[测试]` 任务产出 + 变更文件的既有测试）；范围内失败自动修复重试上限 3 次后
  暂停且不进入归档；**范围外存量失败仅 WARN 不阻塞**（存量测试已红的项目很常见，全量判定
  会让关卡不可用而促使用户绕过）；项目无测试框架时降级 WARN 跳过。
- **任务输出类型扩为三类**（apply）：代码实现 / **测试代码** / 补充文档。`[测试]` 任务
  委派 `venus_tr_test_generate`，且 **MUST NOT 走补充文档的 `产出:` → `attachments/`
  路由**（测试代码落在 attachments/ 下无法执行）。
- **propose 测试规划判定**：逐个 specs Scenario 评估可测性——可测者产出带层级与优先级的
  `[测试]` 任务；不可测者仍产出 `[测试]` 任务记录"已评估、判定无需测试"的依据。
- **auto-workflow 自动通关测试关卡**（Phase 4.3）：继承 apply 的 §9 并 auto-pass；
  3 次修复后仍失败则暂停报告，**不得静默通过、不得进入归档**。
- **debug 回归测试委派**（4.2）：编写动作改为委派 `venus_tr_test_generate`（复用框架检测与
  既有风格对齐），同时**保留** debug 的两条硬要求——回归测试 MUST 覆盖缺陷链路的
  「异常节点 + 根因节点」，且 MUST 修复前 FAIL、修复后 PASS；委派不可用时降级自研并 WARN。
- **能力规格漂移修订**（`specs/tr-test-generate/spec.md`）：分层测试编写指南原以
  Vitest `vi.mock()` / `test.each` 写死单一语言，与 v3.0 多 schema 定位冲突，改为语言无关表述。

### Changed

- **BCDE 场景矩阵标注自洽修正**（`tr-test.ts` 阶段二）：示例原把「参数为 null → 抛异常」、
  「空集合入参」标为 `B`（正常路径），但按 BCDE 自身定义（Boundary：Null、空值）应为
  `Boundary`。示例是 AI 生成用例时的模仿对象，错误标注会使覆盖度评估失真。同步新增
  **标注自洽硬约束**：null/空集合/空字符串/零值/极值/临界值 MUST 标 `Boundary`。
- **废除固定场景数量配额**（阶段二 2.3）：原「每个方法至少 1-2 正常 + 2-3 边界 + 1-2 业务
  规则 + 1-2 异常」对每个方法一律适用，**无"该方法是否值得测"的前置判定**，直接驱动为凑配额
  生成低价值用例。改为场景数量由**分支复杂度**与**用例优先级分级**共同决定，并明确禁止凑数。
- **分层测试策略语言无关化**（阶段三）：移除绑定单一语言的表述，Mock 与参数化 API 一律按
  检测到的语言从 `schema-*.md` 取用；补充代码层次与测试层级的关系说明。
- **归档摘要补充标注改为标签白名单识别**（`spec-archive.ts` / `spec-bulk-archive.ts`）：
  原逻辑为"收集**所有非 `[代码]`** 的类型"，会把 `[测试][单元][P0]` 中的 `单元`、`P0`
  误收为任务类型（产出 `[含测试/单元/P0]`）。改为只识别白名单 `[测试]`/`[DB脚本]`/
  `[使用说明]`，白名单外忽略并可 WARN。
- **`tr-impl-workflow` 职责边界显式化**：实现期核实该技能为 explore → propose → verify
  三阶段、**不含代码实现**，故测试执行关卡不由其承担。正文新增声明"测试关卡由 apply 承担，
  本技能只规划 `[测试]` 任务"，避免误读。skill 版与 command 版双份正文同步。
- `tr-impl-auto-workflow` 的 `allowedTools` 补录 `mvn` / `gradle` / `ant` / `go` / `cargo`
  ——该技能继承测试关卡后会在 Java/Go/Rust 项目执行测试命令，原白名单只有 `npm`/`pnpm`/
  `node`，会被权限拦截。
- 版本号 1.3.1 → 1.5.0

## [1.3.1] - 2026-09-28

### Changed

- **本机产物统一改为不入库**：`.gitignore` 的 `.venus/` 条目扩展为覆盖 `.claude/`
  （dogfood 产物）—— 原规则只忽略 `.claude/` 下 openspec 相关部分，venus 产物入库
  65 个文件，与 `AGENTS.md` 项目约定「`.venus/` 与 `.claude/` 都提交到 git」一致，
  但该约定与 `.gitignore` 实际行为**互相矛盾**（`.venus/` 被忽略且历史上从未纳管）
- 本次按「本机状态不入库」统一：`.venus/`（本项目配置）、`.claude/`（dogfood 产物）、
  `openspec/`（本地产物）、`.codegraph/`（索引）全部由 `.gitignore` 排除；
  **可提交的模板真源是 `skills/` 静态快照**（CI 的 `skills-parity` 漂移检查只针对它，
  实测不依赖 `.claude/`；`test/` 亦只用临时目录中的 `.claude/`）
- `git rm -r --cached .claude` 移除已跟踪的 65 个文件（工作区文件保留不动）
- `.gitignore` 随之清理三个被 `.claude/` 整目录条目涵盖的冗余条目：
  `.claude/skills/openspec-*/`、`.claude/commands/opsx/`、`.claude/settings.local.json`
- 影响面：本仓库不再有「模板 → 快照 → dogfood」三层一致性中的 dogfood 入库层。
  `AGENTS.md` 守则 8 与项目约定、`README.md` 工程保障段同步改写（明确"不入库"与
  可提交真源）。本机刷新约定不变：`pnpm generate:skills` 刷快照、`venus update` 刷 dogfood
- 版本号 1.3.0 → 1.3.1

## [1.3.0] - 2026-09-28

### Changed

- **`venus update` 手改保护判定改用内容指纹**：原实现只用 frontmatter `generatedBy`
  版本号一个信号推断产物是否被手改，存在两个方向的错误 ——
  (1) **模板正文变更而版本号未递增时**，产物被误判为"用户手改"而无法升级，只能加
  `--force`，而 `--force` 会连带覆盖**真正手改过**的产物、失去保护（该顺序依赖曾于
  1.2.0 作为操作约束写入 `AGENTS.md` 守则 8）；
  (2) **包版本号一旦递增**，被手改的旧版本产物反被判为"可升级"而**静默覆盖**
  （`isFromEarlierVersion` 实现为 `!==` 而非"早于"，名实不符），`skippedModified`
  完全不触发。
  根因是判定信号不足：版本号未递增时，"未改动的旧产物"与"被手改的产物"在信息上
  不可区分。修复为在产物 frontmatter 记录 `metadata.generatedFingerprint`
  （新增模块 `src/core/command-generation/fingerprint.ts`）：指纹由产物内容派生
  （先置空指纹行打断自引用、归一化行尾为 LF 后取 sha256），生成时两趟拼装回填。
  判定改为「指纹自洽 ⇒ 自上次由 venus 写入后未被改动 ⇒ 安全升级」，**独立于版本号**
- 判定分支与归入：未安装 → 安装；内容与内置一致 → 幂等跳过（不重写）；
  **指纹自洽 → 升级**（核心修复）；**无指纹字段的存量产物 → 回退原版本号判定**
  （行为与旧版完全一致，零回归；一经升级即带上指纹，保护转为精确）；`--force` → 覆盖；
  其余（指纹失配 ⇒ 被改动）→ 跳过并列出。`isFromEarlierVersion` 更名为
  `isLegacyVersionMismatched` 并订正注释，明示"版本号不一致"而非"早于"，且仅供存量回退
- `generatedBy`（版本号）**不再参与**手改保护判定，仅保留供 `venus show` 展示；
  `AGENTS.md` 守则 8 的"先递增版本号再 update"约束随之**整条删除**
- 连带修复：CRLF 行尾污染不再被误判为手改（指纹计算归一化行尾，`show` / `update`
  的 frontmatter 解析容忍 `\r`）；`update` 与 `show` 各自复制的 `generatedBy` 正则
  收敛到指纹模块的 `readGeneratedBy`，消除格式漂移导致两处行为静默分叉的隐患
- 版本号 1.2.0 → 1.3.0；全部生成产物随指纹字段重生成（`skills/` 快照与 `.claude/`
  dogfood 产物）

### Added

- `test/validate-update.test.ts` 新增 6 条用例，覆盖此前**零覆盖**的"旧版本自动升级"
  分支：指纹确定性、模板变更而版本号未递增仍能升级（本题核心）、被手改的旧版本产物
  不再被静默覆盖（反向缺陷）、存量产物回退（无指纹 × 版本不一致 / 版本一致）、
  CRLF 行尾污染不误判 —— 其中 5 条已在旧实现上验证为失败（真回归测试）

## [1.2.0] - 2026-09-28

### Changed

- **调试技能排查深度分级**（`venus_tr_impl_debug`）：排查阶段新增**事前分级**步骤
  （编号 `2.2.3.5`，十进制插入以**不重排既有编号**）—— 位于常规查询（文件结构 →
  符号定位 → 调用链与爆炸半径）之后、深度探索之前，按三条客观信号选定排查路径：
  (a) 爆炸半径（`codegraph_impact` depth ≤ 2 受影响符号数 ≥ 5 或受影响文件数 ≥ 3）；
  (b) 跨 ≥ 2 个模块 / 目录；(c) 未能一步定位单一高置信根因。任一命中即**深度路径**，
  否则走**轻量路径**（止步于常规查询，不执行 6 维根因深度分析）。信号取值 MUST
  可追溯至实测查询结果（MUST NOT 编造「半径小」以走轻量路径）；信号缺失或落在
  阈值边界时取深度路径（宁可多查不漏）
- 深度探索（原 2.2.4）的**内容与编号保持不变**，仅**触发条件扩展**为「分级为深度路径
  **或** 轻量路径未定位单一高置信根因」—— 原事后触发保留为**升级兜底**。兜底是
  **触发条件**而非独立步骤（MUST NOT 新建独立章节或编号），由此大范围缺陷即便已
  一步定位根因仍执行 6 维分析，同时轻量路径不会因分级判错而卡死
- 分级与缺陷链路图**解耦**：分级只决定深度探索是否执行；2.5 缺陷链路图与流程最终
  确认门对两条路径**均强制**产出（轻量 ≠ 不验证），不使既有流程图规格失效
- **信号降级**：CodeGraph 不可用时分级**仍生效** —— 信号 (a) 降级为 Grep 文件数
  代理指标，(b)(c) 照常判定，诊断记录标注「信号降级」；与既有 `2.2.0` 降级路径
  语义连续（降级改取证工具，不改能力）
- 分级判定结果（三条信号取值 / 所选路径 / 是否降级）随根因分析一并持久化到变更
  `exploration.md`，使「为何走这条排查路径」可事后复盘
- **需求文档更新分支**（`venus_tr_impl_debug` Phase 7.3）：深度复查之后、生成之前新增
  **存在性判定**（范围仅 `openspec/changes/<change-name>/需求文档.md`）——**不存在**时
  调 `venus_tr_docs_requirement_doc` 非交互生成（既有行为不变）；**已存在**时改为
  **就地增量对齐更新**：`## 基本信息`（需求编号 / 需求名称 / 交付时间，含占位符状态）
  与 `## 八、评审记录` 为**人工域 MUST NOT 覆盖**，`一~七` 章节按同步后的制品重新派生；
  MUST NOT 调用该 skill（其「目标已存在则静默覆盖」规则会抹掉人工内容）；MUST NOT
  删除章节，格式破损时补建缺失章节并记录 WARN，目录不可读时记 WARN 按不存在处理
- 技能正文与其**手写压缩指令正文**双处同步（该技能指令正文为手写压缩版，非经
  `deriveCommandContent` 派生）；`openspec/CONTEXT.md` 新增 6 条术语（排查深度分级 /
  轻量路径 / 深度路径 / 升级兜底 / 人工域 / 就地增量对齐）
- `AGENTS.md` 守则 8 补充**执行顺序**约束：需刷新 `.claude/` dogfood 时
  **先递增版本号、再执行 `venus update`** —— `update` 的升级判定是「已装 `generatedBy`
  版本**早于**当前包版本」，版本号未变时该判定为否、产物被当作"用户手改"跳过，
  此时只能加 `--force` 覆盖，而 `--force` 会连带覆盖**真正手改过**的产物、失去手改保护
  （该顺序在本次交付中由遗漏发现并验证）
  —— **本条已于 1.3.0 消除**：手改保护改用内容指纹，不再依赖版本号与操作顺序

### 已知落差

- 另三处同构的「验证通过后生成需求文档」逻辑（`tr-impl-workflow` /
  `tr-impl-auto-workflow` / `tr-impl-genfull`）**本次未同步**，仍会在需求文档已存在时
  覆盖人工填写内容 —— 建议后续单独变更处理

## [1.1.1] - 2026-09-24

### Added

- 新增 `.gitattributes`：`* text=auto eol=lf` 统一仓库行尾为 LF。修复的环境问题：
  `core.autocrlf=true` 且无 `.gitattributes` 时，checkout/merge 会把工作区中内容有变化的
  文件转为 CRLF，而 `skills/**` 静态快照与模板生成结果恒为 LF（vite 转换 TS 时归一行尾），
  `skills-parity` 的字节级比较随即误报漂移（实测 13 个快照失配）。显式声明后任何 clone /
  checkout 都产出 LF，该测试与环境配置解耦
- `.gitignore` 补充预防性条目：`coverage/`、`*.tsbuildinfo`、`.eslintcache`、
  `.claude/settings.local.json`（当前仓库中均不存在）

### Changed

- `vitest.config.ts` 配置 `testTimeout: 20000`：默认 5s 对 shell 调用外部 CLI 的用例
  （`spec-commands` 的 venus↔openspec 互认校验，单跑约 3.9s）余量不足，全量并发下会间歇性
  超时失败（先例 commit `5ed5f20` 亦记录过同一现象）

### 核验澄清

- 本次**未改动任何已提交内容**：经 `git cat-file -p` 逐字节核实，仓库全部 blob 本就以 LF
  存储（`vendor/auto-package-svn/*` 与 `skills/venus_release_package/scripts/*.sh` 的 CR 字节
  数为 0），`git add --renormalize .` 亦无内容变更。此前观察到的 CRLF 仅存在于**工作区副本**
  （checkout 经 `core.autocrlf=true` 转换所致）—— 故本次新增 `.gitattributes` 属**行为性声明**
  （此后 checkout 产出 LF），非内容规范化。注意 `git show <rev>:<path>` 会应用行尾转换，
  测量 blob 行尾须用 `git cat-file -p`

## [1.1.0] - 2026-09-24

### Added

- **功能流程图制品与提案交叉验证**：5 个工作流技能（explore / workflow /
  auto-workflow / debug / genfull）在探索阶段产出结构化流程制品
  （Mermaid 流程图 + 关键操作节点清单），经**流程最终确认门**确认后成为
  propose / verify 的**流程基准** —— 独立于提案自身的交叉验证锚点
- 新增模板层唯一源模块 `src/core/templates/flowchart-gate.ts`：承载制品文本与
  两套场景列集（需求版 / 缺陷链路版），以 `buildFlowchartBlock(columns)` 参数化
  渲染、`buildFlowchartCompact(columns)` 压缩渲染，构建期内联进各技能正文
  （不新增技能，技能总数保持 27）
- 产出强度分级：4 个流程类技能（workflow / auto-workflow / genfull / debug）
  **强制产出**；`venus_spec_explore` **条件触发**（无业务功能流程时记录
  「本次无功能流程」直通），不改变其「无固定步骤、无强制产出」定位
- 节点准入规则：节点粒度 = 可独立验证的业务操作单元；每节点 MUST 可追溯代码
  证据（`文件:行`），**新建功能**节点标 `[新建]` + 预期产物（不要求预测文件路径），
  无法追溯证据的节点 MUST NOT 进入清单（反幻觉）
- 调试技能缺陷链路变体：只覆盖缺陷相关节点（前置条件 → 触发 → 异常 → 根因），
  新增 `🔴异常` / `🟠根因` 标记；Phase 4 验证口径改为覆盖「异常节点 + 根因节点」
- 编排技能（genfull）Bridge 1 新增流程图**兜底补建 + 确认**步骤（探索阶段未产出时
  依探索产物强制补建，并入桥梁门决策），并具备幂等性
- 提案技能以流程基准为生成锚点：设计引用流程图与节点清单；任务逐个标注对应节点
  标识（`[N4]` 形）；流程图缺失或未获确认时降级为仅凭探索产物生成并标注降级
- 提案验证技能新增维度 **D10 流程图节点覆盖度**：`覆盖度 = 被覆盖节点数 ÷ 总节点数`，
  与既有维度同权重纳入 90% 统一阈值；优先按节点标识显式标注匹配、未标注时辅以
  语义等价判定；无 `## 功能流程图` 段时该维度 SKIP（不计入分母、不判 FAIL）；
  评分不足时逐条列出未覆盖节点标识与操作名
- 与既有 D9（Business Steps）职责分离互补：D9 检查提案自身是否拆解复杂操作
  （自证），D10 与外部流程基准比对（他证）；D9 保留不动
- `openspec/CONTEXT.md` 新增 6 条术语：功能流程图 / 关键操作节点 / 流程最终确认门 /
  节点覆盖度 / 流程基准 / 缺陷链路，并与既有「提示词基线」「业务流程图」「D9」显式划界

### Changed

- `venus_spec_verify_proposal` 维度数由 9 增至 10（描述、章节标题、总分公式的
  维度区间与触发维度表同步更新）

## [1.0.1] - 2026-09-24

### Added

- `AGENTS.md` 新增「修改守则」第 8 条：**版本号更新规则** —— 完成功能变更时按 SemVer
  三段（BREAKING → major / 功能新增或变更 → minor / 修复·文档·重构·测试·构建 → patch）
  递增 `package.json` 的 `version`，把 `[Unreleased]` 归档为对应版本小节并同步底部链接引用，
  二者**随本次功能提交一并提交**（不再单独提交 `chore: 版本号`）
- `README.md` 安装验证示例中的 `venus --version` 输出同步为当前版本号

## [1.0.0] - 2026-09-24

### BREAKING

- `venus init` 默认行为变化：从全量安装 14 个技能改为安装默认集 7 个
  （`tr-init-project` + spec 全 6：explore/propose/apply/archive/verify/verify-proposal）。
  已安装的产物不会被自动删除（reconcile 仅提示），需恢复全量可执行
  `venus config --set tr-init-project,tr-impl-feature,tr-test-generate,tr-commit-change,tr-review-code,tr-release-version,tr-tools-pwd,tr-tools-list,spec-explore,spec-propose,spec-apply,spec-archive,spec-verify,spec-verify-proposal`

### Added

- profile 配置机制：`.venus/config.yaml` 新增 `workflows` 字段声明本项目要安装的
  workflow，`venus init` / `venus update` 据此过滤生成；字段缺失时使用默认集（7 项）
- 依赖注入自动补全：选了 `spec-propose` 自动补 `spec-verify-proposal`
  （提案评分门），选了 `spec-archive` 自动补 `spec-verify`（归档前验证），
  补入项在输出中提示
- `venus config` 命令三模式：交互式勾选（@inquirer/prompts checkbox）/
  `--show` 打印生效集（含来源与注入标注）/ `--set <list>` 非交互设置（脚本/CI 用，
  非法 id 报错退出非零）
- reconcile 检测提示：init/update 扫描已安装但不在配置集内的 venus 产物，
  保留不删，输出清单提示手工处理（`venus uninstall` 或手动删除）
- onboarding 引导按生效 workflow 集动态过滤（默认集 7 项）
- 新增运行依赖 `@inquirer/prompts`（交互式 checkbox）
- 迁移技能套件三技能（源自 OpenSpec 项目 auto-migration/feature-doc/migration-check
  三功能，语言无关化适配）：
  - `venus_tr_docs_feature_doc`（指令 `tr-docs-feature-doc`，新增第 9 类 `tr_docs` 文档类）：
    扫描源项目功能模块生成功能需求实现文档（4 种输出模式 / 框架档案 / 4 类流程图 /
    反幻觉规则 / CodeGraph 优先自动降级）
  - `venus_tr_impl_migration_check`（指令 `tr-impl-migration-check`）：迁移后源/目标
    六层一致性检查（Controller/Service/DAO/前端/SQL/数据库）+ C1-C6 对抗检查 +
    P0/P1/P2 分级 + 写回验证
  - `venus_tr_impl_auto_migration`（指令 `tr-impl-auto-migration`）：一站式自动迁移编排
    （蒸馏确认门 → 规范加载与提案 → 实现确认门 → 评审子代理与修复循环）
  - 依赖注入：选 `tr-impl-auto-migration` 自动补 `tr-docs-feature-doc` 与
    `tr-impl-migration-check`（编排技能依赖两子技能）
  - 三技能均不入默认集（可选扩展件），经 `.venus/config.yaml` 的 `workflows` 勾选安装

- 工作流技能套件五技能（源自 OpenSpec 项目 workflow/auto-workflow/debug/
  create-requirement-doc 四功能 + 用户级 openspec-proposal-review 定制版，
  语言无关化适配）：
  - `venus_tr_impl_workflow`（指令 `tr-impl-workflow`）：一站式引导工作流
    （结构化探索 checkpoint 体系 + grill 追问 L1-L5 → 提案内联生成 + CLI 降级 →
    自动验证门 → 深度复查与需求文档联动）
  - `venus_tr_impl_auto_workflow`（指令 `tr-impl-auto-workflow`）：全自动管线
    （探索 → 提案 → 验证 → auto-apply（auto-mode=true）→ auto-archive 五阶段）
  - `venus_tr_impl_debug`（指令 `tr-impl-debug`）：一站式调试工作流
    （强制复现 → CodeGraph 分层排查 + 根因确认门 → 关联变更判定 →
    修复 + 强制回归测试调试循环 → 编译检查 → 同步提案 → 验证）
  - `venus_tr_docs_requirement_doc`（指令 `tr-docs-requirement-doc`）：变更提案转
    八章节评审需求文档（双执行模式 / 场景分组 / 伪代码注入规则 / 归档状态输出路由）
  - `venus_tr_impl_review_proposal`（指令 `tr-impl-review-proposal`）：提案完整性复查
    （深度代码库探索 + 8 维度完整性检查 + 合规性验证 + 量化评分；
    Java/Venus4A 专项检查按项目特征触发）
  - 依赖注入（不动点迭代，连带补全传递依赖）：选 `tr-impl-workflow` 自动补
    `tr-impl-review-proposal` 与 `tr-docs-requirement-doc`；选
    `tr-impl-auto-workflow` 自动补 `tr-impl-workflow` 与 `tr-docs-requirement-doc`
    （并连带其依赖）；选 `tr-impl-debug` 自动补 `tr-docs-requirement-doc` 与
    `spec-verify-proposal`
  - 五技能均不入默认集（可选扩展件），经 `.venus/config.yaml` 的 `workflows` 勾选安装

- 共享制品生成协议：新增 `openspec/rules/artifact-generation.md`
  （G1 创建变更 → G2 status/instructions 依赖序循环 → G3 终态确认），
  供 `venus_tr_impl_workflow` 与 `venus_spec_propose` 共同引用，
  同时修复 `venus_spec_propose` 正文对该路径的悬空引用

- 生态引用闭环：`tr-docs-feature-doc` 恢复 NOT-for 边界引用指向
  `tr-docs-requirement-doc`；`tr-impl-auto-migration` 补充
  `/venus:tr-impl-workflow` 完整工作流选项引用（上次迁移因无对应物删除）

- `venus init` 依赖自检与自动安装：检测 codegraph CLI / 用户级 MCP 注册、
  openspec CLI / 项目 `openspec/` 目录，缺失时自动执行
  （`npm install -g`、`claude mcp add codegraph -s user`、`openspec init --tools claude`），
  作为后续功能集成的基础；已存在的依赖只检测不升级，
  安装失败仅警告不阻断主流程，`--no-deps` 可跳过

- 新增技能 `venus_tr_commit_push`（指令 `tr-commit-push`，迁移自源 SKILL tr-commit-push 并新增
  提案分类提交）：SVN 交互式提交——四环节强制确认（提交范围 → 内容清单与功能描述 →
  知识库推送询问 → 最终确认，缺一不可）、提交范围排除（target/、*.class 等编译产物永不提交，
  优先级最高）、UTF-8 无 BOM 注释落盘 + `--encoding UTF-8 -F`、SVN 证书/凭据处理
  （E230001/E215004，密码仅内存与 stdin）、提交后双验证（svn status + svn log --xml）、
  知识库推送（llm-wiki MCP 逐项确认，单次最多 5 个文件分批）；核心增量提案分类提交——
  `/venus:tr-commit-push 提交 <提案名> 提案` 按提案将变更自动归类功能代码/测试代码/文档三类
  （src/test/**、test/**、*Test.java、*Tests.java、*.test.* 归测试；已纳管 docs/**、其余 *.md、
  已纳管 openspec/ 制品归文档；其余归功能代码），N 笔分类分批提交，每笔提交信息尾行标注
  `提案: <变更名>` 溯源，提案关联校验不阻断由用户裁决，任一笔失败即停不回滚已成功笔。
  现有 `venus_tr_commit_change`（Git 版）行为零变更，两技能按 VCS 划分职责（SVN 项目用
  tr-commit-push、Git 项目用 tr-commit-change）；不入默认集，经 `.venus/config.yaml` 的
  `workflows` 勾选 `tr-commit-push` 安装


## [0.1.0] - 2026-09-08

首个可用版本：按生命周期类型（`tr_*`）分类生成与管理 `venus_` 前缀的 Agent 技能。

### Added

**核心功能**
- 7 类生命周期分类体系：`tr_init`（初始化）/ `tr_impl`（实现）/ `tr_test`（测试）/
  `tr_commit`（提交）/ `tr_review`（审查）/ `tr_release`（版本）/ `tr_tools`（工具）
- 8 个内置中文技能（每类 1 个，`tr_tools` 含 `venus_tr_tools_pwd` 查看当前路径等 2 个）
- 同步生成 Claude Code 斜杠指令（`.claude/commands/venus/<type>-<name>.md`）
- `venus init`：生成全部技能与指令到目标项目，含首次 onboarding 引导
- `venus list`：按类型分组列出已安装技能（`--json` 结构化输出）
- `venus show <query>`：查看技能详情（frontmatter / 类型 / 工具白名单 / 正文预览），
  支持前缀与片段模糊匹配，多命中列出候选
- `venus generate --type <tr_*> --name <kebab>`：按类型生成新技能骨架并安装
- `venus validate`：校验技能规范符合性（`venus_` 前缀 / name=目录名 / 必填字段 /
  类型合法），CRITICAL 时退出码 1，可接入 CI
- `venus update`：升级已安装技能到内置模板最新版，手改保护
  （内容一致幂等跳过 / 旧版本自动升级 / 用户手改跳过并提示，`--force` 覆盖）
- `venus uninstall`：干净移除 venus 管理的技能与指令
  （非 venus 技能不碰；`.venus/` 配置默认保留，`--purge-config` 一并删除）
- `venus completion install|uninstall`：shell 补全（bash 的 compgen +
  PowerShell 的 Register-ArgumentCompleter），标记块管理 rc/profile

**项目配置**
- `.venus/config.yaml`：项目背景（context）+ 规则引用（rules 显式 include）
- `.venus/rules/<type>.md`：按类型的规则文件（每行一条，`#` 注释），
  config 引用顺序即注入顺序，删除引用即停用
- `venus generate` 自动将 context 与对应类型 rules 注入骨架正文

**工程保障**
- 三层架构（模板层 → 生成层 → 命令层），`ToolCommandAdapter` 预留多工具扩展
- 每技能按正文实际命令声明 `allowed-tools` 白名单（防止权限拦截）
- `skills/` 静态快照 + parity 防漂移测试（模板变更未重新生成即失败）
- GitHub Actions CI：Ubuntu + Windows 双平台，build → lint → test → 快照一致性
- eslint（typescript-eslint）
- MIT LICENSE、README（安装/使用/架构）、AGENTS.md、docs/getting-started.md

### Changed

- 项目配置从单文件 `venus.config.yaml` 重构为 `.venus/` 目录结构
  （`config.yaml` 显式引用 `rules/` 下规则文件），重复 init 保留用户全部修改

[4.0.0]: https://github.com/mi-agent-tools/compare/v3.0.0...v4.0.0
[3.0.0]: https://github.com/mi-agent-tools/compare/v2.1.0...v3.0.0
[2.1.0]: https://github.com/mi-agent-tools/compare/v2.0.0...v2.1.0
[1.18.1]: https://github.com/mi-agent-tools/compare/v1.18.0...v1.18.1
[1.18.0]: https://github.com/mi-agent-tools/compare/v1.17.0...v1.18.0
[Unreleased]: https://github.com/vshzhe/MiAgentTools/compare/v5.29.0...HEAD
[5.29.0]: https://github.com/vshzhe/MiAgentTools/compare/v5.28.0...v5.29.0
[5.28.0]: https://github.com/vshzhe/MiAgentTools/compare/v5.27.0...v5.28.0
[5.27.0]: https://github.com/vshzhe/MiAgentTools/compare/v5.26.0...v5.27.0
[5.26.0]: https://github.com/vshzhe/MiAgentTools/compare/v5.25.0...v5.26.0
[5.25.0]: https://github.com/vshzhe/MiAgentTools/compare/v5.24.0...v5.25.0
[5.24.0]: https://github.com/vshzhe/MiAgentTools/compare/v5.23.0...v5.24.0
[5.23.0]: https://github.com/vshzhe/MiAgentTools/compare/v5.22.0...v5.23.0
[5.22.0]: https://github.com/vshzhe/MiAgentTools/compare/v5.21.0...v5.22.0
[5.21.0]: https://github.com/vshzhe/MiAgentTools/compare/v5.20.0...v5.21.0
[5.20.0]: https://github.com/vshzhe/MiAgentTools/compare/v5.19.0...v5.20.0
[5.19.0]: https://github.com/vshzhe/MiAgentTools/compare/v5.18.0...v5.19.0
[5.18.0]: https://github.com/vshzhe/MiAgentTools/compare/v5.17.0...v5.18.0
[5.17.0]: https://github.com/vshzhe/MiAgentTools/compare/v5.16.2...v5.17.0
[5.16.2]: https://github.com/vshzhe/MiAgentTools/compare/v5.16.1...v5.16.2
[5.16.1]: https://github.com/vshzhe/MiAgentTools/compare/v5.16.0...v5.16.1
[5.16.0]: https://github.com/vshzhe/MiAgentTools/compare/v5.15.0...v5.16.0
[5.15.0]: https://github.com/vshzhe/MiAgentTools/compare/v5.14.0...v5.15.0
[5.14.0]: https://github.com/vshzhe/MiAgentTools/compare/v5.13.0...v5.14.0
[5.13.0]: https://github.com/vshzhe/MiAgentTools/compare/v5.12.1...v5.13.0
[5.12.1]: https://github.com/vshzhe/MiAgentTools/compare/v5.12.0...v5.12.1
[5.12.0]: https://github.com/vshzhe/MiAgentTools/compare/v5.11.0...v5.12.0
[5.11.0]: https://github.com/vshzhe/MiAgentTools/compare/v5.10.0...v5.11.0
[5.10.0]: https://github.com/vshzhe/MiAgentTools/compare/v5.9.1...v5.10.0
[5.9.1]: https://github.com/vshzhe/MiAgentTools/compare/v5.9.0...v5.9.1
[5.9.0]: https://github.com/vshzhe/MiAgentTools/compare/v5.8.0...v5.9.0
[5.8.0]: https://github.com/vshzhe/MiAgentTools/compare/v5.7.0...v5.8.0
[5.7.0]: https://github.com/vshzhe/MiAgentTools/compare/v5.6.0...v5.7.0
[5.6.0]: https://github.com/vshzhe/MiAgentTools/compare/v5.5.0...v5.6.0
[5.5.0]: https://github.com/vshzhe/MiAgentTools/compare/v5.4.0...v5.5.0
[5.4.0]: https://github.com/vshzhe/MiAgentTools/compare/v5.3.0...v5.4.0
[5.3.0]: https://github.com/vshzhe/MiAgentTools/compare/v5.2.0...v5.3.0
[5.2.0]: https://github.com/vshzhe/MiAgentTools/compare/v5.1.0...v5.2.0
[5.1.0]: https://github.com/vshzhe/MiAgentTools/compare/v5.0.0...v5.1.0
[4.25.0]: https://github.com/vshzhe/MiAgentTools/compare/v4.24.1...v4.25.0
[4.24.1]: https://github.com/vshzhe/MiAgentTools/compare/v4.24.0...v4.24.1
[4.24.0]: https://github.com/vshzhe/MiAgentTools/compare/v4.23.0...v4.24.0
[4.23.0]: https://github.com/vshzhe/MiAgentTools/compare/v4.22.1...v4.23.0
[4.22.1]: https://github.com/vshzhe/MiAgentTools/compare/v4.22.0...v4.22.1
[4.22.0]: https://github.com/vshzhe/MiAgentTools/compare/v4.21.0...v4.22.0
[4.21.0]: https://github.com/vshzhe/MiAgentTools/compare/v4.20.0...v4.21.0
[4.20.0]: https://github.com/vshzhe/MiAgentTools/compare/v4.19.0...v4.20.0
[4.19.0]: https://github.com/vshzhe/MiAgentTools/compare/v4.18.0...v4.19.0
[4.18.0]: https://github.com/vshzhe/MiAgentTools/compare/v4.17.0...v4.18.0
[4.17.0]: https://github.com/vshzhe/MiAgentTools/compare/v4.16.0...v4.17.0
[4.16.0]: https://github.com/vshzhe/MiAgentTools/compare/v4.15.0...v4.16.0
[4.15.0]: https://github.com/vshzhe/MiAgentTools/compare/v4.14.1...v4.15.0
[4.14.1]: https://github.com/vshzhe/MiAgentTools/compare/v4.14.0...v4.14.1
[4.14.0]: https://github.com/vshzhe/MiAgentTools/compare/v4.13.0...v4.14.0
[4.13.0]: https://github.com/vshzhe/MiAgentTools/compare/v4.12.0...v4.13.0
[4.12.0]: https://github.com/vshzhe/MiAgentTools/compare/v4.11.0...v4.12.0
[4.11.0]: https://github.com/vshzhe/MiAgentTools/compare/v4.10.2...v4.11.0
[4.10.2]: https://github.com/vshzhe/MiAgentTools/compare/v4.10.1...v4.10.2
[4.10.1]: https://github.com/vshzhe/MiAgentTools/compare/v4.10.0...v4.10.1
[4.10.0]: https://github.com/vshzhe/MiAgentTools/compare/v4.9.0...v4.10.0
[4.9.0]: https://github.com/vshzhe/MiAgentTools/compare/v4.8.0...v4.9.0
[4.8.0]: https://github.com/vshzhe/MiAgentTools/compare/v4.7.0...v4.8.0
[4.7.0]: https://github.com/vshzhe/MiAgentTools/compare/v4.6.0...v4.7.0
[4.6.0]: https://github.com/vshzhe/MiAgentTools/compare/v4.5.0...v4.6.0
[4.5.0]: https://github.com/vshzhe/MiAgentTools/compare/v4.4.0...v4.5.0
[4.4.0]: https://github.com/vshzhe/MiAgentTools/compare/v4.3.0...v4.4.0
[4.3.0]: https://github.com/vshzhe/MiAgentTools/compare/v4.2.0...v4.3.0
[4.2.0]: https://github.com/vshzhe/MiAgentTools/compare/v4.1.0...v4.2.0
[4.1.0]: https://github.com/vshzhe/MiAgentTools/compare/v4.0.1...v4.1.0
[4.0.1]: https://github.com/vshzhe/MiAgentTools/compare/v4.0.0...v4.0.1
[3.3.0]: https://github.com/vshzhe/MiAgentTools/compare/v3.2.0...v3.3.0
[3.2.0]: https://github.com/vshzhe/MiAgentTools/compare/v3.1.0...v3.2.0
[3.1.0]: https://github.com/vshzhe/MiAgentTools/compare/v3.0.0...v3.1.0
[2.0.0]: https://github.com/mi-agent-tools/compare/v1.0.2...v2.0.0
[1.0.2]: https://github.com/mi-agent-tools/compare/v1.0.1...v1.0.2
[1.0.1]: https://github.com/mi-agent-tools/compare/v1.0.0...v1.0.1
[1.0.0]: https://github.com/mi-agent-tools/releases/tag/v1.0.0
[8.1.1]: https://github.com/mi-agent-tools/compare/v8.1.0...v8.1.1
[8.1.0]: https://github.com/mi-agent-tools/compare/v8.0.0...v8.1.0
[8.0.0]: https://github.com/mi-agent-tools/compare/v7.1.0...v8.0.0
[7.1.0]: https://github.com/mi-agent-tools/compare/v7.0.1...v7.1.0
[7.0.1]: https://github.com/mi-agent-tools/compare/v7.0.0...v7.0.1
[7.0.0]: https://github.com/mi-agent-tools/compare/v6.4.0...v7.0.0
[6.4.0]: https://github.com/mi-agent-tools/compare/v6.3.0...v6.4.0
[6.3.0]: https://github.com/mi-agent-tools/compare/v6.2.0...v6.3.0
[6.2.0]: https://github.com/mi-agent-tools/compare/v6.1.0...v6.2.0
[6.1.0]: https://github.com/mi-agent-tools/compare/v6.0.0...v6.1.0
[6.0.0]: https://github.com/mi-agent-tools/compare/v5.0.0...v6.0.0
[5.0.0]: https://github.com/mi-agent-tools/compare/v4.0.0...v5.0.0
[1.17.0]: https://github.com/mi-agent-tools/compare/v1.16.0...v1.17.0
[1.16.0]: https://github.com/mi-agent-tools/compare/v1.15.0...v1.16.0
[1.15.0]: https://github.com/mi-agent-tools/compare/v1.14.0...v1.15.0
[1.14.0]: https://github.com/mi-agent-tools/compare/v1.13.0...v1.14.0
[1.13.0]: https://github.com/mi-agent-tools/compare/v1.12.1...v1.13.0
[1.12.1]: https://github.com/mi-agent-tools/compare/v1.12.0...v1.12.1
[1.12.0]: https://github.com/mi-agent-tools/compare/v1.10.0...v1.12.0
[1.10.0]: https://github.com/mi-agent-tools/compare/v1.9.0...v1.10.0
[1.9.0]: https://github.com/mi-agent-tools/compare/v1.8.0...v1.9.0
[1.8.0]: https://github.com/mi-agent-tools/compare/v1.7.0...v1.8.0
[1.7.0]: https://github.com/mi-agent-tools/compare/v1.6.0...v1.7.0
[1.6.0]: https://github.com/mi-agent-tools/compare/v1.5.0...v1.6.0
[1.5.0]: https://github.com/mi-agent-tools/compare/v1.3.1...v1.5.0
[1.3.1]: https://github.com/mi-agent-tools/compare/v1.3.0...v1.3.1
[1.3.0]: https://github.com/mi-agent-tools/compare/v1.2.0...v1.3.0
[1.2.0]: https://github.com/mi-agent-tools/compare/v1.1.1...v1.2.0
[1.1.1]: https://github.com/mi-agent-tools/compare/v1.1.0...v1.1.1
[1.1.0]: https://github.com/mi-agent-tools/compare/v1.0.1...v1.1.0
[1.0.1]: https://github.com/mi-agent-tools/compare/v1.0.0...v1.0.1
[1.0.0]: https://github.com/mi-agent-tools/compare/v0.1.0...v1.0.0
[0.1.0]: https://github.com/mi-agent-tools/releases/tag/v0.1.0
