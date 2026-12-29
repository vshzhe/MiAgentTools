/**
 * 技术栈审查档案单一源（`review-stacks` 能力）。
 *
 * 由扫描基线 `signals.languages` 与 `signals.build[].facts`（`dep:<name>`）确定性派生
 * 语言 / 框架画像（`.iagent/config.yaml` 的 `context` 文本为回退），并为 R1-R9 维度
 * 附加「栈检查项」。纯函数、无 I/O、同一输入恒得同一输出；MUST NOT 消费 `candidates`。
 *
 * `review-dimensions.ts` 引用本模块的渲染函数写入 `references/review-dimensions.md`；
 * 技能正文只按 references 指引消费，MUST NOT 另写栈检查项副本。
 */

import type { ReviewDimensionId } from './review-dimensions.js';

/** 技术栈 id（单一源，顺序即渲染顺序） */
export const REVIEW_STACK_IDS = [
    'java',
    'spring-boot',
    'spring-mvc',
    'mybatis',
    'jpa',
    'jsp-legacy',
    'node-typescript',
    'vue',
    'react',
    'angular',
    'nextjs',
    'nuxt',
    'svelte',
    'express',
    'nestjs',
    'prisma',
    'typeorm',
    'sequelize',
    'mongoose',
    'python',
    'fastapi',
    'django',
    'drf',
    'flask',
    'sqlalchemy',
    'celery',
    'pydantic',
    'go',
    'gin',
    'echo',
    'fiber',
    'gorm',
    'sqlx',
    'rust',
    'axum',
    'actix-web',
    'rust-sqlx',
    'diesel',
    'sea-orm',
] as const;

export type ReviewStackId = (typeof REVIEW_STACK_IDS)[number];

/** 单个技术栈档案定义 */
export interface ReviewStackProfile {
    id: ReviewStackId;
    label: string;
    scope: string;
    /** 确定性信号说明（用于映射表与命中理由） */
    signals: readonly string[];
    /** 按 R1-R9 维度附加的检查项（只列有附加项的维度） */
    checks: Partial<Record<ReviewDimensionId, readonly string[]>>;
}

/** 技术栈检查项单一源（逐条可判定；只写类别与修复方向，不写攻击载荷） */
export const REVIEW_STACK_PROFILES: readonly ReviewStackProfile[] = [
    {
        id: 'java',
        label: 'Java 通用',
        scope: 'Java 语言层正确性、MVC 分层、ORM / SQL、安全漏洞与 JDK 兼容',
        signals: ['语言扩展名 `.java`', 'Java 生态依赖（`spring-*` / `mybatis` / `hibernate` 等）'],
        checks: {
            R1: [
                '空值与 `Optional` 判定：方法返回值、集合元素与入参的空指针分支',
                '`equals` / `hashCode` 契约、集合遍历中的并发修改',
                '数值精度与溢出：金额使用 `BigDecimal`，除法指定舍入与标度',
                '日期时区：`LocalDateTime` / 时区转换与格式化线程安全',
                '`switch` 枚举与未知值兜底分支',
            ],
            R2: [
                'JSP / JSTL 输出转义：`<c:out>` 或 `fn:escapeXml`，禁止未转义输出用户输入',
                'Thymeleaf 模板转义：优先 `th:text` / `th:attr`，禁止把用户输入交给 `th:utext` 或未转义的 `th:inline="javascript"`',
                'FreeMarker / Velocity 模板转义：`<#escape>` / `?html` 与 `$!{}` 自动转义，禁止关闭自动转义输出用户输入',
                '表单标签与隐藏字段回传（分页 / 搜索条件）与既有页面一致',
                '浏览器兼容级别按项目声明执行',
            ],
            R3: [
                'MVC 分层职责：Controller 只做请求接收与响应封装，Service 承担业务与事务，Mapper / DAO 只做数据访问',
                '入参校验落点：`@Valid` / `@Validated` 与统一异常响应',
                '事务生效条件：`public` 方法、同类自调用失效、传播行为 `REQUIRED` / `REQUIRES_NEW` 与回滚规则',
                '鉴权落点：拦截器 / `Spring Security` / `Shiro` 配置与接口白名单',
                '统一异常处理：`@ControllerAdvice` 与错误码约定；`ThreadLocal` 清理',
                '`@Async` / `@Scheduled` 的线程池隔离、上下文传递与事务边界（同类调用不生效）',
                '`Spring Bean` 循环依赖与初始化顺序（构造器注入 / `@Lazy`）',
                '统一响应体与错误码约定（`@RestControllerAdvice` / `ResponseEntity`）',
            ],
            R4: [
                'MyBatis 参数化：`#{}` 占位符，禁止 `${}` 拼接用户输入',
                'MyBatis 映射：`resultMap` 字段与下划线 / 驼峰、动态 SQL 条件拼接',
                '分页实现：`PageHelper` 或项目分页组件，禁止手写方言分页',
                'JPA / Hibernate：`N+1` 查询、懒加载与 `@Transactional` 只读事务',
                '表结构迁移脚本（`Flyway` / `Liquibase`）与回滚方案、索引影响',
                '数据库方言差异：`Oracle` / `MySQL` / `PostgreSQL` 分页、函数与序列',
                '批量 DML 使用 `JDBC batch` 或 `<foreach>` 分批，控制事务大小与失败处理',
                '索引与执行计划：新增查询核对 `EXPLAIN` 与索引命中，避免索引失效',
                'MyBatis 一级 / 二级缓存与 `flushCache`、乐观锁 `@Version` / 条件更新',
            ],
            R5: [
                '日志与异常堆栈不记录敏感明文（口令、证件号、手机号、令牌）',
                '接口响应与导出文件脱敏；`@JsonIgnore` / 脱敏注解落点',
                '数据级权限过滤（行级范围条件）与越权访问',
                '配置与密钥外部化，不明文落库',
            ],
            R6: [
                'Java 反序列化：`ObjectInputStream`、`XStream`、`Hessian`、`Fastjson autoType`、Jackson 默认类型',
                '依赖组件漏洞：`Log4j`、`Fastjson`、`Spring`、`Shiro`、`Struts` 版本核查（只记类别与升级方向）',
                'XML 外部实体注入（XXE）与 `JNDI` 注入',
                '命令执行与文件上传 / 路径穿越（`Runtime.exec`、`ProcessBuilder`）',
                '弱加密：`MD5` / `DES` / `ECB` 与硬编码凭据',
                '`Actuator` / 管理端点暴露与 CORS 配置',
                'JSP / 模板未转义输出导致跨站脚本',
                '`SpEL` / `OGNL` 表达式注入：`@Value`、`@PreAuthorize` 与 Struts `OGNL` 拼接用户输入',
                '`Spring Security` 的 CSRF 配置与 Session 固定防护（`sessionFixation` / 登录后会话刷新）',
                '模板路径 / 视图名可控导致路径穿越或模板注入',
            ],
            R7: [
                '循环内数据库 / 远程调用与 `N+1` 查询',
                '大集合分页 / 流式处理；字符串拼接改用 `StringBuilder`',
                '线程池参数与异步边界；缓存击穿 / 穿透 / 雪崩',
                '连接池配置（`HikariCP` 最大连接 / 超时）与慢 SQL 告警',
                '大对象序列化与 `Stream.parallel` 的内存 / 线程安全风险',
            ],
            R8: [
                '包结构与命名规范、分层依赖方向（Controller → Service → Mapper / DAO）',
                '日志规范：`SLF4J` 占位符与级别选择',
                '魔法值、重复代码与异常体系一致性',
            ],
            R9: [
                'JDK 版本特性（`source` / `target`）与 `javax` / `jakarta` 命名空间迁移',
                'Maven / Gradle 依赖冲突与传递依赖',
                'Servlet 容器与数据库驱动版本、对外契约向后兼容',
            ],
        },
    },
    {
        id: 'spring-boot',
        label: 'Spring Boot',
        scope: '自动配置、REST 入口、事务与安全过滤器链、Actuator 暴露面',
        signals: ['依赖 `spring-boot` / `spring-boot-starter-*` / `spring-boot-dependencies` / `spring-boot-starter-parent`'],
        checks: {
            R3: [
                '`@RestController` / `@RequestMapping` 路由与 `@Valid` 校验',
                '`@Transactional` 与 `@Service` 边界、`@Configuration` 配置类',
                '`Spring Security` 过滤器链与白名单',
            ],
            R4: [
                '`Spring Data` 查询方法命名与 `@Query` 参数化',
                '`ddl-auto` 生产禁用，迁移脚本与版本管理',
            ],
            R6: [
                '`Actuator` 端点暴露与健康检查鉴权',
                '`application.yml` 明文密钥与敏感配置',
                '依赖版本管理（`dependencyManagement`）中的已知漏洞组件',
                '`server.error.include-stacktrace` / `include-message` 生产配置不泄露内部信息',
            ],
            R9: [
                '`Spring Boot` 版本与 JDK 兼容、自动配置变更',
            ],
        },
    },
    {
        id: 'spring-mvc',
        label: 'Spring MVC',
        scope: '传统 MVC 配置、视图解析、表单绑定与拦截器',
        signals: ['依赖 `spring-webmvc` / `spring-orm` 且非 Spring Boot'],
        checks: {
            R2: [
                'JSP / 模板视图渲染转义与标签库用法',
                '表单标签、隐藏字段与分页回传',
            ],
            R3: [
                '`web.xml` / `DispatcherServlet` 配置与拦截器注册',
                '`@Controller` 与视图解析、`ModelAndView` 数据绑定',
                '参数绑定与 `@InitBinder` 校验、文件上传配置',
            ],
            R6: [
                '`web.xml` 安全约束与已知框架漏洞版本',
            ],
        },
    },
    {
        id: 'mybatis',
        label: 'MyBatis',
        scope: 'SQL 映射、动态 SQL 参数化、分页与批量操作',
        signals: ['依赖 `mybatis` / `mybatis-*`（含 `mybatis-plus` 与 starter）'],
        checks: {
            R4: [
                '`#{}` 与 `${}` 区分：排序 / 表名等动态拼接白名单校验',
                '`resultMap` 与 `mapUnderscoreToCamelCase` 配置一致',
                '`PageHelper` 分页插件与 count 查询',
                '`MyBatis-Plus` 条件构造器与逻辑删除、SQL 注入防护',
                '动态 SQL `<if>` / `<foreach>` 空集合处理',
            ],
            R6: [
                '`${}` 注入风险与 XML 动态 SQL 拼接',
            ],
        },
    },
    {
        id: 'jpa',
        label: 'JPA / Hibernate',
        scope: '实体映射、懒加载、事务脏检查与迁移',
        signals: ['依赖 `hibernate-core` / `spring-data-jpa` / `spring-boot-starter-data-jpa` / `jakarta.persistence-api`'],
        checks: {
            R4: [
                '`@Entity` 字段映射、`@Id` 生成策略与表名列名一致',
                '`N+1` 查询与 `@EntityGraph` / `fetch join`',
                '`@Transactional` 只读事务与脏检查',
                '`Liquibase` / `Flyway` 迁移与 `ddl-auto` 生产禁用',
            ],
            R7: [
                '懒加载在视图层触发与批量抓取大小',
            ],
        },
    },
    {
        id: 'jsp-legacy',
        label: 'JSP / 传统 Web',
        scope: '传统服务端页面渲染、标签库与部署描述符',
        signals: ['语言扩展名 `.jsp` / `.jspf` / `.asp`', '依赖 `struts2-core` / `jfinal`'],
        checks: {
            R2: [
                'JSP / JSTL / EL 输出转义与 `<c:out>` 用法',
                '页面分页标签与搜索条件回传、隐藏字段',
                '浏览器兼容与静态资源路径',
            ],
            R6: [
                'EL 表达式注入、JSP 表达式与模板重复执行',
                '`web.xml` 安全约束与错误页配置',
            ],
            R9: [
                'Servlet / JSP 规范版本、JSTL 标签库兼容',
            ],
        },
    },
    {
        id: 'node-typescript',
        label: 'Node / TypeScript',
        scope: '异步正确性、分层与中间件、ORM 参数化、依赖漏洞与运行时兼容',
        signals: ['语言扩展名 `.ts` / `.tsx` / `.js` / `.jsx` / `.mjs` / `.cjs`'],
        checks: {
            R1: [
                '异步错误处理：未 `await` / 未捕获的 `Promise` 拒绝、`Promise.all` 并发拒绝',
                '类型守卫与 `any` 使用、空值判定',
                '相等比较：`===` / `==` 与 `NaN` / `Object.is` 判定，避免隐式类型转换',
                '日期与时区：`Date` / `Intl` 解析、跨时区比较与格式化',
                '`JSON.parse` / 外部输入解析异常处理',
                'ESM / CJS 模块混用与扩展名',
            ],
            R2: [
                '组件四状态覆盖（Loading → Empty → Error → Data）与表单校验',
                '表格分页 / 弹窗数据交换与设计令牌',
            ],
            R3: [
                '请求入口分层与中间件顺序、参数校验（`zod` / `class-validator`）',
                '鉴权守卫 / 中间件与错误处理中间件',
                'CORS 配置（通配与 `credentials` 组合）、`helmet` 安全响应头与 `X-Powered-By` 关闭',
                'Cookie 安全标志（`httpOnly` / `secure` / `sameSite`）与会话 / JWT 刷新策略',
                '`unhandledRejection` / `uncaughtException` 兜底、优雅退出与请求超时 / 限流',
                '事务边界与异步上下文',
            ],
            R4: [
                'ORM 原生查询参数化与拼接风险、`N+1` 查询',
                '迁移脚本与索引影响',
            ],
            R5: [
                '日志与错误响应不泄露敏感信息',
                '环境变量与密钥管理、导出脱敏',
                '`.env` 与 `NEXT_PUBLIC_` / `VITE_` 等公开前缀变量不含敏感信息',
                '日志脱敏（`pino` / `winston` redact）与 source map / stack trace 不对外暴露',
            ],
            R6: [
                '`eval` / `Function` / 原型污染、`child_process` 命令注入',
                '跨站脚本（`v-html` / `dangerouslySetInnerHTML`）、CSRF / SSRF',
                '依赖漏洞（`npm audit`）与 JWT 校验、路径穿越、密码哈希（`bcrypt` / `argon2`）',
                'NoSQL 注入：MongoDB 操作符注入（`$where` / `$gt`）与查询参数直接展开',
                'JWT 校验：`alg` 固定并拒绝 `none`、密钥强度、过期与刷新策略',
                'Node 反序列化：`node-serialize`、`js-yaml` 非安全加载（`load`）、`vm2` / `vm` 沙箱逃逸',
                '文件上传（`multer`）类型 / 大小 / 存储路径校验与 ReDoS 风险',
            ],
            R7: [
                '事件循环阻塞（同步文件 / 加密操作）、循环内 I/O 与缓存',
                '内存泄漏：事件监听器 / 全局缓存 / 闭包引用未释放',
                '流背压处理（`pipeline` 与错误处理）与大 JSON 解析内存',
                '连接池 / 并发限制与 `worker_threads` 使用边界',
            ],
            R8: [
                '目录分层、命名、类型定义与 ESM 导入约定',
                '`tsconfig` 严格模式与 ESLint 规范符合度、循环依赖与 barrel 导出',
                'monorepo 工作区边界与包依赖方向',
            ],
            R9: [
                'Node 版本（`engines`）、浏览器兼容、依赖锁文件与契约兼容',
                '`exports` / 双 ESM-CJS 与 `peerDependencies` 兼容、框架主版本升级影响',
            ],
        },
    },
    {
        id: 'vue',
        label: 'Vue',
        scope: '模板转义、组件状态、路由守卫与设计令牌',
        signals: ['依赖 `vue`', '语言扩展名 `.vue`'],
        checks: {
            R2: [
                '`v-html` 与模板插值转义、`href` / `src` 属性绑定安全',
                '组件状态与表单校验、四状态覆盖',
                '路由守卫与权限、设计令牌',
            ],
            R6: [
                '跨站脚本与 `v-html` 注入、前端依赖漏洞',
            ],
        },
    },
    {
        id: 'react',
        label: 'React',
        scope: '危险注入点、组件副作用、路由守卫与设计令牌',
        signals: ['依赖 `react` / `react-dom`', '语言扩展名 `.tsx` / `.jsx`'],
        checks: {
            R2: [
                '`dangerouslySetInnerHTML` 与属性注入防护',
                '组件状态 / 副作用依赖数组与表单校验、四状态覆盖',
                '路由守卫与设计令牌',
            ],
            R6: [
                '跨站脚本与前端依赖漏洞',
            ],
        },
    },
    {
        id: 'angular',
        label: 'Angular',
        scope: '模板安全、依赖注入、路由守卫与变更检测',
        signals: ['依赖 `@angular/core` / `@angular/common`'],
        checks: {
            R2: [
                '模板插值自动转义与 `[innerHTML]` 绑定：禁止 `DomSanitizer.bypassSecurityTrustHtml` 处理用户输入',
                '属性绑定 `href` / `src` 协议校验（`javascript:` 等危险协议）',
                '路由守卫（`CanActivate`）与响应式表单校验、组件状态覆盖',
            ],
            R3: [
                '依赖注入作用域（`providedIn` / `providers`）与循环依赖',
                'HTTP 拦截器（鉴权 / 错误处理）与统一错误响应',
                '`NgZone` / 变更检测策略（`OnPush`）与 `RxJS` 订阅释放',
            ],
            R6: [
                '模板注入 / DOM 型跨站脚本（`bypassSecurityTrust*`、`ElementRef.nativeElement` 直接写入）',
                '前端依赖漏洞与路由守卫绕过',
            ],
            R7: [
                '大列表渲染（`trackBy` / 虚拟滚动）与订阅泄漏',
            ],
            R8: [
                '模块 / 组件 / 服务分层与命名约定',
            ],
            R9: [
                'Angular 主版本与 `RxJS` 版本兼容',
            ],
        },
    },
    {
        id: 'nextjs',
        label: 'Next.js',
        scope: 'SSR / SSG、Server Actions、API Routes、公开环境变量与渲染安全',
        signals: ['依赖 `next`'],
        checks: {
            R2: [
                'SSR / SSG 输出转义与 `dangerouslySetInnerHTML` 使用边界',
                '`next/image` 远程域名白名单与 `next/link` 外部链接安全',
            ],
            R3: [
                '`Server Components` / `Server Actions` 输入校验与鉴权（`use server` 入口不可信）',
                'API Routes（`app/api` / `pages/api`）参数校验、错误响应与限流',
                '缓存策略（`revalidate` / `dynamic`）与数据泄露边界',
            ],
            R5: [
                '`NEXT_PUBLIC_` 变量不含密钥；服务端敏感配置不得进入客户端 bundle',
            ],
            R6: [
                'SSRF：服务端 `fetch` / 代理路由对用户可控 URL 的校验与内网地址拦截',
                '中间件（`middleware.ts`）鉴权绕过与开放重定向',
                'CSP / 安全响应头配置与依赖漏洞',
            ],
            R9: [
                'Next.js 主版本 / `App Router` 与 `Pages Router` 迁移兼容、Node 运行时要求',
            ],
        },
    },
    {
        id: 'nuxt',
        label: 'Nuxt',
        scope: 'SSR 渲染、路由中间件、服务端接口与公开运行时配置',
        signals: ['依赖 `nuxt`'],
        checks: {
            R2: [
                '模板插值自动转义与 `v-html` 使用边界、SSR 水合一致性',
            ],
            R3: [
                '`server/api` 路由参数校验、鉴权与错误处理',
                '路由中间件 / 插件鉴权与 `runtimeConfig` 公有 / 私有变量区分',
            ],
            R5: [
                '`runtimeConfig.public` 与 `NUXT_PUBLIC_` 不含敏感信息',
            ],
            R6: [
                'SSRF / 开放重定向（服务端 `$fetch`、重定向参数）与依赖漏洞',
            ],
            R9: [
                'Nuxt 主版本与 Vue / Nitro 版本兼容',
            ],
        },
    },
    {
        id: 'svelte',
        label: 'Svelte',
        scope: '模板转义、组件状态与路由守卫',
        signals: ['依赖 `svelte`', '语言扩展名 `.svelte`'],
        checks: {
            R2: [
                '`{@html}` 用户输入转义与 `use:` 指令 DOM 操作安全',
                '组件状态 / 响应式声明与表单校验、四状态覆盖',
            ],
            R6: [
                '跨站脚本（`{@html}` 注入）与前端依赖漏洞',
            ],
        },
    },
    {
        id: 'express',
        label: 'Express 类框架',
        scope: '中间件顺序、参数校验、鉴权与请求安全',
        signals: ['依赖 `express` / `fastify` / `koa`'],
        checks: {
            R3: [
                '中间件顺序与错误处理中间件（四参）',
                '参数校验、鉴权中间件、事务边界',
            ],
            R6: [
                'CSRF / XSS / SSRF、请求体大小限制、原型污染',
            ],
        },
    },
    {
        id: 'nestjs',
        label: 'NestJS',
        scope: '模块 / 控制器 / 提供者分层、管道守卫与异常过滤',
        signals: ['依赖 `@nestjs/core` / `@nestjs/common`'],
        checks: {
            R3: [
                '模块 / Controller / Provider 分层与 `ValidationPipe`',
                '守卫 / 拦截器与异常过滤器',
                '事务与异步上下文',
            ],
            R6: [
                '鉴权守卫配置与暴露端点、依赖漏洞',
            ],
        },
    },
    {
        id: 'prisma',
        label: 'Prisma',
        scope: '原始查询参数化、事务、迁移与数据访问边界',
        signals: ['依赖 `prisma` / `@prisma/client`'],
        checks: {
            R4: [
                '原始查询参数化：`$queryRaw` / `$executeRaw` 使用 `Prisma.sql` 占位符，禁止 `$queryRawUnsafe` / `$executeRawUnsafe` 拼接用户输入',
                '`include` / `select` 避免过度查询与 `N+1`（`findMany` 关联加载）',
                '交互式事务（`$transaction`）边界与错误回滚、连接池配置',
                '迁移脚本（`prisma migrate`）与回滚方案、索引与唯一约束',
            ],
            R6: [
                '`$queryRawUnsafe` SQL 注入风险与数据库账号最小权限',
            ],
        },
    },
    {
        id: 'typeorm',
        label: 'TypeORM',
        scope: 'QueryBuilder 参数化、实体关系、事务与迁移',
        signals: ['依赖 `typeorm` / `@nestjs/typeorm`'],
        checks: {
            R4: [
                '`QueryBuilder` 参数化（`where` 占位参数），禁止拼接用户输入到 SQL 字符串',
                '实体关系加载策略与 `N+1`（`relations` / `leftJoinAndSelect`）、懒加载触发边界',
                '事务（`QueryRunner` / `manager.transaction`）边界与回滚、连接池配置',
                '迁移（`migration:run`）与 `synchronize: false` 生产约束、索引与唯一约束',
            ],
        },
    },
    {
        id: 'sequelize',
        label: 'Sequelize',
        scope: '查询参数化、模型定义、事务与迁移',
        signals: ['依赖 `sequelize` / `sequelize-typescript`'],
        checks: {
            R4: [
                '查询参数化：`where` 替换对象 / `replacements`，禁止 `Sequelize.literal` 拼接用户输入',
                '关联加载（`include`）与 `N+1`、`attributes` 最小字段查询',
                '事务（`sequelize.transaction`）边界与回滚、连接池配置',
                '迁移脚本（`sequelize-cli`）与 `sync({ force / alter })` 生产禁用',
            ],
        },
    },
    {
        id: 'mongoose',
        label: 'Mongoose',
        scope: 'Schema 校验、查询操作符与 NoSQL 注入防护',
        signals: ['依赖 `mongoose` / `@nestjs/mongoose`'],
        checks: {
            R4: [
                'Schema 字段类型 / 必填 / 枚举校验与索引定义、`lean()` 使用边界',
                '查询条件对象校验：拒绝把请求体直接传入 `find` / `update`（操作符注入）',
                '`populate` 关联加载与 `N+1`、批量写入 `bulkWrite` 分批与错误处理',
                '迁移 / 数据变更脚本与集合索引影响',
            ],
            R6: [
                'NoSQL 注入：`$where`、`$gt` / `$ne` 等操作符来自用户输入时的过滤与类型收敛',
                '连接串凭据管理与数据库账号最小权限',
            ],
        },
    },
    {
        id: 'python',
        label: 'Python',
        scope: '语言正确性、Web 分层、ORM / SQL、安全漏洞与版本兼容',
        signals: ['语言扩展名 `.py`'],
        checks: {
            R1: [
                '可变默认参数、异常捕获范围与 `None` 处理',
                '类型标注与异步调用',
                '`is` vs `==`、闭包晚绑定与浅 / 深拷贝差异',
                '金额与精度使用 `Decimal`、`datetime` 时区感知与排除朴素时间',
                '`dataclass` 相等 / 排序契约与生成器耗尽边界',
            ],
            R2: [
                'Jinja2 / Django 模板自动转义与 `|safe` / `mark_safe` 使用边界',
                '禁止 `{% autoescape off %}` 与 `render_template_string` 处理用户输入',
            ],
            R3: [
                '路由 / 视图分层、参数校验（`serializers` / `pydantic`）、事务（`atomic`）、鉴权装饰器 / 中间件',
                '请求校验失败的错误响应形态与统一异常处理',
                'CORS 配置、Cookie 安全标志与会话 / JWT 校验',
                '`async def` 内禁止同步阻塞调用（`requests` / 同步文件 / 同步 DB）',
            ],
            R4: [
                'ORM 原生 SQL 拼接与参数化、`N+1` 查询（`select_related` / `prefetch_related`）、迁移脚本',
                '事务边界（`atomic` / `Session`）与回滚、连接池配置',
                'NoSQL（`pymongo` / `motor`）操作符注入与查询条件类型收敛',
                '批量写入分批与索引 / 执行计划评估',
            ],
            R5: [
                '日志 / 响应脱敏、密钥外部化、数据权限过滤',
                '`.env` / `python-dotenv` 与框架安全配置（`SECRET_KEY` / `DEBUG` / `ALLOWED_HOSTS`）',
                '`response_model` / 序列化排除敏感字段（密码 / 令牌）',
            ],
            R6: [
                '`pickle` / `yaml.load` 反序列化、`eval` / `exec`、模板 `|safe` 转义、CSRF / SSRF、依赖漏洞（`pip-audit`）、文件上传',
                '`subprocess` 的 `shell=True` 与 `os.system` 命令注入',
                '`yaml.safe_load`、`marshal` / `dill` 反序列化与 `lxml` / `defusedxml` XXE',
                '密码哈希（`passlib` / `bcrypt` / `argon2`）与 JWT 校验（算法 / 过期 / 密钥）',
                '路径穿越（`os.path.join` 与用户输入）与模板注入（Jinja2 / SSTI）',
            ],
            R7: [
                '循环内查询、生成器 / 分页与缓存',
                '事件循环阻塞（`async def` 同步 I/O）、连接池配置与缓存击穿',
                '大数据 / `pandas` 内存占用与流式处理',
            ],
            R8: [
                '命名与模块职责、类型标注一致性',
                '`ruff` / `flake8` / `mypy` / `black` 配置符合度、循环导入与包边界',
                '`__all__` 导出与死代码',
            ],
            R9: [
                'Python 版本与框架版本、依赖锁定',
                '`requirements.txt` / `poetry.lock` / `uv.lock` 一致性、extras 与 `pyproject.toml` 约束',
                'WSGI / ASGI 运行时兼容与框架主版本升级影响',
            ],
        },
    },
    {
        id: 'fastapi',
        label: 'FastAPI',
        scope: '路由与依赖注入、OAuth2 / JWT、CORS、异步与契约输出',
        signals: ['依赖 `fastapi` / `starlette`'],
        checks: {
            R3: [
                '`APIRouter` 分层、`Depends` 依赖注入与 `response_model` 输出约束',
                'OAuth2 / JWT 鉴权依赖、权限校验与密码哈希（`passlib` / `bcrypt`）',
                '`CORSMiddleware` 配置（通配与 `allow_credentials` 组合）、异常处理器（`HTTPException` / `exception_handler`）',
                '`async def` 路由内的同步阻塞调用（同步 DB / `requests` / 文件 I/O）',
            ],
            R4: [
                'SQLAlchemy / SQLModel 会话边界、`text()` 参数绑定与原始 SQL 拼接',
                '`N+1` 与 `joinedload` / `selectinload`、Alembic 迁移脚本',
            ],
            R5: [
                '`response_model` 排除密码 / 令牌字段与 Pydantic 序列化脱敏',
                '`.env` / `Settings`（`pydantic-settings`）密钥外部化与日志脱敏',
            ],
            R6: [
                '认证依赖缺失（未加 `Depends` 鉴权）与越权访问、CORS 通配',
                '文件上传（`UploadFile`）类型 / 大小 / 路径校验、SSRF（`httpx` / `requests`）',
                '依赖漏洞（`pip-audit`）与 JWT 算法 / 密钥校验',
            ],
            R7: [
                '同步阻塞调用与事件循环、连接池 / 并发限制、缓存',
            ],
            R9: [
                'FastAPI / Starlette / Pydantic 主版本兼容与 ASGI 运行时要求',
            ],
        },
    },
    {
        id: 'django',
        label: 'Django',
        scope: '视图 / 序列化校验、ORM 查询与迁移、配置与模板安全',
        signals: ['依赖 `django`'],
        checks: {
            R2: [
                'Django 模板自动转义与 `|safe` / `mark_safe`、`{% autoescape off %}` 边界',
                '表单 / 分页 / 搜索条件回传与既有页面一致',
            ],
            R3: [
                '`views` 与 `serializers` / `forms` 校验、`@login_required` 与权限类',
                '中间件顺序、`ALLOWED_HOSTS` 与 `django-admin` 暴露面',
                '事务（`ATOMIC_REQUESTS` / `transaction.atomic`）与异常处理',
                'DRF 认证类 / 权限类 / 限流配置（启用 DRF 时）',
            ],
            R4: [
                'ORM 查询与 `select_related` / `prefetch_related`、`makemigrations` 迁移',
                '`raw()` / `extra()` / `RawSQL` 参数化与 SQL 注入',
                '`Meta.indexes` / `unique_together` 与 `N+1` 查询',
                '批量操作（`bulk_create` / `bulk_update`）分批与事务',
            ],
            R5: [
                '`SECRET_KEY` / `DEBUG` / `ALLOWED_HOSTS` 配置与密钥外部化',
                '`SESSION_COOKIE_SECURE` / `HTTPONLY` / `CSRF_COOKIE_SECURE` 与 HSTS（`SECURE_*`）',
                '日志 / 异常脱敏与 `PASSWORD_HASHERS` / `AUTH_PASSWORD_VALIDATORS`',
            ],
            R6: [
                '`DEBUG` / `SECRET_KEY` 配置、模板自动转义与 `|safe`、CSRF 中间件',
                '`raw()` / `extra()` SQL 注入与 `mark_safe` XSS',
                '文件上传（`FileField` / `MEDIA_ROOT`）类型 / 大小 / 路径校验与 SSRF',
                '`SESSION_SERIALIZER`（`pickle` 风险）、`django-admin` 暴露与依赖漏洞',
            ],
            R7: [
                'QuerySet 惰性求值 / `N+1`、大查询分页与 `iterator()`',
            ],
            R8: [
                'Django app 边界、循环导入与命名规范',
            ],
            R9: [
                'Django LTS / Python 版本与 DRF 版本兼容、数据库后端方言',
            ],
        },
    },
    {
        id: 'drf',
        label: 'DRF 接口',
        scope: 'DRF 序列化校验、认证 / 权限 / 限流与视图集',
        signals: ['依赖 `djangorestframework`'],
        checks: {
            R3: [
                '`serializer` 字段校验与 `validate_*`、`perform_create` 写入边界',
                '认证类 / 权限类 / 限流（`DEFAULT_AUTHENTICATION_CLASSES` / `DEFAULT_PERMISSION_CLASSES` / `DEFAULT_THROTTLE_*`）',
                'ViewSet / 路由与分页配置、异常响应统一（`EXCEPTION_HANDLER`）',
            ],
            R4: [
                '序列化器 `queryset` 范围过滤与 `select_related` / `prefetch_related`、`N+1`',
            ],
            R5: [
                '序列化器输出字段白名单（`fields` / `exclude`）与敏感字段脱敏',
            ],
            R6: [
                '鉴权缺失（`AllowAny` / 未登录可写）与对象级权限（`has_object_permission`）',
                '限流 / 分页与依赖漏洞',
            ],
            R9: [
                'DRF 与 Django / Python 版本兼容',
            ],
        },
    },
    {
        id: 'flask',
        label: 'Flask',
        scope: '蓝图分层、请求钩子鉴权、模板与配置安全',
        signals: ['依赖 `flask`'],
        checks: {
            R2: [
                'Jinja2 模板自动转义与 `|safe`、`render_template_string` 使用边界',
            ],
            R3: [
                '蓝图与视图分层、`before_request` 鉴权、`FLASK_ENV` 配置',
                '错误处理器（`errorhandler`）与请求参数校验',
                'CORS 配置、Cookie / Session 安全标志与 CSRF（`Flask-WTF`）',
            ],
            R4: [
                'Flask-SQLAlchemy 会话 / 事务边界与 `N+1`、迁移（`Flask-Migrate`）',
            ],
            R5: [
                '`SECRET_KEY` / `app.config` 密钥外部化与日志脱敏',
                '`SESSION_COOKIE_*` / `REMEMBER_COOKIE_*` 安全标志',
            ],
            R6: [
                '`render_template_string` 注入、`SECRET_KEY` 与模板转义',
                'Werkzeug debugger / `app.debug` 生产关闭、文件上传与 SSRF',
                'CSRF / XSS / 依赖漏洞（`pip-audit`）',
            ],
            R7: [
                '请求内循环查询与连接池、缓存',
            ],
            R8: [
                '蓝图 / 扩展注册与包结构、命名规范',
            ],
            R9: [
                'Flask / Werkzeug / Python 版本兼容',
            ],
        },
    },
    {
        id: 'sqlalchemy',
        label: 'SQLAlchemy',
        scope: 'Session / 事务、查询参数化、加载策略与 Alembic 迁移',
        signals: ['依赖 `sqlalchemy` / `flask-sqlalchemy` / `sqlmodel` / `alembic`'],
        checks: {
            R4: [
                'SQL 参数化：`text()` 使用 `bindparams` / `:param` 绑定，禁止 f-string 拼接 SQL',
                '`Session` 生命周期与事务边界（`commit` / `rollback`）、连接池配置',
                '加载策略与 `N+1`（`joinedload` / `selectinload` / `lazy`）',
                'Alembic 迁移脚本与回滚、索引与约束变更',
            ],
            R7: [
                'Session 复用 / 连接泄漏与批量操作 `bulk_insert_mappings` 性能',
            ],
        },
    },
    {
        id: 'celery',
        label: 'Celery',
        scope: '任务幂等、序列化、重试与 worker 并发',
        signals: ['依赖 `celery`'],
        checks: {
            R3: [
                '任务幂等与重复投递防护、事务提交后投递（`transaction.on_commit`）',
                '任务参数校验与异常重试（`autoretry_for` / `retry_backoff`）',
            ],
            R6: [
                '序列化器固定为 `json`（禁用 `pickle` / `yaml`）、broker 凭据与结果后端访问控制',
            ],
            R7: [
                'worker 并发 / 预取（`worker_prefetch_multiplier`）、大任务分批与超时（`time_limit` / `soft_time_limit`）',
            ],
            R9: [
                'Celery / broker / Python 版本兼容',
            ],
        },
    },
    {
        id: 'pydantic',
        label: 'Pydantic',
        scope: '模型校验、数据契约与敏感字段输出控制',
        signals: ['依赖 `pydantic` / `pydantic-settings`'],
        checks: {
            R1: [
                '字段类型 / 默认值 / `field_validator` 与 `None` 处理、严格模式（`model_config`）',
            ],
            R3: [
                '请求 / 响应模型分离与 `response_model` 输出字段约束',
            ],
            R5: [
                '敏感字段 `Field(exclude=True)` / `repr=False` 与响应模型脱敏',
            ],
            R9: [
                'Pydantic v1 / v2 写法差异（`validator` vs `field_validator`、`dict()` vs `model_dump()`）',
            ],
        },
    },
    {
        id: 'go',
        label: 'Go 通用',
        scope: '错误处理、并发安全、HTTP / 中间件、SQL 参数化、安全漏洞与版本兼容',
        signals: ['语言扩展名 `.go`', 'Go 模块依赖（`go.mod` 中的 `gin` / `echo` / `fiber` / `gorm` 等）'],
        checks: {
            R1: [
                '`err != nil` 检查与错误包装（`%w` / `errors.Is` / `errors.As`），禁止静默忽略错误',
                'nil map / slice / interface 判定与 `switch` 类型断言',
                'goroutine 泄漏、`sync.WaitGroup` 与 channel 关闭 / 阻塞边界',
                '`context` 取消与超时传播（数据库 / RPC / HTTP 调用）',
                '循环变量捕获（Go < 1.22）、`defer` 在循环内与 `recover` 边界',
                '整数溢出、`time.Time` 时区与金额精度',
            ],
            R2: [
                '`html/template` 自动转义与 `text/template` 混用边界',
                '`template.HTML` / `template.JS` 等受信类型只用于可信内容',
            ],
            R3: [
                'HTTP 框架分层：Handler → Service → Repository，中间件顺序（日志 / 鉴权 / 恢复 / CORS）',
                '请求参数绑定与校验（`binding` / `validator` 标签）及统一错误响应',
                '`http.Server` 超时（`ReadTimeout` / `WriteTimeout` / `IdleTimeout`）、请求体大小限制与优雅退出（`Shutdown`）',
                '鉴权中间件 / JWT 校验、限流与 CORS 配置',
                '`context` 传递到数据库 / 外部 HTTP 调用',
            ],
            R4: [
                '`database/sql` 占位符参数化，禁止字符串拼接 SQL',
                '`BeginTx` / `Rollback` / `defer` 事务边界与错误回滚',
                '连接池配置（`SetMaxOpenConns` / `SetMaxIdleConns` / `SetConnMaxLifetime`）',
                '`N+1` 查询、预加载与批量操作分批',
                '迁移脚本（`golang-migrate` / `goose` / `atlas`）与回滚、索引影响',
                'NoSQL（`mongo-driver`）操作符注入与查询条件类型收敛',
            ],
            R5: [
                '日志字段脱敏（`zap` / `zerolog` / `log`）与错误响应不泄露敏感信息',
                'struct JSON tag 排除敏感字段（`json:"-"`）与响应脱敏',
                '`os.Getenv` / `viper` 密钥外部化与配置文件权限',
                '数据权限过滤与导出脱敏',
            ],
            R6: [
                '`os/exec` 命令注入（禁止 `sh -c` 拼接用户输入）与路径穿越（`filepath.Join`）',
                'SSRF（`http.Get` / `http.Client` 用户可控 URL）与开放重定向',
                '`text/template` 注入与 `html/template` 的 `template.HTML` 绕过',
                '弱加密：`crypto/md5` / `des` / `math/rand` 生成令牌、硬编码凭据',
                'JWT 校验（算法 / 密钥 / 过期）与 `gob` / 不安全 YAML 反序列化',
                '`http.FileServer` 目录遍历 / 列表暴露与 CORS 通配',
                '依赖漏洞（`govulncheck`）与 `unsafe` / 反射边界',
            ],
            R7: [
                'goroutine / channel 泄漏与无缓冲 channel 阻塞',
                '`defer` 在循环内累计、锁粒度过大与 `sync.Mutex` 竞争',
                'slice / map 预分配、大 JSON 流式解码（`json.Decoder`）',
                '`pprof` 端点暴露与数据库连接池 / 超时',
            ],
            R8: [
                '`cmd/` / `internal/` / `pkg/` 分层与包命名约定',
                '接口大小与命名、错误处理约定（禁止 `panic` 代替错误返回）',
                '`gofmt` / `go vet` / `golangci-lint` 符合度与循环导入',
            ],
            R9: [
                '`go.mod` 的 `go` 版本指令与 `go.sum` / `go mod tidy` 一致性',
                '`//go:build` 构建标签、cgo / 跨平台兼容',
                '模块主版本（`/v2`）与对外契约向后兼容',
            ],
        },
    },
    {
        id: 'gin',
        label: 'Gin',
        scope: '路由分组、中间件、参数绑定校验与静态 / 上传安全',
        signals: ['依赖 `github.com/gin-gonic/gin`'],
        checks: {
            R3: [
                'Gin 路由分组 / 中间件顺序（`Use` / `Group`）与 `Recovery` / 日志中间件',
                '参数绑定（`ShouldBind` / `ShouldBindJSON`）与 validator 校验、统一错误响应',
                '鉴权中间件（JWT / Session）、CORS 配置与请求体大小限制',
            ],
            R4: [
                'GORM / sqlx 调用经 Service 层封装与 context 传递',
                '事务边界与 `N+1` 预加载（`Preload`）',
            ],
            R6: [
                '`c.FormFile` 文件上传类型 / 大小校验与路径穿越',
                '`gin.Default()` 默认中间件与 `TrustProxies` / 调试模式（`gin.SetMode`）',
            ],
            R7: [
                '大响应体 / 流式输出与中间件开销',
            ],
            R9: [
                'Gin 主版本与 Go 版本兼容',
            ],
        },
    },
    {
        id: 'echo',
        label: 'Echo',
        scope: '路由 / 中间件、参数绑定与统一错误处理',
        signals: ['依赖 `github.com/labstack/echo`'],
        checks: {
            R3: [
                'Echo 路由 / 中间件顺序（`Use` / `Pre`）与 `Recover` / 安全中间件',
                '`Bind` / `Validator` 参数校验与 `HTTPErrorHandler` 统一响应',
                'JWT / BasicAuth 中间件与 CORS / 请求体限制',
            ],
            R4: [
                '`echo.Context` 传递到 DB 调用与事务边界',
            ],
            R6: [
                '`c.File` / 静态资源路径遍历、模板渲染转义（`c.Render`）',
                '`echo.Debug` 生产关闭与依赖漏洞',
            ],
            R9: [
                'Echo 主版本与 Go 版本兼容',
            ],
        },
    },
    {
        id: 'fiber',
        label: 'Fiber',
        scope: '路由 / 中间件、请求体解析、配置与资源复用约束',
        signals: ['依赖 `github.com/gofiber/fiber`'],
        checks: {
            R3: [
                'Fiber 路由 / 中间件顺序与 `recover` / 请求 ID',
                '`BodyParser` 参数绑定与校验及统一错误处理',
                'JWT / session 中间件、CORS 与限流（`limiter`）',
            ],
            R4: [
                '数据库访问与事务边界、`N+1` 查询',
            ],
            R6: [
                '`c.SaveFile` 文件上传校验与路径穿越',
                '`fiber.Config` 的 `BodyLimit` / `ErrorHandler` 与生产调试配置',
            ],
            R7: [
                '`fasthttp` 请求复用下的不可变数据（`c.Body()` / `c.Params()` 生命周期）与大响应流',
            ],
            R9: [
                'Fiber 主版本与 Go 版本兼容',
            ],
        },
    },
    {
        id: 'gorm',
        label: 'GORM',
        scope: '查询参数化、预加载、事务与迁移约束',
        signals: ['依赖 `gorm.io/gorm`'],
        checks: {
            R4: [
                '`Raw` / `Exec` 参数化（`?` 占位符），禁止字符串拼接 SQL',
                '`Preload` / `Joins` 与 `N+1` 查询、`Select` 最小字段',
                '事务（`Transaction` / `Begin` + `Commit` / `Rollback`）、context 传播（`WithContext`）',
                '`AutoMigrate` 生产约束、索引 / 唯一约束与软删除（`DeletedAt`）',
            ],
            R6: [
                '`Raw` / `Exec` 拼接导致 SQL 注入与数据库账号最小权限',
            ],
            R7: [
                '`Find` 大批量查询与 `Batch` / `FindInBatches` 分批',
            ],
        },
    },
    {
        id: 'sqlx',
        label: 'sqlx',
        scope: '查询参数绑定、结构体映射与事务边界',
        signals: ['依赖 `github.com/jmoiron/sqlx`'],
        checks: {
            R4: [
                '`Get` / `Select` / `NamedExec` 参数化与 `?` / 命名参数绑定',
                '`StructScan` 字段映射（`db` tag）与 `sql.Null*` 空值处理',
                '`Beginx` / `Rollback` 事务边界与 context 传递',
            ],
            R6: [
                '`Query` / `Exec` 字符串拼接注入与 `sqlx.In` 参数白名单',
            ],
        },
    },
    {
        id: 'rust',
        label: 'Rust 通用',
        scope: '错误处理、panic / unsafe、async 运行时、Web / 数据库、安全漏洞与版本兼容',
        signals: ['语言扩展名 `.rs`', 'Cargo 依赖（`Cargo.toml` 中的 `axum` / `actix-web` / `sqlx` / `diesel` 等）'],
        checks: {
            R1: [
                '`unwrap()` / `expect()` panic 路径，外部输入与不可恢复错误改用 `Result` / `?` 传播',
                '`Result` / `Option` 组合（`match` / `if let` / `?`）与 `thiserror` / `anyhow` 错误体系',
                '整数溢出与 `checked_*` / `saturating_*`，索引与切片越界',
                '`Mutex` / `RwLock` 毒化处理、`RefCell` 借用冲突',
                'async 取消安全（`tokio::select!`、持锁跨 `.await`）与 `spawn_blocking` 边界',
                '`unsafe` 块、`transmute`、裸指针与 FFI 边界的内存安全',
            ],
            R2: [
                'Rust 服务端模板（`askama` / `tera` 自动转义、`| safe` / `Escaper`）与 HTML 输出转义',
                'WASM / 前端框架（`Leptos` / `Yew`）输出转义与依赖安全（若适用）',
            ],
            R3: [
                'Web 框架分层：Router / Handler → Service → Repository，中间件（`tower`）顺序',
                '请求提取器（Extractor）与校验（`validator` / 手动校验）及统一错误响应（`IntoResponse`）',
                '请求体大小限制（`DefaultBodyLimit`）、超时（`TimeoutLayer`）与优雅退出（`with_graceful_shutdown`）',
                '鉴权中间件 / JWT 校验、CORS（`tower-http`）与限流',
                'async 处理函数内阻塞 I/O（同步文件 / 同步 DB 未用 `spawn_blocking`）',
            ],
            R4: [
                'SQL 参数化：`sqlx::query` / `query!` 占位符，禁止 `format!` 拼接 SQL',
                '事务边界（`begin` / `commit` / 回滚守卫）与连接池（`Pool` 最大连接 / 获取超时）',
                '`N+1` 查询与批处理、`diesel` / `sea-orm` 查询构造器与原始 SQL（`sql_query`）',
                '迁移脚本（`sqlx migrate` / diesel / sea-orm migration）与回滚、索引影响',
                'NoSQL（`mongodb` 驱动）操作符注入与查询条件类型收敛',
            ],
            R5: [
                '`serde` 输出排除敏感字段（`#[serde(skip_serializing)]` / `skip`）与响应脱敏',
                '日志（`tracing` / `log`）字段脱敏，错误响应不泄露内部细节',
                '`dotenvy` / `config` 密钥外部化与环境变量校验',
                '文件权限与数据权限过滤、导出脱敏',
            ],
            R6: [
                '`std::process::Command` 命令注入（禁止 `sh -c` 拼接用户输入）与 `Path::join` 路径穿越',
                'SSRF（`reqwest` 用户可控 URL）与开放重定向',
                '模板注入（`tera` / `askama`）与不安全反序列化（`bincode` / `serde_yaml` 外部输入）',
                '弱加密：`md5` / `sha1` crate、非加密 `rand` 生成令牌与硬编码凭据',
                'JWT 校验（算法 / 密钥 / 过期）与 zip slip（`zip` 解压路径校验）',
                '依赖漏洞（`cargo audit` / RUSTSEC）与供应链（`cargo deny`）',
                '`unsafe` / FFI 边界越权与 `http` 静态目录遍历',
            ],
            R7: [
                'async 运行时阻塞调用（`std::fs` / 同步 DB / 同步 HTTP）与 `tokio::select!` 取消',
                '无界 channel、连接池耗尽与 `Arc<Mutex>` 锁争用',
                '`clone()` 大对象、`Vec` / `String` 预分配与 `serde_json` 大负载',
                '`pprof` / 调试端点暴露与超时配置',
            ],
            R8: [
                'Cargo workspace / crate 边界、模块职责与命名规范',
                '`clippy` / `rustfmt` 符合度与 `unwrap` 约定',
                '错误体系（`thiserror` / `anyhow`）、feature flag 与死代码',
            ],
            R9: [
                '`Cargo.toml` 的 `rust-version`（MSRV）与 edition（2018 / 2021 / 2024）',
                '`Cargo.lock` 一致性与可选依赖 / feature flag 兼容',
                'semver（`0.x`）主版本、`no_std` / 跨平台 target 与 FFI ABI 兼容',
            ],
        },
    },
    {
        id: 'axum',
        label: 'Axum',
        scope: 'Router / 提取器、tower 中间件、状态共享与静态资源安全',
        signals: ['依赖 `axum`'],
        checks: {
            R3: [
                'Router 分层与 `layer` / `route_layer` 中间件顺序',
                '`Json` / `Query` / `Path` 提取器与校验、统一错误（`IntoResponse`）',
                '鉴权中间件（`middleware::from_fn_with_state`）、CORS 与限流',
                '`DefaultBodyLimit` / `TimeoutLayer` 与 `with_graceful_shutdown`',
            ],
            R4: [
                '`Extension` / `State` 传递与数据库连接池、`sqlx` / `sea-orm` 事务边界',
            ],
            R6: [
                '`serve_dir` 静态目录遍历与上传（`Multipart`）类型 / 大小校验',
            ],
            R7: [
                '长耗时处理阻塞 runtime、连接池与超时',
            ],
            R9: [
                'axum / tower / hyper 主版本兼容',
            ],
        },
    },
    {
        id: 'actix-web',
        label: 'Actix 接口',
        scope: 'App / 中间件、提取器校验、共享状态与静态文件服务',
        signals: ['依赖 `actix-web`'],
        checks: {
            R3: [
                'App / Scope / 中间件顺序（`wrap`）与 `AppConfig` 限制',
                '`web::Json` / `web::Query` 提取器校验与 `ResponseError` 统一响应',
                '鉴权中间件、CORS 与限流',
            ],
            R4: [
                '`web::Data` 共享状态与数据库事务边界',
            ],
            R6: [
                '`NamedFile` / `Files` 静态目录遍历与上传校验',
                '`actix_web::HttpServer` 超时与优雅关闭',
            ],
            R9: [
                'actix-web / tokio 主版本兼容',
            ],
        },
    },
    {
        id: 'rust-sqlx',
        label: 'SQLx（Rust）',
        scope: '编译期查询检查、事务、连接池与迁移',
        signals: ['依赖 `sqlx`'],
        checks: {
            R4: [
                '编译期检查 `query!` / `query_as!` 优先，`query(&format!(...))` 禁止拼接用户输入',
                '`begin` / `commit` 事务与回滚、`PgPool` / `MySqlPool` 最大连接与获取超时',
                '`fetch_all` / `fetch_one` 与 `N+1`、批量写入分批',
                '迁移（`sqlx migrate`）与回滚、索引影响',
            ],
            R6: [
                '`query` / `query_as` 动态 SQL 拼接注入与数据库账号最小权限',
            ],
            R7: [
                '大结果集 `fetch` 流式处理与连接池耗尽',
            ],
        },
    },
    {
        id: 'diesel',
        label: 'Diesel',
        scope: '查询构造器、事务、连接池与 schema 迁移',
        signals: ['依赖 `diesel`'],
        checks: {
            R4: [
                '查询构造器（`filter` / `select`）优先，`sql_query` 原始 SQL 参数化与禁止拼接',
                '事务（`conn.transaction`）边界与回滚、连接池（`r2d2`）配置',
                '`join` / `belonging_to` 与 `N+1`、批处理 `insert` / `update`',
                '迁移（`diesel migration`）与回滚、索引与 schema 一致性',
            ],
            R6: [
                '`sql_query` 拼接 SQL 注入与 `Queryable` 字段映射校验',
            ],
        },
    },
    {
        id: 'sea-orm',
        label: 'SeaORM',
        scope: '实体查询、事务、关联加载与迁移',
        signals: ['依赖 `sea-orm`'],
        checks: {
            R4: [
                'Entity / ActiveModel 与查询构造器（`Entity::find` / `filter`），`Statement` 原始 SQL 参数化',
                '事务（`db.transaction`）边界与回滚、连接池配置',
                '`find_with_related` / `load_one` 与 `N+1`、批量 `insert_many` 分批',
                '迁移（`sea-orm-migration`）与回滚、索引影响',
            ],
            R6: [
                '原始 SQL `Statement::from_sql_and_values` 参数化与注入边界',
            ],
        },
    },
];

/** 栈 id → 档案定义 */
export const REVIEW_STACK_MAP: ReadonlyMap<ReviewStackId, ReviewStackProfile> = new Map(
    REVIEW_STACK_PROFILES.map((profile) => [profile.id, profile]),
);

/** 技术栈派生输入（结构兼容扫描基线） */
export interface ReviewStackInput {
    signals?: {
        languages?: readonly { extension: string; count?: number }[];
        build?: readonly { file?: string; evidence?: string; facts?: readonly string[] }[];
    };
    /** 仅作结构占位：MUST NOT 参与派生（候选不等同实际使用） */
    candidates?: unknown;
    /** 基线缺失时的配置 context 文本回退 */
    contextText?: string;
}

/** 命中的技术栈画像 */
export interface ReviewStackHit {
    id: ReviewStackId;
    label: string;
    reason: string;
}

/** 技术栈审查档案派生结果 */
export interface ReviewStackResolution {
    stacks: ReviewStackHit[];
    /** 按维度合并后的栈附加检查项（无命中的维度不出现） */
    checks: Partial<Record<ReviewDimensionId, string[]>>;
    warnings: string[];
}

/** 语言扩展名集合（只认源码扩展名，count > 0 才命中） */
function languageExtensions(input: ReviewStackInput): Set<string> {
    const result = new Set<string>();
    for (const entry of input.signals?.languages ?? []) {
        if (typeof entry?.extension === 'string' && (entry.count ?? 0) > 0) {
            result.add(entry.extension.toLowerCase());
        }
    }
    return result;
}

/** 依赖名集合（只取 `dep:<name>` 事实，规范化小写） */
function dependencyNames(input: ReviewStackInput): Set<string> {
    const result = new Set<string>();
    for (const entry of input.signals?.build ?? []) {
        for (const fact of entry?.facts ?? []) {
            if (typeof fact === 'string' && fact.startsWith('dep:')) {
                result.add(fact.slice('dep:'.length).toLowerCase());
            }
        }
    }
    return result;
}

function hasAny(set: ReadonlySet<string>, values: readonly string[]): boolean {
    return values.some((value) => set.has(value));
}

function hasAnyExtension(set: ReadonlySet<string>, values: readonly string[]): boolean {
    return values.some((value) => set.has(value));
}

/** 依赖名是否以任一前缀开头（覆盖 starter / BOM / 同族构件） */
function hasAnyPrefix(set: ReadonlySet<string>, prefixes: readonly string[]): boolean {
    for (const dep of set) {
        if (prefixes.some((prefix) => dep.startsWith(prefix))) return true;
    }
    return false;
}

/** 依赖名是否以任一后缀结尾（覆盖第三方 `*-boot-starter` 形态） */
function hasAnySuffix(set: ReadonlySet<string>, suffixes: readonly string[]): boolean {
    for (const dep of set) {
        if (suffixes.some((suffix) => dep.endsWith(suffix))) return true;
    }
    return false;
}

/** 是否为 Spring Boot 生态依赖（启动器 / BOM / 父 POM / 第三方 `-boot-starter`） */
function hasSpringBootDep(deps: ReadonlySet<string>): boolean {
    return (
        hasAny(deps, ['spring-boot', 'spring-boot-starter', 'spring-boot-starter-parent', 'spring-boot-dependencies']) ||
        hasAnyPrefix(deps, ['spring-boot-starter-', 'spring-boot-']) ||
        hasAnySuffix(deps, ['-boot-starter'])
    );
}

/** 是否为 MyBatis 生态依赖（含 starter 与 MyBatis-Plus 变体） */
function hasMybatisDep(deps: ReadonlySet<string>): boolean {
    return deps.has('mybatis') || hasAnyPrefix(deps, ['mybatis-']);
}

/** 是否为 JPA / Hibernate 生态依赖（含 `spring-boot-starter-data-jpa`） */
function hasJpaDep(deps: ReadonlySet<string>): boolean {
    return (
        hasAny(deps, [
            'hibernate-core',
            'hibernate-entitymanager',
            'spring-data-jpa',
            'spring-boot-starter-data-jpa',
            'jakarta.persistence-api',
            'javax.persistence-api',
            'eclipselink',
        ]) || hasAnyPrefix(deps, ['spring-data-jpa-'])
    );
}

/** 从基线信号命中技术栈（确定性；不读 candidates） */
function deriveFromSignals(
    languages: ReadonlySet<string>,
    deps: ReadonlySet<string>,
): { id: ReviewStackId; reason: string }[] {
    const hits: { id: ReviewStackId; reason: string }[] = [];
    const push = (id: ReviewStackId, reason: string) => hits.push({ id, reason });

    const javaLang = hasAnyExtension(languages, ['.java']);
    if (javaLang) push('java', '语言扩展名 `.java`');

    const springBoot = hasSpringBootDep(deps);
    if (springBoot) {
        push('spring-boot', '依赖 `spring-boot` / 启动器');
        if (!javaLang) push('java', 'Java 生态依赖');
    } else if (hasAny(deps, ['spring-webmvc', 'spring-orm', 'spring-web'])) {
        push('spring-mvc', '依赖 `spring-webmvc` / `spring-orm`');
        if (!javaLang) push('java', 'Java 生态依赖');
    }

    if (hasMybatisDep(deps)) {
        push('mybatis', '依赖 `mybatis` / `mybatis-plus`');
    }
    if (hasJpaDep(deps)) {
        push('jpa', '依赖 `hibernate` / `spring-data-jpa`');
    }
    if (
        hasAnyExtension(languages, ['.jsp', '.jspf', '.asp', '.aspx', '.cshtml']) ||
        hasAny(deps, ['struts2-core', 'jfinal'])
    ) {
        push('jsp-legacy', '存在 JSP / 传统 Web 页面或框架依赖');
    }

    const nodeLang = hasAnyExtension(languages, ['.ts', '.tsx', '.js', '.jsx', '.mjs', '.cjs', '.vue', '.svelte']);
    if (nodeLang) push('node-typescript', '语言扩展名 `.ts` / `.tsx` / `.js` / `.jsx` / `.vue` / `.svelte`');
    const ensureNode = (reason: string) => {
        if (!nodeLang) push('node-typescript', reason);
    };

    if (hasAny(deps, ['vue']) || hasAnyExtension(languages, ['.vue'])) {
        push('vue', '依赖 `vue` 或 `.vue` 组件');
    }
    if (hasAny(deps, ['react', 'react-dom'])) {
        push('react', '依赖 `react` / `react-dom`');
        ensureNode('React 生态依赖');
    }
    if (hasAny(deps, ['@angular/core', '@angular/common'])) {
        push('angular', '依赖 `@angular/core` / `@angular/common`');
        ensureNode('Angular 生态依赖');
    }
    if (hasAny(deps, ['next'])) {
        push('nextjs', '依赖 `next`');
        push('react', 'Next.js 生态依赖');
        ensureNode('Next.js 生态依赖');
    }
    if (hasAny(deps, ['nuxt'])) {
        push('nuxt', '依赖 `nuxt`');
        push('vue', 'Nuxt 生态依赖');
        ensureNode('Nuxt 生态依赖');
    }
    if (hasAny(deps, ['svelte']) || hasAnyExtension(languages, ['.svelte'])) {
        push('svelte', '依赖 `svelte` 或 `.svelte` 组件');
        ensureNode('Svelte 生态依赖');
    }
    if (hasAny(deps, ['express', 'fastify', 'koa'])) {
        push('express', '依赖 `express` / `fastify` / `koa`');
    }
    if (hasAny(deps, ['@nestjs/core', '@nestjs/common'])) {
        push('nestjs', '依赖 `@nestjs/core` / `@nestjs/common`');
    }
    if (hasAny(deps, ['prisma', '@prisma/client'])) {
        push('prisma', '依赖 `prisma` / `@prisma/client`');
    }
    if (hasAny(deps, ['typeorm', '@nestjs/typeorm'])) {
        push('typeorm', '依赖 `typeorm` / `@nestjs/typeorm`');
    }
    if (hasAny(deps, ['sequelize', 'sequelize-typescript'])) {
        push('sequelize', '依赖 `sequelize` / `sequelize-typescript`');
    }
    if (hasAny(deps, ['mongoose', '@nestjs/mongoose'])) {
        push('mongoose', '依赖 `mongoose` / `@nestjs/mongoose`');
    }

    const pythonLang = hasAnyExtension(languages, ['.py']);
    if (pythonLang) push('python', '语言扩展名 `.py`');
    const ensurePython = (reason: string) => {
        if (!pythonLang) push('python', reason);
    };
    if (hasAny(deps, ['fastapi', 'starlette'])) {
        push('fastapi', '依赖 `fastapi` / `starlette`');
        ensurePython('FastAPI 生态依赖');
    }
    if (hasAny(deps, ['django'])) {
        push('django', '依赖 `django`');
        ensurePython('Django 生态依赖');
    }
    if (hasAnyPrefix(deps, ['djangorestframework'])) {
        push('drf', '依赖 `djangorestframework`');
        push('django', 'DRF 生态依赖');
        ensurePython('DRF 生态依赖');
    }
    if (hasAny(deps, ['flask'])) {
        push('flask', '依赖 `flask`');
        ensurePython('Flask 生态依赖');
    }
    if (hasAny(deps, ['sqlalchemy', 'flask-sqlalchemy', 'sqlmodel', 'alembic'])) {
        push('sqlalchemy', '依赖 `sqlalchemy` / `flask-sqlalchemy` / `sqlmodel` / `alembic`');
        ensurePython('SQLAlchemy 生态依赖');
    }
    if (hasAny(deps, ['celery'])) {
        push('celery', '依赖 `celery`');
        ensurePython('Celery 生态依赖');
    }
    if (hasAny(deps, ['pydantic', 'pydantic-settings'])) {
        push('pydantic', '依赖 `pydantic` / `pydantic-settings`');
        ensurePython('Pydantic 生态依赖');
    }

    const goLang = hasAnyExtension(languages, ['.go']);
    if (goLang) push('go', '语言扩展名 `.go`');
    const ensureGo = (reason: string) => {
        if (!goLang) push('go', reason);
    };
    if (hasAnyPrefix(deps, ['github.com/gin-gonic/gin'])) {
        push('gin', '依赖 `github.com/gin-gonic/gin`');
        ensureGo('Gin 生态依赖');
    }
    if (hasAnyPrefix(deps, ['github.com/labstack/echo'])) {
        push('echo', '依赖 `github.com/labstack/echo`');
        ensureGo('Echo 生态依赖');
    }
    if (hasAnyPrefix(deps, ['github.com/gofiber/fiber'])) {
        push('fiber', '依赖 `github.com/gofiber/fiber`');
        ensureGo('Fiber 生态依赖');
    }
    if (hasAnyPrefix(deps, ['gorm.io/gorm', 'gorm.io/driver/'])) {
        push('gorm', '依赖 `gorm.io/gorm` / 驱动');
        ensureGo('GORM 生态依赖');
    }
    if (hasAnyPrefix(deps, ['github.com/jmoiron/sqlx'])) {
        push('sqlx', '依赖 `github.com/jmoiron/sqlx`');
        ensureGo('sqlx 生态依赖');
    }

    const rustLang = hasAnyExtension(languages, ['.rs']);
    if (rustLang) push('rust', '语言扩展名 `.rs`');
    const ensureRust = (reason: string) => {
        if (!rustLang) push('rust', reason);
    };
    if (hasAny(deps, ['axum'])) {
        push('axum', '依赖 `axum`');
        ensureRust('Axum 生态依赖');
    }
    if (hasAnyPrefix(deps, ['actix-web'])) {
        push('actix-web', '依赖 `actix-web`');
        ensureRust('Actix Web 生态依赖');
    }
    if (hasAny(deps, ['sqlx'])) {
        push('rust-sqlx', '依赖 `sqlx`');
        ensureRust('SQLx 生态依赖');
    }
    if (hasAnyPrefix(deps, ['diesel'])) {
        push('diesel', '依赖 `diesel`');
        ensureRust('Diesel 生态依赖');
    }
    if (hasAnyPrefix(deps, ['sea-orm'])) {
        push('sea-orm', '依赖 `sea-orm`');
        ensureRust('SeaORM 生态依赖');
    }
    return hits;
}

/** 基线缺失时的 context 关键词回退（弱信号；命中才派生） */
function deriveFromContext(contextText: string): { id: ReviewStackId; reason: string }[] {
    const text = contextText.toLowerCase();
    const hits: { id: ReviewStackId; reason: string }[] = [];
    const push = (id: ReviewStackId, reason: string) => hits.push({ id, reason });
    if (/(java|spring|mybatis|hibernate|jpa|jsp|struts|maven|gradle)/.test(text)) {
        push('java', 'context 关键词（Java）');
        if (/(spring\s*boot|spring boot|spring-boot)/.test(text)) {
            push('spring-boot', 'context 关键词（Spring Boot）');
        } else if (/spring/.test(text)) {
            push('spring-mvc', 'context 关键词（Spring）');
        }
        if (/mybatis/.test(text)) push('mybatis', 'context 关键词（MyBatis）');
        if (/(jpa|hibernate)/.test(text)) push('jpa', 'context 关键词（JPA）');
        if (/(jsp|struts)/.test(text)) push('jsp-legacy', 'context 关键词（JSP / Struts）');
    }
    if (/(node|typescript|javascript|npm|pnpm|vue|react|angular|next|nuxt|svelte|express|nestjs|prisma|typeorm|sequelize|mongoose)/.test(text)) {
        push('node-typescript', 'context 关键词（Node / TypeScript）');
        if (/vue/.test(text)) push('vue', 'context 关键词（Vue）');
        if (/react/.test(text)) push('react', 'context 关键词（React）');
        if (/angular/.test(text)) push('angular', 'context 关键词（Angular）');
        if (/(next\.js|nextjs|\bnext\b)/.test(text)) push('nextjs', 'context 关键词（Next.js）');
        if (/nuxt/.test(text)) push('nuxt', 'context 关键词（Nuxt）');
        if (/svelte/.test(text)) push('svelte', 'context 关键词（Svelte）');
        if (/(express|fastify|koa)/.test(text)) push('express', 'context 关键词（Express）');
        if (/nestjs/.test(text)) push('nestjs', 'context 关键词（NestJS）');
        if (/prisma/.test(text)) push('prisma', 'context 关键词（Prisma）');
        if (/typeorm/.test(text)) push('typeorm', 'context 关键词（TypeORM）');
        if (/sequelize/.test(text)) push('sequelize', 'context 关键词（Sequelize）');
        if (/mongoose/.test(text)) push('mongoose', 'context 关键词（Mongoose）');
    }
    if (/(python|django|flask|fastapi|starlette|sqlalchemy|alembic|celery|pydantic|djangorestframework|\bdrf\b)/.test(text)) {
        push('python', 'context 关键词（Python）');
        if (/fastapi|starlette/.test(text)) push('fastapi', 'context 关键词（FastAPI）');
        if (/django/.test(text)) push('django', 'context 关键词（Django）');
        if (/(djangorestframework|\bdrf\b)/.test(text)) {
            push('django', 'context 关键词（DRF）');
            push('drf', 'context 关键词（DRF）');
        }
        if (/flask/.test(text)) push('flask', 'context 关键词（Flask）');
        if (/(sqlalchemy|alembic|sqlmodel)/.test(text)) push('sqlalchemy', 'context 关键词（SQLAlchemy）');
        if (/celery/.test(text)) push('celery', 'context 关键词（Celery）');
        if (/pydantic/.test(text)) push('pydantic', 'context 关键词（Pydantic）');
    }
    if (/(\bgo\b|golang|\bgin\b|\becho\b|fiber|gorm)/.test(text)) {
        push('go', 'context 关键词（Go）');
        if (/\bgin\b/.test(text)) push('gin', 'context 关键词（Gin）');
        if (/\becho\b/.test(text)) push('echo', 'context 关键词（Echo）');
        if (/fiber/.test(text)) push('fiber', 'context 关键词（Fiber）');
        if (/gorm/.test(text)) push('gorm', 'context 关键词（GORM）');
        if (/sqlx/.test(text)) push('sqlx', 'context 关键词（sqlx）');
    }
    if (/(\brust\b|rustlang|cargo|axum|actix|rocket|warp|diesel|sea-orm)/.test(text)) {
        push('rust', 'context 关键词（Rust）');
        if (/axum/.test(text)) push('axum', 'context 关键词（Axum）');
        if (/actix/.test(text)) push('actix-web', 'context 关键词（Actix Web）');
        if (/sqlx/.test(text)) push('rust-sqlx', 'context 关键词（Rust SQLx）');
        if (/diesel/.test(text)) push('diesel', 'context 关键词（Diesel）');
        if (/sea-orm|sea_orm/.test(text)) push('sea-orm', 'context 关键词（SeaORM）');
    }
    return hits;
}

/** 合并命中的栈检查项（按维度去重保序） */
function mergeChecks(
    stackIds: readonly ReviewStackId[],
): Partial<Record<ReviewDimensionId, string[]>> {
    const merged: Partial<Record<ReviewDimensionId, string[]>> = {};
    for (const stackId of stackIds) {
        const profile = REVIEW_STACK_MAP.get(stackId);
        if (profile === undefined) continue;
        for (const [dimension, checks] of Object.entries(profile.checks) as [
            ReviewDimensionId,
            readonly string[] | undefined,
        ][]) {
            if (checks === undefined || checks.length === 0) continue;
            const existing = merged[dimension] ?? [];
            for (const check of checks) {
                if (!existing.includes(check)) existing.push(check);
            }
            merged[dimension] = existing;
        }
    }
    return merged;
}

/**
 * 派生技术栈审查档案（纯函数，无 I/O）。
 *
 * 判定顺序：基线 `signals.languages` + `signals.build[].facts` → 无信号时
 * 以 `contextText` 关键词回退 → 均不可得时返回空档案 + WARN（仅通用 R1-R9）。
 * `candidates` MUST NOT 参与派生。
 */
export function resolveReviewStacks(input: ReviewStackInput = {}): ReviewStackResolution {
    const warnings: string[] = [];
    const languages = languageExtensions(input);
    const deps = dependencyNames(input);

    let hits = deriveFromSignals(languages, deps);
    if (hits.length === 0) {
        const contextText = input.contextText ?? '';
        if (contextText.trim() !== '') {
            const contextHits = deriveFromContext(contextText);
            if (contextHits.length > 0) {
                hits = contextHits;
                warnings.push('技术栈审查档案：基线信号缺失，已从配置 context 关键词回退派生（WARN）');
            }
        }
    }

    if (hits.length === 0) {
        warnings.push('技术栈审查档案：无可识别信号，仅使用通用 R1-R9（WARN）');
        return { stacks: [], checks: {}, warnings };
    }

    // 去重并保持 REVIEW_STACK_IDS 的稳定顺序
    const hitMap = new Map<ReviewStackId, string>();
    for (const hit of hits) {
        if (!hitMap.has(hit.id)) hitMap.set(hit.id, hit.reason);
    }
    const stackOrder = new Map<ReviewStackId, number>(REVIEW_STACK_IDS.map((id, index) => [id, index]));
    const ordered = [...hitMap.entries()].sort(
        (left, right) => (stackOrder.get(left[0]) ?? 0) - (stackOrder.get(right[0]) ?? 0),
    );
    const stacks: ReviewStackHit[] = ordered.map(([id, reason]) => ({
        id,
        label: REVIEW_STACK_MAP.get(id)?.label ?? id,
        reason,
    }));
    const checks = mergeChecks(stacks.map((stack) => stack.id));
    return { stacks, checks, warnings };
}

/** 渲染「信号 → 栈」确定性映射表 */
export function renderReviewStackMapping(): string {
    const rows = REVIEW_STACK_PROFILES.map(
        (profile) => `| \`${profile.id}\` | ${profile.label} | ${profile.signals.join('；')} | ${profile.scope} |`,
    );
    return [
        '| 栈 id | 名称 | 命中信号 | 覆盖内容 |',
        '| :--- | :--- | :--- | :--- |',
        ...rows,
    ].join('\n');
}

/** 渲染各技术栈按维度的附加检查项 */
export function renderReviewStackChecks(): string {
    return REVIEW_STACK_PROFILES.map((profile) => {
        const dimensionLines = Object.entries(profile.checks)
            .filter(([, checks]) => checks !== undefined && checks.length > 0)
            .map(([dimension, checks]) => {
                const dim = dimension as ReviewDimensionId;
                const checkLines = (checks ?? []).map((check) => `  - ${check}`).join('\n');
                return `- **${dim}**：\n${checkLines}`;
            })
            .join('\n');
        return `### ${profile.id} ${profile.label}\n\n- **覆盖**：${profile.scope}\n${dimensionLines}`;
    }).join('\n\n');
}

/** 安全边界声明（单一源，随渲染输出） */
export const REVIEW_STACKS_SECURITY_NOTE =
    '安全边界：栈检查项只写漏洞类别、触发条件类别与修复方向，MUST NOT 写入凭据值或可直接复现的攻击载荷；维度 `not-applicable` 时栈检查项不执行、不计入分母。';

/** 渲染技术栈审查档案完整小节（供 references/review-dimensions.md 追加） */
export function renderReviewStacksReference(): string {
    return `## 技术栈审查档案

> 档案唯一源：\`src/core/templates/review-stacks.ts\` 的 \`resolveReviewStacks()\`（纯函数，输入扫描基线 \`signals.languages\` 与 \`signals.build[].facts\` 的 \`dep:<name>\`，缺失时以 \`.iagent/config.yaml\` 的 \`context\` 文本回退；MUST NOT 消费 \`candidates\`）。未知技术栈回退通用 R1-R9 并记 WARN，MUST NOT 误判维度 \`not-applicable\`。

### 信号 → 栈映射表

${renderReviewStackMapping()}

### 逐栈附加检查项

${renderReviewStackChecks()}

${REVIEW_STACKS_SECURITY_NOTE}`;
}
