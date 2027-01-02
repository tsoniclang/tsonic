// What stands between a delegate of C# and a value of the program: a function or an interface with one member.
import type { Symbols } from "./types.js";
import { returned, converted } from "./native.js";
import {
    functionBase,
    functionCall,
    functionSlots,
    importedClass,
    importedInput,
    importedResult,
} from "./runtime/callable.js";
import { DelegateCall, Transport } from "../tree/binding.js";
import type { Type } from "../tree/type.js";
import type { Dispatch, Tree } from "../tree/tree.js";

// The class whose Invoke a delegate has. `entry` is the executor that the caller hands over at each call.
function invocation(types: Type[], result: Type, entry: string, call: (names: string[]) => string): string[] {
    let signature: string[] = entry.isEmpty() ? [] : [entry + " executor"];
    let names: string[] = [];
    let texts: string[] = [];
    for (let i: uint32 = 0; i < types.len(); i += 1) {
        const keyword = types[i].keyword;
        signature.push(`${keyword} a${i}`);
        const optional = keyword === "string?";
        if (keyword !== "string" && !optional) {
            names.push(`a${i}`);
            continue;
        }
        const method = optional ? "ImportOptional" : "Import";
        names.push(`t${i}`);
        texts.push(`                var t${i} = global::Tsonic.Runtime.StringBoundary.${method}(a${i});`);
    }
    let lines: string[] = [
        `        internal ${result.keyword} Invoke(${signature.join(", ")}) {`,
        "            Enter();",
        "            try {",
    ];
    for (const text of texts) {
        lines.push(text);
    }
    lines.push(`                ${result.keyword === "void" ? "" : "return "}${call(names)};`);
    lines.push("            } finally { Leave(); }");
    lines.push("        }");
    return move(lines);
}

// Which classes the native calls of the program need, by the type of the value behind the delegate.
class Wanted {
    plain: Set<uint32>;
    jobs: Set<uint32>;
    entries: Map<uint32, string>;

    constructor(tree: Tree, workers: mut<Set<uint32>>) {
        this.plain = new Set<uint32>();
        this.jobs = new Set<uint32>();
        this.entries = new Map<uint32, string>();
        for (const adapter of tree.adapters) {
            for (const call of adapter.delegates) {
                for (const input of call.inputs) {
                    const id = input.callback;
                    if (id !== null) {
                        this.plain.insert(id);
                    }
                }
            }
            for (const slot of adapter.inputs) {
                const id = slot.callback;
                if (id === null) {
                    continue;
                }
                const receiver = slot.conversion === "Receiver";
                if (slot.fresh || receiver) {
                    workers.insert(id);
                }
                if (adapter.access === "runtime" || receiver || slot.conversion === "Fresh") {
                    continue;
                }
                if (slot.fresh) {
                    this.jobs.insert(id);
                } else if (slot.entry.isEmpty()) {
                    this.plain.insert(id);
                } else {
                    this.entries.set(id, slot.entry);
                }
            }
        }
    }
}

export function callbacks(symbols: Symbols, groups: mut<string[][]>, tree: Tree, workers: mut<Set<uint32>>): void {
    const wanted = new Wanted(tree, workers);
    let callers = new Map<uint32, string>();
    for (const row of tree.dispatches) {
        if (row.slot === 0 && !row.executor.isEmpty()) {
            callers.set(row.id, row.executor);
        }
    }
    for (const id of symbols.callables.called) {
        callers.set(id, symbols.callables.executor);
    }
    let emitted = new Set<uint32>();
    for (const adapter of tree.adapters) {
        for (const call of adapter.delegates) {
            if (emitted.insert(call.id)) {
                groups.push(imported(symbols, call, callers));
            }
        }
    }
    for (const host of tree.hosts) {
        if (symbols.callables.types.containsKey(host.key) && emitted.insert(host.key)) {
            groups.push(imported(symbols, hostCall(symbols, host.key, host.value), callers));
        }
    }
    for (const row of tree.dispatches) {
        const host = tree.hosts.get(row.id);
        if (host !== null && emitted.insert(row.id)) {
            groups.push(receive(symbols, row, host, callers));
        }
        if (row.slot === 0) {
            interfaceOwners(groups, row, wanted);
        }
    }
    for (const row of symbols.callables.types) {
        functionOwners(symbols, groups, row.key, wanted);
    }
}

// The classes that own an interface value for a delegate.
function interfaceOwners(groups: mut<string[][]>, row: Dispatch, wanted: Wanted): void {
    let types: Type[] = [];
    for (const input of row.inputs) {
        types.push(input.type);
    }
    const call = (names: string[]) => {
        let values: string[] = row.executor.isEmpty() ? [] : ["executor"];
        values.push("binding");
        for (let i: uint32 = 0; i < names.len(); i += 1) {
            const mode = row.inputs[i].mode;
            const loan = row.kept.contains(i) && mode !== "";
            values.push(loan ? `global::Tsonic.Runtime.Loan.Snapshot(${names[i]})` : mode + names[i]);
        }
        return `I${row.id}_0(${values.join(", ")})`;
    };
    const binding = "global::Tsonic.Runtime.Binding";
    const base = "global::Tsonic.Runtime.BindingOwner(value, owns)";
    const entry = wanted.entries.get(row.id);
    if (entry !== null) {
        const head = `Entry${row.id}(${binding} value, bool owns)`;
        groups.push(owner(head, base, invocation(types, row.result, entry, call)));
    }
    if (wanted.jobs.contains(row.id)) {
        groups.push([
            `    private sealed class Job${row.id}(${binding} value) {`,
            `        internal void Invoke() => I${row.id}_0(value);`,
            "    }",
        ]);
    }
    if (wanted.plain.contains(row.id)) {
        const caller = row.executor.isEmpty() ? "" : row.executor + " executor, ";
        const head = `Callback${row.id}(${caller}${binding} value, bool owns)`;
        groups.push(owner(head, base, invocation(types, row.result, "", call)));
    }
}

// The same classes for a function value.
function functionOwners(symbols: Symbols, groups: mut<string[][]>, id: uint32, wanted: Wanted): void {
    const entry = wanted.entries.get(id);
    const job = wanted.jobs.contains(id);
    const plain = wanted.plain.contains(id);
    if (entry === null && !job && !plain) {
        return;
    }
    const type = functionBase(symbols, id);
    const slots = functionSlots(symbols, id);
    const base = `global::Tsonic.Runtime.FunctionOwner<${type}>(value, owns)`;
    const needed = symbols.executor.callable(id);
    const target = symbols.callables.once.contains(id) ? "global::Tsonic.Runtime.Transfer.Take(ref target)" : "target";
    const call = (names: string[]) => functionCall(symbols, id, target, names, needed ? "executor" : "");
    if (entry !== null) {
        const head = `Entry${id}(${type} value, bool owns)`;
        groups.push(owner(head, base, invocation(slots.inputs, slots.result, entry, call)));
    }
    if (job) {
        groups.push([
            `    private sealed class Job${id}(${type} value) {`,
            `        internal void Invoke() => ${functionCall(symbols, id, "value", [], "")};`,
            "    }",
        ]);
    }
    if (plain) {
        const caller = needed ? symbols.callables.executor + " executor, " : "";
        const head = `Callback${id}(${caller}${type} value, bool owns)`;
        groups.push(owner(head, base, invocation(slots.inputs, slots.result, "", call)));
    }
}

function owner(head: string, base: string, members: string[]): string[] {
    let lines: string[] = [`    private sealed class ${head} : ${base} {`];
    for (const line of members) {
        lines.push(line);
    }
    lines.push("    }");
    return move(lines);
}

// A delegate that comes from a caller of the library, or that starts the program.
function hostCall(symbols: Symbols, id: uint32, host: Transport): DelegateCall {
    const slots = functionSlots(symbols, id);
    let call = new DelegateCall(id, host.native, new Transport(slots.result, slots.result, 0, slots.result.keyword));
    for (const type of slots.inputs) {
        call.inputs.push(new Transport(type, type, 0, type.keyword));
    }
    return move(call);
}

// The values for the call of a delegate, and what stands before and after it.
class Delivery {
    readonly values: string[];
    readonly prepare: string[];

    constructor(symbols: Symbols, call: DelegateCall, names: string[], callers: Map<uint32, string>) {
        let values: string[] = [];
        let prepare: string[] = [];
        for (let i: uint32 = 0; i < call.inputs.len(); i += 1) {
            const input = call.inputs[i];
            const id = input.callback;
            if (id === null) {
                values.push(converted(symbols, input, names[i]));
                continue;
            }
            const value = input.retained ? input.type.taken(names[i]) : names[i];
            const caller = callers.containsKey(id) ? "executor, " : "";
            prepare.push(
                `${input.retained ? "" : "using "}var cb${i} = new Callback${id}(${caller}${value}, ${input.retained});`,
            );
            values.push(`new ${input.native}(cb${i}.Invoke)`);
        }
        this.values = move(values);
        this.prepare = move(prepare);
    }
}

// A failure of the delegate becomes a failure of the program.
function guarded(prepare: string[], action: string, releases: string[]): string[] {
    let lines: string[] = ["        try {"];
    for (const step of prepare) {
        lines.push("            " + step);
    }
    lines.push("            " + action);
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
    return move(lines);
}

// A delegate of C# as a function value.
function imported(symbols: Symbols, call: DelegateCall, callers: Map<uint32, string>): string[] {
    const family = symbols.callables.families[symbols.callables.forms[functionBase(symbols, call.id)].family];
    let names: string[] = [];
    let releases: string[] = [];
    for (let i: uint32 = 0; i < call.inputs.len(); i += 1) {
        names.push(importedInput(symbols, call, i));
        if (call.inputs[i].type.storage() && family.inputs[i] === "value") {
            releases.push(call.inputs[i].type.ended(`a${i}`) + ";");
        }
    }
    const delivery = new Delivery(symbols, call, names, callers);
    const result = returned(symbols, call.result, `function(${delivery.values.join(", ")})`);
    const value = importedResult(symbols, call, result);
    const action = call.result.type.keyword === "void" ? `${value}; return default;` : `return ${value};`;
    return importedClass(symbols, call, guarded(delivery.prepare, action, releases));
}

// A delegate of C# behind an interface value with one member, which consumes the value.
function receive(symbols: Symbols, row: Dispatch, host: Transport, callers: Map<uint32, string>): string[] {
    let call = new DelegateCall(row.id, host.native, new Transport(row.result, row.result, 0, row.result.keyword));
    let signature: string[] = [];
    let names: string[] = [];
    let releases: string[] = ["target.End();"];
    if (!row.executor.isEmpty() && row.inputs.len() !== 0) {
        signature.push(row.executor + " executor");
    }
    signature.push("global::Tsonic.Runtime.Binding target");
    for (let i: uint32 = 0; i < row.inputs.len(); i += 1) {
        const input = row.inputs[i];
        call.inputs.push(new Transport(input.type, input.type, 0, input.type.keyword));
        signature.push(`${input.mode}${input.type.keyword} a${i}`);
        names.push(`a${i}`);
        if (input.type.storage() && input.mode === "") {
            releases.push(input.type.ended(`a${i}`) + ";");
        }
    }
    const delivery = new Delivery(symbols, call, names, callers);
    const output = row.result.keyword;
    const invoke = `target.Function<${host.native}>()(${delivery.values.join(", ")})`;
    let lines: string[] = [`    private static ${output} InvokeDelegate${row.id}(${signature.join(", ")}) {`];
    const action = `${output === "void" ? "" : "return "}${returned(symbols, call.result, invoke)};`;
    for (const line of guarded(delivery.prepare, action, releases)) {
        lines.push(line);
    }
    lines.push("    }");
    return move(lines);
}
