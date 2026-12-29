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
    'express',
    'nestjs',
    'python',
    'django',
    'flask',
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
                '异步错误处理：未 `await` / 未捕获的 `Promise` 拒绝',
                '类型守卫与 `any` 使用、空值判定',
                'ESM / CJS 模块混用与扩展名',
            ],
            R2: [
                '组件四状态覆盖（Loading → Empty → Error → Data）与表单校验',
                '表格分页 / 弹窗数据交换与设计令牌',
            ],
            R3: [
                '请求入口分层与中间件顺序、参数校验（`zod` / `class-validator`）',
                '鉴权守卫 / 中间件与错误处理中间件',
                '事务边界与异步上下文',
            ],
            R4: [
                'ORM 原生查询参数化与拼接风险、`N+1` 查询',
                '迁移脚本与索引影响',
            ],
            R5: [
                '日志与错误响应不泄露敏感信息',
                '环境变量与密钥管理、导出脱敏',
            ],
            R6: [
                '`eval` / `Function` / 原型污染、`child_process` 命令注入',
                '跨站脚本（`v-html` / `dangerouslySetInnerHTML`）、CSRF / SSRF',
                '依赖漏洞（`npm audit`）与 JWT 校验、路径穿越、密码哈希（`bcrypt` / `argon2`）',
            ],
            R7: [
                '事件循环阻塞（同步文件 / 加密操作）、循环内 I/O 与缓存',
            ],
            R8: [
                '目录分层、命名、类型定义与 ESM 导入约定',
            ],
            R9: [
                'Node 版本（`engines`）、浏览器兼容、依赖锁文件与契约兼容',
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
        id: 'python',
        label: 'Python',
        scope: '语言正确性、Web 分层、ORM / SQL、安全漏洞与版本兼容',
        signals: ['语言扩展名 `.py`'],
        checks: {
            R1: [
                '可变默认参数、异常捕获范围与 `None` 处理',
                '类型标注与异步调用',
            ],
            R3: [
                '路由 / 视图分层、参数校验（`serializers` / `pydantic`）、事务（`atomic`）、鉴权装饰器 / 中间件',
            ],
            R4: [
                'ORM 原生 SQL 拼接与参数化、`N+1` 查询（`select_related` / `prefetch_related`）、迁移脚本',
            ],
            R5: [
                '日志 / 响应脱敏、密钥外部化、数据权限过滤',
            ],
            R6: [
                '`pickle` / `yaml.load` 反序列化、`eval` / `exec`、模板 `|safe` 转义、CSRF / SSRF、依赖漏洞（`pip-audit`）、文件上传',
            ],
            R7: [
                '循环内查询、生成器 / 分页与缓存',
            ],
            R8: [
                '命名与模块职责、类型标注一致性',
            ],
            R9: [
                'Python 版本与框架版本、依赖锁定',
            ],
        },
    },
    {
        id: 'django',
        label: 'Django',
        scope: '视图 / 序列化校验、ORM 查询与迁移、配置与模板安全',
        signals: ['依赖 `django`'],
        checks: {
            R3: [
                '`views` 与 `serializers` / `forms` 校验、`@login_required` 与权限类',
            ],
            R4: [
                'ORM 查询与 `select_related` / `prefetch_related`、`makemigrations` 迁移',
            ],
            R6: [
                '`DEBUG` / `SECRET_KEY` 配置、模板自动转义与 `|safe`、CSRF 中间件',
            ],
        },
    },
    {
        id: 'flask',
        label: 'Flask',
        scope: '蓝图分层、请求钩子鉴权、模板与配置安全',
        signals: ['依赖 `flask`'],
        checks: {
            R3: [
                '蓝图与视图分层、`before_request` 鉴权、`FLASK_ENV` 配置',
            ],
            R6: [
                '`render_template_string` 注入、`SECRET_KEY` 与模板转义',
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

    const nodeLang = hasAnyExtension(languages, ['.ts', '.tsx', '.js', '.jsx', '.mjs', '.cjs']);
    if (nodeLang) push('node-typescript', '语言扩展名 `.ts` / `.tsx` / `.js` / `.jsx`');

    if (hasAny(deps, ['vue']) || hasAnyExtension(languages, ['.vue'])) {
        push('vue', '依赖 `vue` 或 `.vue` 组件');
    }
    if (hasAny(deps, ['react', 'react-dom'])) {
        push('react', '依赖 `react` / `react-dom`');
        if (!nodeLang) push('node-typescript', 'React 生态依赖');
    }
    if (hasAny(deps, ['express', 'fastify', 'koa'])) {
        push('express', '依赖 `express` / `fastify` / `koa`');
    }
    if (hasAny(deps, ['@nestjs/core', '@nestjs/common'])) {
        push('nestjs', '依赖 `@nestjs/core` / `@nestjs/common`');
    }

    const pythonLang = hasAnyExtension(languages, ['.py']);
    if (pythonLang) push('python', '语言扩展名 `.py`');
    if (hasAny(deps, ['django'])) {
        push('django', '依赖 `django`');
        if (!pythonLang) push('python', 'Django 生态依赖');
    }
    if (hasAny(deps, ['flask'])) {
        push('flask', '依赖 `flask`');
        if (!pythonLang) push('python', 'Flask 生态依赖');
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
    if (/(node|typescript|javascript|npm|pnpm|vue|react|express|nestjs)/.test(text)) {
        push('node-typescript', 'context 关键词（Node / TypeScript）');
        if (/vue/.test(text)) push('vue', 'context 关键词（Vue）');
        if (/react/.test(text)) push('react', 'context 关键词（React）');
        if (/(express|fastify|koa)/.test(text)) push('express', 'context 关键词（Express）');
        if (/nestjs/.test(text)) push('nestjs', 'context 关键词（NestJS）');
    }
    if (/(python|django|flask)/.test(text)) {
        push('python', 'context 关键词（Python）');
        if (/django/.test(text)) push('django', 'context 关键词（Django）');
        if (/flask/.test(text)) push('flask', 'context 关键词（Flask）');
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
