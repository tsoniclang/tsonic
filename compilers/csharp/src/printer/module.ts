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
    if (row.kept.has(id)) {
        return mode === "" ? `input${id}` : `loan${id}`;
    }
    return `${mode}${symbols.slots[id]}`;
}

// Only an escaping result needs a task and an observation right.
function wrapper(symbols: Symbols, lines: mut<string[]>, row: Routine, result: Type, signature: string): void {
    let args: string[] = [];
    if (!row.executor.isEmpty) {
        args.add("__executor");
    }
    for (const id of row.inputs) {
        args.add(forwarded(symbols, row, id));
    }
    const type = symbols.spelling(typeName(result));
    const task = "global::System.Threading.Tasks.Task";
    lines.add(`        var flow = new ${symbols.spelling(row.result.runner)}();`);
    lines.add(`        try { return flow.Attach(${task}.FromResult(Ready${row.method}(${args.join(", ")}))); }`);
    lines.add(
        `        catch (${symbols.support("Fault")} ${symbols.taskFailure}) { return flow.Attach(${task}.FromException<${type}>(${symbols.taskFailure})); }`,
    );
    lines.add("    }");
    lines.add(`    private static ${type} Ready${row.method}(${signature})`);
    lines.add("    {");
}

// The only common continuation of these two arms is a plain return
// and possibly the single scalar copy that prepares it. Print it twice.
function method(symbols: Symbols, lines: mut<string[]>, row: Routine): void {
    let args: string[] = [];
    let inputs = new Set<uint32>();
    if (!row.executor.isEmpty) {
        args.add(row.executor + " __executor");
    }
    if (row.captures.count !== 0) {
        environment(lines, row);
        args.add(row.stackEnvironment ? `E${row.method} context` : symbols.support("Binding") + " context");
    }
    for (let position: uint32 = 0; position < row.inputs.count; position += 1) {
        const id = row.inputs[position];
        inputs.add(id);
        if (row.receiver !== null && row.receiver === id) {
            continue;
        }
        const mode = row.slots[id].mode;
        const name = symbols.spelling(typeName(row.slots[id].type));
        const retained = row.kept.has(id) && mode !== "";
        const prefix = retained
            ? `Loan<${name}> loan${id}`
            : mode + name + " " + (row.kept.has(id) ? `input${id}` : symbols.slots[id]);
        args.add(`${attributes(row.attributes, position)}${prefix}`);
    }
    const receiver = row.receiver;
    const modifier = receiver === null ? "static " : row.slots[receiver].mode === "in " ? "readonly " : "";
    const owner = receiver === null ? "" : row.slots[receiver].type.keyword;
    const outcome = row.outcome;
    const result = row.onlyReady && outcome !== null ? outcome : row.result;
    const signature = row.constructs
        ? (args.count === 0 ? "public " : "internal ") + owner
        : `internal ${modifier}${symbols.spelling(typeName(result))} ${symbols.method(row.method)}`;
    lines.add(
        `    ${automatic(row, row.scalarChoice)}${attributes(row.attributes, null)}${signature}(${args.join(", ")})`,
    );
    lines.add("    {");
    // Once entered, the checked body owns remaining captures on all exits.
    if (row.consumesEnvironment) {
        lines.add(`        context.Data<E${row.method}>().entered = true;`);
    }
    if (outcome !== null && row.inlineBody && !row.onlyReady) {
        wrapper(symbols, lines, row, outcome, args.join(", "));
    }
    if (row.directIterator) {
        let names: string[] = [];
        for (const id of row.inputs) {
            names.add(forwarded(symbols, row, id));
        }
        lines.add(
            `        return ${symbols.spelling(typeName(row.result))}.Import(Items${row.method}(${names.join(", ")}));`,
        );
        lines.add("    }");
        lines.add(
            `    private static global::System.Collections.Generic.IEnumerator<${row.result.item}> Items${row.method}(${args.join(", ")})`,
        );
        lines.add("    {");
    }
    if (outcome === null || row.inlineBody || row.directIterator) {
        locals(symbols, lines, row, inputs);
    } else {
        activation(symbols, lines, row, outcome);
        for (const id of row.nativeSlots) {
            inputs.add(id);
        }
        localsByType(symbols, lines, row, inputs);
    }
    body(symbols, lines, row);
    lines.add("#line default");
    if (outcome !== null && !row.inlineBody && !row.directIterator) {
        lines.add("        }");
    }
    lines.add("    }");
}

function locals(symbols: Symbols, lines: mut<string[]>, row: Routine, inputs: Set<uint32>): void {
    localsByType(symbols, lines, row, inputs);
    for (const id of row.inputs) {
        if (!row.kept.has(id)) {
            continue;
        }
        const type = symbols.spelling(typeName(row.slots[id].type));
        if (row.slots[id].mode === "") {
            cell(symbols, lines, id, type, `input${id}`);
        } else {
            lines.add(`        ref ${type} ${symbols.slots[id]} = ref loan${id}.Value;`);
        }
    }
    for (const local of row.cells) {
        lines.add(`        ${symbols.spelling(typeName(local.value))}? storage${local.key} = null;`);
    }
    for (let i: uint32 = 0; i < row.captures.count; i += 1) {
        const index = row.captures[i];
        const slot = row.slots[index];
        const access = slot.mode === "in " ? "ref readonly" : "ref";
        if (row.stackEnvironment) {
            lines.add(
                `        ${access} ${symbols.spelling(typeName(slot.type))} ${symbols.slots[index]} = ref context.f${i};`,
            );
            continue;
        }
        const suffix = slot.mode === "" ? "" : ".Value";
        if (row.kept.has(index)) {
            const source = `context.Data<E${row.method}>().f${i}`;
            const hold = slot.mode === "" ? `${symbols.support("Loan")}.Of(() => ref ${source})` : source;
            lines.add(`        var loan${index} = ${hold};`);
        }
        lines.add(
            `        ${access} ${symbols.spelling(typeName(slot.type))} ${symbols.slots[index]} = ref context.Data<E${row.method}>().f${i}${suffix};`,
        );
    }
}

function body(symbols: Symbols, lines: mut<string[]>, row: Routine): void {
    if (row.fallible) {
        lines.add(`        ${symbols.support("Fault")}? releaseError = null;`);
    }
    if (row.savesFailure) {
        lines.add(`        ${symbols.support("Fault")}? lastRelease = null;`);
    }
    for (const flag of row.flags) {
        lines.add(`        bool flag${flag} = false;`);
    }
    for (const scope of row.selectors) {
        lines.add(`        long case${scope} = -1;`);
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
    if (parts[current].lines.count !== 0 && parts[current].lines.count + member.count > 8184) {
        const source = parts[current].source;
        const index = parts[current].index;
        const sites = parts[current].sites;
        position = parts.count;
        let next = new Part(source, index + 1);
        next.sites = sites;
        parts.add(move(next));
    }
    for (const line of member) {
        parts[position].lines.add(line);
    }
    return position;
}

function checkSites(parts: mut<Part[]>, tree: Tree): void {
    let shared = parts.count;
    let first = new Part(null, 0);
    first.sites = true;
    parts.add(move(first));
    let header: string[] = ["    internal static Fault.Site CheckSite(uint id)", "    {"];
    header.add("        return ((id - SiteBase) >> 8) switch {");
    let group: string[] = [];
    let id: uint32 = 0;
    for (const row of tree.methods) {
        for (const site of row.sites) {
            if (id % 256 === 0) {
                const part = id / 256;
                header.add(`            ${part}U => Sites${part}(id - SiteBase),`);
                group.add(`    private static Fault.Site Sites${part}(uint id) => id switch {`);
            }
            group.add(
                `        ${id}U => new(${row.method}U, ${site.operation}U, ${quoted(site.path)}, ${site.line}U, ${site.column}U),`,
            );
            id += 1;
            if (id % 256 === 0) {
                group.add("        _ => throw new global::System.InvalidOperationException() };");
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
    if (group.count !== 0) {
        group.add("        _ => throw new global::System.InvalidOperationException() };");
        shared = append(parts, shared, group);
    }
    header.add("            _ => throw new global::System.InvalidOperationException() };");
    header.add("    }");
    header.add("    internal const uint SiteBase = 0U;");
    header.add(`    internal const uint SiteCount = ${id}U;`);
    append(parts, shared, header);
}

export function printModule(symbols: mut<Symbols>, tree: Tree, faults: boolean): Part[] {
    let parts: Part[] = [];
    let positions = new Map<uint32, uint32>();
    for (const row of tree.methods) {
        if (!positions.has(row.sourceModule)) {
            positions.set(row.sourceModule, parts.count);
            parts.add(new Part(row.sourceModule, 0));
        }
    }
    let shared: uint32 = 0;
    if (parts.count !== 1) {
        shared = parts.count;
        parts.add(new Part(null, 0));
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
            parts[position].members.add(`internal partial struct ${owner}\n{\n${lines.join("\n")}\n}\n`);
        }
    }
    return move(parts);
}

function helpers(symbols: Symbols, parts: mut<Part[]>, initial: uint32, tree: Tree): void {
    let shared = initial;
    let lines: string[] = [];
    for (const note of tree.notes) {
        lines.add(`    // deprecated ${quoted(note.label)} ${quoted(note.text)}`);
    }
    shared = append(parts, shared, lines);
    for (const item of tree.constants) {
        lines = [];
        const type = symbols.spelling(typeName(item.type));
        lines.add(`    internal static class C${item.id}`);
        lines.add("    {");
        lines.add(`        internal static ${type} Storage;`);
        lines.add(`        static C${item.id}() { Storage = ${operand(symbols, item.value)}; }`);
        lines.add("    }");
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
    if (!row.executor.isEmpty) {
        parameters.add(row.executor + " __executor");
    }
    parameters.add("global::Tsonic.Runtime.Binding target");
    let native: string[] = [];
    let args: string[] = [];
    for (let i: uint32 = 0; i < row.inputs.count; i += 1) {
        const input = row.inputs[i];
        const kept = row.kept.has(i) && input.mode !== "";
        const type = typeName(input.type);
        parameters.add(kept ? `Loan<${type}> a${i}` : `${input.mode}${type} a${i}`);
        native.add(`${input.mode}a${i}${kept ? ".Value" : ""}`);
        args.add(kept ? `a${i}` : `${input.mode}a${i}`);
    }
    const output = typeName(row.result);
    const slot = row.slot;
    const name = slot === null ? `D${row.id}` : `I${row.id}_${slot}`;
    lines.add(`    private static ${output} ${name}(${parameters.join(", ")})`);
    lines.add("    {");
    if (row.managed) {
        const tail = native.count === 0 ? "" : ", " + native.join(", ");
        const invoke = `InvokeDelegate${row.id}(target${tail});`;
        const action = output === "void" ? invoke + " return;" : "return " + invoke;
        lines.add(`        if (target.Key == global::Tsonic.Runtime.Binding.DelegateTag) { ${action} }`);
    }
    const single = row.targets.count + row.adapters.count === 1;
    if (!single) {
        lines.add("        switch (target.Key)");
        lines.add("        {");
    }
    for (const id of row.adapters) {
        const passed = withCaller(symbols.executor.adapters.has(id), native.join(", "));
        const call = `N${id}(${passed});`;
        const action = output === "void" ? call + " return;" : "return " + call;
        lines.add(
            single
                ? `        ${action}`
                : `            case global::Tsonic.Runtime.Binding.NativeTag | ${id}U: ${action}`,
        );
    }
    for (let i: uint32 = 0; i < row.targets.count; i += 1) {
        const method = row.targets[i];
        let armIndex = method;
        let prefix = row.environments.has(method) ? "target" : "";
        if (slot !== null) {
            const receiver: borrow<Receiver> = row.receivers[i];
            armIndex = receiver.armIndex;
            if (receiver.type.view) {
                prefix = `target.Range<${typeName(receiver.type)}>()`;
            } else if (row.receiversKept.has(method) && receiver.mode !== "") {
                prefix = `target.Place<${typeName(receiver.type)}>()`;
            } else {
                prefix =
                    receiver.mode === ""
                        ? `target.Consume<${typeName(receiver.type)}>()`
                        : `${receiver.mode}target.Data<${typeName(receiver.type)}>()`;
            }
        }
        if (prefix !== "" && args.count !== 0) {
            prefix += ", ";
        }
        const passed = withCaller(symbols.executor.methods.has(method), prefix + args.join(", "));
        const call = `M0.${symbols.method(method)}(${passed});`;
        const action = output === "void" ? call + " return;" : "return " + call;
        lines.add(single ? `        ${action}` : `            case ${armIndex}U: ${action}`);
    }
    if (!single) {
        lines.add("            default: throw new global::System.InvalidOperationException();");
        lines.add("        }");
    }
    lines.add("    }");
}

function environment(lines: mut<string[]>, row: Routine): void {
    const name = `E${row.method}`;
    lines.add(row.stackEnvironment ? `    internal ref struct ${name}` : `    private partial struct ${name}`);
    lines.add("    {");
    if (row.consumesEnvironment) {
        lines.add("        internal bool entered;");
    }
    for (let i: uint32 = 0; i < row.captures.count; i += 1) {
        const slot = row.slots[row.captures[i]];
        const type = typeName(slot.type);
        const byref = slot.mode === "in " ? "ref readonly " : "ref ";
        const field = slot.mode === "" ? type : row.stackEnvironment ? byref + type : `Loan<${type}>`;
        lines.add(`        internal ${field} f${i};`);
    }
    lines.add("    }");
}
