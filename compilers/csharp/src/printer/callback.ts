import { Type } from "../tree/type.js";
import { returned, converted } from "./native.js";
import { DelegateCall, Transport } from "../tree/binding.js";
import type { Dispatch, Tree } from "../tree/tree.js";

function managed(keyword: string): string {
    return keyword === "global::Tsonic.Runtime.Text" ? "string" : keyword;
}

function invocation(lines: mut<string[]>, row: Dispatch): void {
    let signature: string[] = [];
    let values: string[] = ["binding"];
    for (let i: uint32 = 0; i < row.inputs.count; i += 1) {
        const input = row.inputs[i];
        const armIndex = row.optionalTexts.get(i);
        if (armIndex !== null) {
            signature.add(`string? a${i}`);
            values.add(
                `a${i} == null ? default(global::Tsonic.Runtime.UnionLoan) : global::Tsonic.Runtime.UnionLoan.Of(${armIndex}U, global::Tsonic.Runtime.Loan.Snapshot(t${i}))`,
            );
            continue;
        }
        signature.add(`${managed(input.type.keyword)} a${i}`);
        const name = input.type.keyword === "global::Tsonic.Runtime.Text" ? `t${i}` : `a${i}`;
        values.add(
            row.kept.has(i) && input.mode !== "" ? `global::Tsonic.Runtime.Loan.Snapshot(${name})` : input.mode + name,
        );
    }
    lines.add(`        internal ${managed(row.result.keyword)} Invoke(${signature.join(", ")}) {`);
    lines.add("            Enter();");
    lines.add("            try {");
    for (let i: uint32 = 0; i < row.inputs.count; i += 1) {
        const input = row.inputs[i];
        const optional = row.optionalTexts.has(i);
        if (input.type.keyword !== "global::Tsonic.Runtime.Text" && !optional) {
            continue;
        }
        const prefix = optional ? `a${i} == null ? default : ` : "";
        lines.add(`                var t${i} = ${prefix}global::Tsonic.Runtime.Text.Import(a${i});`);
    }
    const method = row.slot === null ? `D${row.id}` : `I${row.id}_0`;
    const call = `${method}(${values.join(", ")})`;
    if (row.result.keyword === "global::Tsonic.Runtime.Text") {
        lines.add(`                var result = ${call};`);
        lines.add("                return global::Tsonic.Runtime.Text.Export(result);");
    } else {
        lines.add(`                ${row.result.keyword === "void" ? "" : "return "}${call};`);
    }
    lines.add("            } finally { Leave(); }");
    lines.add("        }");
}

export function callbacks(groups: mut<string[][]>, tree: Tree): void {
    let ids = new Set<uint32>();
    for (const adapter of tree.adapters) {
        for (const slot of adapter.inputs) {
            const id = slot.callback;
            if (
                id !== null &&
                adapter.access !== "runtime" &&
                slot.conversion !== "Receiver" &&
                slot.conversion !== "Fresh"
            ) {
                ids.add(id);
            }
        }
    }
    let emitted = new Set<uint32>();
    for (const adapter of tree.adapters) {
        for (const call of adapter.delegates) {
            if (!emitted.add(call.id)) {
                continue;
            }
            for (const input of call.inputs) {
                const id = input.callback;
                if (id !== null) {
                    ids.add(id);
                }
            }
            let lines: string[] = [];
            receive(lines, call, false);
            groups.add(move(lines));
        }
    }
    for (const row of tree.dispatches) {
        const host = tree.hosts.get(row.id);
        if (host !== null && emitted.add(row.id)) {
            let body: string[] = [];
            const result = new Transport(row.result, row.result, 0, managed(row.result.keyword));
            let call = new DelegateCall(row.id, host.native, result);
            for (const arg of row.inputs) {
                const armIndex = row.optionalTexts.get(call.inputs.count);
                const part = armIndex === null ? arg.type : new Type("global::Tsonic.Runtime.Text");
                let input = new Transport(arg.type, part, armIndex ?? 0, managed(part.keyword));
                input.mode = arg.mode;
                call.inputs.add(input);
            }
            receive(body, call, row.slot !== null);
            groups.add(move(body));
        }
        if ((row.slot !== null && row.slot !== 0) || !ids.has(row.id)) {
            continue;
        }
        let lines: string[] = [];
        lines.add(
            `    private sealed class Callback${row.id}(global::Tsonic.Runtime.Binding value, bool owns) : global::Tsonic.Runtime.CallbackOwner(value, owns) {`,
        );
        invocation(lines, row);
        lines.add("    }");
        groups.add(move(lines));
    }
}

function receive(lines: mut<string[]>, call: DelegateCall, consumes: boolean): void {
    let signature: string[] = ["global::Tsonic.Runtime.Binding target"];
    let values: string[] = [];
    let prepare: string[] = [];
    let releases: string[] = [];
    if (consumes) {
        releases.add("target.End();");
    }
    for (let i: uint32 = 0; i < call.inputs.count; i += 1) {
        const input = call.inputs[i];
        signature.add(`${input.mode}${input.type.keyword} a${i}`);
        const id = input.callback;
        if (id === null) {
            values.add(converted(input, `a${i}`));
        } else {
            const prefix = input.retained ? "" : "using ";
            const value = input.retained ? `a${i}.Take()` : `a${i}`;
            prepare.add(`${prefix}var cb${i} = new Callback${id}(${value}, ${input.retained});`);
            values.add(`new ${input.native}(cb${i}.Invoke)`);
        }
        if (input.type.storage() && input.mode === "") {
            releases.add(`a${i}.End();`);
        }
    }
    const output = call.result.type.keyword;
    lines.add(`    private static ${output} InvokeDelegate${call.id}(${signature.join(", ")}) {`);
    lines.add("        try {");
    for (const step of prepare) {
        lines.add("            " + step);
    }
    const invoke = `target.Function<${call.type}>()(${values.join(", ")})`;
    const expression = returned(call.result, invoke);
    lines.add(`            ${output === "void" ? "" : "return "}${expression};`);
    lines.add(
        "        } catch (global::System.Exception e) when (e is not global::Tsonic.Runtime.Fault && global::Tsonic.Runtime.Fault.Capture(e, out var savedFault)) {",
    );
    lines.add("            throw savedFault;");
    lines.add("        }");
    if (releases.count !== 0) {
        lines.add("        finally {");
        for (let i = releases.count; i !== 0; i -= 1) {
            lines.add("            " + releases[i - 1]);
        }
        lines.add("        }");
    }
    lines.add("    }");
}
