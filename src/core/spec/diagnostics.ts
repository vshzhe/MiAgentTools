/**
 * spec 命令统一诊断信封（单一源）。
 *
 * 契约（详见 docs/agent-contract.md）：
 *   - 诊断码 `code` 统一 snake_case，目录见 agent-contract.md §诊断码；
 *   - `fix` 为一句话可粘贴命令（可选），只报不修；
 *   - 错误路径（命令无法产出 payload 时）输出单文档 `{ status: SpecDiagnostic[] }` 并 exit 1；
 *   - 成功 payload 内的 `diagnostics[]` 与此共用 `SpecDiagnostic` 形状。
 */

/** spec 诊断严重级别（与 artifact-model 的 DiagnosticSeverity 对齐，另收 info 用于提示） */
export type SpecDiagnosticSeverity = 'error' | 'warning' | 'info';

/** 统一诊断条目 */
export interface SpecDiagnostic {
    severity: SpecDiagnosticSeverity;
    /** snake_case 诊断码（如 missing-change / invalid-sidecar-type） */
    code: string;
    message: string;
    /** 相关文件路径（可选） */
    filePath?: string;
    /** 相关行号（可选，1-based） */
    line?: number;
    /** 一句话可粘贴修复命令（可选，只报不修） */
    fix?: string;
}

/** 错误路径单文档信封：payload 缺失时的统一错误形状 */
export interface DiagnosticEnvelope {
    status: SpecDiagnostic[];
}

/** 构造 error 诊断条目 */
export function errorDiagnostic(code: string, message: string, extra: Omit<SpecDiagnostic, 'severity' | 'code' | 'message'> = {}): SpecDiagnostic {
    return { severity: 'error', code, message, ...extra };
}

/** 构造错误路径单文档信封（stdout 恰好一份 JSON，exit 1） */
export function diagnosticEnvelope(diags: SpecDiagnostic[]): DiagnosticEnvelope {
    return { status: diags };
}

/** 序列化信封（2 空格缩进，与其余 --json 输出一致） */
export function renderDiagnosticEnvelope(diags: SpecDiagnostic[]): string {
    return JSON.stringify(diagnosticEnvelope(diags), null, 2);
}
