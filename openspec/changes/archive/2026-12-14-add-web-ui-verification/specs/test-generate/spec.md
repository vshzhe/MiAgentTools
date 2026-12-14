## MODIFIED Requirements

### Requirement: 测试层级路由

`iagent_test` SHALL 在语言/框架 schema 路由之外提供**测试层级（Test Level）**维度，取值为单元测试（Unit）、功能级测试（Functional）与 UI 自动操作层（UI）。层级与语言正交，技能 MUST 依据被测对象与变更性质自动判定层级，并为各层级分别提供编写或执行指导。

单元层与功能层的判定与编写指导保持不变。UI 层的判定条件、执行协议（经 `ego-browser` 运行时）、证据形态与边界见 `web-ui-verification` 能力规格；本技能 MUST 把 UI 协议细则下沉 `references/`，主文件只保留层级判定与指向。

#### Scenario: 判定为单元测试
- **WHEN** 被测对象为单个类或函数（Service、工具类、独立业务方法）
- **THEN** 技能选择单元测试层级，Mock 全部外部依赖，按 BCDE 矩阵设计场景

#### Scenario: 判定为功能级测试
- **WHEN** 被测对象为跨组件的完整功能链路（接口端到端、多服务协作的业务流程）
- **THEN** 技能选择功能级测试层级，Java 项目使用 `@SpringBootTest` 或 `@WebMvcTest` + MockMvc，Node 项目使用 supertest，断言点为功能入口到可观测结果

#### Scenario: 项目缺少功能级测试工具链
- **WHEN** 项目依赖中不存在功能级测试所需的框架（Java 无 `spring-boot-starter-test`、Node 无 `supertest`）
- **THEN** 技能降级为单元测试层级并输出明确提示，MUST NOT 生成无法运行的测试代码

#### Scenario: 判定为 UI 自动操作层
- **WHEN** 被测目标为页面级用户操作（表单提交、按钮点击后的可见结果、路由跳转），且项目为 web 前端形态并已启用 UI 层
- **THEN** 技能选择 UI 自动操作层，按其协议经 `ego-browser` 执行并记录步骤级证据，MUST NOT 以单元 / 功能层替代

#### Scenario: UI 层条件不满足时回落
- **WHEN** 被测目标是页面操作但 UI 层条件（形态 / 开关 / 运行时 / 应用可访问）任一不满足
- **THEN** 技能 MUST 记录 UI 层不执行结论与依据，MUST NOT 伪造成已覆盖
