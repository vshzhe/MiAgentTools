# Tasks: upgrade-review-multistage-dimensions

## 1. 审查维度单一源

- [x] 1.1 [代码] 新建审查维度单一源模块（R1-R9 定义 / 分级规则 / 渲染函数） [N2]
  - 文件：`src/core/templates/review-dimensions.ts`
  - 验证：`pnpm build` 通过；导出 `REVIEW_DIMENSIONS` / `REVIEW_SEVERITIES` / `resolveReviewApplicability` / `renderReviewDimensions` / `renderReviewSection` / `REVIEW_DIMENSIONS_REFERENCE`
  - 内容：R1-R9 九维（id / label / scope / checks / severityHint）；`REVIEW_SEVERITIES` 定义 P0/P1/P2；`renderReviewSection(stage)` 供三阶段引用
  - Spec Ref：review-dimensions / 审查维度单一源
  - Scenario Ref：维度目录被引用而非复制
- [x] 1.2 [代码] 实现维度适用性判定链（纯函数） [N1]
  - 文件：`src/core/templates/review-dimensions.ts`
  - 验证：无 I/O；`unknown` 返回全 `conditional`；`monorepo-multi-app` 需 `apps` 并集；`context` 关键词回退
  - 内容：`resolveReviewApplicability(projectType, contextText?, apps?)` 给出每维 `applicable` / `not-applicable` / `conditional`
  - Spec Ref：review-dimensions / 维度适用性判定
  - Scenario Ref：无前端项目裁剪前端维度
- [x] 1.3 [测试][单元][P0] 维度单一源定义与渲染测试 [N2]
  - 文件：`test/review-dimensions.test.ts`
  - 验证：`pnpm test -- review-dimensions` 全绿；覆盖九维完整性、R5/R6 分列、分级提示齐备、三阶段渲染差异
  - Spec Ref：review-dimensions / 审查维度单一源
  - Scenario Ref：维度目录被引用而非复制
  - Scenario Ref：维度定义变更只改一处
  - Scenario Ref：数据安全与通用安全分列
- [x] 1.4 [测试][单元][P0] 适用性判定纯函数测试 [N1]
  - 文件：`test/review-dimensions.test.ts`
  - 验证：cli-tool / frontend-app / backend-service / web-fullstack / unknown / monorepo（含 apps 与不含 apps）逐例断言
  - Spec Ref：review-dimensions / 维度适用性判定
  - Scenario Ref：无前端项目裁剪前端维度
  - Scenario Ref：基线缺失回退配置
  - Scenario Ref：两者皆不可得
  - Scenario Ref：monorepo 并集
- [x] 1.5 [测试][单元][P0] 分级规则测试 [N2]
  - 文件：`test/review-dimensions.test.ts`
  - 验证：安全类发现默认 P0；无 `文件:行` 证据的发现不计级；P0/P1/P2 定义与阻断阈值映射一致
  - Spec Ref：review-dimensions / 审查分级规则
  - Scenario Ref：安全类缺陷默认 P0
  - Scenario Ref：无证据的发现不计级

## 2. 三阶段审查接入

- [x] 2.1 [代码] 升级 `review` 技能正文为 R1-R9 + 三阶段语义 [N6]
  - 文件：`src/core/templates/workflows/review.ts`
  - 验证：正文含 `renderReviewDimensions()` 引用与 `stage` 列说明；`allowedTools` 字面量不变；`references/review-dimensions.md` 已登记
  - 内容：五维段替换为单一源引用；新增 design / implement / code 三阶段执行说明；报告段新增 `stage` 列与扩展汇总行
  - Spec Ref：review / 审查维度覆盖 R1-R9
  - Scenario Ref：正文引用维度骨架
  - Scenario Ref：旧五维措辞不残留
- [x] 2.2 [代码] 探索阶段并入设计审查镜头 [N3][N7]
  - 文件：`src/core/templates/workflows/spec-explore.ts`
  - 验证：1.5.5 段含 `renderReviewSection('design')` 引用；门标记数量不增加；设计阶段 P0 在进入实现前阻断（复用既有失败处置出口，不新增确认门）
  - 内容：设计审查镜头（需求面 / 契约面 / 数据安全面）与流程图、需求发散同轮呈现；P0 阻断、P1/P2 记录
  - Spec Ref：review-multistage / 三阶段接入点
  - Scenario Ref：设计阶段不新增停点
- [x] 2.3 [代码] 提案阶段并入制品级审查自检 [N4]
  - 文件：`src/core/templates/workflows/spec-propose.ts`
  - 验证：5.1.a 段新增审查自检条目；`renderVerifyChecklist` 调用与输出不变
  - 内容：设计阶段审查项（数据安全与契约面确定性可判项）并入压缩自检
  - Spec Ref：review-multistage / 三阶段接入点
  - Scenario Ref：设计阶段不新增停点
- [x] 2.4 [代码] 实现阶段批后增量审查 [N5]
  - 文件：`src/core/templates/workflows/spec-apply.ts`
  - 验证：批后收束段含增量审查步骤，顺序在批后编译检查之后
  - 内容：仅审查本批改动文件；P0 阻断本批；P1/P2 记录
  - Spec Ref：review-multistage / 分级阻断阈值
  - Scenario Ref：实现阶段本批阻断
- [x] 2.5 [代码] 编排技能调用措辞与汇总行对齐 [N9]
  - 文件：`src/core/templates/workflows/workflow.ts`、`src/core/templates/workflows/auto-workflow.ts`、`src/core/templates/workflows/debug.ts`
  - 验证：三处调用描述含 `stage=code`；不新增子技能协议正文
  - 内容：调用措辞指向新版审查能力；归档就绪检查读取口径说明为首值解析
  - Spec Ref：review-multistage / 证据落盘与消费口径
  - Scenario Ref：既有消费侧口径不变
- [x] 2.6 [代码] `proposal-review` 八维段改为引用单一源 [N2]
  - 文件：`src/core/templates/workflows/proposal-review.ts`
  - 验证：检查段标题引用 `review-dimensions`；框架专项检查段与报告模板十节保留
  - 内容：八维段改为「引用 R1-R9 + 保留专有合规检查项」，不删除既有检查能力
  - Spec Ref：review / 审查维度覆盖 R1-R9
  - Scenario Ref：正文引用维度骨架
- [x] 2.7 [测试][单元][P0] 三阶段接入点内容断言 [N10]
  - 文件：`test/review-multistage.test.ts`
  - 验证：`pnpm test -- review-multistage` 全绿；三阶段接入点存在、设计阶段无新增门、实现期增量措辞、代码期终审措辞、无代码改动 `not-applicable`
  - Spec Ref：review-multistage / 三阶段接入点
  - Scenario Ref：设计阶段不新增停点
  - Scenario Ref：实现阶段增量审查
  - Scenario Ref：代码阶段终审
  - Scenario Ref：无代码改动
- [x] 2.8 [测试][单元][P0] 分级阻断与循环上限断言 [N8]
  - 文件：`test/review-multistage.test.ts`
  - 验证：三段阈值（design P0 / implement P0 / code P0+P1）、同上下文修复 ≤3、耗尽暂停措辞
  - Spec Ref：review-multistage / 分级阻断阈值
  - Scenario Ref：设计阶段 P0 阻断
  - Scenario Ref：实现阶段本批阻断
  - Scenario Ref：编译门优先于审查
  - Scenario Ref：代码阶段阻断 P0 与 P1 归档
  - Scenario Ref：修复循环上限
- [x] 2.9 [测试][单元][P0] 报告形态与消费口径断言 [N10]
  - 文件：`test/review-multistage.test.ts`
  - 验证：`stage` 列、汇总行 status 首值、旧报告缺列按 code、工作区不可写降级 WARN
  - Spec Ref：review-multistage / 证据落盘与消费口径
  - Scenario Ref：多阶段追加
  - Scenario Ref：既有消费侧口径不变
  - Scenario Ref：旧报告缺 stage 列
  - Scenario Ref：报告正文与汇总行不一致
  - Scenario Ref：工作区不可写
- [x] 2.10 [测试][单元][P0] 审查技能阶段语义与报告兼容测试 [N6]
  - 文件：`test/review-multistage.test.ts`
  - 验证：`iagent-review` 正文含三个 `stage` 值；汇总行按首值解析不因新增字段失败
  - Spec Ref：review / 审查阶段语义
  - Scenario Ref：review / 审查阶段语义 / 阶段标注
  - Spec Ref：review / 审查报告兼容既有消费侧
  - Scenario Ref：review / 审查报告兼容既有消费侧 / 首值解析
  - Spec Ref：review / 审查维度覆盖 R1-R9
  - Scenario Ref：review / 审查维度覆盖 R1-R9 / 正文引用维度骨架
  - Scenario Ref：review / 审查维度覆盖 R1-R9 / 旧五维措辞不残留

## 3. 既有契约保持与预算

- [x] 3.1 [测试][单元][P0] 既有契约不变回归 [N11]
  - 文件：`test/review-dimensions-contract.test.ts`
  - 验证：D1-D10 编号与 90% 阈值/公式未变；`verify-checklist.ts` 变体内容与变更前一致；技能总数 23；`.iagent/config.yaml` 无审查配置段；`skill-coverage` 8 维未被合并；变更关联检测与一致性检查保留
  - Spec Ref：review-multistage / 既有审查步骤与验证体系保持不变
  - Scenario Ref：一致性检查保留
  - Scenario Ref：验证清单不变
  - Scenario Ref：不新增技能与配置
- [x] 3.2 [代码] 维度细则下沉并守预算 [N10]
  - 文件：`src/core/templates/workflows/review.ts`（`references` 数组）
  - 验证：主 SKILL ≤500 行且 ≤20000 字符；`references/review-dimensions.md` 非空
  - 内容：R1-R9 逐维检查项细则写入 references，主文件保留骨架与按需读取指引
  - Spec Ref：review-dimensions / 维度单一源的技能尺寸与安全边界
  - Scenario Ref：主技能守预算
- [x] 3.2.1 [代码] 维度单一源唯一性守卫（正文不得另写维度清单） [N2]
  - 文件：`src/core/templates/workflows/review.ts`、`src/core/templates/workflows/proposal-review.ts`
  - 验证：两处正文的维度段均来自 `review-dimensions.ts` 渲染，无手写副本；`not-applicable` 维度在报告与评分说明中标注不计分母
  - 内容：落实硬约束「维度定义只存在于单一源」「not-applicable 不计分母、不判缺陷」
  - Spec Ref：review-dimensions / 审查维度单一源
  - Scenario Ref：review-dimensions / 审查维度单一源 / 维度定义变更只改一处
  - Spec Ref：review-dimensions / 维度适用性判定
  - Scenario Ref：review-dimensions / 维度适用性判定 / 无前端项目裁剪前端维度
- [x] 3.3 [测试][单元][P1] 预算、白名单与安全边界断言 [N10]
  - 文件：`test/review-dimensions-contract.test.ts`
  - 验证：主技能守双预算；`allowedTools` 无 `Bash(*)` / 裸 `*`；报告模板与正文不含凭据值示例或可复现攻击载荷
  - Spec Ref：review-dimensions / 维度单一源的技能尺寸与安全边界
  - Scenario Ref：主技能守预算
  - Scenario Ref：白名单不扩大
- [x] 3.4 [测试][单元][P0] 硬约束守护断言 [N11]
  - 文件：`test/review-dimensions-contract.test.ts`
  - 验证：六条探索硬约束逐条断言 —— 汇总行首值可解析、维度清单仅存于单一源、设计阶段无新增门、`not-applicable` 不计分母不判缺陷、D1-D10/90%/总分公式未变、报告与模板无凭据值与可复现载荷
  - Spec Ref：review-multistage / 既有审查步骤与验证体系保持不变
  - Scenario Ref：验证清单不变
  - Scenario Ref：review-multistage / 三阶段接入点 / 设计阶段不新增停点
  - Scenario Ref：review-multistage / 证据落盘与消费口径 / 既有消费侧口径不变

## 4. 快照、文档与版本

- [x] 4.1 [代码] 重新生成技能快照 [N10]
  - 文件：`skills/`
  - 验证：`pnpm build && pnpm generate:skills` 成功；`test/skills-parity.test.ts` 通过
  - 内容：脚本生成，MUST NOT 手改
  - Spec Ref：review-multistage / 既有审查步骤与验证体系保持不变
  - Scenario Ref：不新增技能与配置
- [x] 4.2 [使用说明] 更新 README 审查描述 [N10]
  - 文件：`README.md`
  - 验证：`/iagent:review` 行与 review 类型表描述反映三阶段与 9 维
  - 产出：`README.md`
  - Spec Ref：review-multistage / 三阶段接入点
  - Scenario Ref：代码阶段终审
- [x] 4.3 [代码] 版本递增与变更日志 [N11]
  - 文件：`package.json`、`CHANGELOG.md`
  - 验证：`node bin/iagent.js version` 判定为 minor；`version bump` 写回成功
  - 内容：按项目约定随功能提交一并提交
  - Spec Ref：review-multistage / 既有审查步骤与验证体系保持不变
  - Scenario Ref：不新增技能与配置

### Caller Updates

| 影响模块 | 承接任务 |
| :--- | :--- |
| `src/core/templates/review-dimensions.ts` | 1.1, 1.2 |
| `src/core/templates/workflows/review.ts` | 2.1, 3.2 |
| `src/core/templates/workflows/spec-explore.ts` | 2.2 |
| `src/core/templates/workflows/spec-propose.ts` | 2.3 |
| `src/core/templates/workflows/spec-apply.ts` | 2.4 |
| `src/core/templates/workflows/proposal-review.ts` | 2.6 |
| `src/core/templates/workflows/workflow.ts` / `auto-workflow.ts` / `debug.ts` | 2.5 |
| `skills/` 快照 | 4.1 |
| `README.md` / `package.json` / `CHANGELOG.md` | 4.2, 4.3 |
| 测试面（`test/review-*`） | 1.3, 1.4, 1.5, 2.7, 2.8, 2.9, 2.10, 3.1, 3.3 |
