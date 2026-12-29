import { frameMethod } from "./runtime/frame.js";
import { withCaller } from "./runtime/executor.js";
import { callbacks } from "./callback.js";
import { activation } from "./runtime/async.js";
import { quoted } from "./words.js";
import { attributes, automatic } from "./attribute.js";
import { work, policy } from "./runtime/work.js";
import { operand } from "./code.js";
import type { Routine } from "../tree/routine.js";
import { Symbols, typeName, localsByType, cell } from "./types.js";
import { type Type } from "../tree/type.js";
import { adapter } from "./native.js";
import type { Dispatch, Receiver, Tree } from "../tree/tree.js";
import { control } from "./control.js";

function forwarded(symbols: Symbols, row: Routine, id: uint32): string {
    const mode = row.slots[id].mode;
    if (row.kept.contains(id)) {
        return mode === "" ? `input${id}` : `loan${id}`;
    }
    return `${mode}${symbols.slots[id]}`;
}

// Only an escaping result needs a task and an observation right.
function wrapper(symbols: Symbols, lines: mut<string[]>, row: Routine, result: Type, signature: string): void {
    let args: string[] = [];
    if (!row.executor.isEmpty()) {
        args.push("__executor");
    }
    for (const id of row.inputs) {
        args.push(forwarded(symbols, row, id));
    }
    const type = symbols.spelling(typeName(result));
    const task = "global::System.Threading.Tasks.Task";
    lines.push(
        `        var flow = new ${symbols.spelling(row.result.runner)}(${symbols.executor.policy(row.result.policy)});`,
    );
    lines.push(`        try { return flow.Attach(${task}.FromResult(Ready${row.method}(${args.join(", ")}))); }`);
    lines.push(
        `        catch (${symbols.support("Fault")} ${symbols.taskFailure}) { return flow.Attach(${task}.FromException<${type}>(${symbols.taskFailure})); }`,
    );
    lines.push("    }");
    lines.push(`    private static ${type} Ready${row.method}(${signature})`);
    lines.push("    {");
}

// The only common continuation of these two arms is a plain return
// and possibly the single scalar copy that prepares it. Print it twice.
function method(symbols: Symbols, lines: mut<string[]>, row: Routine): void {
    let args: string[] = [];
    let inputs = new Set<uint32>();
    if (!row.executor.isEmpty()) {
        args.push(row.executor + " __executor");
    }
    if (row.captures.len() !== 0) {
        environment(lines, row);
        args.push(row.stackEnvironment ? `E${row.method} context` : symbols.support("Binding") + " context");
    }
    for (let position: uint32 = 0; position < row.inputs.len(); position += 1) {
        const id = row.inputs[position];
        inputs.insert(id);
        if (row.receiver !== null && row.receiver === id) {
            continue;
        }
        const mode = row.slots[id].mode;
        const name = symbols.spelling(typeName(row.slots[id].type));
        const retained = row.kept.contains(id) && mode !== "";
        const prefix = retained
            ? `Loan<${name}> loan${id}`
            : mode + name + " " + (row.kept.contains(id) ? `input${id}` : symbols.slots[id]);
        args.push(`${attributes(row.attributes, position)}${prefix}`);
    }
    const receiver = row.receiver;
    const modifier = receiver === null ? "static " : row.slots[receiver].mode === "in " ? "readonly " : "";
    const owner = receiver === null ? "" : row.slots[receiver].type.keyword;
    const outcome = row.outcome;
    const result = row.onlyReady && outcome !== null ? outcome : row.result;
    const signature = row.constructs
        ? (args.len() === 0 ? "public " : "internal ") + owner
        : `internal ${modifier}${symbols.spelling(typeName(result))} ${symbols.method(row.method)}`;
    lines.push(
        `    ${automatic(row, row.scalarChoice)}${attributes(row.attributes, null)}${signature}(${args.join(", ")})`,
    );
    lines.push("    {");
    // Once entered, the checked body owns remaining captures on all exits.
    if (row.consumesEnvironment) {
        lines.push(`        context.Data<E${row.method}>().entered = true;`);
    }
    if (outcome !== null && row.inlineBody && !row.onlyReady) {
        wrapper(symbols, lines, row, outcome, args.join(", "));
    }
    if (row.directIterator) {
        let names: string[] = [];
        if (!row.executor.isEmpty()) {
            names.push("__executor");
        }
        for (const id of row.inputs) {
            names.push(forwarded(symbols, row, id));
        }
        lines.push(
            `        return ${symbols.spelling(typeName(row.result))}.Import(Items${row.method}(${names.join(", ")}));`,
        );
        lines.push("    }");
        lines.push(
            `    private static global::System.Collections.Generic.IEnumerator<${row.result.item}> Items${row.method}(${args.join(", ")})`,
        );
        lines.push("    {");
    }
    if (outcome === null || row.inlineBody || row.directIterator) {
        locals(symbols, lines, row, inputs);
    } else {
        activation(symbols, lines, row, outcome);
        for (const id of row.nativeSlots) {
            inputs.insert(id);
        }
        localsByType(symbols, lines, row, inputs);
    }
    body(symbols, lines, row);
    lines.push("#line default");
    if (outcome !== null && !row.inlineBody && !row.directIterator) {
        lines.push("        }");
    }
    lines.push("    }");
}

function locals(symbols: Symbols, lines: mut<string[]>, row: Routine, inputs: Set<uint32>): void {
    localsByType(symbols, lines, row, inputs);
    for (const id of row.inputs) {
        if (!row.kept.contains(id)) {
            continue;
        }
        const type = symbols.spelling(typeName(row.slots[id].type));
        if (row.slots[id].mode === "") {
            cell(symbols, lines, id, type, `input${id}`);
        } else {
            lines.push(`        ref ${type} ${symbols.slots[id]} = ref loan${id}.Value;`);
        }
    }
    for (const local of row.cells) {
        lines.push(`        ${symbols.spelling(typeName(local.value))}? storage${local.key} = null;`);
    }
    for (let i: uint32 = 0; i < row.captures.len(); i += 1) {
        const index = row.captures[i];
        const slot = row.slots[index];
        const access = slot.mode === "in " ? "ref readonly" : "ref";
        if (row.stackEnvironment) {
            lines.push(
                `        ${access} ${symbols.spelling(typeName(slot.type))} ${symbols.slots[index]} = ref context.f${i};`,
            );
            continue;
        }
        const suffix = slot.mode === "" ? "" : ".Value";
        if (row.kept.contains(index)) {
            const source = `context.Data<E${row.method}>().f${i}`;
            const hold = slot.mode === "" ? `${symbols.support("Loan")}.Of(() => ref ${source})` : source;
            lines.push(`        var loan${index} = ${hold};`);
        }
        lines.push(
            `        ${access} ${symbols.spelling(typeName(slot.type))} ${symbols.slots[index]} = ref context.Data<E${row.method}>().f${i}${suffix};`,
        );
    }
}

function body(symbols: Symbols, lines: mut<string[]>, row: Routine): void {
    if (row.fallible) {
        lines.push(`        ${symbols.support("Fault")}? releaseError = null;`);
    }
    if (row.savesFailure) {
        lines.push(`        ${symbols.support("Fault")}? lastRelease = null;`);
    }
    for (const flag of row.flags) {
        lines.push(`        bool flag${flag} = false;`);
    }
    for (const scope of row.selectors) {
        lines.push(`        long case${scope} = -1;`);
    }
    control(symbols, lines, row, "        ", false);
}

export function programScope(runtime: boolean): string {
    return runtime ? "namespace Tsonic.Generated;\nusing global::Tsonic.Runtime;\n" : "namespace Tsonic.Generated;\n";
}

export class Part {
    sites: boolean;
    members: string[];
    readonly source: uint32 | null;
    readonly index: uint32;
    lines: string[];
    constructor(source: uint32 | null, index: uint32) {
        this.sites = false;
        this.source = source;
        this.index = index;
        this.lines = [];
        this.members = [];
    }
    text(runtime: boolean): string {
        if (this.sites) {
            return "namespace Tsonic.Runtime;\ninternal static partial class M0\n{\n" + this.lines.join("\n") + "\n}\n";
        }
        return (
            programScope(runtime) +
            "#pragma warning disable CS0162, CS0219\ninternal static partial class M0\n{\n" +
            this.lines.join("\n") +
            "\n}\n" +
            this.members.join("\n")
        );
    }
}

function append(parts: mut<Part[]>, current: uint32, member: string[]): uint32 {
    let position = current;
    if (parts[current].lines.len() !== 0 && parts[current].lines.len() + member.len() > 8184) {
        const source = parts[current].source;
        const index = parts[current].index;
        const sites = parts[current].sites;
        position = parts.len();
        let next = new Part(source, index + 1);
        next.sites = sites;
        parts.push(move(next));
    }
    for (const line of member) {
        parts[position].lines.push(line);
    }
    return position;
}

function checkSites(parts: mut<Part[]>, tree: Tree): void {
    let shared = parts.len();
    let first = new Part(null, 0);
    first.sites = true;
    parts.push(move(first));
    let header: string[] = ["    internal static Fault.Site CheckSite(uint id)", "    {"];
    header.push("        return ((id - SiteBase) >> 8) switch {");
    let group: string[] = [];
    let id: uint32 = 0;
    for (const row of tree.methods) {
        for (const site of row.sites) {
            if (id % 256 === 0) {
                const part = id / 256;
                header.push(`            ${part}U => Sites${part}(id - SiteBase),`);
                group.push(`    private static Fault.Site Sites${part}(uint id) => id switch {`);
            }
            group.push(
                `        ${id}U => new(${row.method}U, ${site.operation}U, ${quoted(site.path)}, ${site.line}U, ${site.column}U),`,
            );
            id += 1;
            if (id % 256 === 0) {
                group.push("        _ => throw new global::System.InvalidOperationException() };");
                shared = append(parts, shared, group);
                group = [];
            }
        }
    }
    if (id === 0) {
        let empty: string[] = [
            "    internal static Fault.Site CheckSite(uint id) => throw new global::System.InvalidOperationException();",
        ];
        append(parts, shared, empty);
        return;
    }
    if (group.len() !== 0) {
        group.push("        _ => throw new global::System.InvalidOperationException() };");
        shared = append(parts, shared, group);
    }
    header.push("            _ => throw new global::System.InvalidOperationException() };");
    header.push("    }");
    header.push("    internal const uint SiteBase = 0U;");
    header.push(`    internal const uint SiteCount = ${id}U;`);
    append(parts, shared, header);
}

export function printModule(symbols: mut<Symbols>, tree: Tree, faults: boolean): Part[] {
    let parts: Part[] = [];
    let positions = new Map<uint32, uint32>();
    for (const row of tree.methods) {
        if (!positions.containsKey(row.sourceModule)) {
            positions.set(row.sourceModule, parts.len());
            parts.push(new Part(row.sourceModule, 0));
        }
    }
    let shared: uint32 = 0;
    if (parts.len() !== 1) {
        shared = parts.len();
        parts.push(new Part(null, 0));
    }
    if (faults) {
        checkSites(parts, tree);
    }
    helpers(symbols, parts, shared, tree);
    for (const row of tree.methods) {
        let lines: string[] = [];
        symbols.enter(row);
        method(symbols, lines, row);
        const position = positions.get(row.sourceModule) ?? 0;
        const receiver = row.receiver;
        if (receiver === null) {
            positions.set(row.sourceModule, append(parts, position, lines));
        } else {
            const owner = row.slots[receiver].type.keyword;
            parts[position].members.push(`internal partial struct ${owner}\n{\n${lines.join("\n")}\n}\n`);
        }
    }
    return move(parts);
}

function helpers(symbols: Symbols, parts: mut<Part[]>, initial: uint32, tree: Tree): void {
    let shared = initial;
    let lines: string[] = [];
    for (const note of tree.notes) {
        lines.push(`    // deprecated ${quoted(note.label)} ${quoted(note.text)}`);
    }
    shared = append(parts, shared, lines);
    for (const item of tree.constants) {
        lines = [];
        const type = symbols.spelling(typeName(item.type));
        lines.push(`    internal static class C${item.id}`);
        lines.push("    {");
        lines.push(`        internal static ${type} Storage;`);
        lines.push(`        static C${item.id}() { Storage = ${operand(symbols, item.value)}; }`);
        lines.push("    }");
        shared = append(parts, shared, lines);
    }
    for (const row of tree.policies) {
        lines = [];
        policy(symbols, lines, row);
        shared = append(parts, shared, lines);
    }
    for (const row of tree.environments) {
        lines = [];
        work(symbols, lines, row, true);
        shared = append(parts, shared, lines);
    }
    for (const row of tree.steps) {
        lines = [];
        work(symbols, lines, row, false);
        shared = append(parts, shared, lines);
    }
    for (const row of tree.adapters) {
        lines = [];
        adapter(symbols, lines, row);
        shared = append(parts, shared, lines);
    }
    const root = tree.root;
    if (root !== null) {
        shared = append(parts, shared, frameMethod(symbols, root));
    }
    let groups: string[][] = [];
    callbacks(groups, tree);
    for (const group of groups) {
        shared = append(parts, shared, group);
    }
    for (const row of tree.dispatches) {
        lines = [];
        dispatch(symbols, lines, row);
        shared = append(parts, shared, lines);
    }
}

function dispatch(symbols: Symbols, lines: mut<string[]>, row: Dispatch): void {
    let parameters: string[] = [];
    if (!row.executor.isEmpty()) {
        parameters.push(row.executor + " __executor");
    }
    parameters.push("global::Tsonic.Runtime.Binding target");
    let native: string[] = [];
    let args: string[] = [];
    for (let i: uint32 = 0; i < row.inputs.len(); i += 1) {
        const input = row.inputs[i];
        const kept = row.kept.contains(i) && input.mode !== "";
        const type = typeName(input.type);
        parameters.push(kept ? `Loan<${type}> a${i}` : `${input.mode}${type} a${i}`);
        native.push(`${input.mode}a${i}${kept ? ".Value" : ""}`);
        args.push(kept ? `a${i}` : `${input.mode}a${i}`);
    }
    const output = typeName(row.result);
    const slot = row.slot;
    const name = slot === null ? `D${row.id}` : `I${row.id}_${slot}`;
    lines.push(`    private static ${output} ${name}(${parameters.join(", ")})`);
    lines.push("    {");
    if (row.managed) {
        const tail = native.len() === 0 ? "" : ", " + native.join(", ");
        const invoke = `InvokeDelegate${row.id}(${withCaller(!row.executor.isEmpty(), "target" + tail)});`;
        const action = output === "void" ? invoke + " return;" : "return " + invoke;
        lines.push(`        if (target.Key == global::Tsonic.Runtime.Binding.DelegateTag) { ${action} }`);
    }
    const single = row.targets.len() + row.adapters.len() === 1;
    if (!single) {
        lines.push("        switch (target.Key)");
        lines.push("        {");
    }
    for (const id of row.adapters) {
        const passed = withCaller(symbols.executor.adapters.contains(id), native.join(", "));
        const call = `N${id}(${passed});`;
        const action = output === "void" ? call + " return;" : "return " + call;
        lines.push(
            single
                ? `        ${action}`
                : `            case global::Tsonic.Runtime.Binding.NativeTag | ${id}U: ${action}`,
        );
    }
    for (let i: uint32 = 0; i < row.targets.len(); i += 1) {
        const method = row.targets[i];
        let armIndex = method;
        let prefix = row.environments.contains(method) ? "target" : "";
        if (slot !== null) {
            const receiver: borrow<Receiver> = row.receivers[i];
            armIndex = receiver.armIndex;
            if (receiver.type.view) {
                prefix = `target.Range<${typeName(receiver.type)}>()`;
            } else if (row.receiversKept.contains(method) && receiver.mode !== "") {
                prefix = `target.Place<${typeName(receiver.type)}>()`;
            } else {
                prefix =
                    receiver.mode === ""
                        ? `target.Consume<${typeName(receiver.type)}>()`
                        : `${receiver.mode}target.Data<${typeName(receiver.type)}>()`;
            }
        }
        if (prefix !== "" && args.len() !== 0) {
            prefix += ", ";
        }
        const passed = withCaller(symbols.executor.methods.contains(method), prefix + args.join(", "));
        const call = `M0.${symbols.method(method)}(${passed});`;
        const prefixResult = row.result.refReturn.isEmpty() ? "return " : "return ref ";
        const action = output === "void" ? call + " return;" : prefixResult + call;
        lines.push(single ? `        ${action}` : `            case ${armIndex}U: ${action}`);
    }
    if (!single) {
        lines.push("            default: throw new global::System.InvalidOperationException();");
        lines.push("        }");
    }
    lines.push("    }");
}

function environment(lines: mut<string[]>, row: Routine): void {
    const name = `E${row.method}`;
    lines.push(row.stackEnvironment ? `    internal ref struct ${name}` : `    private partial struct ${name}`);
    lines.push("    {");
    if (row.consumesEnvironment) {
        lines.push("        internal bool entered;");
    }
    for (let i: uint32 = 0; i < row.captures.len(); i += 1) {
        const slot = row.slots[row.captures[i]];
        const type = typeName(slot.type);
        const byref = slot.mode === "in " ? "ref readonly " : "ref ";
        const field = slot.mode === "" ? type : row.stackEnvironment ? byref + type : `Loan<${type}>`;
        lines.push(`        internal ${field} f${i};`);
    }
    lines.push("    }");
}
