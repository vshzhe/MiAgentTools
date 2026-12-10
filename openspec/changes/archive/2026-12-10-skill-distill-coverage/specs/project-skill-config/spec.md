## MODIFIED Requirements

### Requirement: 项目技能配置段

`.iagent/config.yaml` 的 `skills:` 段 SHALL 支持三个角色组：`frontend` / `backend` / `project`。

- `frontend` 组承载 `frontend` 维度技能
- `backend` 组承载 `service` 维度技能
- `project` 组承载跨切维度技能（`domain` / `architecture` / `data-contracts` / `integration` / `testing` / `build-release`）

未知角色组 MUST 继续被静默忽略（不猜测）。段回写 MUST 沿用逐行段替换，MUST NOT 重新序列化 YAML。缺 `project` 组时 MUST 视为空组，MUST NOT 报错。

#### Scenario: 解析三组角色

- **WHEN** 读取含 `frontend` / `backend` / `project` 三组的 `skills:` 段
- **THEN** 解析结果 SHALL 返回三个分组，条目顺序与原文一致

#### Scenario: 缺 project 组视为空组

- **WHEN** 配置只有 `frontend` 与 `backend` 两组（存量配置）
- **THEN** 解析 SHALL 返回两组且不报错
- **AND** 注册 `project` 组条目时 SHALL 按需追加该组并保留其余行逐字不变

#### Scenario: 回写 project 组保留注释与未知段

- **WHEN** 向既有配置注册 `project` 组条目
- **THEN** 注释、未知段与其它组 SHALL 逐字保留
- **AND** MUST NOT 重新序列化 YAML

#### Scenario: 解析分组条目

- **WHEN** `config.yaml` 含 `skills: frontend: [frontend-design]` 与 `backend: [backend-design]`
- **THEN** 解析结果 SHALL 给出两个角色组及各自条目，顺序与文件一致

#### Scenario: 无 skills 段为空集

- **WHEN** `config.yaml` 不含 `skills:` 段
- **THEN** 解析结果为空集，`iagent skills --json` 正常返回空集合且退出码为 0，MUST NOT 阻断探索或实现流程

#### Scenario: 注释与未知段保留

- **WHEN** `config.yaml` 含注释行、空行与未知配置段，且执行技能注册回写
- **THEN** 回写后注释、空行与未知段 MUST 逐字保留，仅 `skills:` 段被替换

### Requirement: 项目技能文件载体与 frontmatter

项目技能 frontmatter SHALL 新增**可选**字段 `dimension`，取值 MUST 为 8 个维度 id 之一（`domain` / `architecture` / `data-contracts` / `frontend` / `service` / `integration` / `testing` / `build-release`）。

无 `dimension` 的存量技能 SHALL 照常解析，`dimension` 记为 `null`；`dimension` 取值非法时 SHALL 记为 `null` 并记 WARN，MUST NOT 视为整份技能无效。

既有字段 `name` / `phases` / `scope` / `frameworks` / `source` 语义不变。

#### Scenario: 解析维度字段

- **WHEN** 读取 frontmatter 含 `dimension: data-contracts`
- **THEN** 枚举结果 SHALL 输出 `dimension: "data-contracts"`

#### Scenario: 无维度字段的存量技能

- **WHEN** 读取 frontmatter 不含 `dimension` 的既有技能
- **THEN** 枚举结果 SHALL 输出 `dimension: null`
- **AND** MUST NOT 影响 `phases` / `scope` 解析与完整性校验

#### Scenario: 非法维度取值降级

- **WHEN** frontmatter 的 `dimension` 为非法值（如 `ui`）
- **THEN** 枚举结果 SHALL 输出 `dimension: null` 并记 WARN
- **AND** MUST NOT 将该技能判为不存在或整体无效

#### Scenario: 读取有效技能文件

- **WHEN** `.iagent/skills/frontend-design.md` 存在且 frontmatter 声明 `phases: both` / `scope: frontend` / `frameworks: [jsp, vue]`
- **THEN** 枚举结果 SHALL 返回该文件的路径、字节数、`sha256` 前 12 位与上述元数据

#### Scenario: frontmatter 非法

- **WHEN** 技能文件存在但 frontmatter 缺 `phases` 且包含非法取值
- **THEN** 系统 SHALL 记 WARN 并把该文件计为未读，MUST NOT 以默认阶段静默加载

#### Scenario: 名称与文件名不一致

- **WHEN** 配置条目为 `frontend-design`，但 `.iagent/skills/frontend-design.md` 的 frontmatter `name` 为 `frontend-design-v2`
- **THEN** 该条目 SHALL 判为 `incomplete`（`nameMismatch=true`）并记 WARN，MUST NOT 按配置名加载该文件

### Requirement: iagent skills 枚举命令

`iagent skills` SHALL 在既有 `--json` / `--phase` / `--scope` 之外新增 `--dimension <id>` 筛选（合法值 = 8 个维度 id）。

`--json` 输出 SHALL 在既有 `groups` 之外新增顶层 `coverage` 对象（由 `skill-coverage-matrix` 的复核函数计算）。既有 `groups[].entries[]` 字段 MUST NOT 删除或改变语义，只允许新增 `dimension`。

`--dimension` 与 `--phase` / `--scope` 可组合；`dimension` 为 `null` 的条目 MUST NOT 因维度筛选被排除（向后兼容，与 `scope` 的既有语义一致）。

#### Scenario: 按维度筛选

- **WHEN** 执行 `iagent skills --json --dimension testing`
- **THEN** 结果 SHALL 只含 `dimension` 等于 `testing` 或为 `null`（存量）的条目

#### Scenario: 输出覆盖对象

- **WHEN** 执行 `iagent skills --json`
- **THEN** 输出 SHALL 含 `coverage` 对象，字段为 `projectType` / `expected` / `missing` / `notApplicable` / `legacy`
- **AND** 既有 `groups` 结构 MUST NOT 改变

#### Scenario: 非法维度值报错

- **WHEN** 执行 `iagent skills --dimension ui`
- **THEN** SHALL 以非零退出码结束并提示合法值
- **AND** MUST NOT 输出部分结果

#### Scenario: JSON 输出

- **WHEN** 运行 `iagent skills --json` 且配置含两个条目
- **THEN** 输出 SHALL 为结构化 JSON，逐条含路径、存在性、字节数、行数、`sha256` 与 frontmatter 元数据

#### Scenario: 无配置返回空集合

- **WHEN** `config.yaml` 无 `skills:` 段
- **THEN** 命令 SHALL 输出空集合并以 0 退出，MUST NOT 报错

#### Scenario: 命令只读

- **WHEN** 运行 `iagent skills --json`
- **THEN** 命令 MUST NOT 写入、移动或删除任何文件，MUST NOT 执行技能文件中的命令
