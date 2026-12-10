## ADDED Requirements

### Requirement: 教训条目模型与写回

系统 SHALL 在 `.iagent/lessons/<topic>.md` 中存放教训条目（D1 / D3），`<topic>` 为 kebab-case（正则 `^[a-z0-9]+(-[a-z0-9]+)*$`）；每个文件可顺序承载多条教训。每条教训 MUST 为二级标题段 `## L-<序号> <标题>`，其下 MUST 含以下字段行（字段名逐字固定）：

- `- **症状**：`
- `- **根因**：`
- `- **正确做法**：`
- `- **证据**：`
- `- **适用范围**：`
- `- **发现于**：`
- `- **状态**：`

`状态` 取值 MUST 为 `active` / `待合并` / `superseded` 三者之一（D4）；`superseded` MUST 附 `（由 L-<id> 取代）`。`适用范围` MUST 含技能类型标签（`SkillType` 之一或 `*`）与可选路径 glob，两者以 `|` 分隔。序号 `L-<序号>` 在单个 topic 文件内 MUST 唯一且单调递增，MUST NOT 复用已删除条目的序号。

#### Scenario: 写入单条教训到新 topic 文件

- **WHEN** 对不存在的 topic `template-generation` 执行 `iagent lessons add --topic template-generation --title "改模板后必须重生成快照" ...`
- **THEN** 创建 `.iagent/lessons/template-generation.md`，内含 `## L-1 改模板后必须重生成快照` 段与全部七个字段行，且 `状态` 为 `active`

#### Scenario: 同 topic 追加第二条教训

- **WHEN** topic 文件已存在且最高序号为 `L-3`，再向同 topic 追加一条教训
- **THEN** 新条目编号为 `L-4`，既有 `L-1`..`L-3` 的字节内容不变

#### Scenario: 非法 topic 名被拒绝

- **WHEN** 执行 `iagent lessons add --topic "Bad Name!" ...`
- **THEN** 命令以 exit 1 退出并输出诊断码 `invalid-lesson-topic`，MUST NOT 创建任何文件

#### Scenario: 状态取值受限

- **WHEN** 提交的条目 `状态` 为 `active` / `待合并` / `superseded` 之外的值
- **THEN** 写入被拒绝并报诊断，MUST NOT 落盘

### Requirement: 教训指纹去重与冲突处置

系统 SHALL 以「标题 + 根因」归一化（去首尾空白、连续空白折叠为单空格）后拼接计算 `sha256`，取前 12 位十六进制作为**教训指纹**（D8）。`add` 在写入前 MUST 在该 topic 内查找同指纹条目：

- 指纹相同且**全部字段内容相同** → MUST 返回 `status: "duplicate"` 且不写盘、exit 0；
- 指纹相同但内容不同 → MUST 新增条目，并把命中的旧条目的 `状态` 改为 `待合并`，MUST NOT 覆盖或删除旧条目；
- 指纹不存在 → 正常新增。

MUST NOT 自动合并两条内容不同的教训，MUST NOT 删除任何既有条目（D8 / D10）。

#### Scenario: 完全一致的重复写入被识别

- **WHEN** 以相同 `--title` 与 `--root-cause` 及相同其余字段再次执行 `add`
- **THEN** 输出 `{"status": "duplicate", ...}`，exit 0，topic 文件字节内容不变

#### Scenario: 同指纹不同内容进入待合并

- **WHEN** 既有条目与新增条目标题与根因相同，但「正确做法」不同
- **THEN** 新增条目落盘为 `active`，旧条目标 `待合并`，两条同时存在

#### Scenario: 指纹算法对空白差异不敏感

- **WHEN** 两个标题仅在首尾空白与连续空格上不同、其余完全相同
- **THEN** 两者指纹一致

#### Scenario: 不删除历史条目

- **WHEN** 任意次 `add` 命中既有条目
- **THEN** topic 文件中既有条目的数量只增不减

### Requirement: 教训状态机与取代关系

系统 SHALL 维护教训条目的三态：`active`（默认，可被加载）、`待合并`（存在同指纹不同内容的条目，待人工裁决）、`superseded`（已被另一条取代）。`superseded` MUST 指向一个**存在**的条目 id；指向不存在 id 时 MUST 被识别为 `dangling-supersession`。取代链 MUST NOT 形成环（D10）。

#### Scenario: 合法取代关系

- **WHEN** `L-2` 的 `状态` 为 `superseded（由 L-5 取代）` 且 `L-5` 存在
- **THEN** 校验通过，`L-2` 不进入加载集合

#### Scenario: 悬空取代被报出

- **WHEN** `L-2` 的 `状态` 为 `superseded（由 L-9 取代）` 但同 topic 内无 `L-9`
- **THEN** `iagent lessons verify` 输出诊断码 `dangling-supersession`（severity `warning`）

#### Scenario: 取代链成环被报出

- **WHEN** `L-2` 由 `L-3` 取代且 `L-3` 由 `L-2` 取代
- **THEN** `verify` 报诊断，MUST NOT 无限遍历

### Requirement: CLI 命令组与 JSON 契约

系统 SHALL 提供 `iagent lessons` 子命令组（D5），含 `add` / `list` / `verify` 三个子命令，全部支持 `--json`。`--json` 模式 MUST 遵守 `docs/agent-contract.md` 总则：stdout 恰好一份 JSON、错误路径输出 `{ "status": [SpecDiagnostic, ...] }` 信封并 exit 1、成功 payload 不带 `status` 字段，键名 camelCase。

- `add --topic <t> --title <s> [--symptom <s>] [--root-cause <s>] [--fix <s>] [--evidence <s>] [--applies <tags>] [--change <name>] [--json]`
- `list [--type <id>] [--scope <glob>] [--topic <t>] [--include-inactive] [--json]`
- `verify [--topic <t>] [--json]`

命令 MUST 注册进 `src/cli/index.ts` 的 `program.addCommand`，并 MUST 同步 `src/commands/completion.ts` 的 `IAGENT_COMMANDS` 表（含子命令与 flags）。

#### Scenario: add 成功输出结构化结果

- **WHEN** 以合法参数执行 `iagent lessons add --json`
- **THEN** 输出含 `lessonId` / `topic` / `path` / `fingerprint` / `status: "added"` 的单一 JSON 对象，exit 0

#### Scenario: list 按技能类型筛选

- **WHEN** 执行 `iagent lessons list --json --type spec`，库中存在 `适用范围` 含 `spec` 与 `impl` 的两条教训
- **THEN** 仅返回 `适用类型` 含 `spec` 的条目，不含 `impl` 专属条目

#### Scenario: list 按路径 glob 筛选

- **WHEN** 执行 `iagent lessons list --json --scope "src/core/templates/**"`，某条目 `适用范围` 的 glob 与该模式相交
- **THEN** 该条目被返回

#### Scenario: verify 输出诊断列表

- **WHEN** 库中存在无证据条目、`待合并` 条目与悬空取代
- **THEN** `verify --json` 输出 `{ lessons: [...], diagnostics: [...], summary: {...} }`，含 `lesson-without-evidence` / `pending-merge` / `dangling-supersession` 诊断

#### Scenario: 命令出现在补全表中

- **WHEN** 检查 `IAGENT_COMMANDS`
- **THEN** 存在 `name: 'lessons'` 条目，其 `subcommands` 含 `add` / `list` / `verify`，且至少含 `--json` flag

#### Scenario: 命令面计数同步

- **WHEN** 执行 `iagent --help`
- **THEN** 命令列表中包含 `lessons`（顶层命令数由 13 增至 14）

### Requirement: 教训健康度校验

系统 SHALL 提供只读健康度校验，覆盖四类发现：无证据条目（`lesson-without-evidence`，warning）、`待合并` 积压（`pending-merge`，warning）、悬空取代（`dangling-supersession`，warning）、超大 topic（单文件条目数 > 200，`oversized-topic`，warning）。校验 MUST 只报不修。`iagent doctor` SHALL 纳入同一套 lessons 检查并作为 `DoctorReport` 的新增发现输出，MUST NOT 改变既有发现项、既有字段与退出码语义（仅 `error` 级发现才使 `ok=false`）。

#### Scenario: 无证据条目只告警不阻断

- **WHEN** 某条目 `证据` 行内容为空
- **THEN** `verify` 与 `doctor` 均报 `lesson-without-evidence` warning，退出码仍为 0

#### Scenario: 超大 topic 触发告警

- **WHEN** 单个 topic 文件含 201 条教训
- **THEN** `verify` 报 `oversized-topic` warning，MUST NOT 自动拆分或删除条目

#### Scenario: doctor 既有发现不受影响

- **WHEN** 项目中存在 lessons 告警但不含 error 级发现
- **THEN** `iagent doctor --json` 的 `ok` 仍为 `true`，既有 config / changes / skills / orphans / git / deps 发现项字段不变

### Requirement: 教训写入的失败处置与目录边界

系统 SHALL 保证教训相关故障**非阻断**（D9）：写入失败、目录不可创建、读取失败、无宿主写权限时，MUST 只记录 `warning` 并返回可诊断信息，MUST NOT 使调用方阶段收尾或归档失败。

`lessons add` 在项目缺少 `.iagent/` 时 MAY 惰性创建 `.iagent/lessons/`（D12），但 MUST NOT 创建 `.iagent/config.yaml` 或 `.iagent/rules/`；该例外 MUST 在代码注释中显式写明，以免误导 `iagent rules` 呈现半个配置。`iagent lessons` 全部子命令 MUST NOT 改写 `.gitignore`（D14）。

#### Scenario: 无 .iagent 目录时惰性创建

- **WHEN** 项目根不含 `.iagent/`，执行 `iagent lessons add ...`
- **THEN** 创建 `.iagent/lessons/<topic>.md`，且 `.iagent/config.yaml` 与 `.iagent/rules/` 仍不存在

#### Scenario: 写入失败不阻断调用方

- **WHEN** topic 文件为只读导致写入失败
- **THEN** 命令输出 warning 诊断并 exit 1（仅本命令失败），调用方阶段收尾流程不受影响

#### Scenario: 不改写 .gitignore

- **WHEN** 执行任意 `iagent lessons` 子命令
- **THEN** 项目 `.gitignore` 字节内容不变

#### Scenario: 教训库不存在时 list 返回空集合

- **WHEN** 项目无 `.iagent/lessons/` 时执行 `iagent lessons list --json`
- **THEN** 输出 `{ "lessons": [], "topics": [] }`，exit 0

### Requirement: 教训库与既有载体的边界

系统 SHALL 保持教训库与三类既有载体的语义分离（D1），MUST NOT 互相替代或自动迁移：

- `.iagent/rules/*.md`（事前约束，由 `project-init` 蒸馏、`repairRuleFiles` 做常量对齐）——教训库 MUST NOT 写入该目录；
- `.iagent/skills/*.md`（人写设计规范）——`iagent skills` MUST NOT 枚举教训条目；
- `openspec/specs/<capability>/explorations.md`（探索期按能力累积的记忆）——归档技能 MUST NOT 把教训写入该文件。

`lessons verify` MAY 报 `possible-rule-duplicate`（warning）提示教训与规则文件内容重复，但 MUST NOT 自动合并、迁移或删除任一侧。

#### Scenario: 规则目录不被写入

- **WHEN** 执行任意 `iagent lessons add`
- **THEN** `.iagent/rules/` 下文件字节内容不变

#### Scenario: 技能枚举不含教训

- **WHEN** 执行 `iagent skills --json`
- **THEN** 输出不含 `.iagent/lessons/` 下任何条目

#### Scenario: 规则重复只提示

- **WHEN** 某教训的「正确做法」与 `.iagent/rules/coding-rules.md` 某行语义重复
- **THEN** `verify` 报 `possible-rule-duplicate` warning，两侧文件均不被修改

#### Scenario: 与探索记忆互不写入

- **WHEN** 归档一个含教训条目的变更
- **THEN** `openspec/specs/<capability>/explorations.md` 中不出现由教训库复制而来的段落

### Requirement: 并发写入与跨平台路径

系统 SHALL 以「单次读取 → 判定 → 追加 → 写回」完成教训写入，MUST NOT 引入文件锁（D13）（不创建锁文件、不调用锁 API）。并发写入引发的条目竞争 MUST 由 `lessons verify` 的重复诊断兜底，MUST NOT 因竞争丢失已落盘条目或产生损坏文件。

`证据` 与 `适用范围` 字段中的路径 SHALL 在**写入时原样保留**（含 Windows 反斜杠），在**比对与 glob 匹配前**归一化为正斜杠；归一化 MUST NOT 回写文件内容。

#### Scenario: 不创建锁文件

- **WHEN** 执行 `iagent lessons add`
- **THEN** `.iagent/lessons/` 下不出现 `.lock` / `.tmp` 一类辅助文件，条目文件为纯 Markdown

#### Scenario: 并发追加不丢条目

- **WHEN** 顺序发起两次 `add`（模拟竞争窗口：先读取到同一快照再先后写回）
- **THEN** 两次操作后 topic 文件仍为合法 Markdown 且至少保留后写入的条目，丢失时 `verify` 报 `pending-merge` 或重复诊断而非静默

#### Scenario: Windows 反斜杠证据被原样保留

- **WHEN** 以 `--evidence "src\\core\\lessons.ts:12"` 写入后重新读取文件
- **THEN** 文件中的证据行仍含反斜杠，条目解析输出该原始字符串

#### Scenario: 路径比对前归一化

- **WHEN** 条目 `适用范围` 的 glob 写作 `src\\core\\**`，执行 `list --scope "src/core/templates/**"`
- **THEN** 两侧归一化为正斜杠后判定相交，该条目被返回
