import type { Adapter, ReportBinding } from "../../tree/binding.js";
import type { Symbols } from "../types.js";

// Translate the selected kind ordinal directly to its closed arm tag.
// A present text or integer has a tag even for "" and zero.
function nativeCode(lines: mut<string[]>, plan: ReportBinding, name: string): void {
    lines.add(`            ${name} native = default;`);
    for (const arm of plan.arms) {
        const source = arm.number ? "number" : "code";
        const tag = arm.position;
        const data = `new ${name}.Payload { a${tag} = ${source}.Value }`;
        lines.add(`            if (${source}.HasValue) native = new ${name} { Tag = ${tag}U, Data = ${data} };`);
    }
}

function construct(lines: mut<string[]>, symbols: Symbols, plan: ReportBinding): void {
    const kind = symbols.product(plan.category);
    lines.add("    internal static Fault Host(uint? ordinal, int? number, Text? code, Text message, Text place)");
    lines.add("    {");
    lines.add(`        if (ordinal >= ${plan.kinds.count}U || (!ordinal.HasValue && (number.HasValue || code.HasValue)) ||`);
    lines.add("            (number.HasValue && code.HasValue))");
    lines.add('            global::System.Environment.FailFast("Invalid foreign failure detail");');
    lines.add("        UnionLoan input = default;");
    lines.add("        if (ordinal.HasValue)");
    lines.add("        {");
    lines.add("            uint tag = ordinal.Value switch");
    lines.add("            {");
    for (let i: uint32 = 0; i < plan.kinds.count; i += 1) {
        lines.add(`                ${i}U => ${plan.kinds[i]}U,`);
    }
    lines.add("                _ => throw new global::System.Diagnostics.UnreachableException()");
    lines.add("            };");
    nativeCode(lines, plan, symbols.product(plan.native));
    lines.add(`            var value = new ${symbols.product(plan.payload)}();`);
    lines.add(`            value.${symbols.member(plan.payload, 0)} = new ${kind} { Tag = tag, Data = new ${kind}.Payload() };`);
    lines.add(`            value.${symbols.member(plan.payload, 1)} = native;`);
    lines.add(`            input = UnionLoan.Of(${plan.payloadArm}U, Loan.Snapshot(value));`);
    lines.add("        }");
    lines.add(`        var report = M0.${symbols.method(plan.factory)}(message, place, input);`);
    lines.add(`        return new Fault(report.${symbols.member(plan.report, 0)}) { hostReport = new SavedReport(report) };`);
    lines.add("    }");
}

export function reportSource(symbols: Symbols, adapters: Adapter[], plan: ReportBinding | null): string {
    let host = false;
    let detail = false;
    let claim = false;
    for (const row of adapters) {
        if (row.access !== "runtime") continue;
        if (row.name === "failure.host") host = true;
        if (row.name === "failure.detail") detail = true;
        if (row.name === "failure.claim") claim = true;
    }
    if (!host && !detail && !claim) return "";
    let lines: string[] = ["namespace Tsonic.Generated;", "internal sealed partial class Fault", "{"];
    if (claim) {
        if (host && plan !== null) {
            const field = symbols.member(plan.report, 2);
            lines.add("    private bool ordinaryOffered;");
            lines.add(`    internal ref bool Offered => ref (hostReport == null ? ref ordinaryOffered : ref hostReport.Value.${field});`);
        } else lines.add("    internal bool Offered;");
    }
    if (host && plan !== null) {
        const type = symbols.product(plan.report);
        lines.add(`    private sealed class SavedReport(${type} report) { internal ${type} Value = report; }`);
        lines.add("    private SavedReport? hostReport { get; init; }");
        construct(lines, symbols, plan);
    }
    if (detail && plan !== null) {
        const result = host ? `hostReport == null ? default : hostReport.Value.${symbols.member(plan.report, 3)}` : "default";
        lines.add(`    internal ${symbols.product(plan.detail)} Detail => ${result};`);
    }
    lines.add("}");
    return lines.join("\n") + "\n";
}
