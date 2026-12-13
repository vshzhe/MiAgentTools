# 项目文档索引

> 生成时间：2026-12-13（2026-11-09 初版；2026-11-12 对齐 `20d30ae..7bcf567`；2026-12-07 增量对齐至 `086990d`；2026-12-13 全量对齐至 `35b8169`，扫描基线 v2→v3 重扫；**2026-12-13 docs 对账**至 `21e498f`，校准测试规模） | 基于 `iagent_project_init` 语义扫描

## 文档清单

| 类型 | 文档 | 状态 |
|:---|:---|:---|
| 技术框架 | [架构/技术框架.md](architecture/技术框架.md) | ✅ 已生成 |
| 模块与功能点 | [模块/模块与功能点.md](modules/模块与功能点.md) | ✅ 已生成 |
| 数据库 | —— | ❌ 不适用 |
| API 规范 | —— | ❌ 不适用 |
| 安全规范 | [安全/安全规范.md](security/安全规范.md) | ✅ 已生成 |

## 不适用说明

### 数据库

**依据**：项目无应用级数据库 —— 无 DDL 迁移脚本、无 ORM 映射（Prisma / TypeORM / Sequelize 等）、无 SQLite 运行时依赖。`src/` 全量检索 `sqlite|sequelize|typeorm|prisma|knex|mongoose|CREATE TABLE` 仅命中技能模板中的示例散文，无代码依赖。`package.json:55-58` 的生产依赖仅 `@inquirer/prompts` 与 `commander`。持久化载体均为文本：`.iagent/config.yaml`、`.iagent/scan-baseline.json`、`.iagent/skill-coverage.json`、`.iagent/lessons/*.md`、OpenSpec Markdown。跨变更 SQLite 索引能力已退役（仅 `src/core/legacy-migration.ts` 保留旧装机清理常量）。

### API 规范

**依据**：MiAgentTools 为 **CLI 命令行工具**，对外接口为 Commander.js 注册的 **16 个命令**（`iagent --help` 实测顶层命令，不含 `help` 自身；命令实现文件 17 个，`onboarding.ts` 为 `init` 的引导文本而非独立命令），无 REST/HTTP、WebSocket 或 RPC 端点。`src/` 全量检索 `node:http|node:https|node:net|fetch(|createServer|express|fastify|koa` 无代码命中。命令签名、选项与 `--json` 机器可读输出见 [README.md](../../README.md#cli-命令) 与各命令实现（`src/commands/`）。

---

## 项目类型

- **判定结论**：`cli-tool`（置信度 high；依据：`package.json` 声明 `bin` + 仅 JS/TS 源码 + 无页面/路由信号）
- **判定源**：`src/core/project-type.ts`（确定性纯函数，`detectProjectType`，输入扫描基线 v3 的 `signals.languages` 与 `signals.build[].facts`）
- **维度覆盖**：由 `src/core/skill-coverage.ts` 的覆盖矩阵决定 —— `frontend` 不适用（无 UI 信号）、`service` 条件适用且本项目无请求入口（判定不适用）；
  覆盖结果见 `.iagent/skill-coverage.json` 与 `iagent skills --json` 的 `coverage`
- **维度技能**：`domain` / `architecture` / `data-contracts` / `integration` / `testing` / `build-release` 六份已蒸馏并通过 `iagent skills --score`（均为 100 分）；
  存量侧别技能 `backend-design` / `backend-implement` 归 `legacy`（config 有声明但文件缺失，`iagent doctor` 报 2 条 warning）

## 扫描元信息

- 扫描基线：`.iagent/scan-baseline.json`（v3，2026-12-13 重扫：65 目录 / 350 文件；`projectType=cli-tool`）
- CodeGraph 索引：可用（锁判定 `healthy-writer` —— `writer.pid` PID 存活、`daemon.log` 同 PID 时间戳差 96ms ≤ 60s）
- 基线 failures：无（`failures: []`）
- 基线 limits（v3，无深度 / 文件数上限）：
  - `skipped.ignored = 12`、`skipped.timeout = 0`、`skipped.unreadable = 0`
  - `limits.softTimeout.exceeded = false`（30s 软超时未触发）
  - ⚠️ **跳过所致 ≠ 项目无该内容**：12 项按内置忽略清单与 `.gitignore` / 自定义 ignore 跳过，不代表这些位置不存在相关内容
- 测试规模：114 个测试文件 / 2447 个用例（`pnpm test` 实测全部通过）
- 降级路径：`iagent-feature-doc` 未重跑全量委派（沿用 2026-11 信息基础），模块 / API 信息按 Git 增量（`086990d..HEAD`，24 个提交）+ CodeGraph 主通道定点校准 —— 记 WARN，不阻断
