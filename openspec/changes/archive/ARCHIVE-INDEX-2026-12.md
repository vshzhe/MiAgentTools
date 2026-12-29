# 归档变更索引 2026-12

> 本文件记录 2026-12 的归档变更，由归档流程纯追加。

---

## 归档变更列表

| 归档日期 | 变更名称 | 模块 | 摘要 |
|---------|---------|------|------|
| 2026-12-07 | align-config-rules | config | 消除 config.yaml rules 声明与规则文件的静默不一致 [含测试/使用说明] |
| 2026-12-07 | doctor-orphans-and-docs-alignment | doctor | 修复 doctor 孤儿误报（工具 id 误作 workflow id，172→12）并增量对齐项目知识文档 [含测试/使用说明] |
| 2026-12-09 | simplify-spec-update | spec | spec-update 改为既有提案的增量修订通道（六步内联、零委派） [含测试/使用说明] |
| 2026-12-10 | add-lesson-capture | templates | 新增教训沉淀闭环：`.iagent/lessons/` 教训库 + `iagent lessons add/list/verify` + 4 技能阶段收尾自评与按类型自动加载 [含测试/使用说明] |
| 2026-12-10 | skill-distill-coverage | skills | 技能蒸馏改为项目类型驱动的 8 维度覆盖（project-type 判定 + 覆盖矩阵 + 覆盖清单复核），取代前后端两侧分销；吸收 feature-doc 采集深度与 test 类型判定单一源 [含测试/使用说明] |
| 2026-12-10 | skill-divergence-integrate | skills | 撤销需求发散独立制品形态，改为影响面推理镜头；就绪门第5判定改影响承接；四份核心技能提示词去重 [含测试/使用说明] |
| 2026-12-12 | divergence-spec-fix | spec | 修正就绪门第5判定的 skip_specs 豁免口径描述，新增「不使判定降级」场景 [含测试/使用说明] |
| 2026-12-12 | add-skill-distill-selfcheck | skills | 维度技能蒸馏补生成后确定性自校验：四项内容核验（计数/锚点内容/覆盖矩阵/负向断言）+ 90% 阈值 + 缺陷驱动修复循环，填补「结构齐全≠内容正确」空白 [含测试] |
| 2026-12-12 | harden-codegraph-lock-recovery | codegraph | CodeGraph 锁判定升级为四类锁产物 + 日志时间戳三元一致性：五态分流、unlock 语义纠正、锁冲突与 busy 分离，接入 6 技能与 doctor [含测试] |
| 2026-12-12 | upgrade-review-multistage-dimensions | templates | 审查能力升级为 R1-R9 九维（含前端/后端/数据库/数据安全/通用安全）+ 维度单一源 + 设计/实现/代码三阶段分级阻断接入 [含测试/使用说明] |
| 2026-12-13 | project-init-skill-consistency | skills | project-init 第 11 步新增声明对账（declarationAudit 双向差集 + doctor 双层告警）与受守护 --prune（仅缺失声明，整批拒绝），澄清「不删除」只约束文件 [含测试/使用说明] |
| 2026-12-13 | skill-size-budget-relax | templates | 主 SKILL.md 字符预算 20,000→24,000（行预算 500 不变），恢复字符预算的「中文密度护栏」定位 [含测试/使用说明] |

---
| 2026-12-13 | archive-docs-sync | spec | 归档收尾新增 docs 对账（轻量幂等，只核命令数/测试规模/清单/新增条目）+ 写入面九条逐条列举 + 批量归档批后单点 [含测试/使用说明] |

---
| 2026-12-13 | doctor-docs-drift | doctor | `iagent doctor` 新增 docs 检查面：只读比对文档机械事实（命令数/测试文件数/模板数），检出漂移报 docs-fact-drift [含测试/使用说明] |
| 2026-12-13 | improve-proposal-apply-pipeline | pipeline | propose/apply 管线优化：`.iagent` 的 apply 配置段、`instructions apply` 结构化 taskList + 确定性 batchPlan、变更级不测清单、内审职责收敛与阈值插值、design 触发收紧、条件多 agent 派发 [含测试/使用说明] |

---
| 2026-12-13 | lessons-out-of-iagent | lessons | 教训库落点由 `.iagent/lessons/`（被 gitignore）迁至 `docs/lessons/`（入库可分发）+ 一次性迁移 + 过渡期读取回退 [含测试/使用说明] |
| 2026-12-14 | add-web-ui-verification | test | `iagent_test` 新增第三个测试层级「UI 自动操作层」（经 ego lite 的 `ego-browser` 执行页面操作并产出逐条证据，`testGate.uiVerification` 缺省关闭）+ `iagent_project_init` Step 0.5 ego lite 环境检查与安装确认门 + 依赖报告 ego lite 检测行 [含测试/使用说明] |
| 2026-12-29 | worktree-branch-isolation | spec | 分支隔离升级为 worktree 全流程隔离：内核/CLI/模板接入，归档默认自动合并移除 [含测试/使用说明] |
| 2026-12-29 | codegraph-state-cleanup | codegraph | CodeGraph 任务后状态归还与陈旧锁产物清理 [含测试/使用说明] |
| 2026-12-29 | enhance-review-stack-adaptation | templates | 审查能力接入技术栈审查档案与设计阶段深化：栈附加检查项 / review 规则基线 / 探索与提案设计审查按适用性与技术栈适配 [含测试/使用说明] |
| 2026-12-29 | improve-explore-impl-detail | templates | 增强 explore/debug/update 等技能 grill-with-docs 探索分析：三层镜头与功能实现细节捕获 [含测试] |
| 2026-12-29 | improve-explore-analysis | templates | 优化 explore 探索分析：中英文关键词统一、深度分级、查询复用与产物自检 [含测试] |
| 2026-12-29 | improve-explore-analysis-followup | templates | 统一 grill 批量口径、增强产物自检并消费深度分级 [含测试] |
| 2026-12-29 | improve-explore-analysis-refine | templates | 消歧 Pending 语义、统一 CodeGraph 主通道口径并新增类目分析清单 [含测试] |
| 2026-12-29 | improve-explore-analysis-refine2 | templates | 统一复用/深度分级口径、多项目主通道探测、决策证据链并拆分探索协议 [含测试] |

---

## 模块统计

| 模块 | 归档数 | 变更列表 |
|------|-------|---------|
| config | 1 | align-config-rules (2026-12-07) |
| doctor | 2 | doctor-orphans-and-docs-alignment (2026-12-07), doctor-docs-drift (2026-12-13) |
| spec | 4 | simplify-spec-update (2026-12-09), divergence-spec-fix (2026-12-12), archive-docs-sync (2026-12-13), worktree-branch-isolation (2026-12-29) |
| skills | 4 | skill-distill-coverage (2026-12-10), skill-divergence-integrate (2026-12-10), add-skill-distill-selfcheck (2026-12-12), project-init-skill-consistency (2026-12-13) |
| templates | 9 | add-lesson-capture (2026-12-10), upgrade-review-multistage-dimensions (2026-12-12), skill-size-budget-relax (2026-12-13), enhance-review-stack-adaptation (2026-12-29), improve-explore-impl-detail (2026-12-29), improve-explore-analysis (2026-12-29), improve-explore-analysis-followup (2026-12-29), improve-explore-analysis-refine (2026-12-29), improve-explore-analysis-refine2 (2026-12-29) |
| test | 1 | add-web-ui-verification (2026-12-14) |
| codegraph | 2 | harden-codegraph-lock-recovery (2026-12-12), codegraph-state-cleanup (2026-12-29) |
| lessons | 1 | lessons-out-of-iagent (2026-12-13) |
| pipeline | 1 | improve-proposal-apply-pipeline (2026-12-13) |

---

*更新时间: 2026-12-29*
