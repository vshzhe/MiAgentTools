/**
 * test 类型技能模板：测试生成（多 schema 模式）。
 *
 * 主 SKILL 承载语言无关的通用流程（语言/框架检测路由 + BCDE 场景矩阵
 * + 分层测试策略 + 通用编写规范 + 反模式清单），语言/框架专属内容
 * （检测细节、Mock API、代码模板、运行命令）拆分为 references/schema-*.md，
 * 按检测结果按需 Read 加载。新语言扩展 = 新增一个 schema 文件 + 路由表加一行。
 *
 * schema 划分：
 * - schema-java.md：Java（Maven/Gradle，Spring Boot/MVC/传统Web/纯Java），JUnit4/5 + Mockito/EasyMock/AssertJ
 * - schema-node.md：Node/TS（Vitest/Jest/Mocha/Jasmine），vi.mock/jest.mock
 *
 * 历史：本技能由原 TS 专属与 Java 专属（独立类型）两个测试技能合并而来，
 * 合并后删除后者及其类型。
 */
import type { SkillTemplate, CommandTemplate } from '../types.js';
import { deriveCommandContent } from '../derive-command.js';
import { EGO_BROWSER_CLI } from '../tool-whitelist.js';

const SCHEMA_JAVA = `## Java Schema —— 项目检测、框架分析、模板与运行

> 本 schema 在主 SKILL 阶段一检测到 \`pom.xml\` 或 \`build.gradle\` 时加载。
> 通用流程（BCDE 场景矩阵、命名/AAA/断言规范、反模式清单）见主 SKILL，本文件不重复。

### J1. 项目类型与框架子类型

**项目类型判定单一源**：项目形态（\`cli-tool\` / \`library\` / \`frontend-app\` / \`backend-service\` /
\`web-fullstack\` / \`monorepo-multi-app\` / \`legacy-web\` / \`unknown\`）MUST 取自
\`.iagent/scan-baseline.json\` 的 \`projectType\`（由 \`src/core/project-type.ts\` 确定性产出），
或运行 \`iagent init\` 后由基线提供的结论；基线缺失时按 \`project-type.ts\` 的判定口径从已采集信号判定一次，
MUST NOT 在本技能另立第二份项目类型判定表。

**框架子类型（仅在 Java 栈内细分，用于选测试范式）**：

\`\`\`bash
# 仅用于在 projectType 已确认为 JVM 栈（backend-service / web-fullstack / legacy-web）后细分框架
grep -q "spring-boot-starter-parent\|spring-boot-starter-web" pom.xml 2>/dev/null && echo "spring-boot"
grep -q "spring-webmvc\|spring-orm" pom.xml 2>/dev/null && echo "spring-mvc"
grep -q "struts2-core\|jfinal" pom.xml 2>/dev/null && echo "traditional-web"

# JDK 版本检测
grep -E "<java.version>|<maven.compiler.source>" pom.xml 2>/dev/null | head -3
grep -E "sourceCompatibility|JavaVersion" build.gradle 2>/dev/null | head -3
\`\`\`

| 框架子类型（JVM 栈内） | 选用测试范式 |
|---------|------|
| \`spring-boot\`（含 \`spring-boot-starter-test\`） | 切片测试 + Mockito |
| \`spring-mvc\`（无 spring-boot-starter） | Spring Test + 手动 Mock |
| \`traditional-web\`（struts2 / jfinal 等） | 纯 JUnit + 手动 Mock |
| 无 Web 框架特征 | 直接测试，无需 Mock |
| 源码在 \`src/\` 根目录而非 \`src/main/java\` | 调整测试路径（非标准 Maven 布局） |

### J2. 源码结构检测

\`\`\`bash
# 标准 Maven 结构
if [ -d "src/main/java" ]; then
    SRC_DIR="src/main/java"
# 非标准结构
elif [ -d "src/cn" ] || [ -d "src/com" ]; then
    SRC_DIR="src"
else
    SRC_DIR=$(find . -name "*.java" -not -path "*/test/*" -not -path "*/target/*" 2>/dev/null | head -1 | xargs dirname 2>/dev/null)
fi

# 统计各层类数
find "$SRC_DIR" -name "*Service*.java" -o -name "*ServiceImpl*.java" 2>/dev/null | wc -l
find "$SRC_DIR" -name "*Controller*.java" 2>/dev/null | wc -l
find "$SRC_DIR" -name "*Util*.java" -o -name "*Utils*.java" -o -name "*Helper*.java" 2>/dev/null | wc -l
# 统计已有测试
find . -name "*Test*.java" -not -path "*/target/*" 2>/dev/null | wc -l
\`\`\`

### J3. 现有测试风格检测

当已有测试文件时，**读取 1-2 个**了解项目测试风格：

- 使用框架：JUnit 4（\`org.junit.Test\`）还是 JUnit 5（\`org.junit.jupiter.api\`）
- Mock 框架：Mockito（\`@Mock\`、\`when()\`）还是 EasyMock（\`EasyMock.expect()\`）
- Mock 初始化：\`@RunWith(MockitoJUnitRunner.class)\` 还是 \`MockitoAnnotations.initMocks(this)\` 还是 \`@ExtendWith(MockitoExtension.class)\`
- 断言方式：JUnit 原生还是 AssertJ 流式断言

### J4. 测试框架分析报告

读取 \`pom.xml\` 或 \`build.gradle\` 中的测试依赖，输出分析报告：

\`\`\`bash
# pom.xml — 查找测试相关依赖
grep -A3 "junit|junit-jupiter|mockito|easymock|assertj|jacoco" pom.xml 2>/dev/null | head -30
# build.gradle
grep -i "junit|mockito|easymock|assertj" build.gradle 2>/dev/null | head -20
# system scope - lib/ 目录
ls lib/*junit* lib/*mockito* lib/*easymock* lib/*assertj* 2>/dev/null
\`\`\`

报告格式示例：

\`\`\`markdown
## 📊 测试框架分析报告

### 当前状态
| 组件 | 当前版本 | 状态 |
|------|---------|------|
| JUnit | 4.12 | ✅ 可用 / ⚠️ 可升级到 5.x |
| Mockito | 未检测到 | ❌ 缺失 / ⚠️ 建议添加 |
| AssertJ | 未检测到 | ❌ 缺失 / ⚠️ 建议添加 |
| JaCoCo | 未检测到 | ❌ 缺失 / ⚠️ 建议添加 |

### 本次测试生成策略
- 使用框架：JUnit 4.x（保持项目现有框架）
- Mock 框架：Mockito（如项目无 Mock 框架优先推荐 Mockito）
- 特殊处理：如项目依赖为 \`system\` scope，测试代码以注释方式提供依赖声明
\`\`\`

**标准化配置推荐**（缺失依赖时同时输出 Maven/Gradle 代码）：
- JDK 8+ 推荐：JUnit 5 + Mockito + AssertJ + JaCoCo
- 遗留项目推荐：JUnit 4 + Mockito（保持现有框架）

### J5. 测试计划（7 级位置扫描 + 确认门）

#### J5.1 测试范围与优先级

\`\`\`markdown
## 📋 测试任务矩阵

### Service 层（优先级：最高）
| 类名 | 方法数 已 | 复杂度评估 | 优先级 |
|------|---------|-----------|-------|
| UserServiceImpl | 8 | 高（含事务） | P0 |

### Controller 层（优先级：高）
| 类名 | 已有测试 | 测试策略 |
|------|---------|---------|
| UserController | 无 | @WebMvcTest + MockMvc |

### 工具类（优先级：中）
| 类名 | 方法数 | 测试策略 |
|------|-------|---------|
| StringUtils | 6 | 参数化测试 |
\`\`\`

优先级标准：**P0**（核心业务/高复杂度）→ **P1**（常规业务）→ **P2**（工具类）

> BCDE 场景矩阵设计见主 SKILL 阶段二，本 schema 不重复。

#### J5.2 7 级测试位置扫描

执行 7 级优先级扫描，自动推荐最优测试文件放置位置：

\`\`\`bash
# 优先级 1-7 逐级检测
ls -d src/test/java/ 2>/dev/null && echo "found:src/test/java"     # 标准 Maven
find . -path "*/src/test/java" -type d 2>/dev/null                 # Gradle 多模块
find . -path "*/test/*" -name "*Test*.java" -not -path "*/target/*" 2>/dev/null | head -5  # 非标准
ls -d test/ 2>/dev/null && echo "found:test"                       # 传统 Eclipse
find . -path "*/src/*test*" -type d -not -path "*/target/*" 2>/dev/null | head -5  # 其他
ls -d tests/ 2>/dev/null && echo "found:tests"                     # 纯测试目录
# 已有测试文件最多的目录
find . -name "*Test*.java" -not -path "*/target/*" 2>/dev/null | xargs -I{} dirname {} | sort | uniq -c | sort -rn | head -3
\`\`\`

**推荐规则**：标准 Maven → \`src/test/java\` + 同包路径；非标准 → \`src/test/\` + 跟随被测包路径；传统 → \`test/\` + 同包路径

#### J5.3 计划确认门

**必须将测试计划展示给用户确认**，格式如下：

\`\`\`markdown
## 📋 待确认：测试计划

| 被测类 | 计划方法数 | 覆盖场景 | 依赖 |
|--------|----------|---------|------|
| UserService | 8 | 正常3+边界3+异常2 | UserDao, RedisService |

### 测试风格对齐
- 框架：JUnit 4 + Mockito（与项目现有风格一致）
- Mock 初始化：\`MockitoAnnotations.initMocks(this)\`
- 命名风格：\`should_xxx_when_xxx\`（行为驱动式）

### 📁 生成位置
推荐位置 → \`src/test/java/<package-path>/UserServiceTest.java\`
需要创建目录：否

👉 *回复"确认"后开始生成代码。*
\`\`\`

**自动管线分支（delegated / 门承载参数生效）**：当调用方传入改动文件清单与已覆盖 Scenario 时，计划确认门 MUST 自动采用推荐计划并继续生成，MUST NOT 阻塞管线；技能 MUST 记 WARN「测试计划未经用户逐项确认」并把采用的计划写入调用方测试证据。交互式独立调用 MUST 保持上方阻塞确认行为不变。

### J6. 模板选择逻辑

| 项目类型 | 测试框架 | 选用模板 |
|---------|---------|---------|
| Spring Boot 2.2+ / JUnit 5 | Mockito + AssertJ | **模板 B**（JUnit 5 @ExtendWith） |
| Spring Boot 2.1.x / JUnit 4 | Mockito | **模板 A**（JUnit 4 @RunWith） |
| 传统 Spring MVC | JUnit 4 + Mockito | **模板 A + F** |
| 传统 Spring MVC | EasyMock | **模板 C + F** |
| 纯 Java 项目 | JUnit 4/5 | **模板 A/B + E** |

#### 模板 A：JUnit 4 + Mockito

\`\`\`java
import org.junit.Test;
import org.junit.runner.RunWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.MockitoJUnitRunner;
import static org.junit.Assert.*;
import static org.mockito.Mockito.*;

@RunWith(MockitoJUnitRunner.class)
public class UserServiceTest {

    @Mock
    private UserDao userDao;

    @InjectMocks
    private UserService userService;

    @Test
    public void should_return_user_when_query_by_valid_id() {
        // Given
        Long userId = 1L;
        User mockUser = new User();
        mockUser.setId(userId);
        mockUser.setName("张三");
        when(userDao.selectById(userId)).thenReturn(mockUser);

        // When
        User result = userService.getUserById(userId);

        // Then
        assertNotNull(result);
        assertEquals("张三", result.getName());
        verify(userDao, times(1)).selectById(userId);
    }

    @Test
    public void should_throw_exception_when_user_not_exists() {
        // Given
        when(userDao.selectById(999L)).thenReturn(null);

        // When + Then
        assertThatThrownBy(() -> userService.getUserById(999L))
            .isInstanceOf(BusinessException.class)
            .hasMessage("用户不存在");
    }
}
\`\`\`

#### 模板 B：JUnit 5 + Mockito

\`\`\`java
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import static org.assertj.core.api.Assertions.*;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
@DisplayName("UserService 单元测试")
class UserServiceTest {

    @Mock
    private UserDao userDao;

    @InjectMocks
    private UserService userService;

    @Test
    @DisplayName("根据有效ID查询用户，应返回用户信息")
    void should_return_user_when_query_by_valid_id() {
        // Given
        Long userId = 1L;
        User mockUser = new User(1L, "张三", 18);
        when(userDao.selectById(userId)).thenReturn(mockUser);

        // When
        User result = userService.getUserById(userId);

        // Then
        assertThat(result).isNotNull();
        assertThat(result.getName()).isEqualTo("张三");
        verify(userDao, times(1)).selectById(userId);
    }
}
\`\`\`

#### 模板 C：JUnit 4 + EasyMock（遗留项目）

\`\`\`java
import org.junit.Test;
import org.junit.runner.RunWith;
import org.easymock.EasyMock;
import org.easymock.EasyMockRunner;
import org.easymock.Mock;
import org.easymock.TestSubject;
import static org.junit.Assert.*;

@RunWith(EasyMockRunner.class)
public class UserServiceTest {

    @Mock
    private UserDao userDao;

    @TestSubject
    private UserService userService = new UserService();

    @Test
    public void should_return_user_when_query_by_valid_id() {
        // Given
        Long userId = 1L;
        User mockUser = new User();
        EasyMock.expect(userDao.selectById(userId)).andReturn(mockUser);
        EasyMock.replay(userDao);

        // When
        User result = userService.getUserById(userId);

        // Then
        assertNotNull(result);
        EasyMock.verify(userDao);
    }
}
\`\`\`

#### 模板 D：Spring Boot Controller 测试（@WebMvcTest）

\`\`\`java
@RunWith(SpringRunner.class)
@WebMvcTest(UserController.class)
public class UserControllerTest {

    @Autowired
    private MockMvc mockMvc;

    @MockBean
    private UserService userService;

    @Test
    public void should_return_user_when_get_by_id() throws Exception {
        // Given
        when(userService.getUserById(1L)).thenReturn(new UserVO(1L, "张三"));

        // When + Then
        mockMvc.perform(get("/api/user/1"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.code").value(200));
    }
}
\`\`\`

#### 模板 E：工具类参数化测试

\`\`\`java
// JUnit 4
@RunWith(Parameterized.class)
public class StringUtilsTest {

    @Parameterized.Parameters
    public static Collection<Object[]> data() {
        return Arrays.asList(new Object[][]{
            {null, true},
            {"", true},
            {"  ", true},
            {"hello", false}
        });
    }
}

// JUnit 5
@ParameterizedTest
@NullAndEmptySource
@ValueSource(strings = {"  ", "\\t", "\\n"})
void should_return_true_when_string_is_blank(String input) {
    assertThat(StringUtils.isBlank(input)).isTrue();
}
\`\`\`

#### 模板 F：传统 Spring 项目（XML 配置）

\`\`\`java
@RunWith(SpringJUnit4ClassRunner.class)
@ContextConfiguration(locations = {"classpath:applicationContext.xml"})
public class UserServiceTest {
    @Autowired
    private UserService userService;

    @Test
    public void should_return_user_when_query_by_valid_id() {
        User user = userService.getUserById(1L);
        assertNotNull(user);
    }
}
\`\`\`

### J6.5 功能级测试（Functional）

当主 SKILL 阶段一 1.3 判定为**功能级层级**时，使用本节写法。功能级测试验证跨组件的完整功能链路，仅 Mock 真正的外部系统。

**工具链检测（先执行）**：

\`\`\`bash
# Spring Boot 测试支持（提供 @SpringBootTest / @WebMvcTest / MockMvc）
grep -q "spring-boot-starter-test" pom.xml 2>/dev/null && echo "spring-boot-test" || echo "missing"
\`\`\`

**降级规则**：检测不到 \`spring-boot-starter-test\` 时 MUST 降级为单元测试层级并提示，MUST NOT 生成无法运行的测试代码。

**写法选择**：

| 场景 | 注解 | 依赖处理 |
|---|---|---|
| 仅验证接口层（请求映射、参数校验、响应格式、权限拦截） | \`@WebMvcTest(XxxController.class)\` + MockMvc | \`@MockBean\` 替换 Service 依赖 |
| 验证跨层协作（Service→DAO 连通、事务、数据一致性） | \`@SpringBootTest\` + \`@Transactional\`（用例后回滚） | 仅 Mock 外部系统（第三方接口、消息中间件） |

**模板 G：功能级测试（@SpringBootTest）**

\`\`\`java
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.transaction.annotation.Transactional;
import static org.assertj.core.api.Assertions.*;

@SpringBootTest
@Transactional  // 用例结束自动回滚，保证可重复
class OrderFlowFunctionalTest {

    @Autowired
    private OrderFacade orderFacade;

    @Test
    void should_create_order_and_deduct_stock_when_submit_valid_order() {
        // Given: 通过功能入口构造前置数据（不做内部组件 Mock）
        Long userId = 1L;
        String skuCode = "SKU-001";

        // When: 从功能入口发起完整链路
        String orderNo = orderFacade.submit(userId, skuCode, 2);

        // Then: 断言可观测结果（而非内部方法调用）
        assertThat(orderNo).isNotBlank();
        assertThat(orderFacade.queryStock(skuCode)).isEqualTo(8);
    }
}
\`\`\`

**Java 功能级测试约束**：

- MUST 断言**可观测的最终结果**（返回值、落库数据、外部可见状态），MUST NOT 断言内部组件的调用次数
- 涉及写库的用例 MUST 使用 \`@Transactional\` 保证回滚，或显式清理数据，确保可重复（FIRST 的 R）
- MUST NOT 在功能级测试中 Mock 内部协作组件（Service/DAO）——那会让测试退化为单元测试而失去层级价值
- 用例命名 MUST 表达完整功能意图（如 \`should_create_order_and_deduct_stock_when_submit_valid_order\`）

### J7. 遗留 Java 代码测试策略

当被测代码存在以下可测试性障碍时，采用对应策略：

| 障碍类型 | 典型特征 | 应对策略 |
|---------|---------|---------|
| **静态方法耦合** | \`AppDao.getXxx()\` 等静态调用 | 优先测试不依赖静态方法的参数校验/异常分支 |
| **方法内 new 对象** | \`new CallService()\` 在方法内 | 只测试参数校验逻辑，建议重构为构造注入 |
| **构造函数调数据库** | 构造函数中执行 \`AppDao.getXxx()\` | 使用 \`@BeforeClass\` + 反射预设静态字段 |
| **超大类（>1000 行）** | 一个类大量不相关方法 | 按功能分组 \`@Nested\`，优先 public 方法 |
| **system scope 依赖** | 依赖使用 \`<scope>system</scope>\` | 以注释方式提供标准 Maven 依赖配置 |

**核心原则**：能测多少测多少，参数校验和异常分支是基本盘。

### J8. 运行与验证

\`\`\`bash
# Maven
mvn test -Dtest=UserServiceTest -DfailIfNoTests=false

# Gradle
gradle test --tests "*UserServiceTest*"

# 运行全部测试
mvn test -DfailIfNoTests=false

# 覆盖度实测（主 SKILL 5.1 方式 1）——项目已配置 JaCoCo 时
mvn test jacoco:report
# 报告位置：target/site/jacoco/index.html（行覆盖 / 分支覆盖）
# 未配置 JaCoCo（pom.xml 无 jacoco-maven-plugin）→ 走方式 2 静态矩阵并标注"未实测覆盖度"

# 仅运行功能级测试（按命名约定筛选）
mvn test -Dtest="*FunctionalTest" -DfailIfNoTests=false
\`\`\`

#### 常见问题排查

| 问题 | 可能原因 | 排查方法 |
|------|---------|---------|
| 测试类找不到依赖 | system scope 或内部仓库 | 检查 \`pom.xml\` 中 \`lib/\` 目录 |
| Mockito 版本冲突 | Spring Boot 内置版本不匹配 | \`mvn dependency:tree\` 查看版本 |
| JUnit 版本冲突 | 同时存在 JUnit 4 和 5 | Spring Boot 2.2+ 需排除 \`junit-vintage-engine\` |
| Java 8 兼容 | 测试使用 Java 9+ API | 确保测试代码 JDK 8 兼容 |

#### 结果报告

\`\`\`markdown
## 📋 单元测试生成报告

### 测试统计
- 生成测试类：5 个
- 生成测试用例：24 个
- 覆盖方法：18 个
- 运行通过率：100%

### 生成文件清单
| 测试类 | 对应被测类 | 用例数 | 状态 |
|--------|-----------|-------|------|
| UserServiceTest | UserService | 8 | ✅ 通过 |
| OrderServiceTest | OrderService | 6 | ✅ 通过 |
\`\`\`

### J9. Java 专属约束与加分实践

**Java 专属禁止**：
- 禁止使用通配符 \`*\` 导入
- 禁止使用 \`@Test(expected=...)\` 做异常断言（改用 \`assertThrows()\` 或 \`assertThatThrownBy()\`）
- 禁止在测试中使用 \`System.out.println()\` 代替断言

**Java 加分实践**：
- 异常场景使用 \`assertThatThrownBy()\`（AssertJ）或 \`assertThrows()\`（JUnit 5）
- 使用 \`@DisplayName\`（JUnit 5）使测试报告更可读
- 使用 \`verify\` 验证外部依赖的调用次数和入参正确性
- 使用参数化测试减少重复代码
- 涉及时间的逻辑注入 \`Clock\` 或 \`TimeSource\`，禁止直接调用 \`LocalDateTime.now()\`
- 测试数据构造使用 Builder 模式或工厂方法`;

const SCHEMA_NODE = `## Node Schema —— 框架检测、分层示例与运行

> 本 schema 在主 SKILL 阶段一检测到 \`package.json\` 时加载。
> 通用流程（BCDE 场景矩阵、命名/AAA/断言规范、反模式清单）见主 SKILL，本文件不重复。

### N1. 测试框架检测

\`\`\`bash
# 检测 Vitest（优先）
grep -q "vitest" package.json 2>/dev/null && echo "vitest"
# 检测 Jest
grep -q "jest" package.json 2>/dev/null && echo "jest"
# 检测 Mocha
grep -q "mocha" package.json 2>/dev/null && echo "mocha"
# 检测 Jasmine
grep -q "jasmine" package.json 2>/dev/null && echo "jasmine"
\`\`\`

**检测结果决定**：
- **测试框架选择**：Vitest（\`describe/it/expect\`）、Jest（\`describe/test/expect\`）、Mocha（\`describe/it/assert\`）
- **Mock 方式**：Vitest → \`vi.mock()\` / \`vi.spyOn()\`；Jest → \`jest.mock()\` / \`jest.spyOn()\`
- **配置文件**：\`vitest.config.ts\`、\`jest.config.js\` 等

**既有测试风格对齐**：
- 读取 1-2 个已有测试文件，了解项目的命名风格、注释习惯、断言方式
- 命名为：业务场景式（\`getUserById_userNotFound_throwsException\`）或行为驱动式（\`should_throw_exception_when_user_not_exists\`）

> **找不到测试框架时**：输出提示并建议用户指定框架，或默认输出 Vitest 风格代码。

### N2. 分层测试示例（TypeScript / Vitest）

分层策略（Service/Controller/Utils 的目标与 Mock 范围）见主 SKILL 阶段三，本节给出 Vitest 代码示例。

#### Service / 业务逻辑层

\`\`\`typescript
// TypeScript Service 测试示例 — AAA 结构
import { describe, it, expect, vi, beforeEach } from 'vitest';

// Mock 外部依赖
vi.mock('../repositories/user-repository');

describe('UserService', () => {
    it('should_return_user_when_query_by_valid_id', async () => {
        // Given: 准备测试数据 + Mock 外部依赖
        const mockUser = { id: 1, name: 'Alice', email: 'alice@example.com' };
        vi.mocked(findById).mockResolvedValue(mockUser);

        // When: 执行被测方法
        const result = await userService.getUserById(1);

        // Then: 断言返回结果 + 验证交互
        expect(result).toBeDefined();
        expect(result.name).toBe('Alice');
        expect(findById).toHaveBeenCalledWith(1);
    });

    it('should_throw_exception_when_user_not_exists', async () => {
        // Given
        vi.mocked(findById).mockResolvedValue(null);

        // When + Then
        await expect(userService.getUserById(999))
            .rejects.toThrow('用户不存在');
    });
});
\`\`\`

#### Controller / 接口层

\`\`\`typescript
// Controller 测试示例
import { describe, it, expect } from 'vitest';
import request from 'supertest'; // 如适用

describe('UserController', () => {
    it('should_return_200_when_get_user', async () => {
        const res = await request(app).get('/api/user/1');
        expect(res.status).toBe(200);
        expect(res.body.data.name).toBeDefined();
    });
});
\`\`\`

#### 工具类 / Utils（参数化测试）

\`\`\`typescript
// 工具类参数化测试示例
import { describe, it, expect } from 'vitest';

describe('StringUtils', () => {
    it.each([
        [null, true],
        ['', true],
        ['  ', true],
        ['hello', false],
    ])('should_judge_blank_correctly(%s, %s)', (input, expected) => {
        expect(isBlank(input)).toBe(expected);
    });
});
\`\`\`

### N2.5 功能级测试（Functional）

当主 SKILL 阶段一 1.3 判定为**功能级层级**时，使用本节写法。功能级测试验证跨组件的完整功能链路，仅 Mock 真正的外部系统。

**工具链检测（先执行）**：

\`\`\`bash
grep -q "supertest" package.json 2>/dev/null && echo "supertest" || echo "missing"
\`\`\`

**降级规则**：检测不到 \`supertest\`（或等价 HTTP 测试工具）时 MUST 降级为单元测试层级并提示，MUST NOT 生成无法运行的测试代码。

**模板：功能级测试（supertest）**

\`\`\`typescript
// 功能级测试示例 — 从功能入口发起，断言可观测结果
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import request from 'supertest';
import { app } from '../src/app';
import { startTestDb, stopTestDb } from './helpers/test-db';

describe('提交流程（功能级）', () => {
    beforeAll(async () => {
        await startTestDb();   // 仅准备真实外部依赖，不 Mock 内部组件
    });

    afterAll(async () => {
        await stopTestDb();
    });

    it('should_create_order_and_deduct_stock_when_submit_valid_order', async () => {
        // Given: 通过功能入口准备前置数据
        const payload = { userId: 1, skuCode: 'SKU-001', quantity: 2 };

        // When: 从功能入口发起完整链路
        const res = await request(app).post('/api/orders').send(payload);

        // Then: 断言可观测的最终结果
        expect(res.status).toBe(201);
        expect(res.body.orderNo).toBeTruthy();

        const stockRes = await request(app).get('/api/stock/SKU-001');
        expect(stockRes.body.quantity).toBe(8);
    });
});
\`\`\`

**Node 功能级测试约束**：

- MUST 断言**可观测的最终结果**（HTTP 状态、响应体、再次查询的数据），MUST NOT 断言内部函数的调用次数
- 涉及数据写入的用例 MUST 在 \`beforeAll\`/\`afterAll\` 或 \`beforeEach\`/\`afterEach\` 中准备与清理数据，确保可重复（FIRST 的 R）
- MUST NOT 在功能级测试中 Mock 内部模块（\`vi.mock()\` 内部 Service/Repository）——那会让测试退化为单元测试而失去层级价值
- 用例命名 MUST 表达完整功能意图（如 \`should_create_order_and_deduct_stock_when_submit_valid_order\`）

### N3. 运行与验证

\`\`\`bash
# 运行指定测试文件
pnpm test -- <测试文件路径>

# 运行所有测试
pnpm test

# 或项目对应的测试命令
npm test

# 覆盖度实测（主 SKILL 5.1 方式 1）——项目已配置 c8 / vitest coverage 时
pnpm test -- --coverage
# 或：pnpm exec c8 pnpm test
# 未配置覆盖度工具（package.json 无 c8 / @vitest/coverage-*）→ 走方式 2 静态矩阵并标注"未实测覆盖度"

# 仅运行功能级测试（按文件名约定筛选）
pnpm test -- <功能级测试文件路径>
\`\`\`

### N4. Node 专属约束

- 异常断言使用 \`expect(fn).rejects.toThrow()\`（异步）或 \`expect(fn).toThrow()\`（同步）
- 禁止使用 \`it.skip\` / \`it.todo\` 长期跳过测试（临时跳过必须标注原因和修复时间）
- \`vi.mock()\` / \`jest.mock()\` 的工厂函数必须提升到文件顶部（hoisting），不可放在条件分支内
- 推荐使用精确断言：\`expect(result.name).toBe('Alice')\` 而非 \`expect(result).toBeDefined()\``;

/**
 * `references/ui-automation.md`：UI 自动操作层协议细则。
 *
 * 主 SKILL 只留触发判定与边界骨架；探测命令、证据模板与 blocked 原因清单下沉本文件，
 * 以控制主文件字符预算。ego-browser 的**工具签名与参数形态 MUST NOT 内联**——
 * 版本相关内容由 `ego-browser skill` 的输出承担（避免与上游版本漂移）。
 */
const SCHEMA_UI_AUTOMATION = `## UI 自动操作层协议

> 主 SKILL 1.4 已给出触发条件与边界；本文件是判定表、探测命令、证据模板与 blocked 原因清单的全文。

### U1. 触发判定表

按顺序判定，任一不满足即记录不执行结论并停止（MUST NOT 静默跳过）：

| # | 条件 | 探测方式 | 不满足时的记录 |
|---|---|---|---|
| 1 | 项目为 web 前端形态 | 读 \`.iagent/scan-baseline.json\` 的 \`projectType\`，取值 \`frontend-app\` / \`web-fullstack\` / \`legacy-web\` | \`not-applicable\` + 形态依据 |
| 2 | 显式启用 | \`.iagent/config.yaml\` 的 \`testGate.uiVerification\` 为 true，或 tasks.md 含 \`[UI测试]\` 任务 | 「UI 层未启用（可配置 testGate.uiVerification 开启）」 |
| 3 | 运行时可用 | \`ego-browser --version\` 退出码 0 | \`blocked\` +「ego-browser 未安装」+ 指向 project-init Step 0.5 |
| 4 | 应用可访问 | dev server 已在配置声明的地址可访问，或项目给出了启动命令 | \`blocked\` +「应用不可访问」+ 已尝试的地址/命令 |

### U2. 运行时准备（三步，顺序固定）

1. **探测**：\`ego-browser --version\`。失败 → 转 U5 的 blocked 记录。
2. **取指南**：\`ego-browser skill\`。输出以 \`[ego-browser:skill] end of guide\` 结尾才算完整；缺失说明被截断，落盘到临时文件分次读取。
3. **按指南执行**：指南给出当前安装版本对应的工具集与调用形态。**MUST 以指南为准**，MUST NOT 依赖本文件或主 SKILL 的记忆。

\`ego-browser skill\` 报未知命令 → 安装版本过旧：记 WARN，询问用户后按官方 \`references/install.md\` 指引升级（\`ego-browser upgrade\`）；升级失败保持 \`blocked\`。

### U3. 场景设计（沿用小节口径）

UI 层不新增场景设计方法，仍用 BCDE 四象限，但**断言对象换为页面可见结果**：

| 场景类型 | UI 层示例 |
|---|---|
| Basic | 填全合法字段并提交 → 出现成功提示且列表新增一行 |
| Boundary | 必填项留空提交 → 出现字段级错误提示且不产生新行 |
| Design | 重复提交同一表单 → 只生成一条记录（幂等可见结果） |
| Exception | 后端返回 5xx（mock 或不可达） → 页面出现错误态（非白屏、非静默成功） |

UI 四状态口径（Loading → Empty → Error → Data）在页面级同样适用：断言 MUST 覆盖被测页面实际具备的状态。

### U4. 证据模板

写入 \`test-report.md\` 的「UI 自动操作层」小节，逐行一条：

\`\`\`markdown
### UI 自动操作层

- 触发条件：形态=web-fullstack、开关=config、运行时=ego-browser 2.x、应用=http://localhost:5173
- 结论：pass | fail | blocked

| 步骤 | 操作 | 预期 | 实际 | 证据 |
| :--- | :--- | :--- | :--- | :--- |
| U1 | 打开 /login | 出现登录表单 | 出现用户名与密码输入框 | snapshot: u1-login.txt |
| U2 | 填入合法账号并提交 | 跳转 /dashboard 且出现欢迎文案 | URL=/dashboard，欢迎文案存在 | snapshot: u2-dashboard.txt |
| U3 | 提交空表单 | 出现「用户名必填」 | 出现该提示 | snapshot: u3-empty.txt |
\`\`\`

证据列填快照 / 截图引用；MUST NOT 粘贴含凭据的页面内容。

### U5. blocked 原因清单（固定取值）

环境类原因 MUST 取下列固定表述之一（便于汇总与排查），并附一条具体排查指向：

| 原因 | 固定表述 | 排查指向 |
|---|---|---|
| 运行时缺失 | \`blocked: ego-browser 未安装\` | 运行 iagent 的 project-init 技能 Step 0.5，或按 lite.ego.app 官方步骤安装 |
| 平台不支持 | \`blocked: 平台不支持（ego lite 仅 macOS / Windows）\` | 换用支持的平台，或将 UI 验证留在本地执行 |
| 应用不可访问 | \`blocked: 应用不可访问\` | 启动 dev server 并确认地址与端口 |
| 需人工登录 | \`blocked: 需人工登录\` | 在 ego lite 中手动完成登录后重跑 |
| 版本过旧 | \`blocked: ego-browser 版本过旧\` | 按官方指引运行 ego-browser upgrade |

断言失败 **不是** blocked：环境就绪但页面结果不符时记 \`fail\`，计入测试门范围内失败。

### U6. 运行命令与隔离

- UI 层 MUST 使用**独立命令与独立产物目录**（如 \`tests/ui/\` 与 \`pnpm test:ui\`），MUST NOT 并入单元测试命令；
- 单元测试套件 MUST NOT 因 UI 层缺失而失败；反之 UI 层失败不影响单元测试结论的统计；
- UI 证据与单元测试证据在测试报告中分节呈现，\`**summary**:\` 行只反映单元 / 功能级用例。

### U7. 边界（重申）

- MUST NOT 自动清除 Cookie / 缓存 / 站点存储：部分清除会波及整个浏览器 profile，残留状态导致的断言失败应记 \`fail\` 并交用户决定；
- MUST NOT 写凭据 / Token / 用户数据到制品或证据；需要登录态时只用用户已在 ego lite 中建立的会话；
- MUST NOT 生成独立可复跑测试脚本：本层形态是 agent 驱动 + 逐条证据。
`;

export function getTestSkillTemplate(): SkillTemplate {
    return {
        name: 'iagent_test',
        description:
            '生成测试。当用户要为新功能或已有代码编写测试用例、补充测试覆盖，或要对 web 前端做真实浏览器页面操作验证时使用；触发词"写测试 / 生成测试 / 测试用例 / test / 覆盖率 / UI 验证 / 浏览器操作验证"；NOT for 验证实现与制品一致性（改用 iagent_spec_verify）。多 schema 模式：自动检测 Java（Maven/Gradle）或 Node（Vitest/Jest/Mocha）项目，加载对应框架模板；测试层级含单元 / 功能级 / UI 自动操作层（后者经 ego lite 的 ego-browser，缺省关闭）。',
        allowedTools:
            'Read, Write, Edit, Glob, Grep, Bash(iagent:*), Bash(pnpm:*), Bash(npm:*), Bash(node:*), Bash(mvn:*), Bash(gradle:*), Bash(mkdir:*), Bash(ls:*), Bash(find:*), Bash(cat:*), Bash(cp:*), Bash(grep:*), Bash(echo:*), ' +
            EGO_BROWSER_CLI,
        type: 'test',
        instructions: `生成测试 —— 多 schema 模式：检测语言/框架 → 加载对应 schema → BCDE 场景矩阵 → 分层编写 → 运行验证。

**目标驱动**：先把验收标准变成可执行的测试，再让它通过。"添加校验" → "先写非法输入的测试，再让它通过"；"修 bug" → "先写复现该 bug 的测试，再修复"。

**输入**：\`/iagent:test\` 后跟被测目标（类名、方法名、文件路径或功能描述）。

**规则基线（强制，三层范式的既有最佳实践）**：开始生成前运行 \`iagent rules --json --type test\`，读取 \`always\` 层（config context / \`CLAUDE.md\` / \`AGENTS.md\`）与 \`phase\` 层命中的 \`.iagent/rules/testing-rules.md\`（存在时）；\`onDemand\` 层规则仅在与本次生成相关时读取。**本技能即为三层契约的最小范例**：只读与本技能类型相关的规则文件，MUST NOT 全量读取全部规则源。生成的测试 MUST 遵循其中的框架、目录与命名约定。

**自动管线调用（delegated / 门承载参数生效，强制）**：调用方可传入改动文件清单、已覆盖 Scenario 清单与变更名。此时本技能 MUST 只为未覆盖的有行为目标设计用例（沿用 2.1 不测清单），测试计划确认门自动采用推荐计划并记 WARN「计划未经用户逐项确认」，MUST NOT 阻塞自动管线；返回用例清单、覆盖映射与执行结果供调用方写入测试证据。交互式独立调用保持既有测试计划确认门与 P2 显式确认行为不变。

---

## 阶段一：语言与框架检测（schema 路由）

本技能采用多 schema 模式：主 SKILL 承载语言无关的通用流程（场景设计、编写规范、反模式），语言/框架专属内容（检测细节、Mock API、代码模板、运行命令）拆分为 \`references/schema-*.md\`，按检测结果按需 Read 加载，避免单文件上下文膨胀。

### 1.1 检测项目语言与框架

\`\`\`bash
# Java 项目（Maven / Gradle）
if [ -f "pom.xml" ] || [ -f "build.gradle" ]; then
    echo "java"
fi
# Node 项目
if [ -f "package.json" ]; then
    grep -q "vitest" package.json 2>/dev/null && echo "node:vitest"
    grep -q "jest" package.json 2>/dev/null && echo "node:jest"
    grep -q "mocha" package.json 2>/dev/null && echo "node:mocha"
fi
\`\`\`

### 1.2 schema 索引表（按检测结果 Read 对应子文件）

| 子文件 | 适用项目 | 包含内容 | 何时 Read |
|---|---|---|---|
| \`references/schema-java.md\` | Java（Maven/Gradle，Spring Boot/MVC/传统Web/纯Java） | 框架类型判定、测试依赖分析报告、7 级测试位置扫描、模板 A-F（JUnit4/5+Mockito/EasyMock/@WebMvcTest/参数化/遗留 XML）、遗留代码测试策略、mvn/gradle 命令、Java 专属约束 | 检测到 \`pom.xml\` 或 \`build.gradle\` |
| \`references/schema-node.md\` | Node/TS（Vitest/Jest/Mocha/Jasmine） | 框架检测细节、Mock 方式（vi.mock/jest.mock）、分层测试 TS 示例（Service/Controller/Utils）、pnpm/npm 命令、Node 专属约束 | 检测到 \`package.json\` |

> 子文件路径相对技能目录（如 \`references/schema-java.md\`）。加载后结合本 SKILL 的通用流程执行后续阶段。

**未识别语言**：输出检测结果并建议用户指定框架，或默认输出与项目最接近的风格代码。

### 1.3 测试层级路由（与语言维度正交）

语言/框架维度决定**用什么框架写**，测试层级维度决定**测到哪一层**。二者正交，MUST 分别判定：

| 层级 | 被测对象 | 断言点 | 依赖策略 |
|---|---|---|---|
| **单元测试（Unit）** | 单个类或函数（Service、工具类、独立业务方法） | 返回值与依赖交互 | Mock 全部外部依赖 |
| **功能级测试（Functional）** | 跨组件的完整功能链路（接口端到端、多服务协作的业务流程） | 功能入口到可观测结果 | 仅 Mock 真正的外部系统（第三方、消息中间件），不 Mock 内部协作组件 |
| **UI 自动操作层（UI）** | 页面级用户操作（填表、点击后的可见结果、路由跳转） | 真实浏览器中的可见结果（元素 / 文本 / URL / 可见状态） | 不 Mock；经 ego lite 的 \`ego-browser\` 驱动真实浏览器 |

**层级判定依据**（按顺序判定，命中即采用）：

1. 被测目标为**页面级用户操作**且 UI 层条件齐备 → UI 自动操作层
2. 被测目标为**功能入口**（请求处理入口、对外接口端点）→ 功能级测试
3. 被测流程**跨 ≥2 个组件**且需验证协作结果 → 功能级测试
4. 其余情形（单个类/函数/方法）→ 单元测试

**降级规则（MUST）**：项目依赖中不存在功能级测试所需框架时（Java 无 \`spring-boot-starter-test\`、Node 无 \`supertest\`），MUST **降级为单元测试层级**并输出明确提示，MUST NOT 生成无法运行的测试代码。

> 各语言的功能级测试写法（Java 的 \`@SpringBootTest\`/\`@WebMvcTest\`、Node 的 supertest）见已加载的 \`references/schema-*.md\`。

### 1.4 UI 自动操作层（条件触发）

**触发条件（四条同时满足才执行；任一不满足 MUST 记录不执行结论与依据，MUST NOT 静默跳过）**：

1. 项目形态为 web 前端（\`frontend-app\` / \`web-fullstack\` / \`legacy-web\`，取自 \`.iagent/scan-baseline.json\` 的 \`projectType\`）；
2. \`.iagent/config.yaml\` 的 \`testGate.uiVerification\` 为 \`true\`，或 \`tasks.md\` 含 \`[UI测试]\` 任务；
3. \`ego-browser\` 运行时可用（探测见 1.4.1）；
4. 被测应用可访问（dev server 已启动或项目声明了启动方式）。

**1.4.1 运行时探测与降级**：

- 运行 \`ego-browser --version\`：退出码 0 视为可用；不可用 → UI 层记 \`blocked\`，原因「ego-browser 未安装」并指向 \`iagent_project_init\` 的 Step 0.5 安装引导。
- 可用后 MUST 先运行 \`ego-browser skill\` 读取**与安装版本匹配**的使用指南，按其输出执行；MUST NOT 在本技能内内联工具签名或参数形态（版本相关细节的唯一真源是官方输出）。
- \`ego-browser skill\` 报未知命令（安装版本过旧）→ 记 WARN 并询问用户是否按官方指引升级；升级失败记 \`blocked\`。

**1.4.2 执行与断言**：

- 按指南执行导航、元素定位、输入、点击与等待；
- 断言 MUST 基于页面可见结果（目标元素存在、文本内容、URL、可见状态），MUST NOT 以「命令无错误」替代断言；
- 每个步骤记录「操作 / 预期 / 实际 / 证据（快照或截图引用）」。

**1.4.3 失败二分（与测试执行门同构）**：

- **环境不可用**（未安装 / 无 GUI / Linux / dev server 未启动 / 用户拒绝安装）→ \`not-applicable\` 或 \`blocked\` + WARN，**不阻断**实现与归档；
- **环境就绪但页面操作或断言失败** → 与既有测试门一致，**范围内失败阻断**（自动修复重跑 ≤3 次）。

**1.4.4 边界（MUST NOT）**：

- MUST NOT 与单元 / 功能级测试混在同一目录或同一运行命令（FIRST 原则：单元用例毫秒级、不依赖网络与浏览器）；
- MUST NOT 自动清除浏览器 Cookie / 缓存 / 站点存储（部分清除会波及整个浏览器 profile）；
- MUST NOT 把凭据、Token、用户数据写入制品或证据文件；需要登录态时只使用用户已在 ego lite 中建立的会话；需人工登录时记 \`blocked\` 交用户处理；
- MUST NOT 生成独立可复跑测试脚本（本层形态为 agent 驱动 + 逐条证据）。

**1.4.5 证据**：向 \`test-report.md\` 追加独立小节「UI 自动操作层」，逐行给出「步骤 / 操作 / 预期 / 实际 / 证据」；汇总行 \`**summary**:\` 的字段与取值域 MUST NOT 改变，UI 结果 MUST NOT 计入单元测试的 \`totalPass\` / \`totalFail\`。

> 完整协议见 \`references/ui-automation.md\`（触发判定表、探测命令、证据模板、blocked 原因清单）。

---

## 阶段二：场景设计（BCDE 场景矩阵法）

### 2.1 该不该测闸门（前置判定）

在进入场景设计之前，MUST 先判定被测目标是否值得测试。落入**不测清单**的目标 MUST NOT 进入 2.2 场景设计，且 MUST 输出"已评估、判定不生成测试"的结论与判定依据（见 2.5 结论留痕）——**不得静默跳过**，使"没写测试"与"没评估过"可区分。

**不测清单**（MANUAL：无业务分支、无输入校验、无状态变化的目标）：

| 不测目标 | 判定依据 |
|---|---|
| 纯数据类（DTO/VO/Entity）的取值读写方法 | 无逻辑，编译器与语言运行时已保证 |
| 无分支的转发方法 | 方法体仅委托调用，无业务判定 |
| 私有方法 | 由被测的公开方法间接覆盖，单独测试会耦合实现细节 |
| 框架生命周期回调 | 由框架驱动，行为不属于被测业务逻辑 |
| 自动生成的代码 | 非人工维护，变更风险不由本团队承担 |

**边界情形**：目标落入清单但其调用方为 P0 核心链路时，测试应由**调用方**（公开方法/功能入口）覆盖，MUST NOT 直接测该目标本身。

### 2.2 BCDE 场景矩阵

对通过 2.1 闸门的被测方法，按 **BCDE（Basic/Boundary/Design/Exception）四象限矩阵** 设计场景：

| 场景类型 | 测试目标 | 示例 |
|---------|---------|------|
| **B**asic（正常路径） | 核心业务逻辑按预期工作 | 合法输入返回正确结果 |
| **B**oundary（边界条件） | 临界值/极限条件下的表现 | Null、空集合、空字符串、0、负数、极大值、临界值 |
| **D**esign（业务规则） | 业务约束和规则被遵守 | 状态机流转、幂等性、并发控制 |
| **E**xception（异常路径） | 非法输入/依赖故障的处理 | 参数校验失败、依赖服务不可用 |

**标注自洽约束（MUST）**：入参为 null、空集合、空字符串、零值、极值、临界值的场景 MUST 标注为 \`Boundary\`，MUST NOT 标注为 \`Basic\`。仅当输入合法、路径为正常业务流转时才标 \`Basic\`。

**场景矩阵模板**：

\`\`\`markdown
### \`被测方法名\`
| ID | 类型 | 输入条件 | 预期结果 |
|----|------|---------|---------|
| TC001 | B | 合法参数 | 正常返回正确结果 |
| TC002 | Boundary | 参数为 null | 抛出参数校验异常 |
| TC003 | Boundary | 空集合入参 | 返回空结果 |
| TC004 | D | 重复提交 | 幂等处理，返回已有结果 |
| TC005 | E | 依赖服务超时 | 降级返回缓存/错误提示 |
\`\`\`

### 2.3 场景数量（由复杂度与优先级决定，无固定配额）

**本技能不设固定的场景数量配额**。场景数量 SHALL 由被测方法的**分支复杂度**与**用例优先级分级**共同决定：

- **分支驱动**：被测方法有多少条独立可执行路径（含异常分支），就设计多少个场景——无分支的方法通常只需 1 个场景，多分支方法可能需 5 个以上
- **分级驱动**：P0 目标需覆盖其全部 BCDE 象限；P1 目标覆盖正常路径 + 关键边界；P2 目标仅设计正常路径，且需显式确认才生成（见 2.4）
- **禁止凑数**：MUST NOT 为满足数量而生成低价值用例（重复断言、无业务含义的入参组合、仅验证框架行为的用例）

### 2.4 用例优先级分级（影响生成决策）

为每条设计的用例标注优先级，**分级 MUST 影响生成决策**，而非仅作标注：

| 级别 | 定义 | 生成决策 |
|---|---|---|
| **P0** | 覆盖核心业务链路的正常路径与关键异常分支 | MUST 生成，无需额外确认 |
| **P1** | 覆盖常规业务与关键边界条件 | 默认生成 |
| **P2** | 边界补充、非核心分支、极端入参组合 | MUST 经显式确认后才生成；未确认时记入报告但不生成 |

**判定依据**：用例所覆盖的路径是否属于业务主流程、失败后是否影响用户可感知的功能、是否构成数据正确性风险。

### 2.5 用例去重与合并

设计完成后 MUST 执行去重与合并，避免为凑数产生冗余用例：

- **同构输入合并**：同一被测方法的同构输入（仅数据不同、执行路径与断言结构相同）MUST 合并为 1 个**参数化用例**，MUST NOT 生成多个独立用例
- **跨方法重复归并**：多个被测方法对同一返回结构做相同字段断言时，MUST 提取为共享断言或工厂方法
- **重复检测口径**：两条用例的"输入维度 + 执行路径 + 断言集合"均相同时视为重复，后者 MUST 合并或删除

### 2.6 结论留痕（生成报告要求）

生成报告 MUST 同时包含两类清单，使减少可见且可追溯：

1. **已生成用例的目标**：目标名 + 用例数 + 各级别分布
2. **判定不生成的目标及依据**：落入 2.1 不测清单的目标 + 依据；未获确认的 P2 用例 + 原因

---

## 阶段三：分层测试策略（通用）

本节按**代码层次**给出测试策略；**测试层级**（单元 / 功能级）的判定见阶段一 1.3。两者关系：代码层次决定"测什么"，测试层级决定"用多重的隔离"。例如 Service 层在单元层级下 Mock 全部数据访问依赖，在功能级层级下则连通数据访问层验证协作结果。

**语言无关约束（MUST）**：本节 MUST NOT 绑定单一语言的 Mock 或参数化 API——具体 API 按检测到的语言从已加载的 \`schema-*.md\` 取用（Java: Mockito/EasyMock 与 \`@ParameterizedTest\`；Node: \`vi.mock()\`/\`jest.mock()\` 与 \`it.each\`）。

#### Service / 业务逻辑层
- **测试目标**：验证业务规则、分支逻辑、异常处理
- **Mock 范围**：DAO/Repository、外部服务、缓存、消息队列
- **核心验证**：返回结果正确性、依赖调用次数与入参验证、异常分支覆盖

#### Controller / 接口层
- **测试目标**：验证请求映射、参数校验、响应格式、权限拦截
- **Mock 范围**：单元层级 Mock 全部 Service 依赖；功能级层级连通至业务层，仅 Mock 外部系统
- **最佳实践**：HTTP 端到端测试（Java: MockMvc + \`@WebMvcTest\`；Node: supertest）或 mock 请求/响应对象

#### 工具类 / Utils
- **测试目标**：验证输入输出正确性，覆盖所有边界场景
- **Mock 范围**：一般无需 Mock，直接测试
- **最佳实践**：大量使用参数化测试减少重复代码（参数化 API 按语言分流）

---

## 阶段四：测试代码生成（通用规范）

**命名规范**：
- 测试类：被测类名 + Test（\`UserService → UserServiceTest\`）
- 测试方法：业务场景式 或 行为驱动式（二选一，与项目现有风格一致）
  - 业务场景式：\`getUserById_userNotExists_throwsException\`
  - 行为驱动式（推荐）：\`should_throw_exception_when_user_not_exists\`

**AAA / Given-When-Then 结构**（强制）：
\`\`\`
// Given: 准备测试数据 + Mock 外部依赖
// When: 执行被测方法
// Then: 断言结果 + 验证依赖交互
\`\`\`

**断言规范**：
- **禁止** 日志输出（\`console.log()\` / \`System.out.println()\`）替代断言
- **禁止** 只写"存在性"断言不做具体字段校验
- **禁止** 在断言中使用循环、条件判断等逻辑
- 异常断言使用框架对应 API（见 schema）
- 推荐使用精确断言：断言具体字段值而非仅判存在

**一个测试只验证一个业务行为**，避免单个方法中断言多个不相关的场景。

> 框架专属代码模板（Java 模板 A-F、Node vi.mock 示例）见已加载的 schema-*.md。Java 项目在生成代码前需执行测试计划确认门（见 schema-java.md J5.3）。

---

## 阶段五：运行与验证

按项目构建工具运行测试（Java: \`mvn test\` / \`gradle test\`；Node: \`pnpm test\` / \`npm test\`，具体命令见 schema-*.md）。

**结果验证**：
- 全部通过后报告：\`✅ N/M tests passed\`
- 失败时先区分：
  1. **测试代码写错** → 修正后重新运行
  2. **被测代码有 bug** → 说明具体情况，给出修复建议，衔接 \`/iagent:workflow\`

### 5.1 覆盖度度量

运行验证通过后 MUST 输出覆盖度度量。度量按以下优先级选择，MUST NOT 把降级结果表述为实测覆盖度：

| 优先级 | 方式 | 触发条件 | 输出 |
|---|---|---|---|
| 1（优先） | **实测覆盖度** | 项目已配置覆盖度工具（Java: JaCoCo；Node: c8 或 coverage） | 行覆盖与分支覆盖数据 |
| 2（降级） | **静态场景→用例映射矩阵** | 无可用覆盖度工具链 | 每个规格场景是否被用例覆盖的映射表 |

**降级标注（MUST）**：采用方式 2 时 MUST 显式标注"**未实测覆盖度**"，MUST NOT 让读者误认为已有实测数据。

**未覆盖清单（MUST）**：无论采用哪种方式，报告 MUST 包含明确列出的未覆盖项——未覆盖的规格场景、或未被任何用例引用的场景；MUST NOT 仅给出覆盖度百分比。

**实测命令**（具体写法见 schema-*.md）：Java 走 JaCoCo，Node 走 c8 或 \`--coverage\`。

---

## 反模式清单与约束

### 常见反模式（禁止）

| 反模式 | 危害 | 正确做法 |
|--------|------|---------|
| 无断言空转测试 | 执行即通过，无法发现逻辑错误 | 每个测试必须有明确断言 |
| 测试间共享可变状态 | 执行顺序影响结果 | 每用例前重置状态，每个用例自行构造数据 |
| 日志替代断言 | 无法自动验证 | 所有预期结果使用断言自动验证 |
| 测试方法中写循环/条件 | 测试本身可能有 Bug | 用参数化测试替代 |
| 命名模糊（\`test1\`） | 失败后无法快速定位 | 场景化命名，见名知意 |

### FIRST 原则（用例质量五要素）

每一条用例 MUST 同时满足以下五项，缺一即需返工：

| 要素 | 要求 | 违例特征 |
|---|---|---|
| **F**ast（快） | 单条用例毫秒级完成，整个测试套件秒级 | 用例中做真实网络/磁盘/数据库等待 |
| **I**ndependent（独立） | 用例之间无顺序依赖，单独运行与全量运行结果一致 | 依赖前一条用例写入的数据 |
| **R**epeatable（可重复） | 任意环境、任意次数执行结果稳定 | 依赖当前时间、随机数、机器时区而未注入 |
| **S**elf-validating（自验证） | 预期结果由断言自动判定，无需人工比对输出 | 用日志打印结果供人眼看 |
| **T**imely（及时） | 测试与生产代码同步编写或先于实现 | 功能上线后补测，或长期搁置 |

### 强制约束（语言无关）

- 禁止修改被测代码来迁就测试
- 禁止 Mock 值对象、实体类、简单工具类
- 测试数据构造集中管理，避免重复字面量
- 不依赖执行顺序、不依赖外部状态
- 测试必须可重复：任意环境、任意次数执行结果稳定
- 一个测试只验证一个业务行为
- 外部依赖（数据库/Redis/MQ）使用 mock，不在单测中直连真实环境
- 禁止长期跳过测试（\`@Disabled\` / \`it.skip\`，临时跳过必须标注原因和修复时间）
- 测试代码与生产代码遵循同等质量标准（无魔法值、无重复代码、命名规范）

> 语言专属约束（如 Java 禁止通配符导入 / \`@Test(expected=...)\`，Node \`vi.mock()\` hoisting 等）见 schema-*.md。`,
        license: 'MIT',
        compatibility:
            '无特殊依赖，通用环境可用。多 schema 自动适配：Java（Maven/Gradle + JUnit4/5/Mockito/EasyMock/AssertJ）与 Node（Vitest/Jest/Mocha/Jasmine）。',
        metadata: { author: 'mi-agent-tools' },
        references: [
            { path: 'references/schema-java.md', content: SCHEMA_JAVA },
            { path: 'references/schema-node.md', content: SCHEMA_NODE },
            { path: 'references/ui-automation.md', content: SCHEMA_UI_AUTOMATION },
        ],
    };
}

export function getTestCommandTemplate(): CommandTemplate {
    return {
        name: 'iAgent: 生成测试',
        description:
            '生成测试 —— 多 schema 模式：检测 Java/Node 框架、测试层级路由（单元/功能级/UI 自动操作层）、不测闸门、用例分级、BCDE 场景矩阵、覆盖度度量',
        category: 'iAgent / 测试',
        tags: ['iagent', 'test', 'test', 'tdd', 'java', 'node', 'unit', 'functional', 'ui', 'e2e'],
        content: deriveCommandContent(getTestSkillTemplate().instructions),
    };
}
