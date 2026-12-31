import type { Symbols } from "./types.js";
import { Type } from "../tree/type.js";
import { returned, converted } from "./native.js";
import { DelegateCall, Transport } from "../tree/binding.js";
import type { Dispatch, Tree } from "../tree/tree.js";

function managed(keyword: string): string {
    return keyword === "global::Tsonic.Runtime.Text" ? "string" : keyword;
}

function invocation(lines: mut<string[]>, row: Dispatch, entry: string): void {
    let signature: string[] = [];
    if (!entry.isEmpty()) {
        signature.push(entry + " executor");
    }
    let values: string[] = [];
    if (!row.executor.isEmpty()) {
        values.push("executor");
    }
    values.push("binding");
    for (let i: uint32 = 0; i < row.inputs.len(); i += 1) {
        const input = row.inputs[i];
        const armIndex = row.optionalTexts.get(i);
        if (armIndex !== null) {
            signature.push(`string? a${i}`);
            values.push(
                `a${i} == null ? default(global::Tsonic.Runtime.UnionLoan) : global::Tsonic.Runtime.UnionLoan.Of(${armIndex}U, global::Tsonic.Runtime.Loan.Snapshot(t${i}))`,
            );
            continue;
        }
        signature.push(`${managed(input.type.keyword)} a${i}`);
        const name = input.type.keyword === "global::Tsonic.Runtime.Text" ? `t${i}` : `a${i}`;
        values.push(
            row.kept.contains(i) && input.mode !== ""
                ? `global::Tsonic.Runtime.Loan.Snapshot(${name})`
                : input.mode + name,
        );
    }
    lines.push(`        internal ${managed(row.result.keyword)} Invoke(${signature.join(", ")}) {`);
    lines.push("            Enter();");
    lines.push("            try {");
    for (let i: uint32 = 0; i < row.inputs.len(); i += 1) {
        const input = row.inputs[i];
        const optional = row.optionalTexts.containsKey(i);
        if (input.type.keyword !== "global::Tsonic.Runtime.Text" && !optional) {
            continue;
        }
        const prefix = optional ? `a${i} == null ? default : ` : "";
        lines.push(`                var t${i} = ${prefix}global::Tsonic.Runtime.Text.Import(a${i});`);
    }
    const method = row.slot === null ? `D${row.id}` : `I${row.id}_0`;
    const call = `${method}(${values.join(", ")})`;
    if (row.result.keyword === "global::Tsonic.Runtime.Text") {
        lines.push(`                var result = ${call};`);
        lines.push("                return global::Tsonic.Runtime.Text.Export(result);");
    } else {
        lines.push(`                ${row.result.keyword === "void" ? "" : "return "}${call};`);
    }
    lines.push("            } finally { Leave(); }");
    lines.push("        }");
}

export function callbacks(symbols: Symbols, groups: mut<string[][]>, tree: Tree, workers: mut<Set<uint32>>): void {
    let ids = new Set<uint32>();
    let jobs = new Set<uint32>();
    let entries = new Map<uint32, string>();
    let callers = new Map<uint32, string>();
    for (const row of tree.dispatches) {
        if ((row.slot === null || row.slot === 0) && !row.executor.isEmpty()) {
            callers.set(row.id, row.executor);
        }
    }
    for (const adapter of tree.adapters) {
        for (const slot of adapter.inputs) {
            const id = slot.callback;
            if (id !== null && (slot.fresh || slot.conversion === "Receiver")) {
                workers.insert(id);
            }
            if (
                id !== null &&
                adapter.access !== "runtime" &&
                slot.conversion !== "Receiver" &&
                slot.conversion !== "Fresh"
            ) {
                if (slot.fresh) {
                    jobs.insert(id);
                } else if (slot.entry.isEmpty()) {
                    ids.insert(id);
                } else {
                    entries.set(id, slot.entry);
                }
            }
        }
    }
    let emitted = new Set<uint32>();
    for (const adapter of tree.adapters) {
        for (const call of adapter.delegates) {
            if (!emitted.insert(call.id)) {
                continue;
            }
            for (const input of call.inputs) {
                const id = input.callback;
                if (id !== null) {
                    ids.insert(id);
                }
            }
            let lines: string[] = [];
            receive(symbols, lines, call, false, callers);
            groups.push(move(lines));
        }
    }
    for (const row of tree.dispatches) {
        const host = tree.hosts.get(row.id);
        if (host !== null && emitted.insert(row.id)) {
            let body: string[] = [];
            const result = new Transport(row.result, row.result, 0, managed(row.result.keyword));
            let call = new DelegateCall(row.id, host.native, result);
            for (const arg of row.inputs) {
                const armIndex = row.optionalTexts.get(call.inputs.len());
                const part = armIndex === null ? arg.type : new Type("global::Tsonic.Runtime.Text");
                let input = new Transport(arg.type, part, armIndex ?? 0, managed(part.keyword));
                input.mode = arg.mode;
                call.inputs.push(input);
            }
            receive(symbols, body, call, row.slot !== null, callers);
            groups.push(move(body));
        }
        if (row.slot !== null && row.slot !== 0) {
            continue;
        }
        const entry = entries.get(row.id);
        if (entry !== null) {
            let receiver: string[] = [];
            receiver.push(
                `    private sealed class Entry${row.id}(global::Tsonic.Runtime.Binding value, bool owns) : global::Tsonic.Runtime.CallbackOwner(value, owns) {`,
            );
            invocation(receiver, row, entry);
            receiver.push("    }");
            groups.push(move(receiver));
        }
        if (jobs.contains(row.id)) {
            const method = row.slot === null ? `D${row.id}` : `I${row.id}_0`;
            groups.push([
                `    private sealed class Job${row.id}(global::Tsonic.Runtime.Binding value) {`,
                `        internal void Invoke() => ${method}(value);`,
                "    }",
            ]);
        }
        if (ids.contains(row.id)) {
            let lines: string[] = [];
            const caller = row.executor.isEmpty() ? "" : row.executor + " executor, ";
            lines.push(
                `    private sealed class Callback${row.id}(${caller}global::Tsonic.Runtime.Binding value, bool owns) : global::Tsonic.Runtime.CallbackOwner(value, owns) {`,
            );
            invocation(lines, row, "");
            lines.push("    }");
            groups.push(move(lines));
        }
    }
}

function receive(
    symbols: Symbols,
    lines: mut<string[]>,
    call: DelegateCall,
    consumes: boolean,
    callers: Map<uint32, string>,
): void {
    let signature: string[] = [];
    const executor = callers.get(call.id);
    if (executor !== null && call.inputs.len() !== 0) {
        signature.push(executor + " executor");
    }
    signature.push("global::Tsonic.Runtime.Binding target");
    let values: string[] = [];
    let prepare: string[] = [];
    let releases: string[] = [];
    if (consumes) {
        releases.push("target.End();");
    }
    for (let i: uint32 = 0; i < call.inputs.len(); i += 1) {
        const input = call.inputs[i];
        signature.push(`${input.mode}${input.type.keyword} a${i}`);
        const id = input.callback;
        if (id === null) {
            values.push(converted(symbols, input, `a${i}`));
        } else {
            const prefix = input.retained ? "" : "using ";
            const value = input.retained ? `a${i}.Take()` : `a${i}`;
            const caller = callers.containsKey(id) ? "executor, " : "";
            prepare.push(`${prefix}var cb${i} = new Callback${id}(${caller}${value}, ${input.retained});`);
            values.push(`new ${input.native}(cb${i}.Invoke)`);
        }
        if (input.type.storage() && input.mode === "") {
            releases.push(`a${i}${input.type.operation("End")};`);
        }
    }
    const output = call.result.type.keyword;
    lines.push(`    private static ${output} InvokeDelegate${call.id}(${signature.join(", ")}) {`);
    lines.push("        try {");
    for (const step of prepare) {
        lines.push("            " + step);
    }
    const invoke = `target.Function<${call.type}>()(${values.join(", ")})`;
    const expression = returned(symbols, call.result, invoke);
    lines.push(`            ${output === "void" ? "" : "return "}${expression};`);
    lines.push(
        "        } catch (global::System.Exception e) when (e is not global::Tsonic.Runtime.Fault && global::Tsonic.Runtime.Fault.Capture(e, out var savedFault)) {",
    );
    lines.push("            throw savedFault;");
    lines.push("        }");
    if (releases.len() !== 0) {
        lines.push("        finally {");
        for (let i = releases.len(); i !== 0; i -= 1) {
            lines.push("            " + releases[i - 1]);
        }
        lines.push("        }");
    }
    lines.push("    }");
}
