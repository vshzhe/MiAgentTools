# Tasks: add-lesson-capture

<!-- 流程基准节点 id（N1–N25）与 exploration.md §功能流程图 一一对应；MUST NOT 静默补节点 -->
<!-- 任务类型标签：[代码] / [测试][单元|功能][P0|P1|P2] / [DB脚本] / [使用说明] -->
<!-- 追溯：实现/文档任务只标 Spec Ref；测试任务每个 Requirement 一条，逐条列该 Requirement 的全部 Scenario 叶子名 -->

## 0. 版本递增（随本次功能提交）

- [x] 0.1 [代码] 执行 `node bin/iagent.js version bump --level minor`，把 `[Unreleased]` 归档并补 `### Added` 段（新增 `iagent lessons` 命令组与两个能力）
  - 文件：`package.json`、`CHANGELOG.md`、`README.md`（版本示例）
  - 验证：`node bin/iagent.js version` 显示 5.1.0 且 CHANGELOG 顶部含 `### Added`
  - Spec Ref：lesson-capture / CLI 命令组与 JSON 契约

## 1. 教训库内核（src/core/lessons.ts）

- [x] 1.1 [代码] 新建 `src/core/lessons.ts`：常量（`LESSONS_DIR_NAME` / 字段名 / 状态枚举 / `MAX_LIST_ITEMS = 50` / `OVERSIZED_TOPIC_THRESHOLD = 200`）、`isValidLessonTopic()`（kebab-case 正则）、`lessonFilePath()`（`path.join`）[N3]
  - 文件：`src/core/lessons.ts`
  - 验证：`isValidLessonTopic('template-generation')` 为 true，`isValidLessonTopic('Bad Name!')` 为 false
  - Spec Ref：lesson-capture / 教训条目模型与写回

- [x] 1.2 [代码] 实现条目模型与解析：`LessonEntry` 接口（id / title / symptom / rootCause / fix / evidence / applies / appliesScope / foundIn / status / supersessionOf / line）与 `parseLessonFile(content, topic)`，字段行按固定字面量匹配，非法状态不过度容错 [N3]
  - 文件：`src/core/lessons.ts`
  - 验证：解析含 7 字段的样例文本得到 1 条 `LessonEntry`，`status === 'active'`
  - Spec Ref：lesson-capture / 教训条目模型与写回

- [x] 1.3 [代码] 实现 `normalizeForFingerprint()` 与 `computeLessonFingerprint(title, rootCause)`（sha256 前 12 位），对首尾空白与连续空白不敏感 [N4]
  - 文件：`src/core/lessons.ts`
  - 验证：两标题仅在空白上不同时指纹一致
  - Spec Ref：lesson-capture / 教训指纹去重与冲突处置

- [x] 1.4 [代码] 实现 `findByFingerprint(entries, fingerprint)` 与 `nextLessonId(entries)`（同 topic 单调递增、不复用）[N5]
  - 文件：`src/core/lessons.ts`
  - 验证：含 L-1..L-3 时 `nextLessonId` 返回 `L-4`
  - Spec Ref：lesson-capture / 教训条目模型与写回

- [x] 1.5 [代码] 实现 `buildLessonEntry()` 与 `renderLessonEntry()`（渲染为 `## L-<n> <标题>` + 七个字段行），状态非三值时返回错误 [N3]
  - 文件：`src/core/lessons.ts`
  - 验证：渲染结果可被 `parseLessonFile` 回读为等价条目（往返一致）
  - Spec Ref：lesson-capture / 教训条目模型与写回

- [x] 1.6 [代码] 实现 `appendLesson(projectRoot, entry)`：读取-判定指纹-追加-写回（无锁，D13）；命中同指纹同内容返回 `duplicate`；命中同指纹异内容把旧条目标 `待合并`；`.iagent/` 不存在时只建 `lessons/`（D12，注释显式写明例外）；写失败返回 warning 而非抛出（D9/N7）[N6][N7][N8][N11]
  - 文件：`src/core/lessons.ts`
  - 验证：连续两次相同输入第二次返回 `duplicate`；不同 fix 时旧条目 `状态` 变 `待合并`；`config.yaml` 不被创建
  - Spec Ref：lesson-capture / 教训指纹去重与冲突处置
  - Spec Ref：lesson-capture / 教训写入的失败处置与目录边界

- [x] 1.7 [代码] 实现 `selectLessons(entries, { type, scope, topic, includeInactive })`：按 `applies` 标签与 glob 相交筛选；默认排除 `待合并` / `superseded`；结果超 `MAX_LIST_ITEMS` 时截断并置 `truncated` [N21][N22]
  - 文件：`src/core/lessons.ts`
  - 验证：`type: 'spec'` 只返回含 `spec` 或 `*` 的条目；51 条时返回 50 条且 `truncated === true`
  - Spec Ref：lesson-loading-contract / 教训自动加载协议

- [x] 1.8 [代码] 实现 `verifyLessons(topic?)`：产出 `lesson-without-evidence` / `pending-merge` / `dangling-supersession` / `oversized-topic` / `possible-rule-duplicate` 五类 warning，检测取代环且不无限遍历 [N23]
  - 文件：`src/core/lessons.ts`
  - 验证：构造悬空 superseded 与 201 条 topic 各得到对应诊断；环状取代不挂死
  - Spec Ref：lesson-capture / 教训健康度校验
  - Spec Ref：lesson-capture / 教训状态机与取代关系

## 2. CLI 命令组（src/commands/lessons.ts）

- [x] 2.1 [代码] 新建 `src/commands/lessons.ts`：`buildLessonsCommand()` 与 `add` / `list` / `verify` 三子命令，flags 与提案 §CLI 命令组一致；`--json` 输出 camelCase、成功 payload 无 `status` 字段 [N21]
  - 文件：`src/commands/lessons.ts`
  - 验证：`node bin/iagent.js lessons add --help` 含全部 flags；`list --json` 结构符合契约
  - Spec Ref：lesson-capture / CLI 命令组与 JSON 契约

- [x] 2.2 [代码] 错误路径复用 `errorDiagnostic` + 诊断信封：`invalid-lesson-topic` / `invalid-lesson-status` 等以 `{ status: [...] }` + exit 1 输出 [N5]
  - 文件：`src/commands/lessons.ts`
  - 验证：非法 topic 时 stdout 为单文档信封且 exit 1
  - Spec Ref：lesson-capture / CLI 命令组与 JSON 契约

- [x] 2.3 [代码] `verify` 人类可读渲染（`renderLessonsVerifyText`）与 `list` 文本渲染；`doctor` 复用 `verifyLessons` 内核并在 `src/core/doctor.ts` 追加 lessons 发现（不改既有发现项与 `ok` 语义）[N23]
  - 文件：`src/commands/lessons.ts`、`src/core/doctor.ts`
  - 验证：`iagent doctor --json` 含 lessons 发现，`ok` 仍由 error 级决定
  - Spec Ref：lesson-capture / 教训健康度校验

- [x] 2.4 [代码] 注册命令与补全：`src/cli/index.ts` 增 `program.addCommand(buildLessonsCommand())`；`src/commands/completion.ts` 的 `IAGENT_COMMANDS` 增 `lessons` 条目（子命令 + flags）[N21]
  - 文件：`src/cli/index.ts`、`src/commands/completion.ts`
  - 验证：`node bin/iagent.js --help` 含 `lessons`；bash 补全脚本含 lessons 分支
  - Spec Ref：lesson-capture / CLI 命令组与 JSON 契约

## 3. 协议单一源与技能接入

- [x] 3.1 [代码] 新建 `src/core/templates/lessons-protocol.ts`：导出 `LESSON_CAPTURE_PROTOCOL`（收尾自评：判定问句 / 字段组装 / 一次 `add` / 无教训直通 / 失败只 WARN）与 `LESSON_LOADING_PROTOCOL`（规则基线后加载 / 必读-参考分级 / 回执字段 / 截断与失败标未读）；新增「教训加载」边界小节并接入 `rule-loading-protocol.ts` 的单一源正文 [N1][N2][N20][N23][N24][N25]
  - 文件：`src/core/templates/lessons-protocol.ts`、`src/core/templates/rule-loading-protocol.ts`
  - 验证：两常量非空且含 MUST/MUST NOT 语句；`DYNAMIC_RULE_LOADING_FULL` 含「教训加载」小节且声明不计入三层
  - Spec Ref：lesson-loading-contract / 阶段收尾自评协议
  - Spec Ref：lesson-loading-contract / 协议与既有加载契约的边界

- [x] 3.2 [代码] `debug.ts` 在 Phase 7 验证收尾后、工作区清理前插入 `LESSON_CAPTURE_PROTOCOL` 引用与加载引用；`allowedTools` 复用既有 `Bash(iagent:*)` [N1][N2][N8]
  - 文件：`src/core/templates/workflows/debug.ts`
  - 验证：正文含协议指针；无新增手写字面量条目
  - Spec Ref：lesson-loading-contract / 阶段收尾自评协议

- [x] 3.3 [代码] `spec-apply.ts` 在 Step 10 清理前插入自评引用；`allowedTools` 复用既有条目 [N1][N2][N8]
  - 文件：`src/core/templates/workflows/spec-apply.ts`
  - 验证：Step 10 前出现自评段且不改变编译 / 测试门语义
  - Spec Ref：lesson-loading-contract / 阶段收尾自评协议

- [x] 3.4 [代码] `spec-verify-proposal.ts` 在 PASS 收束段插入自评引用 [N1][N2][N8]
  - 文件：`src/core/templates/workflows/spec-verify-proposal.ts`
  - 验证：正文含「曾 FAIL 的维度修复后 PASS」触发条件
  - Spec Ref：lesson-loading-contract / 阶段收尾自评协议

- [x] 3.5 [代码] `review.ts` 在输出报告后插入自评引用（仅 CRITICAL / WARNING 触发）；教训经 `Bash(iagent:*)` 写入，MUST NOT 新增 `Write` 权限 [N1][N2][N8]
  - 文件：`src/core/templates/workflows/review.ts`
  - 验证：白名单不含 `Write`；正文写明 SUGGESTION 不写教训
  - Spec Ref：lesson-loading-contract / 接入技能的授权面

- [x] 3.6 [代码] `pnpm build && pnpm generate:skills` 重生成快照与 dogfood 产物
  - 文件：`skills/**`、`.claude/**`
  - 验证：`git status` 显示快照更新且 `test/skills-parity.test.ts` 通过
  - Spec Ref：lesson-loading-contract / 阶段收尾自评协议

## 4. 测试

- [x] 4.1 [测试][单元][P0] 条目模型与写回：写入新 topic / 追加序号递增 / 非法 topic 拒绝 / 状态取值受限 / 往返一致 [N3]
  - 文件：`test/lessons.test.ts`
  - 验证：`pnpm test -- lessons`
  - Spec Ref：lesson-capture / 教训条目模型与写回
  - Scenario Ref：写入单条教训到新 topic 文件
  - Scenario Ref：同 topic 追加第二条教训
  - Scenario Ref：非法 topic 名被拒绝
  - Scenario Ref：状态取值受限

- [x] 4.2 [测试][单元][P0] 指纹去重与冲突处置：完全重复 / 同指纹异内容 / 空白不敏感 / 不删历史 [N4][N5][N6][N11]
  - 文件：`test/lessons.test.ts`
  - 验证：`pnpm test -- lessons`
  - Spec Ref：lesson-capture / 教训指纹去重与冲突处置
  - Scenario Ref：完全一致的重复写入被识别
  - Scenario Ref：同指纹不同内容进入待合并
  - Scenario Ref：指纹算法对空白差异不敏感
  - Scenario Ref：不删除历史条目

- [x] 4.3 [测试][单元][P1] 状态机与取代关系：合法取代 / 悬空取代 / 取代环 [N23]
  - 文件：`test/lessons.test.ts`
  - 验证：`pnpm test -- lessons`
  - Spec Ref：lesson-capture / 教训状态机与取代关系
  - Scenario Ref：合法取代关系
  - Scenario Ref：悬空取代被报出
  - Scenario Ref：取代链成环被报出

- [x] 4.4 [测试][功能][P0] CLI 契约：add 成功结构 / list 类型筛选 / list glob 筛选 / verify 诊断 / 补全表条目 / 命令面计数 [N8][N21][N22]
  - 文件：`test/lessons-command.test.ts`
  - 验证：`pnpm test -- lessons-command`
  - Spec Ref：lesson-capture / CLI 命令组与 JSON 契约
  - Scenario Ref：add 成功输出结构化结果
  - Scenario Ref：list 按技能类型筛选
  - Scenario Ref：list 按路径 glob 筛选
  - Scenario Ref：verify 输出诊断列表
  - Scenario Ref：命令出现在补全表中
  - Scenario Ref：命令面计数同步

- [x] 4.5 [测试][单元][P1] 健康度校验：无证据只告警 / 超大 topic / doctor 既有发现不受影响 [N23]
  - 文件：`test/lessons-command.test.ts`、`test/doctor.test.ts`
  - 验证：`pnpm test -- lessons-command doctor`
  - Spec Ref：lesson-capture / 教训健康度校验
  - Scenario Ref：无证据条目只告警不阻断
  - Scenario Ref：超大 topic 触发告警
  - Scenario Ref：doctor 既有发现不受影响

- [x] 4.6 [测试][单元][P0] 失败处置与目录边界：无 .iagent 惰性创建 / 写入失败不阻断 / 不改 .gitignore / 库不存在返回空集合 [N7][N25]
  - 文件：`test/lessons.test.ts`、`test/lessons-command.test.ts`
  - 验证：`pnpm test -- lessons`
  - Spec Ref：lesson-capture / 教训写入的失败处置与目录边界
  - Scenario Ref：无 .iagent 目录时惰性创建
  - Scenario Ref：写入失败不阻断调用方
  - Scenario Ref：不改写 .gitignore
  - Scenario Ref：教训库不存在时 list 返回空集合

- [x] 4.7 [测试][单元][P1] 载体边界：规则目录不被写入 / 技能枚举不含教训 / 规则重复只提示 / 与探索记忆互不写入 [N23]
  - 文件：`test/lessons.test.ts`、`test/skills-command.test.ts`
  - 验证：`pnpm test -- lessons skills-command`
  - Spec Ref：lesson-capture / 教训库与既有载体的边界
  - Scenario Ref：规则目录不被写入
  - Scenario Ref：技能枚举不含教训
  - Scenario Ref：规则重复只提示
  - Scenario Ref：与探索记忆互不写入

- [x] 4.8 [测试][单元][P0] 加载协议：按类型拉取 / 无证据不进必读 / 非活跃默认排除 / 结果截断 / 不改变规则三层语义 [N21][N22][N23][N24]
  - 文件：`test/lessons.test.ts`、`test/rules-command.test.ts`
  - 验证：`pnpm test -- lessons rules-command`
  - Spec Ref：lesson-loading-contract / 教训自动加载协议
  - Scenario Ref：按技能类型拉取相关教训
  - Scenario Ref：无证据条目不进必读集合
  - Scenario Ref：非活跃条目默认排除
  - Scenario Ref：结果截断
  - Scenario Ref：不改变规则三层语义

- [x] 4.9 [测试][单元][P1] 回执字段：携带写入结果 / 缺字段仍通过 / 读取失败标未读 [N24]
  - 文件：`test/lessons-protocol.test.ts`
  - 验证：`pnpm test -- lessons-protocol`
  - Spec Ref：lesson-loading-contract / 回执字段与读取声明
  - Scenario Ref：回执携带写入结果
  - Scenario Ref：缺字段的回执仍通过校验
  - Scenario Ref：读取失败标未读

- [x] 4.10 [测试][单元][P0] 授权面与协议接入：review 无 Write / 白名单条目复用 / 4 技能正文含协议 / 主文件行数预算 [N1][N2]
  - 文件：`test/lessons-protocol.test.ts`、`test/allowed-tools.test.ts`、`test/skill-size-budget.test.ts`
  - 验证：`pnpm test -- lessons-protocol allowed-tools skill-size-budget`
  - Spec Ref：lesson-loading-contract / 接入技能的授权面
  - Scenario Ref：review 不获得 Write 权限
  - Scenario Ref：只读技能经 CLI 写教训
  - Scenario Ref：空白名单条目复用

- [x] 4.11 [测试][单元][P0] 边界与协议顺序：三层归类不变 / 加载顺序固定 / fallback 语义不变 [N20]
  - 文件：`test/lessons-protocol.test.ts`、`test/rule-selection.test.ts`
  - 验证：`pnpm test -- lessons-protocol rule-selection`
  - Spec Ref：lesson-loading-contract / 协议与既有加载契约的边界
  - Scenario Ref：三层归类结果不变
  - Scenario Ref：加载顺序固定
  - Scenario Ref：fallback 语义不变

- [x] 4.12 [测试][单元][P0] 收尾自评协议接入：apply 失败后修复触发 / review 仅 SUGGESTION 不写 / debug 根因写入 / 无教训直通 [N1][N2][N8][N10]
  - 文件：`test/lessons-protocol.test.ts`
  - 验证：`pnpm test -- lessons-protocol`
  - Spec Ref：lesson-loading-contract / 阶段收尾自评协议
  - Scenario Ref：apply 编译失败后修复成功触发自评
  - Scenario Ref：review 仅有 SUGGESTION 不写教训
  - Scenario Ref：debug 根因定位成功写入教训
  - Scenario Ref：无教训时直通

- [x] 4.13 [测试][单元][P1] 并发与跨平台路径：不创建锁文件 / 并发追加不丢条目 / 反斜杠原样保留 / 比对前归一化 [N7]
  - 文件：`test/lessons.test.ts`
  - 验证：`pnpm test -- lessons`
  - Spec Ref：lesson-capture / 并发写入与跨平台路径
  - Scenario Ref：不创建锁文件
  - Scenario Ref：并发追加不丢条目
  - Scenario Ref：Windows 反斜杠证据被原样保留
  - Scenario Ref：路径比对前归一化

### Caller Updates

| 影响模块 | 承接任务 |
| :--- | :--- |
| `src/core/lessons.ts`（新增） | 1.1 – 1.8 |
| `src/commands/lessons.ts`（新增） | 2.1 – 2.4 |
| `src/core/doctor.ts` | 2.3 |
| `src/cli/index.ts` / `src/commands/completion.ts` | 2.4 |
| `src/core/templates/lessons-protocol.ts`（新增） / `rule-loading-protocol.ts` | 3.1 |
| `src/core/templates/workflows/{debug,spec-apply,spec-verify-proposal,review}.ts` | 3.2 – 3.5 |
| `test/lessons.test.ts` / `test/lessons-command.test.ts` / `test/lessons-protocol.test.ts`（新增） | 4.1 – 4.11 |
| `test/{doctor,skills-command,rules-command,allowed-tools,skill-size-budget,rule-selection}.test.ts` | 4.5 – 4.11 |
| `README.md` / `docs/agent-contract.md` / `docs/getting-started.md` / `docs/project/architecture/技术框架.md` / `CONTEXT.md` | 5.1 – 5.5 |

## 5. 文档与契约

- [x] 5.1 [使用说明] `docs/agent-contract.md` §3 增 `iagent lessons` 的 `--json` 形状，§5 增诊断码目录（`invalid-lesson-topic` / `invalid-lesson-status` / `dangling-supersession` / `lesson-without-evidence` / `pending-merge` / `oversized-topic` / `possible-rule-duplicate`）
  - 文件：`docs/agent-contract.md`
  - 产出：`docs/agent-contract.md`（§3 增 `3.4 iagent lessons` 小节、§5 增诊断码行）
  - 验证：`test/doc-anchors.test.ts` 通过；契约形状含 `lessonId` / `topic` / `path` / `fingerprint` / `status`
  - Spec Ref：lesson-capture / CLI 命令组与 JSON 契约

- [x] 5.2 [使用说明] `README.md` CLI 命令表增 `iagent lessons` 行；`.iagent/lessons/` 目录说明
  - 文件：`README.md`
  - 产出：`README.md`（命令表 +1 行、`.iagent/` 目录树增 `lessons/`）
  - 验证：命令表含 `iagent lessons`；`test/doc-anchors.test.ts` 通过
  - Spec Ref：lesson-capture / CLI 命令组与 JSON 契约

- [x] 5.3 [使用说明] `docs/getting-started.md` 增教训库小节（目录结构图与三命令）
  - 文件：`docs/getting-started.md`
  - 产出：`docs/getting-started.md`（新增「教训库」小节）
  - 验证：目录树含 `.iagent/lessons/`
  - Spec Ref：lesson-capture / 教训条目模型与写回

- [x] 5.4 [使用说明] `docs/project/architecture/技术框架.md` 命令数 13 → 14、测试文件数同步
  - 文件：`docs/project/architecture/技术框架.md`
  - 产出：`docs/project/architecture/技术框架.md`（命令表与用例规模行）
  - 验证：命令数与 `iagent --help` 实测一致
  - Spec Ref：lesson-capture / CLI 命令组与 JSON 契约

- [x] 5.5 [使用说明] `CONTEXT.md` 增术语：教训条目 / 教训库 / 教训指纹 / 阶段收尾自评 / 教训加载 / 待合并
  - 文件：`CONTEXT.md`
  - 产出：`CONTEXT.md`（六条术语各含 `_Avoid_` 行）
  - 验证：六条术语均含 `_Avoid_` 行
  - Spec Ref：lesson-capture / 教训库与既有载体的边界
