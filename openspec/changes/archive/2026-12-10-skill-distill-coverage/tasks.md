# Tasks: skill-distill-coverage

<!-- 任务类型标签（并列四类）：
     [代码] 实现代码 / [测试] 测试代码 / [DB脚本] 数据库脚本 / [使用说明] 补充文档（默认产出至 attachments/）
     [测试] 子标注：层级 [单元]/[功能] + 优先级 [P0]/[P1]/[P2]
     补充文档类（非 [代码]/[测试]）MUST 含 `产出:` 字段指定输出路径 -->

> 流程基准：`exploration.md` §功能流程图 N1-N18（已确认，2026-12-10）。

## 1. 扫描基线 v3 与项目类型判定（N1-N3）

- [x] 1.1 [代码] 扩展 `src/core/project-scan.ts`：`SCAN_BASELINE_VERSION` 升 3；`ProjectScanReport` 新增 `signals.languages`（扩展名 → 计数）与 `projectType`（`null` 初值）；`classifyFile` 按扩展名累加计数（只计数不读内容）；读取归一按 `version` 分支兼容 v2 [N1]
  - 文件：`src/core/project-scan.ts`
  - 验证：`pnpm build` 通过；v2 基线读取不抛错
  - Spec Ref：project-type-detection / 扫描基线 v3 与 v2 兼容
  - Scenario Ref：project-type-detection / 扫描基线 v3 与 v2 兼容 / v3 基线写入含新增字段
  - Scenario Ref：project-type-detection / 扫描基线 v3 与 v2 兼容 / 旧装机 v2 基线仍可读
  - Scenario Ref：project-type-detection / 扫描基线 v3 与 v2 兼容 / 语言计数不读文件内容

- [x] 1.2 [代码] 新建 `src/core/project-type.ts`：类型集常量、`detectProjectType(report)` 纯函数（输出 `{primary, confidence, evidence}`）、`resolveProjectType(report | baseline)` 便捷入口 [N2]
  - 文件：`src/core/project-type.ts`
  - 验证：`pnpm build` 通过；同输入两次调用结果深度相等
  - Spec Ref：project-type-detection / 项目类型确定性判定
  - Scenario Ref：project-type-detection / 项目类型确定性判定 / 判定产出类型与证据
  - Scenario Ref：project-type-detection / 项目类型确定性判定 / 判定为纯函数且无副作用
  - Spec Ref：project-type-detection / 类型判定的输入信号
  - Scenario Ref：project-type-detection / 类型判定的输入信号 / 依赖候选不参与判定
  - Scenario Ref：project-type-detection / 类型判定的输入信号 / 语言分布参与判定
  - Spec Ref：project-type-detection / 置信度与 unknown 降级
  - Scenario Ref：project-type-detection / 置信度与 unknown 降级 / 弱信号降级为 unknown
  - Scenario Ref：project-type-detection / 置信度与 unknown 降级 / 降级不阻断蒸馏

- [x] 1.3 [代码] 在 `iagent init` 的扫描落盘链路中调用 `detectProjectType`，把结果写入基线 `projectType` [N2]
  - 文件：`src/commands/init.ts`（或 `src/core/project-scan.ts` 的写出函数）
  - 验证：`iagent init` 后 `.iagent/scan-baseline.json` 的 `projectType` 非 undefined
  - Spec Ref：project-type-detection / 扫描基线 v3 与 v2 兼容
  - Scenario Ref：project-type-detection / 扫描基线 v3 与 v2 兼容 / v3 基线写入含新增字段

- [x] 1.4 [代码] 改写 `src/core/templates/workflows/test.ts` 的 J1 判定段：改为引用 `project-type.ts` 的判定结论（经基线或 `iagent` 输出获取），删除独立 Java 类型判定表作为第二真源 [N2]
  - 文件：`src/core/templates/workflows/test.ts`
  - 验证：正文不再含「`spring-boot-starter-parent` 或 …→ Spring Boot 项目」式独立判定主表；引用单一源路径
  - Spec Ref：project-type-detection / 类型判定单一源
  - Scenario Ref：project-type-detection / 类型判定单一源 / test 技能消费同一判定

- [x] 1.5 [测试][单元][P0] 项目类型判定单测：各类型命中、弱信号降级 unknown、候选不参与、纯函数一致性 [N2]
  - 文件：`test/project-type.test.ts`
  - 验证：`pnpm test test/project-type.test.ts` 全绿
  - Spec Ref：project-type-detection / 项目类型确定性判定
  - Scenario Ref：project-type-detection / 项目类型确定性判定 / 判定产出类型与证据
  - Scenario Ref：project-type-detection / 项目类型确定性判定 / 判定为纯函数且无副作用
  - Spec Ref：project-type-detection / 类型判定的输入信号
  - Scenario Ref：project-type-detection / 类型判定的输入信号 / 依赖候选不参与判定
  - Scenario Ref：project-type-detection / 类型判定的输入信号 / 语言分布参与判定
  - Spec Ref：project-type-detection / 置信度与 unknown 降级
  - Scenario Ref：project-type-detection / 置信度与 unknown 降级 / 弱信号降级为 unknown
  - Scenario Ref：project-type-detection / 置信度与 unknown 降级 / 降级不阻断蒸馏

- [x] 1.6 [测试][单元][P0] 基线 v3 读取兼容单测：v2 基线读取得到 `projectType=null` / `languages=[]` [N1]
  - 文件：`test/project-scan.test.ts`（扩展）
  - 验证：`pnpm test test/project-scan.test.ts` 全绿
  - Spec Ref：project-type-detection / 扫描基线 v3 与 v2 兼容
  - Scenario Ref：project-type-detection / 扫描基线 v3 与 v2 兼容 / 旧装机 v2 基线仍可读
  - Scenario Ref：project-type-detection / 扫描基线 v3 与 v2 兼容 / 语言计数不读文件内容

- [x] 1.7 [测试][单元][P1] 类型判定单一源断言：`test.ts` 正文引用 `project-type.ts` 结论且不再保留独立判定主表
  - 文件：`test/test-skill-templates.test.ts`（新建或扩展）
  - 验证：`pnpm test test/test-skill-templates.test.ts` 全绿
  - Spec Ref：project-type-detection / 类型判定单一源
  - Scenario Ref：project-type-detection / 类型判定单一源 / test 技能消费同一判定

## 2. 覆盖矩阵与覆盖清单（N3、N11、N13）

- [x] 2.1 [代码] 新建 `src/core/skill-coverage.ts`：8 维度定义（id / label / owner / focusPoints）、`resolveCoverage(projectType)` 纯函数、`COVERAGE_UNKNOWN_FALLBACK` 标记 [N3]
  - 文件：`src/core/skill-coverage.ts`
  - 验证：`pnpm build` 通过；维度数 = 8 且 id 唯一
  - Spec Ref：skill-coverage-matrix / 维度集合定义
  - Scenario Ref：skill-coverage-matrix / 维度集合定义 / 维度集合恰为 8 个且 id 唯一
  - Scenario Ref：skill-coverage-matrix / 维度集合定义 / 每个维度带关注点
  - Spec Ref：skill-coverage-matrix / 覆盖矩阵（项目类型到维度适用性）
  - Scenario Ref：skill-coverage-matrix / 覆盖矩阵（项目类型到维度适用性） / 纯 CLI 项目不适用前端维度
  - Scenario Ref：skill-coverage-matrix / 覆盖矩阵（项目类型到维度适用性） / 全栈项目维度全部适用
  - Scenario Ref：skill-coverage-matrix / 覆盖矩阵（项目类型到维度适用性） / 未知类型回退通用维度集
  - Scenario Ref：skill-coverage-matrix / 覆盖矩阵（项目类型到维度适用性） / monorepo 取各 app 判定并集
  - Scenario Ref：skill-coverage-matrix / 覆盖矩阵（项目类型到维度适用性） / 矩阵为纯函数

- [x] 2.2 [代码] 在 `skill-coverage.ts` 实现覆盖清单读写：`coverageFilePath(projectRoot)`、`writeCoverage(...)`、`readCoverage(...)`（缺失/损坏返回 null 不抛错）[N11]
  - 文件：`src/core/skill-coverage.ts`
  - 验证：写出的 JSON 维度顺序稳定；损坏文件读取返回 null
  - Spec Ref：skill-coverage-matrix / 覆盖清单落盘与读取
  - Scenario Ref：skill-coverage-matrix / 覆盖清单落盘与读取 / 蒸馏结束落盘覆盖清单
  - Scenario Ref：skill-coverage-matrix / 覆盖清单落盘与读取 / 覆盖清单写失败不阻断

- [x] 2.3 [代码] 在 `skill-coverage.ts` 实现 `reviewCoverage(coverage, skills)`：输出 `{projectType, expected, missing, notApplicable, legacy}`；coverage 缺失时降级为按配置存在性判定 [N13]
  - 文件：`src/core/skill-coverage.ts`
  - 验证：`missing` 判定与 `legacy` 归类符合规范场景
  - Spec Ref：skill-coverage-matrix / 覆盖复核（确定性）
  - Scenario Ref：skill-coverage-matrix / 覆盖复核（确定性） / 适用维度缺少产物报缺口
  - Scenario Ref：skill-coverage-matrix / 覆盖复核（确定性） / 存量侧别技能归入 legacy
  - Scenario Ref：skill-coverage-matrix / 覆盖复核（确定性） / 覆盖清单缺失时降级

- [x] 2.4 [代码] 在 `src/core/templates/skill-distill.ts` 新增共享常量：维度关注点协议（插值用）与「证据采集深度」协议（分层扫描 / 字段级契约 / 全覆盖禁止概括 / 反幻觉），吸收 `feature-doc` 的分层与契约要求 [N4]
  - 文件：`src/core/templates/skill-distill.ts`
  - 验证：常量非空且三模板可插值引用
  - Spec Ref：skill-coverage-matrix / 维度关注点与证据采集深度
  - Scenario Ref：skill-coverage-matrix / 维度关注点与证据采集深度 / 关注点逐条回答
  - Scenario Ref：skill-coverage-matrix / 维度关注点与证据采集深度 / 证据采集复用 feature-doc 深度

- [x] 2.5 [测试][单元][P0] 覆盖矩阵与复核单测：各项目类型适用性、unknown 回退、missing / legacy 判定、coverage 缺失降级；覆盖复核通过判定 [N13][N14]
  - 文件：`test/skill-coverage.test.ts`
  - 验证：`pnpm test test/skill-coverage.test.ts` 全绿
  - Spec Ref：skill-coverage-matrix / 覆盖矩阵（项目类型到维度适用性）
  - Scenario Ref：skill-coverage-matrix / 覆盖矩阵（项目类型到维度适用性） / 纯 CLI 项目不适用前端维度
  - Scenario Ref：skill-coverage-matrix / 覆盖矩阵（项目类型到维度适用性） / 全栈项目维度全部适用
  - Scenario Ref：skill-coverage-matrix / 覆盖矩阵（项目类型到维度适用性） / 未知类型回退通用维度集
  - Scenario Ref：skill-coverage-matrix / 覆盖矩阵（项目类型到维度适用性） / monorepo 取各 app 判定并集
  - Scenario Ref：skill-coverage-matrix / 覆盖矩阵（项目类型到维度适用性） / 矩阵为纯函数
  - Spec Ref：skill-coverage-matrix / 覆盖复核（确定性）
  - Scenario Ref：skill-coverage-matrix / 覆盖复核（确定性） / 适用维度缺少产物报缺口
  - Scenario Ref：skill-coverage-matrix / 覆盖复核（确定性） / 存量侧别技能归入 legacy
  - Scenario Ref：skill-coverage-matrix / 覆盖复核（确定性） / 覆盖清单缺失时降级
  - Spec Ref：skill-coverage-matrix / 维度集合定义
  - Scenario Ref：skill-coverage-matrix / 维度集合定义 / 维度集合恰为 8 个且 id 唯一
  - Scenario Ref：skill-coverage-matrix / 维度集合定义 / 每个维度带关注点

- [x] 2.6 [测试][单元][P0] 覆盖清单读写单测：落盘结构稳定、损坏/缺失返回 null、写失败不抛错、关注点协议常量非空
  - 文件：`test/skill-coverage.test.ts`（扩展）
  - 验证：`pnpm test test/skill-coverage.test.ts` 全绿
  - Spec Ref：skill-coverage-matrix / 覆盖清单落盘与读取
  - Scenario Ref：skill-coverage-matrix / 覆盖清单落盘与读取 / 蒸馏结束落盘覆盖清单
  - Scenario Ref：skill-coverage-matrix / 覆盖清单落盘与读取 / 覆盖清单写失败不阻断
  - Spec Ref：skill-coverage-matrix / 维度关注点与证据采集深度
  - Scenario Ref：skill-coverage-matrix / 维度关注点与证据采集深度 / 关注点逐条回答
  - Scenario Ref：skill-coverage-matrix / 维度关注点与证据采集深度 / 证据采集复用 feature-doc 深度

## 3. 配置、枚举与筛选（维度字段）

- [x] 3.1 [代码] `src/core/project-config.ts`：`ProjectSkillRole` 扩为 `frontend | backend | project`；`readSkillsSection` 认第三组；`writeSkillsToConfig` / `registerSkillInConfig` 支持按需追加 `project` 组（保留注释与未知段，逐行段替换）[N10]
  - 文件：`src/core/project-config.ts`
  - 验证：三组解析、缺 project 组不报错、回写保留注释
  - Spec Ref：project-skill-config / 项目技能配置段
  - Scenario Ref：project-skill-config / 项目技能配置段 / 解析三组角色
  - Scenario Ref：project-skill-config / 项目技能配置段 / 缺 project 组视为空组
  - Scenario Ref：project-skill-config / 项目技能配置段 / 回写 project 组保留注释与未知段

- [x] 3.2 [代码] `src/core/project-skills.ts`：frontmatter 解析新增可选 `dimension`（非法值 → null + WARN）；`ProjectSkillEntry` / `SkillFrontmatter` 增字段；校验不因维度缺失判无效 [N12]
  - 文件：`src/core/project-skills.ts`
  - 验证：含/不含/非法 dimension 三种解析结果符合规范
  - Spec Ref：project-skill-config / 项目技能文件载体与 frontmatter
  - Scenario Ref：project-skill-config / 项目技能文件载体与 frontmatter / 解析维度字段
  - Scenario Ref：project-skill-config / 项目技能文件载体与 frontmatter / 无维度字段的存量技能
  - Scenario Ref：project-skill-config / 项目技能文件载体与 frontmatter / 非法维度取值降级

- [x] 3.3 [代码] `src/core/rule-selection.ts` 的 `selectSkillEntries` 增可选 `dimension` 过滤（null 不排除）；`project-skills.ts` 的 `applySkillFilter` 透传；`commands/skills.ts` 增 `--dimension` 选项并在 `--json` 输出中追加 `coverage` [N12]
  - 文件：`src/core/rule-selection.ts`、`src/core/project-skills.ts`、`src/commands/skills.ts`
  - 验证：`iagent skills --json --dimension testing` 正确过滤；输出含 coverage
  - Spec Ref：project-skill-config / iagent skills 枚举命令
  - Scenario Ref：project-skill-config / iagent skills 枚举命令 / 按维度筛选
  - Scenario Ref：project-skill-config / iagent skills 枚举命令 / 输出覆盖对象
  - Scenario Ref：project-skill-config / iagent skills 枚举命令 / 非法维度值报错

- [x] 3.4 [测试][单元][P0] 配置与枚举单测：三组解析/回写、dimension 解析三态、dimension 筛选与 coverage 输出形状 [N12]
  - 文件：`test/project-config-skills.test.ts`、`test/project-skill-templates.test.ts`（扩展）
  - 验证：`pnpm test` 相关用例全绿
  - Spec Ref：project-skill-config / 项目技能配置段
  - Scenario Ref：project-skill-config / 项目技能配置段 / 解析三组角色
  - Scenario Ref：project-skill-config / 项目技能配置段 / 缺 project 组视为空组
  - Scenario Ref：project-skill-config / 项目技能配置段 / 回写 project 组保留注释与未知段
  - Spec Ref：project-skill-config / 项目技能文件载体与 frontmatter
  - Scenario Ref：project-skill-config / 项目技能文件载体与 frontmatter / 解析维度字段
  - Scenario Ref：project-skill-config / 项目技能文件载体与 frontmatter / 无维度字段的存量技能
  - Scenario Ref：project-skill-config / 项目技能文件载体与 frontmatter / 非法维度取值降级
  - Spec Ref：project-skill-config / iagent skills 枚举命令
  - Scenario Ref：project-skill-config / iagent skills 枚举命令 / 按维度筛选
  - Scenario Ref：project-skill-config / iagent skills 枚举命令 / 输出覆盖对象
  - Scenario Ref：project-skill-config / iagent skills 枚举命令 / 非法维度值报错

## 4. 蒸馏协议与生成侧（N4-N10）

- [x] 4.1 [代码] `skill-distill.ts`：`SKILL_DISTILL_PRODUCT_SHAPE` 改为「每维度一份 `<dimension>.md`，>150 行分阶段拆分，单文件 ≤300 行」；`SKILL_DISTILL_CHECKLIST_C1_C6` 的 C1 增 `dimension`、C2 增 `## 维度关注点` [N6][N7]
  - 文件：`src/core/templates/skill-distill.ts`
  - 验证：`pnpm build` 通过；两生成侧与编排侧插值后正文含新约束
  - Spec Ref：project-skill-distillation / 产物形态与复杂度拆分
  - Scenario Ref：project-skill-distillation / 产物形态与复杂度拆分 / 默认每维度一份
  - Scenario Ref：project-skill-distillation / 产物形态与复杂度拆分 / 内容超限按阶段拆分
  - Scenario Ref：project-skill-distillation / 产物形态与复杂度拆分 / 单文件超 300 行被判不通过
  - Spec Ref：project-skill-distillation / 技能内容完整性自检门
  - Scenario Ref：project-skill-distillation / 技能内容完整性自检门 / 缺维度关注点章节不通过
  - Scenario Ref：project-skill-distillation / 技能内容完整性自检门 / 关注点逐条有证据或依据
  - Scenario Ref：project-skill-distillation / 技能内容完整性自检门 / frontmatter 缺 dimension 不通过

- [x] 4.2 [代码] 改写 `frontend-skill-gen.ts`：扫描维度收敛为 `frontend` 维度内的关注点集合（保留原有页面/弹窗/表格/分页/令牌/交互等条目），生成产物落 `<dimension>` 命名，注册到 frontend 组 [N4][N9][N10]
  - 文件：`src/core/templates/workflows/frontend-skill-gen.ts`
  - 验证：正文含 `dimension: frontend` 与关注点清单；不再声明「每侧一份」
  - Spec Ref：project-skill-distillation / 技能蒸馏步骤与触发顺序
  - Scenario Ref：project-skill-distillation / 技能蒸馏步骤与触发顺序 / 按执行者分派维度
  - Scenario Ref：project-skill-distillation / 技能蒸馏步骤与触发顺序 / 每维度恰好一个执行者
  - Scenario Ref：project-skill-distillation / 技能蒸馏步骤与触发顺序 / 维持末位顺序

- [x] 4.3 [代码] 改写 `backend-skill-gen.ts`：扫描维度收敛为 `service` 维度内关注点（保留 MVC/接口/安全/交互等条目），产物落 `<dimension>` 命名，注册到 backend 组 [N4][N9][N10]
  - 文件：`src/core/templates/workflows/backend-skill-gen.ts`
  - 验证：正文含 `dimension: service`；无前端模板产出
  - Spec Ref：project-skill-distillation / 技能蒸馏步骤与触发顺序
  - Scenario Ref：project-skill-distillation / 技能蒸馏步骤与触发顺序 / 按执行者分派维度
  - Scenario Ref：project-skill-distillation / 技能蒸馏步骤与触发顺序 / 每维度恰好一个执行者
  - Scenario Ref：project-skill-distillation / 技能蒸馏步骤与触发顺序 / 维持末位顺序

- [x] 4.4 [代码] 改写 `project-init.ts` 第 11 步：读基线 → 项目类型 → 覆盖矩阵 → 按 owner 分派（两生成侧并发 / 6 跨切维度内联）→ 单点注册 → 写覆盖清单 → 汇总报告；新增跨切维度内联协议（引用 `skill-distill.ts` 常量）；明细下沉 `references/`；已存在维度沿用逐份确认与人工域保护 [N1][N2][N3][N8][N11]
  - 文件：`src/core/templates/workflows/project-init.ts`（必要时新增 `references/skill-dimensions.md`）
  - 验证：`pnpm build` 通过；SKILL.md 主文件 ≤500 行且 ≤20k 字符
  - Spec Ref：project-init-skill-dispatch / 并发派发两侧生成侧技能
  - Scenario Ref：project-init-skill-dispatch / 并发派发两侧生成侧技能 / 仅派发适用维度
  - Scenario Ref：project-init-skill-dispatch / 并发派发两侧生成侧技能 / 两生成侧并发
  - Scenario Ref：project-init-skill-dispatch / 并发派发两侧生成侧技能 / 派发失败降级内联
  - Spec Ref：project-init-skill-dispatch / 汇总报告
  - Scenario Ref：project-init-skill-dispatch / 汇总报告 / 报告含覆盖复核摘要
  - Scenario Ref：project-init-skill-dispatch / 汇总报告 / 未生成维度写明原因
  - Spec Ref：project-init-skill-dispatch / 固定顺序保持
  - Scenario Ref：project-init-skill-dispatch / 固定顺序保持 / 类型判定先于证据采集
  - Scenario Ref：project-init-skill-dispatch / 固定顺序保持 / 覆盖清单晚于全部维度
  - Spec Ref：project-skill-distillation / 技能蒸馏步骤与触发顺序
  - Scenario Ref：project-skill-distillation / 技能蒸馏步骤与触发顺序 / 按执行者分派维度
  - Scenario Ref：project-skill-distillation / 技能蒸馏步骤与触发顺序 / 每维度恰好一个执行者
  - Scenario Ref：project-skill-distillation / 技能蒸馏步骤与触发顺序 / 维持末位顺序

- [x] 4.5 [代码] 更新 `project-init.ts` 第 11 步的「框架证据判定与单侧缺失」段为维度粒度（单维度缺失不影响其他维度）[N5]
  - 文件：`src/core/templates/workflows/project-init.ts`
  - 验证：正文含「单维度」语义与「不得造占位空壳」
  - Spec Ref：project-skill-distillation / 框架证据判定与单侧缺失
  - Scenario Ref：project-skill-distillation / 框架证据判定与单侧缺失 / 单维度证据不足不影响其他维度
  - Scenario Ref：project-skill-distillation / 框架证据判定与单侧缺失 / 候选依赖不得断言使用

- [x] 4.6 [测试][单元][P0] 模板正文断言更新：`test/skill-gen-templates.test.ts` 与 `test/project-skill-templates.test.ts` 改为断言维度形态（`dimension:`、每维度一份、关注点章节、覆盖清单）[N6][N7]
  - 文件：`test/skill-gen-templates.test.ts`、`test/project-skill-templates.test.ts`
  - 验证：`pnpm test` 相关用例全绿
  - Spec Ref：project-skill-distillation / 产物形态与复杂度拆分
  - Scenario Ref：project-skill-distillation / 产物形态与复杂度拆分 / 默认每维度一份
  - Scenario Ref：project-skill-distillation / 产物形态与复杂度拆分 / 内容超限按阶段拆分
  - Scenario Ref：project-skill-distillation / 产物形态与复杂度拆分 / 单文件超 300 行被判不通过
  - Spec Ref：project-skill-distillation / 技能内容完整性自检门
  - Scenario Ref：project-skill-distillation / 技能内容完整性自检门 / 缺维度关注点章节不通过
  - Scenario Ref：project-skill-distillation / 技能内容完整性自检门 / 关注点逐条有证据或依据
  - Scenario Ref：project-skill-distillation / 技能内容完整性自检门 / frontmatter 缺 dimension 不通过

- [x] 4.7 [测试][单元][P0] 编排与蒸馏维度化正文断言：第 11 步含类型判定/矩阵/分派/覆盖清单/汇总报告；蒸馏协议含维度粒度单维度缺失语义
  - 文件：`test/skill-gen-templates.test.ts`（扩展）
  - 验证：`pnpm test test/skill-gen-templates.test.ts` 全绿
  - Spec Ref：project-init-skill-dispatch / 并发派发两侧生成侧技能
  - Scenario Ref：project-init-skill-dispatch / 并发派发两侧生成侧技能 / 仅派发适用维度
  - Scenario Ref：project-init-skill-dispatch / 并发派发两侧生成侧技能 / 两生成侧并发
  - Scenario Ref：project-init-skill-dispatch / 并发派发两侧生成侧技能 / 派发失败降级内联
  - Spec Ref：project-init-skill-dispatch / 汇总报告
  - Scenario Ref：project-init-skill-dispatch / 汇总报告 / 报告含覆盖复核摘要
  - Scenario Ref：project-init-skill-dispatch / 汇总报告 / 未生成维度写明原因
  - Spec Ref：project-init-skill-dispatch / 固定顺序保持
  - Scenario Ref：project-init-skill-dispatch / 固定顺序保持 / 类型判定先于证据采集
  - Scenario Ref：project-init-skill-dispatch / 固定顺序保持 / 覆盖清单晚于全部维度
  - Spec Ref：project-skill-distillation / 技能蒸馏步骤与触发顺序
  - Scenario Ref：project-skill-distillation / 技能蒸馏步骤与触发顺序 / 按执行者分派维度
  - Scenario Ref：project-skill-distillation / 技能蒸馏步骤与触发顺序 / 每维度恰好一个执行者
  - Scenario Ref：project-skill-distillation / 技能蒸馏步骤与触发顺序 / 维持末位顺序
  - Spec Ref：project-skill-distillation / 框架证据判定与单侧缺失
  - Scenario Ref：project-skill-distillation / 框架证据判定与单侧缺失 / 单维度证据不足不影响其他维度
  - Scenario Ref：project-skill-distillation / 框架证据判定与单侧缺失 / 候选依赖不得断言使用

## 5. 消费侧按维度（N15-N18）

- [x] 5.1 [代码] `src/core/templates/workflows/spec-explore.ts`：技能基线表增 `dimension` 列，展示 `coverage.missing` / `legacy` 计数（有值才写）[N15]
  - 文件：`src/core/templates/workflows/spec-explore.ts`（含 references 如需）
  - 验证：正文含维度列与覆盖缺口呈现规则
  - Spec Ref：project-skill-consumption / 探索起点技能基线
  - Scenario Ref：project-skill-consumption / 探索起点技能基线 / 基线标注维度
  - Scenario Ref：project-skill-consumption / 探索起点技能基线 / 基线呈现覆盖缺口

- [x] 5.2 [代码] `spec-propose.ts`：handoff「技能要点」按维度分组（拆分维度标阶段）[N16]
  - 文件：`src/core/templates/workflows/spec-propose.ts`
  - 验证：正文含按维度分组与拆分标注规则
  - Spec Ref：project-skill-consumption / handoff 技能要点
  - Scenario Ref：project-skill-consumption / handoff 技能要点 / 按维度分组列出要点
  - Scenario Ref：project-skill-consumption / handoff 技能要点 / 拆分维度标注阶段

- [x] 5.3 [代码] `spec-apply.ts` / `debug.ts`：回执增 `skillsReadDimensions`（去重排序）；读取判定仍以 `phases` 为准 [N17]
  - 文件：`src/core/templates/workflows/spec-apply.ts`、`src/core/templates/workflows/debug.ts`
  - 验证：正文含 `skillsReadDimensions` 字段与 `phases` 判定不变声明
  - Spec Ref：project-skill-consumption / 实现消费与回执
  - Scenario Ref：project-skill-consumption / 实现消费与回执 / 回执记录已读维度
  - Scenario Ref：project-skill-consumption / 实现消费与回执 / 维度字段不改变读取要求

- [x] 5.4 [代码] `spec-verify.ts`：`skills-not-read` 口径不变、诊断消息带维度；`workflow.ts` / `auto-workflow.ts`：透传 `coverage` 计数并在 Phase 4 核对 `skillsReadDimensions` [N18]
  - 文件：`src/core/templates/workflows/spec-verify.ts`、`workflow.ts`、`auto-workflow.ts`
  - 验证：正文含「口径不变」与「不新增维度型诊断码」
  - Spec Ref：project-skill-consumption / skills-not-read 一致性诊断
  - Scenario Ref：project-skill-consumption / skills-not-read 一致性诊断 / 维度技能纳入未读诊断
  - Scenario Ref：project-skill-consumption / skills-not-read 一致性诊断 / design-only 维度技能不要求读
  - Scenario Ref：project-skill-consumption / skills-not-read 一致性诊断 / 不新增维度型诊断码
  - Spec Ref：project-skill-consumption / 编排层跨阶段透传与核对
  - Scenario Ref：project-skill-consumption / 编排层跨阶段透传与核对 / 透传覆盖缺口计数
  - Scenario Ref：project-skill-consumption / 编排层跨阶段透传与核对 / Phase 4 核对维度覆盖

- [x] 5.5 [测试][单元][P0] 消费侧模板断言更新：技能基线维度列、handoff 分组、`skillsReadDimensions`、口径不变 [N15][N16][N17][N18]
  - 文件：`test/project-skill-templates.test.ts`（扩展）
  - 验证：`pnpm test` 相关用例全绿
  - Spec Ref：project-skill-consumption / 探索起点技能基线
  - Scenario Ref：project-skill-consumption / 探索起点技能基线 / 基线标注维度
  - Scenario Ref：project-skill-consumption / 探索起点技能基线 / 基线呈现覆盖缺口
  - Spec Ref：project-skill-consumption / handoff 技能要点
  - Scenario Ref：project-skill-consumption / handoff 技能要点 / 按维度分组列出要点
  - Scenario Ref：project-skill-consumption / handoff 技能要点 / 拆分维度标注阶段
  - Spec Ref：project-skill-consumption / 实现消费与回执
  - Scenario Ref：project-skill-consumption / 实现消费与回执 / 回执记录已读维度
  - Scenario Ref：project-skill-consumption / 实现消费与回执 / 维度字段不改变读取要求
  - Spec Ref：project-skill-consumption / skills-not-read 一致性诊断
  - Scenario Ref：project-skill-consumption / skills-not-read 一致性诊断 / 维度技能纳入未读诊断
  - Scenario Ref：project-skill-consumption / skills-not-read 一致性诊断 / design-only 维度技能不要求读
  - Scenario Ref：project-skill-consumption / skills-not-read 一致性诊断 / 不新增维度型诊断码
  - Spec Ref：project-skill-consumption / 编排层跨阶段透传与核对
  - Scenario Ref：project-skill-consumption / 编排层跨阶段透传与核对 / 透传覆盖缺口计数
  - Scenario Ref：project-skill-consumption / 编排层跨阶段透传与核对 / Phase 4 核对维度覆盖

## 6. 文档、ADR 与快照

- [x] 6.1 [使用说明] 新增 ADR：`openspec/docs/adr/0005-dimension-first-skill-distillation.md`（维度优先于侧别；含备选与权衡）
  - 产出：`openspec/docs/adr/0005-dimension-first-skill-distillation.md`
  - 验证：文件存在且含 Context / Decision / Consequences
  - Spec Ref：skill-coverage-matrix / 维度集合定义
  - Scenario Ref：skill-coverage-matrix / 维度集合定义 / 维度集合恰为 8 个且 id 唯一

- [x] 6.2 [使用说明] `docs/project/README.md` 索引增 `projectType` 一行（可追溯「为什么生成这些维度」）
  - 产出：`docs/project/README.md`
  - 验证：索引含项目类型与判定依据链接
  - Spec Ref：project-type-detection / 项目类型确定性判定
  - Scenario Ref：project-type-detection / 项目类型确定性判定 / 判定产出类型与证据

- [x] 6.3 [使用说明] 同步 `README.md`（项目技能章节）、`docs/skills-manual.md`、`docs/agent-contract.md`（`skills` 契约增 `--dimension` / `coverage`）、`AGENTS.md`（仓库地图与项目技能约定）
  - 产出：`README.md`、`docs/skills-manual.md`、`docs/agent-contract.md`、`AGENTS.md`
  - 验证：文档描述与 CLI 实际输出一致
  - Spec Ref：project-skill-config / iagent skills 枚举命令
  - Scenario Ref：project-skill-config / iagent skills 枚举命令 / 输出覆盖对象
  - Scenario Ref：project-skill-config / iagent skills 枚举命令 / 按维度筛选
  - Scenario Ref：project-skill-config / iagent skills 枚举命令 / 非法维度值报错

- [x] 6.4 [代码] `pnpm build && pnpm generate:skills` 重新生成 `skills/` 快照，并确认 `test/skills-parity.test.ts` 通过
  - 文件：`skills/**`
  - 验证：`pnpm test test/skills-parity.test.ts` 全绿
  - Spec Ref：skill-coverage-matrix / 维度关注点与证据采集深度
  - Scenario Ref：skill-coverage-matrix / 维度关注点与证据采集深度 / 关注点逐条回答
  - Scenario Ref：skill-coverage-matrix / 维度关注点与证据采集深度 / 证据采集复用 feature-doc 深度

## 7. 回归与版本

- [x] 7.1 [测试][功能][P0] 全量回归：`pnpm lint && pnpm test`
  - 文件：`test/**`
  - 验证：lint 与全量测试全绿
  - Spec Ref：project-type-detection / 扫描基线 v3 与 v2 兼容
  - Scenario Ref：project-type-detection / 扫描基线 v3 与 v2 兼容 / v3 基线写入含新增字段
  - Scenario Ref：project-type-detection / 扫描基线 v3 与 v2 兼容 / 旧装机 v2 基线仍可读
  - Scenario Ref：project-type-detection / 扫描基线 v3 与 v2 兼容 / 语言计数不读文件内容

- [x] 7.2 [代码] 版本递增：以 `iagent version` 只读判定后 `iagent version bump`（预期 minor：新增公共能力面）
  - 文件：`package.json`、`CHANGELOG.md`、`README.md`
  - 验证：`iagent version` 输出与预期等级一致
  - Spec Ref：project-type-detection / 项目类型确定性判定
  - Scenario Ref：project-type-detection / 项目类型确定性判定 / 判定产出类型与证据

### Caller Updates

<!-- 受影响模块 → 承接任务 -->

| 影响模块 | 承接任务 |
| :--- | :--- |
| `src/core/project-scan.ts` | 1.1、1.6 |
| `src/core/project-type.ts`（新） | 1.2、1.5 |
| `src/commands/init.ts` | 1.3 |
| `src/core/templates/workflows/test.ts` | 1.4 |
| `src/core/skill-coverage.ts`（新） | 2.1、2.2、2.3、2.5 |
| `src/core/templates/skill-distill.ts` | 2.4、4.1 |
| `src/core/project-config.ts` | 3.1、3.4 |
| `src/core/project-skills.ts` | 3.2、3.3、3.4 |
| `src/core/rule-selection.ts` | 3.3、3.4 |
| `src/commands/skills.ts` | 3.3、3.4、6.3 |
| `src/core/templates/workflows/frontend-skill-gen.ts` | 4.2 |
| `src/core/templates/workflows/backend-skill-gen.ts` | 4.3 |
| `src/core/templates/workflows/project-init.ts` | 4.4、4.5 |
| `src/core/templates/workflows/spec-explore.ts` | 5.1、5.5 |
| `src/core/templates/workflows/spec-propose.ts` | 5.2、5.5 |
| `src/core/templates/workflows/spec-apply.ts` | 5.3、5.5 |
| `src/core/templates/workflows/debug.ts` | 5.3、5.5 |
| `src/core/templates/workflows/spec-verify.ts` | 5.4、5.5 |
| `src/core/templates/workflows/workflow.ts` / `auto-workflow.ts` | 5.4、5.5 |
| `openspec/docs/adr/0004-*.md` | 6.1 |
| `docs/project/README.md` | 6.2 |
| `README.md` / `docs/skills-manual.md` / `docs/agent-contract.md` / `AGENTS.md` | 6.3 |
| `skills/**` | 6.4 |
| `package.json` / `CHANGELOG.md` | 7.2 |
