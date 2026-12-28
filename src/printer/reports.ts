import type { Program } from "@program/rows/program";
import { optionalPayload } from "@program/types/type-contents";
import { kindInt32, kindString } from "@types/domains/domains";
import type { TypeId } from "@types/rows/type-rows";
import { fieldAt } from "../layout/class.js";
import { armTag } from "../layout/union.js";
import type { Reports } from "../selection/reports.js";
import type { Adapter } from "../tree/binding.js";
import type { Symbols } from "./types.js";

// Translate the selected kind ordinal directly to its closed arm tag.
// A present text or integer has a tag even for "" and zero.
function nativeCode(lines: mut<string[]>, program: Program, id: TypeId, name: string): void {
    lines.add(`            ${name} native = default;`);
    for (let i: uint32 = 0; i < program.types.memberCount(id); i += 1) {
        const arm = program.types.member(id, i);
        const kind = program.types.kind(arm);
        if (!kind.same(kindInt32) && !kind.same(kindString)) continue;
        const source = kind.same(kindInt32) ? "number" : "code";
        const tag = armTag(program, arm);
        const data = `new ${name}.Payload { a${tag} = ${source}.Value }`;
        lines.add(`            if (${source}.HasValue) native = new ${name} { Tag = ${tag}U, Data = ${data} };`);
    }
}

function construct(lines: mut<string[]>, program: Program, symbols: Symbols, plan: Reports): void {
    const detail = optionalPayload(program, plan.detail);
    if (detail === null) throw new Error("Missing checked detail arm");
    const kind = symbols.product(fieldAt(program, detail, 0).type.position);
    const code = fieldAt(program, detail, 1).type;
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
        lines.add(`                ${i}U => ${armTag(program, plan.kinds[i])}U,`);
    }
    lines.add("                _ => throw new global::System.Diagnostics.UnreachableException()");
    lines.add("            };");
    nativeCode(lines, program, code, symbols.product(code.position));
    lines.add(`            var value = new ${symbols.product(detail.position)}();`);
    lines.add(`            value.${symbols.member(detail.position, 0)} = new ${kind} { Tag = tag, Data = new ${kind}.Payload() };`);
    lines.add(`            value.${symbols.member(detail.position, 1)} = native;`);
    lines.add(`            input = UnionLoan.Of(${armTag(program, detail)}U, Loan.Snapshot(value));`);
    lines.add("        }");
    lines.add(`        var report = M0.${symbols.method(plan.factory.position)}(message, place, input);`);
    lines.add(`        return new Fault(report.${symbols.member(plan.report.position, 0)}) { hostReport = new SavedReport(report) };`);
    lines.add("    }");
}

export function reportSource(program: Program, symbols: Symbols, adapters: Adapter[], plan: Reports | null): string {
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
            const field = symbols.member(plan.report.position, 2);
            lines.add("    private bool ordinaryOffered;");
            lines.add(`    internal ref bool Offered => ref (hostReport == null ? ref ordinaryOffered : ref hostReport.Value.${field});`);
        } else lines.add("    internal bool Offered;");
    }
    if (host && plan !== null) {
        const type = symbols.product(plan.report.position);
        lines.add(`    private sealed class SavedReport(${type} report) { internal ${type} Value = report; }`);
        lines.add("    private SavedReport? hostReport { get; init; }");
        construct(lines, program, symbols, plan);
    }
    if (detail && plan !== null) {
        const result = host ? `hostReport == null ? default : hostReport.Value.${symbols.member(plan.report.position, 3)}` : "default";
        lines.add(`    internal ${symbols.product(plan.detail.position)} Detail => ${result};`);
    }
    lines.add("}");
    return lines.join("\n") + "\n";
}
