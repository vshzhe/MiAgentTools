# 审查维度细则（R1-R9）

> 维度定义、适用性判定与分级规则的真源是 `src/core/templates/review-dimensions.ts`；
> 本文件是它的展开细则，供审查时按维度逐条核对。二者冲突时以代码单一源为准。

| 维度 | 名称 | 覆盖内容 | 默认分级 |
| :--- | :--- | :--- | :--- |
| R1 | 正确性 | 逻辑错误、边界条件、空值与异常分支、状态机完整性 | P0 |
| R2 | 前端实现 | 页面结构、组件用法、交互状态、表格分页弹窗、文案与 i18n | P1 |
| R3 | 后端服务 | 请求入口分层、参数校验、事务边界、鉴权落点、错误处理与外部依赖 | P1 |
| R4 | 数据库 | SQL 参数化、事务、索引影响、批量操作、迁移与方言兼容 | P1 |
| R5 | 数据安全 | 数据分类与敏感字段、脱敏与最小必要、日志与导出、存储加密与访问控制 | P0 |
| R6 | 通用安全 | 注入、越权与认证、CSRF/XSS、依赖与反序列化、密钥与凭据处理 | P0 |
| R7 | 性能 | 循环内 I/O、重复计算、集合容量、不必要的对象创建与缓存策略 | P1 |
| R8 | 可维护性与规范 | 命名、职责单一、重复代码、魔法值、规范符合度与文档一致性 | P2 |
| R9 | 兼容性 | 运行时与语言版本、浏览器与数据库方言、契约向后兼容、配置兼容 | P1 |

## 分级与阻断

| 分级 | 含义 | 判定范围 | 阻断 |
| :--- | :--- | :--- | :--- |
| P0 | 必须修复 | 正确性缺陷、可被利用的安全漏洞、数据安全违规 | design / implement / code 三阶段均阻断 |
| P1 | 应当修复 | 性能退化、规范违反、契约与兼容性风险 | 仅 code 阶段阻断归档；design / implement 记录 |
| P2 | 建议改进 | 可读性、简化机会 | 全程仅记录，不阻断 |

## 逐维检查项

### R1 正确性

- **覆盖**：逻辑错误、边界条件、空值与异常分支、状态机完整性
- **默认分级**：P0
- **检查项**：
  - 分支与循环的边界条件（空集合 / 单元素 / 上界 / 下界）
  - 空值、缺省字段与可选链的处理路径
  - 异常分支：抛出点、捕获点、错误传播与最终响应
  - 状态流转的全集（含未知值兜底分支）
  - 并发与重入下的数据一致性

### R2 前端实现

- **覆盖**：页面结构、组件用法、交互状态、表格分页弹窗、文案与 i18n
- **默认分级**：P1
- **检查项**：
  - 四状态覆盖：Loading → Empty → Error → Data
  - 表单校验（前后端双重）与错误提示形态
  - 表格列定义 / 数据绑定 / 分页参数与翻页重置语义
  - 弹窗打开与关闭、主页面与弹窗数据交换
  - 组件库用法与设计令牌（禁止硬编码颜色与间距）
  - 文案真源与 i18n 新增流程

### R3 后端服务

- **覆盖**：请求入口分层、参数校验、事务边界、鉴权落点、错误处理与外部依赖
- **默认分级**：P1
- **检查项**：
  - 分层是否越界（入口层不含业务逻辑、数据层不含业务判断）
  - 参数接收与校验落点（校验位置 / 失败响应形态）
  - 事务开启位置与回滚条件
  - 鉴权与权限判定落点
  - 统一异常与错误码约定、日志落点
  - 外部依赖调用的超时、重试与降级

### R4 数据库

- **覆盖**：SQL 参数化、事务、索引影响、批量操作、迁移与方言兼容
- **默认分级**：P1
- **检查项**：
  - SQL 是否参数化（禁止字符串拼接）
  - 字段与列名大小写、类型与约束一致性
  - 事务边界与并发更新（版本号 / 锁）
  - 批量操作的批次大小与失败处理
  - 新增查询的索引影响评估
  - 表结构变更的迁移脚本与回滚方案

### R5 数据安全

- **覆盖**：数据分类与敏感字段、脱敏与最小必要、日志与导出、存储加密与访问控制
- **默认分级**：P0
- **检查项**：
  - 敏感字段识别与分类（身份、联系方式、凭证类）
  - 输出与导出路径的脱敏（页面 / 接口 / 文件）
  - 日志与异常信息是否记录敏感明文
  - 最小必要原则：查询是否过滤用户可见数据范围（数据级越权）
  - 存储加密与密钥来源（只查位置与方式，不记录取值）
  - 数据生命周期：保留、归档与删除的可核查性

### R6 通用安全

- **覆盖**：注入、越权与认证、CSRF/XSS、依赖与反序列化、密钥与凭据处理
- **默认分级**：P0
- **检查项**：
  - 注入类：SQL / 命令 / 模板 / 表达式注入
  - 越权与认证：水平越权、垂直越权、鉴权旁路
  - CSRF / XSS / SSRF 与开放重定向
  - 反序列化与不安全依赖版本
  - 凭据与密钥：禁止硬编码、禁止写入日志或仓库
  - 不可信输入的信任边界（外部输入一律视为不可信）

### R7 性能

- **覆盖**：循环内 I/O、重复计算、集合容量、不必要的对象创建与缓存策略
- **默认分级**：P1
- **检查项**：
  - 循环内数据库 / 缓存 / 远程调用
  - 重复计算与可缓存结果
  - 集合初始容量与大数据量遍历
  - 不必要的对象创建与拷贝
  - 缓存键设计与失效策略

### R8 可维护性与规范

- **覆盖**：命名、职责单一、重复代码、魔法值、规范符合度与文档一致性
- **默认分级**：P2
- **检查项**：
  - 命名见名知意、与既有代码风格一致
  - 方法职责单一、圈复杂度可控
  - 重复代码与可复用抽离机会
  - 魔法数字与硬编码常量
  - 项目规范符合度（分层、目录、单一真源约定）

### R9 兼容性

- **覆盖**：运行时与语言版本、浏览器与数据库方言、契约向后兼容、配置兼容
- **默认分级**：P1
- **检查项**：
  - 运行时 / 语言版本特性约束
  - 浏览器兼容级别（如项目声明）
  - 数据库方言与分页 / 序列等方言差异
  - 对外契约向后兼容（字段增删、默认值、弃用流程）
  - 配置项兼容（新增必填参数的风险）

## 证据与计级

- 每条发现 MUST 给出 `文件:行`（或制品章节锚点）与触发场景；无证据的发现不计级
- `not-applicable` 维度跳过检查、不计入分母、MUST NOT 判为缺陷
- 安全类发现只写 `文件:行`、漏洞类别、触发条件类别与修复方向，MUST NOT 写入可直接复现的攻击载荷

## 技术栈审查档案

> 档案唯一源：`src/core/templates/review-stacks.ts` 的 `resolveReviewStacks()`（纯函数，输入扫描基线 `signals.languages` 与 `signals.build[].facts` 的 `dep:<name>`，缺失时以 `.iagent/config.yaml` 的 `context` 文本回退；MUST NOT 消费 `candidates`）。未知技术栈回退通用 R1-R9 并记 WARN，MUST NOT 误判维度 `not-applicable`。

### 信号 → 栈映射表

| 栈 id | 名称 | 命中信号 | 覆盖内容 |
| :--- | :--- | :--- | :--- |
| `java` | Java 通用 | 语言扩展名 `.java`；Java 生态依赖（`spring-*` / `mybatis` / `hibernate` 等） | Java 语言层正确性、MVC 分层、ORM / SQL、安全漏洞与 JDK 兼容 |
| `spring-boot` | Spring Boot | 依赖 `spring-boot` / `spring-boot-starter-*` / `spring-boot-dependencies` / `spring-boot-starter-parent` | 自动配置、REST 入口、事务与安全过滤器链、Actuator 暴露面 |
| `spring-mvc` | Spring MVC | 依赖 `spring-webmvc` / `spring-orm` 且非 Spring Boot | 传统 MVC 配置、视图解析、表单绑定与拦截器 |
| `mybatis` | MyBatis | 依赖 `mybatis` / `mybatis-*`（含 `mybatis-plus` 与 starter） | SQL 映射、动态 SQL 参数化、分页与批量操作 |
| `jpa` | JPA / Hibernate | 依赖 `hibernate-core` / `spring-data-jpa` / `spring-boot-starter-data-jpa` / `jakarta.persistence-api` | 实体映射、懒加载、事务脏检查与迁移 |
| `jsp-legacy` | JSP / 传统 Web | 语言扩展名 `.jsp` / `.jspf` / `.asp`；依赖 `struts2-core` / `jfinal` | 传统服务端页面渲染、标签库与部署描述符 |
| `node-typescript` | Node / TypeScript | 语言扩展名 `.ts` / `.tsx` / `.js` / `.jsx` / `.mjs` / `.cjs` | 异步正确性、分层与中间件、ORM 参数化、依赖漏洞与运行时兼容 |
| `vue` | Vue | 依赖 `vue`；语言扩展名 `.vue` | 模板转义、组件状态、路由守卫与设计令牌 |
| `react` | React | 依赖 `react` / `react-dom`；语言扩展名 `.tsx` / `.jsx` | 危险注入点、组件副作用、路由守卫与设计令牌 |
| `express` | Express 类框架 | 依赖 `express` / `fastify` / `koa` | 中间件顺序、参数校验、鉴权与请求安全 |
| `nestjs` | NestJS | 依赖 `@nestjs/core` / `@nestjs/common` | 模块 / 控制器 / 提供者分层、管道守卫与异常过滤 |
| `python` | Python | 语言扩展名 `.py` | 语言正确性、Web 分层、ORM / SQL、安全漏洞与版本兼容 |
| `django` | Django | 依赖 `django` | 视图 / 序列化校验、ORM 查询与迁移、配置与模板安全 |
| `flask` | Flask | 依赖 `flask` | 蓝图分层、请求钩子鉴权、模板与配置安全 |

### 逐栈附加检查项

### java Java 通用

- **覆盖**：Java 语言层正确性、MVC 分层、ORM / SQL、安全漏洞与 JDK 兼容
- **R1**：
  - 空值与 `Optional` 判定：方法返回值、集合元素与入参的空指针分支
  - `equals` / `hashCode` 契约、集合遍历中的并发修改
  - 数值精度与溢出：金额使用 `BigDecimal`，除法指定舍入与标度
  - 日期时区：`LocalDateTime` / 时区转换与格式化线程安全
  - `switch` 枚举与未知值兜底分支
- **R2**：
  - JSP / JSTL 输出转义：`<c:out>` 或 `fn:escapeXml`，禁止未转义输出用户输入
  - Thymeleaf 模板转义：优先 `th:text` / `th:attr`，禁止把用户输入交给 `th:utext` 或未转义的 `th:inline="javascript"`
  - FreeMarker / Velocity 模板转义：`<#escape>` / `?html` 与 `$!{}` 自动转义，禁止关闭自动转义输出用户输入
  - 表单标签与隐藏字段回传（分页 / 搜索条件）与既有页面一致
  - 浏览器兼容级别按项目声明执行
- **R3**：
  - MVC 分层职责：Controller 只做请求接收与响应封装，Service 承担业务与事务，Mapper / DAO 只做数据访问
  - 入参校验落点：`@Valid` / `@Validated` 与统一异常响应
  - 事务生效条件：`public` 方法、同类自调用失效、传播行为 `REQUIRED` / `REQUIRES_NEW` 与回滚规则
  - 鉴权落点：拦截器 / `Spring Security` / `Shiro` 配置与接口白名单
  - 统一异常处理：`@ControllerAdvice` 与错误码约定；`ThreadLocal` 清理
  - `@Async` / `@Scheduled` 的线程池隔离、上下文传递与事务边界（同类调用不生效）
  - `Spring Bean` 循环依赖与初始化顺序（构造器注入 / `@Lazy`）
  - 统一响应体与错误码约定（`@RestControllerAdvice` / `ResponseEntity`）
- **R4**：
  - MyBatis 参数化：`#{}` 占位符，禁止 `${}` 拼接用户输入
  - MyBatis 映射：`resultMap` 字段与下划线 / 驼峰、动态 SQL 条件拼接
  - 分页实现：`PageHelper` 或项目分页组件，禁止手写方言分页
  - JPA / Hibernate：`N+1` 查询、懒加载与 `@Transactional` 只读事务
  - 表结构迁移脚本（`Flyway` / `Liquibase`）与回滚方案、索引影响
  - 数据库方言差异：`Oracle` / `MySQL` / `PostgreSQL` 分页、函数与序列
  - 批量 DML 使用 `JDBC batch` 或 `<foreach>` 分批，控制事务大小与失败处理
  - 索引与执行计划：新增查询核对 `EXPLAIN` 与索引命中，避免索引失效
  - MyBatis 一级 / 二级缓存与 `flushCache`、乐观锁 `@Version` / 条件更新
- **R5**：
  - 日志与异常堆栈不记录敏感明文（口令、证件号、手机号、令牌）
  - 接口响应与导出文件脱敏；`@JsonIgnore` / 脱敏注解落点
  - 数据级权限过滤（行级范围条件）与越权访问
  - 配置与密钥外部化，不明文落库
- **R6**：
  - Java 反序列化：`ObjectInputStream`、`XStream`、`Hessian`、`Fastjson autoType`、Jackson 默认类型
  - 依赖组件漏洞：`Log4j`、`Fastjson`、`Spring`、`Shiro`、`Struts` 版本核查（只记类别与升级方向）
  - XML 外部实体注入（XXE）与 `JNDI` 注入
  - 命令执行与文件上传 / 路径穿越（`Runtime.exec`、`ProcessBuilder`）
  - 弱加密：`MD5` / `DES` / `ECB` 与硬编码凭据
  - `Actuator` / 管理端点暴露与 CORS 配置
  - JSP / 模板未转义输出导致跨站脚本
  - `SpEL` / `OGNL` 表达式注入：`@Value`、`@PreAuthorize` 与 Struts `OGNL` 拼接用户输入
  - `Spring Security` 的 CSRF 配置与 Session 固定防护（`sessionFixation` / 登录后会话刷新）
  - 模板路径 / 视图名可控导致路径穿越或模板注入
- **R7**：
  - 循环内数据库 / 远程调用与 `N+1` 查询
  - 大集合分页 / 流式处理；字符串拼接改用 `StringBuilder`
  - 线程池参数与异步边界；缓存击穿 / 穿透 / 雪崩
  - 连接池配置（`HikariCP` 最大连接 / 超时）与慢 SQL 告警
  - 大对象序列化与 `Stream.parallel` 的内存 / 线程安全风险
- **R8**：
  - 包结构与命名规范、分层依赖方向（Controller → Service → Mapper / DAO）
  - 日志规范：`SLF4J` 占位符与级别选择
  - 魔法值、重复代码与异常体系一致性
- **R9**：
  - JDK 版本特性（`source` / `target`）与 `javax` / `jakarta` 命名空间迁移
  - Maven / Gradle 依赖冲突与传递依赖
  - Servlet 容器与数据库驱动版本、对外契约向后兼容

### spring-boot Spring Boot

- **覆盖**：自动配置、REST 入口、事务与安全过滤器链、Actuator 暴露面
- **R3**：
  - `@RestController` / `@RequestMapping` 路由与 `@Valid` 校验
  - `@Transactional` 与 `@Service` 边界、`@Configuration` 配置类
  - `Spring Security` 过滤器链与白名单
- **R4**：
  - `Spring Data` 查询方法命名与 `@Query` 参数化
  - `ddl-auto` 生产禁用，迁移脚本与版本管理
- **R6**：
  - `Actuator` 端点暴露与健康检查鉴权
  - `application.yml` 明文密钥与敏感配置
  - 依赖版本管理（`dependencyManagement`）中的已知漏洞组件
  - `server.error.include-stacktrace` / `include-message` 生产配置不泄露内部信息
- **R9**：
  - `Spring Boot` 版本与 JDK 兼容、自动配置变更

### spring-mvc Spring MVC

- **覆盖**：传统 MVC 配置、视图解析、表单绑定与拦截器
- **R2**：
  - JSP / 模板视图渲染转义与标签库用法
  - 表单标签、隐藏字段与分页回传
- **R3**：
  - `web.xml` / `DispatcherServlet` 配置与拦截器注册
  - `@Controller` 与视图解析、`ModelAndView` 数据绑定
  - 参数绑定与 `@InitBinder` 校验、文件上传配置
- **R6**：
  - `web.xml` 安全约束与已知框架漏洞版本

### mybatis MyBatis

- **覆盖**：SQL 映射、动态 SQL 参数化、分页与批量操作
- **R4**：
  - `#{}` 与 `${}` 区分：排序 / 表名等动态拼接白名单校验
  - `resultMap` 与 `mapUnderscoreToCamelCase` 配置一致
  - `PageHelper` 分页插件与 count 查询
  - `MyBatis-Plus` 条件构造器与逻辑删除、SQL 注入防护
  - 动态 SQL `<if>` / `<foreach>` 空集合处理
- **R6**：
  - `${}` 注入风险与 XML 动态 SQL 拼接

### jpa JPA / Hibernate

- **覆盖**：实体映射、懒加载、事务脏检查与迁移
- **R4**：
  - `@Entity` 字段映射、`@Id` 生成策略与表名列名一致
  - `N+1` 查询与 `@EntityGraph` / `fetch join`
  - `@Transactional` 只读事务与脏检查
  - `Liquibase` / `Flyway` 迁移与 `ddl-auto` 生产禁用
- **R7**：
  - 懒加载在视图层触发与批量抓取大小

### jsp-legacy JSP / 传统 Web

- **覆盖**：传统服务端页面渲染、标签库与部署描述符
- **R2**：
  - JSP / JSTL / EL 输出转义与 `<c:out>` 用法
  - 页面分页标签与搜索条件回传、隐藏字段
  - 浏览器兼容与静态资源路径
- **R6**：
  - EL 表达式注入、JSP 表达式与模板重复执行
  - `web.xml` 安全约束与错误页配置
- **R9**：
  - Servlet / JSP 规范版本、JSTL 标签库兼容

### node-typescript Node / TypeScript

- **覆盖**：异步正确性、分层与中间件、ORM 参数化、依赖漏洞与运行时兼容
- **R1**：
  - 异步错误处理：未 `await` / 未捕获的 `Promise` 拒绝
  - 类型守卫与 `any` 使用、空值判定
  - ESM / CJS 模块混用与扩展名
- **R2**：
  - 组件四状态覆盖（Loading → Empty → Error → Data）与表单校验
  - 表格分页 / 弹窗数据交换与设计令牌
- **R3**：
  - 请求入口分层与中间件顺序、参数校验（`zod` / `class-validator`）
  - 鉴权守卫 / 中间件与错误处理中间件
  - 事务边界与异步上下文
- **R4**：
  - ORM 原生查询参数化与拼接风险、`N+1` 查询
  - 迁移脚本与索引影响
- **R5**：
  - 日志与错误响应不泄露敏感信息
  - 环境变量与密钥管理、导出脱敏
- **R6**：
  - `eval` / `Function` / 原型污染、`child_process` 命令注入
  - 跨站脚本（`v-html` / `dangerouslySetInnerHTML`）、CSRF / SSRF
  - 依赖漏洞（`npm audit`）与 JWT 校验、路径穿越、密码哈希（`bcrypt` / `argon2`）
- **R7**：
  - 事件循环阻塞（同步文件 / 加密操作）、循环内 I/O 与缓存
- **R8**：
  - 目录分层、命名、类型定义与 ESM 导入约定
- **R9**：
  - Node 版本（`engines`）、浏览器兼容、依赖锁文件与契约兼容

### vue Vue

- **覆盖**：模板转义、组件状态、路由守卫与设计令牌
- **R2**：
  - `v-html` 与模板插值转义、`href` / `src` 属性绑定安全
  - 组件状态与表单校验、四状态覆盖
  - 路由守卫与权限、设计令牌
- **R6**：
  - 跨站脚本与 `v-html` 注入、前端依赖漏洞

### react React

- **覆盖**：危险注入点、组件副作用、路由守卫与设计令牌
- **R2**：
  - `dangerouslySetInnerHTML` 与属性注入防护
  - 组件状态 / 副作用依赖数组与表单校验、四状态覆盖
  - 路由守卫与设计令牌
- **R6**：
  - 跨站脚本与前端依赖漏洞

### express Express 类框架

- **覆盖**：中间件顺序、参数校验、鉴权与请求安全
- **R3**：
  - 中间件顺序与错误处理中间件（四参）
  - 参数校验、鉴权中间件、事务边界
- **R6**：
  - CSRF / XSS / SSRF、请求体大小限制、原型污染

### nestjs NestJS

- **覆盖**：模块 / 控制器 / 提供者分层、管道守卫与异常过滤
- **R3**：
  - 模块 / Controller / Provider 分层与 `ValidationPipe`
  - 守卫 / 拦截器与异常过滤器
  - 事务与异步上下文
- **R6**：
  - 鉴权守卫配置与暴露端点、依赖漏洞

### python Python

- **覆盖**：语言正确性、Web 分层、ORM / SQL、安全漏洞与版本兼容
- **R1**：
  - 可变默认参数、异常捕获范围与 `None` 处理
  - 类型标注与异步调用
- **R3**：
  - 路由 / 视图分层、参数校验（`serializers` / `pydantic`）、事务（`atomic`）、鉴权装饰器 / 中间件
- **R4**：
  - ORM 原生 SQL 拼接与参数化、`N+1` 查询（`select_related` / `prefetch_related`）、迁移脚本
- **R5**：
  - 日志 / 响应脱敏、密钥外部化、数据权限过滤
- **R6**：
  - `pickle` / `yaml.load` 反序列化、`eval` / `exec`、模板 `|safe` 转义、CSRF / SSRF、依赖漏洞（`pip-audit`）、文件上传
- **R7**：
  - 循环内查询、生成器 / 分页与缓存
- **R8**：
  - 命名与模块职责、类型标注一致性
- **R9**：
  - Python 版本与框架版本、依赖锁定

### django Django

- **覆盖**：视图 / 序列化校验、ORM 查询与迁移、配置与模板安全
- **R3**：
  - `views` 与 `serializers` / `forms` 校验、`@login_required` 与权限类
- **R4**：
  - ORM 查询与 `select_related` / `prefetch_related`、`makemigrations` 迁移
- **R6**：
  - `DEBUG` / `SECRET_KEY` 配置、模板自动转义与 `|safe`、CSRF 中间件

### flask Flask

- **覆盖**：蓝图分层、请求钩子鉴权、模板与配置安全
- **R3**：
  - 蓝图与视图分层、`before_request` 鉴权、`FLASK_ENV` 配置
- **R6**：
  - `render_template_string` 注入、`SECRET_KEY` 与模板转义

安全边界：栈检查项只写漏洞类别、触发条件类别与修复方向，MUST NOT 写入凭据值或可直接复现的攻击载荷；维度 `not-applicable` 时栈检查项不执行、不计入分母。
