# iagent Agent Contract —— CLI 与宿主 agent 的字段级协作契约

> 本文件是 **agent 调用 iagent CLI 的唯一权威契约**：`--json` 输出形状、诊断信封、exit code、诊断码目录、以及"何时调哪条命令"。
> 字段定义与发码源（`src/commands/*.ts` / `src/core/spec/*.ts`）一一对应；**改动任何 `--json` 形状必须同步本文件**。
> 对标 OpenSpec 2.3.0 `docs/agent-contract.md` 的契约方法论（本项目对应资产）。

---

## 1. 总则

1. **`--json` 模式 stdout 恰好一份 JSON**（2 空格缩进）；人类可读文案、警告 emoji（`⚠`）一律走 stderr 或非 `--json` 输出。
2. **成功 payload 不带 `status` 字段；错误路径输出单文档信封** `{ "status": [SpecDiagnostic, ...] }` 并 `exit 1`（见 §2）。
3. **键名风格**：workflow / spec 家族一律 camelCase（`changeName` / `changeRoot` / `isPlanningComplete`）。
4. **可选键省略而非 null**（少数历史形状逐条注明的除外，如 `sha256: null`）。
5. **只报不修**：所有诊断（含 `fix` 提示）均为只读发现；CLI 不执行任何修复动作。
6. **退出码**：

   | exit | 含义 |
   |---|---|
   | 0 | 成功（含"有 warning 但 valid=true"的健康发现） |
   | 1 | 校验失败 / 资源不存在 / 参数非法（`--json` 时以信封输出） |
   | 130 | 交互取消（预留，当前仅 `config` 交互路径） |

## 2. 诊断信封（单一源：`src/core/spec/diagnostics.ts`）

```ts
interface SpecDiagnostic {
    severity: 'error' | 'warning' | 'info';
    code: string;        // snake_case，目录见 §6
    message: string;
    filePath?: string;   // 相关文件（相对项目根，正斜杠）
    line?: number;       // 1-based
    fix?: string;        // 一句话可粘贴修复命令（可选）
}
interface DiagnosticEnvelope { status: SpecDiagnostic[]; }
```

- **payload 内诊断**（如 `validate --json` 的 `diagnostics[]`）与信封共用 `SpecDiagnostic` 形状（历史字段 `filePath`/`line` 在 payload 内为必填，信封内可选）。
- **agent 分流规则**：收到信封 → 按 `code` 查 §5；`fix` 存在且用户同意后由 agent 执行，CLI 自身永不自动执行。

## 3. 逐命令 `--json` 形状

### 3.1 `iagent spec` 组

| 命令 | 成功形状 | 失败 |
|---|---|---|
| `new <name> --json` | `{ changeName, changeDir, metadataPath }` | 非法名 / 已存在 → 非零 + stderr 文本 |
| `status --change <n> --json` | `ChangeStatusResult`：`{ changeName, changeRoot, artifacts[{id,status,path,...}], applyRequires[], isPlanningComplete, planningHome, artifactPaths, nextSteps[{command,sentence}], editBoundary{allowedEditRoots,constraints}, warnings[] }`（`status ∈ done\|ready\|blocked\|invalid\|optional\|skipped\|conflict`） | 变更不存在 → 信封 `missing-change`（`fix: iagent spec new <n>`），exit 1 |
| `status --all --json` / 无参 | `{ changes: ChangeStatusResult[], root, warnings[] }`；无活跃变更 → `{ changes: [], root }` exit 0 | — |
| `fingerprint --change <n> --json` | `{ changeName, changeRoot, fingerprint, artifacts[{path,size,sha256}] }` | 变更不存在 → 非零 |
| `migrate --change <n> --from-json --json` | `{ changeName, changeDir, created, sourceFiles, deletedLegacy, warnings[] }` | 缺 `--from-json` / 目标已存在 → 非零（迁移失败自动回滚删除） |
| `validate --change <n> [--partial\|--ready\|--conformance] --json` | `{ changeName, changeRoot, mode:'strict'\|'partial'\|'ready', artifactId, valid, diagnostics[], checks?[{id,label,status,skipReason?}], skipped?[], legacyWarnings?[] }` | `--ready` 与 `--partial` 同开 → `conflicting-validate-modes` 非零；`valid=false` → exit 1 |
| `conformance --change <n> [--strict] --json` | `{ changeName, changeRoot, mode:'report'\|'strict', valid, matrix[], findings[], notices[], requirements, scenarios }` | `--strict` 且 invalid → exit 1 |
| `instructions <id> --change <n> --json` | `ArtifactInstructions`：`{ changeName, artifactId, schemaName, changeDir, outputPath, resolvedOutputPath, description, instruction, template, dependencies[{id,done,optional,path,description}], unlocks[], partialArtifact{expectedPattern,existing[],partial} }`；`specs` 附 `skipped/conflict/warning` | 未知 id → 抛错列出全部合法 id，非零 |
| `instructions apply --change <n> --json` | `ApplyInstructionsResult`：`{ changeName, changeRoot, contextFiles{proposal,specs,design,tasks}, progress{total,complete,remaining}, taskList[{text,checked,indent}], instruction{state:'blocked'\|'ready'\|'all_done',text,missingDeps?}, artifacts[], applyRequires[], isPlanningComplete, planningHome, artifactPaths }` | 变更不存在 → 抛错"变更不存在"，非零（stderr，不输出 JSON 主体） |
| `archive <name> [--yes] --json` | 无 `--yes`（预览）：`{ changeName, changeRoot, targetPath, artifactsIncomplete[], tasksRemaining, warnings[], confirmed:false }` exit 1；有 `--yes`：`{ changeName, archivedPath, archived:true }` | 变更不存在 → 抛错，非零 |
| `sync --change <n> [--dry-run] --json` | `{ changeName, dryRun, ok, totals{added,modified,removed,renamed}, changedFiles[], diagnostics[], results[{capability,targetPath,targetExists,status:'applied'\|'in-sync'\|'would-apply'\|'failed',counts,diagnostics[],unaccountedContent[],noRequirementBlocks}] }`（filePath / targetPath / changedFiles 均为**项目相对 posix**） | 变更不存在 → 信封 `missing-change` exit 1；任一 capability error → `ok=false`、**一个字节不写**、exit 1 |
| `retire --change <n> [--dry-run] --json` | `{ changeName, authorized, dryRun, candidates[{capability,specPath,authorized,requirementCount}], retired[], skipped[{capability,reason}] }`（**仅显式授权**：未声明 `retire_capabilities: true` 时只列候选不删除；主规格非空拒绝退休；目标须在 `openspec/specs/` 内） | 变更不存在 → 信封 `missing-change` exit 1 |
| `render <type> --change <n>` | 兼容提示（无 JSON 输出；tasks.md 已是唯一真源，不写文件） | 非法 type → 非零 |
| `sidecar init --change <n> [--type] --json` | `{ changeName, changeDir, created[] }` | 非法 type → 信封 `invalid-sidecar-type` exit 1；创建失败 → 信封 `sidecar-init-failed` exit 1 |

> **约定（逐步归一）**：新/改命令的错误路径一律走 §2 信封；存量 `{ error }` 形状（如 `instructions` 抛错路径的文本）在后续批次归一。

### 3.2 `iagent rules` / `iagent skills` / `iagent git`

| 命令 | 成功形状 |
|---|---|
| `rules [--json] [--type <t>]` | `{ sources: [{path,kind:'config'\|'rule-file'\|'claude-md'\|'agents-md',exists,bytes,sha256\|null,lines,rules?}], classification?{type,always[],phase[],onDemand[],fallback,fallbackReason?}, classifications?[] }`（单 `--type` → `classification`；多类型 → `classifications`） |
| `skills [--json] [--phase <p>] [--scope <s>] [--dimension <d>]` | `ProjectSkillsOutput`（`src/core/project-skills.ts:108`）：`{ groups, coverage? }` —— 技能条目（含可选 `dimension`）+ 完整性校验 + 覆盖复核（`projectType` / `expected` / `missing` / `notApplicable` / `legacy`，无筛选时输出）；`--json` 是项目技能枚举、完整性校验与维度覆盖复核的**单一来源**；非法 `--dimension` → exit 1 |
| `git status --json` | `{ installed, version?, isRepo, parentRepo, installers[{name,display}] }`（纯只读） |
| `git init --json` | `{ action:'created'\|'skipped'\|'failed', reason? }`（幂等） |
| `git branch --json` | `{ action:'created'\|'reused'\|'skipped'\|'deleted'\|'failed', branch, baseBranch?, reason? }` |
| `git merge --json` | `{ ok, merged, conflicts[], detail? }` |

| `doctor --json` | `{ projectRoot, findings[{area,severity,code,message,fix?,path?}], summary{error,warning,info,ok}, ok }`（**只报不修**：不改任何文件；`ok=false` 仅当有 error，exit 1） |
### 3.3 `iagent lessons` 组（教训库）

| 命令 | 成功形状 | 失败 |
|---|---|---|
| `lessons add --topic <t> --title <s> [--symptom] [--root-cause] [--fix] [--evidence] [--applies] [--scope] [--status] [--found-in] [--change] [--json]` | `{ lessonId, topic, path, fingerprint, outcome:'added'\|'duplicate', pendingMerge[], warnings[] }` | 非法 topic → 信封 `invalid-lesson-topic` exit 1；非法类型 → `invalid-lesson-type`；非法状态 → `invalid-lesson-status`；写盘失败 → 输出 `warnings` 且 exit 1（仅本命令） |
| `lessons list --json [--type <id>] [--scope <glob>] [--topic] [--include-inactive]` | `{ lessons[{id,topic,title,symptom,rootCause,fix,evidence,applies,appliesTypes[],appliesScope,foundIn,status,supersessionOf\|null}], topics[], truncated, warnings[] }`（库不存在 → `{lessons:[],topics:[],truncated:false,warnings:[]}` exit 0；单次 ≤50 条） | 非法 type / topic → 信封 exit 1 |
| `lessons verify --json [--topic <t>]` | `{ topics[], total, lessons[], diagnostics[{severity,code,message,filePath?,line?}], summary{active,pendingMerge,superseded,withoutEvidence} }`（**只报不修**；全部 warning / info 级，exit 0） | 非法 topic → 信封 exit 1 |

教训库位置：`.iagent/lessons/<topic>.md`（topic 为 kebab-case）。教训条目是**运行期实然反馈**，与 `.iagent/rules/*.md`（事前约束）、`.iagent/skills/*.md`（人写规范）、`openspec/specs/<cap>/explorations.md`（探索期记忆）语义分离。

## 4. 协作流程：何时调哪条命令

```text
写制品前    → instructions <artifact> --json      （拿 template + dependencies + unlocks；partialArtifact.partial=true 先补齐）
起草中每次  → validate --change <n> --partial     （逐制品结构校验，不因缺制品判失败）
定稿终检    → validate --ready → validate（strict）→ conformance --strict
              （固定顺序 partial → ready → strict → handoff 包，MUST NOT 重排）
进入实现前  → instructions apply --json           （state=ready 且 isPlanningComplete=true 才推进）
实现完成    → conformance --json                  （报告落盘 pipeline 工作区）
归档前      → sync --change <n> --dry-run --json  （确定性预检：会拒绝的 delta 此刻暴露）
            → sync --change <n> --json            （执行 delta→主规格合并，幂等可重放）
            → archive <name> --json（预览）→ archive --yes
状态问询    → status --change <n> --json          （first ready = 下一个制品；含 nextSteps / editBoundary）
```

- **规划边界**：propose / validate / instructions 为只读或规划写入；**MUST NOT** 由此触发代码写操作。
- **root 约定**：全部命令以 cwd 为项目根，作用点恒为 `<cwd>/openspec/`；**agent MUST NOT 在非目标仓库把 `openspec/` 当副作用建出来**（先 `status` 确认，缺失时问用户是否 `spec new`）。

## 5. 诊断码目录（snake_case，持续登记）

| code | 严重级别 | 触发命令 | fix 示例 |
|---|---|---|---|
| `missing-change` | error | status / （validate 走 payload `missing-change`） | `iagent spec new <name>` |
| `invalid-sidecar-type` | error | sidecar init | `--type all` |
| `sidecar-init-failed` | error | sidecar init | 检查文件系统权限 |
| `conflicting-validate-modes` | error | validate | 二选一：`--ready` 或 `--partial` |
| `missing-section` 等结构码 | error/warning | validate payload `diagnostics[]` | 按 `filePath:line` 补章节 |
| `requirement-without-task` / `untested-scenario` / `missing-implementation-evidence` / `rules-not-read` | finding | conformance `findings[]` | 补任务 / 补测试 / 读规则 |
| `impact-handoff-missing` | error（新变更） | validate --ready 第 5 判定（影响承接） | 在 proposal `## Impact` 下补 `### Impact Analysis` 或 `### 直接影响的文件` 条目 |
| `capability-without-spec` / `spec-without-capability` | error | validate --ready 第 4 判定 | proposal 与 `specs/<capability>/` 双向对齐 |
| `invalid-lesson-topic` | error | lessons add / list / verify | 改用 kebab-case（如 `template-generation`） |
| `invalid-lesson-type` | error | lessons add / list | 改用合法技能类型或 `*` |
| `invalid-lesson-status` | error | lessons add | 改用 `active` / `待合并` / `superseded` |
| `lesson-without-evidence` | warning | lessons verify / doctor | 补 `--evidence`（无证据条目只作参考） |
| `pending-merge` | warning | lessons verify / doctor | 人工裁决同指纹条目后改其状态 |
| `dangling-supersession` | warning | lessons verify / doctor | 修正 `状态` 中指向的条目 id |
| `supersession-cycle` | warning | lessons verify / doctor | 打破取代环（取代链必须无环） |
| `oversized-topic` | warning | lessons verify / doctor | 将 topic 拆分为更细的主题 |
| `possible-rule-duplicate` | warning | lessons verify / doctor | 确认该条目是否应留在教训库而非 `rules/*.md` |

### 5.1 `spec sync` 诊断码（确定性合并内核，单一源 `src/core/spec/specs-apply.ts`）

| code | 级别 | 含义 |
|---|---|---|
| `no-delta-specs` | error | 变更下无 `specs/<capability>/spec.md` |
| `no-operations` | error | delta 未解析出任何四类操作 |
| `unpaired-rename` | error | RENAMED 的 FROM/TO 未配对（不猜配对） |
| `orphan-in-delta-like-section` | error | requirement 块位于非四段的 `* Requirements` 段下 |
| `orphan-outside-delta` | warning | requirement 块位于 delta 段外，未被应用 |
| `frontmatter-ignored` / `unapplied-content` | warning | frontmatter / 段前散文不带入主规格 |
| `dup-added` / `dup-modified` / `dup-removed` / `dup-rename-from` / `dup-rename-to` | error | 段内重名 |
| `conflict-cross-section` / `conflict-renamed-removed` / `conflict-added-rename-to` / `modified-references-from` | error | 跨段冲突 |
| `target-missing-modified-renamed` | error | 新规格只允许 ADDED |
| `removed-on-new-spec` | warning | 新规格的 REMOVED 被忽略 |
| `target-structurally-invalid` | error | 主规格混入 delta 头 / requirement 头在 `## Requirements` 外 / 段内重名 |
| `rename-source-missing` / `rename-source-near-miss` / `rename-target-exists` / `rename-target-near-miss` | error | 改名源/目标问题（near-miss = 仅大小写或空白不同） |
| `removed-missing-near-miss` | error | REMOVED 名拼写不精确（near-miss） |
| `removed-already-synced` | warning | REMOVED 源已不存在，视为已删除（early-sync） |
| `modified-not-found` / `modified-header-mismatch` | error | MODIFIED 必须命中已有块，且不新建 |
| `modified-scenario-drift` | error | MODIFIED 丢了主规格已有场景（多重集比较） |
| `added-conflict` / `added-near-miss` | error | ADDED 同名不同内容 / 仅大小写空白不同 |
| `no-requirement-blocks` | info | 合并后无 requirement 块（退休候选信号） |
| `target-changed` | error | 同步期间主规格被外部修改 → 中止（不写盘） |
| `purpose-conflict` / `purpose-too-brief` | warning | 携带 Purpose 与主规格冲突 / 少于 50 字符 |

**early-sync 幂等**：ADDED 同内容 / REMOVED 源不存在 / RENAMED 源缺失目标在 / MODIFIED 内容相等 → no-op 不计数；`totals` 全 0 即 `in-sync`，不写文件。


> 新增诊断码必须：① snake_case；② 在本表登记；③ `--json` 输出走 §2 `SpecDiagnostic`。

## 6. 变更元数据与状态语义（速查）

- **`.openspec.yaml`**：`schema` / `created` / `goal`（`skip_specs` 语义见 `spec status`）。
- **制品状态**：`done`（文件存在）/ `ready`（依赖满足）/ `blocked`（缺依赖，见 `missingDeps`）/ `invalid` / `optional`（可选依赖缺失）/ `skipped`（skip_specs）/ `conflict`（skip_specs 与实际文件并存）。
- **就绪门五判定**（固定顺序，`src/core/spec/validation/readiness.ts`）：`structure → coverage → anchors → capabilities → divergence`；第 5 判定 `id` 为 `divergence`（历史字面量）、语义为**影响承接**（proposal `## Impact` 下存在非占位承接内容），不读 `exploration.md`；`skipped` 不计失败不进分母；存量变更（`created` 早于 `READINESS_EFFECTIVE_DATE`）缺项降级 WARN。详见 [impact-handoff.md](impact-handoff.md)。
- **指纹**：`sourceFingerprint` 覆盖 proposal + design(可选) + `specs/**` + tasks（不含 exploration / attachments / `.openspec.yaml`），算法见 `src/core/spec/fingerprint.ts`。
