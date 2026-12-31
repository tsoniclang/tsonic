import { leading, trailing } from "./comments.js";
import type { Notes } from "../tree/item.js";
import type { Struct } from "../tree/item.js";
import { printType } from "./struct.js";
import type { Execution } from "../tree/routine.js";
import { frameMethod } from "./runtime/frame.js";
import { withCaller } from "./runtime/executor.js";
import { callbacks } from "./callback.js";
import { activation } from "./runtime/async.js";
import { quoted } from "./machine/words.js";
import { attributes, automatic } from "./attribute.js";
import { work, policy } from "./runtime/work.js";
import { operand } from "./code.js";
import { type Routine, Direct, ReadyTask, IteratorBody, GatedBody } from "../tree/routine.js";
import { Symbols, typeName } from "./types.js";
import { adapter } from "./native.js";
import type { Dispatch, Receiver, Tree } from "../tree/tree.js";
import { control, unopened } from "./control.js";

function constructorStorage(
    symbols: Symbols,
    lines: mut<string[]>,
    row: Routine,
    receiver: uint32,
    type: string,
): void {
    if (row.explicitReceiver) {
        const storage = row.variables[receiver].type;
        const initial = storage.indirect
            ? `${symbols.support("Owner")}.Create<${storage.keyword}>()`
            : storage.separate
              ? `new ${storage.keyword}()`
              : "default";
        const cell = row.variables[receiver].backing;
        lines.push(
            cell.isEmpty()
                ? `        ${type} ${symbols.slots[receiver]} = ${initial};`
                : `        var ${cell} = ${symbols.support("Loan")}.Of(new ${symbols.support("Cell")}<${type}>(${initial}));`,
        );
    }
    const owner = row.variables[receiver].type.keyword;
    const cells: borrow<Set<uint32> | null> = symbols.cellFields.get(owner);
    if (cells !== null) {
        for (const field of cells) {
            const name = symbols.physicalField(owner, field);
            lines.push(`        ${symbols.slots[receiver]}.${name} = new(default!);`);
        }
    }
}

function method(symbols: mut<Symbols>, lines: mut<string[]>, row: Routine, tree: Tree): void {
    leading(lines, row.notes, "    ", true);
    let args: string[] = [];
    let names: string[] = [];
    if (!row.executor.isEmpty()) {
        args.push(row.executor + " " + row.caller);
        names.push(row.caller);
    }
    if (row.captures.len() !== 0) {
        args.push(symbols.support("Binding") + " context");
        names.push("context");
    }
    const receiver = row.receiver;
    const member = receiver !== null && !row.explicitReceiver;
    if (
        !row.constructs &&
        receiver !== null &&
        row.explicitReceiver &&
        (row.inputs.len() === 0 || row.inputs[0] !== receiver)
    ) {
        const local = row.variables[receiver];
        args.push(
            (local.scoped ? "scoped " : "") + local.mode + symbols.spelling(typeName(local.type)) + " " + local.name,
        );
        names.push(local.mode + local.name);
    }
    for (let i: uint32 = 0; i < row.inputs.len(); i += 1) {
        const id = row.inputs[i];
        if ((member || row.constructs) && receiver !== null && id === receiver) {
            continue;
        }
        const slot = row.variables[id];
        const type = symbols.spelling(typeName(slot.type));
        const argument = `${attributes(row.attributes, i)}${slot.scoped ? "scoped " : ""}${slot.mode}${type} ${slot.name}`;
        const note: borrow<Notes | null> = row.inputNotes.get(id);
        if (note === null) {
            args.push(argument);
        } else {
            let before: string[] = [];
            leading(before, note, "        ", false);
            const after = trailing(note, "        ");
            args.push(
                "\n" +
                    before.join("\n") +
                    (before.len() === 0 ? "" : "\n") +
                    "        " +
                    argument +
                    after +
                    (after.isEmpty() ? "" : "\n        "),
            );
        }
        names.push(slot.mode + slot.name);
    }
    const modifier = !member
        ? "static "
        : receiver !== null && row.variables[receiver].mode === "in "
          ? "readonly "
          : "";
    const type = symbols.spelling(typeName(row.result));
    const ctor = member && row.constructs;
    const signature =
        ctor && receiver !== null
            ? (args.len() === 0 ? "public " : "internal ") + row.variables[receiver].type.keyword
            : `internal ${modifier}${type} ${symbols.method(row.method)}`;
    const backing = ctor && receiver !== null && row.variables[receiver].type.separate ? " : this()" : "";
    lines.push(
        `    ${automatic(row, false)}${attributes(row.attributes, null)}${signature}(${args.join(", ")})${backing}${trailing(row.notes, "    ")}`,
    );
    lines.push("    {");
    const form: borrow<Execution> = row.execution;
    if (is<ReadyTask>(form)) {
        const result = symbols.spelling(typeName(row.outcome));
        const task = "global::System.Threading.Tasks.Task";
        const policy = symbols.executor.policy(row.result.policy);
        const release = policy.isEmpty() ? "" : ", " + policy;
        lines.push(
            `        try { return new(${task}.FromResult(Ready${row.method}(${names.join(", ")}))${release}); }`,
        );
        lines.push(
            `        catch (${symbols.support("Fault")} error) { return new(${task}.FromException<${result}>(error)${release}); }`,
        );
        lines.push("    }");
        lines.push(`    private static ${result} Ready${row.method}(${args.join(", ")})`);
        lines.push("    {");
    } else if (is<IteratorBody>(form) && !form.asyncRequest && row.unopened === null) {
        lines.push(`        return ${type}.Import(Items${row.method}(${names.join(", ")}));`);
        lines.push("    }");
        lines.push(
            `    private static global::System.Collections.Generic.IEnumerator<${row.result.item}> Items${row.method}(${args.join(", ")})`,
        );
        lines.push("    {");
    } else if (!row.flow.isEmpty()) {
        localTask(symbols, lines, row, tree);
        return;
    } else if (!is<Direct>(form)) {
        activation(symbols, lines, row, row.outcome);
        control(symbols, lines, row, "            ", tree);
        lines.push("        }");
        const initial = row.unopened;
        if (initial !== null && is<IteratorBody | GatedBody>(form) && form.asyncRequest) {
            unopened(symbols, lines, row, initial, tree);
        }
        lines.push("    }");
        return;
    }
    for (let i: uint32 = 0; !is<Direct>(form) && i < row.captures.len(); i += 1) {
        const id = row.captures[i];
        const slot = row.variables[id];
        const suffix = slot.mode === "" ? "" : ".Value";
        const access = slot.mode === "in " ? "ref readonly" : "ref";
        lines.push(
            `        ${access} var ${symbols.slots[id]} = ref context.Data<CompilerServices.E${row.method}>().f${i}${suffix};`,
        );
    }
    if (row.constructs && receiver !== null) {
        constructorStorage(symbols, lines, row, receiver, type);
    }
    control(symbols, lines, row, "        ", tree);
    if (row.constructs && row.explicitReceiver && receiver !== null) {
        lines.push(`        return ${symbols.slots[receiver]};`);
    }
    lines.push("    }");
}

export function programScope(runtime: boolean): string {
    return runtime ? "namespace Tsonic.Generated;\nusing global::Tsonic.Runtime;\n" : "namespace Tsonic.Generated;\n";
}

export class Part {
    sites: boolean;
    members: string[];
    readonly path: string;
    readonly owner: string;
    lines: string[];
    constructor(path: string, owner: string) {
        this.sites = false;
        this.path = path;
        this.owner = owner;
        this.lines = [];
        this.members = [];
    }
    text(runtime: boolean): string {
        if (this.sites) {
            return "namespace Tsonic.Runtime;\ninternal static class FaultSites\n{\n" + this.lines.join("\n") + "\n}\n";
        }
        let text = programScope(runtime) + "#pragma warning disable CS0162, CS0219, CS0649, CS8981\n";
        if (this.lines.len() !== 0) {
            const modifier = this.owner === "CompilerServices" ? "partial " : "";
            text += "internal static " + modifier + "class " + this.owner + "\n{\n" + this.lines.join("\n") + "\n}\n";
        }
        return text + this.members.join("\n");
    }
}

function append(parts: mut<Part[]>, current: uint32, member: string[]): void {
    for (const line of member) {
        parts[current].lines.push(line);
    }
}

function checkSites(parts: mut<Part[]>, tree: Tree): void {
    const shared = parts.len();
    let first = new Part("FaultSites", "FaultSites");
    first.sites = true;
    parts.push(move(first));
    let header: string[] = ["    internal static Fault.Site CheckSite(uint id)", "    {"];
    header.push("        return ((id - SiteBase) >> 8) switch {");
    let group: string[] = [];
    let id: uint32 = 0;
    let path = "";
    let literal = "";
    for (const row of tree.methods) {
        for (const site of row.expressionSites) {
            if (id === 0 || path !== site.path) {
                path = site.path;
                literal = quoted(path);
            }
            if (id % 256 === 0) {
                const part = id / 256;
                header.push(`            ${part}U => Sites${part}(id - SiteBase),`);
                group.push(`    private static Fault.Site Sites${part}(uint id) => id switch {`);
            }
            group.push(`        ${id}U => new(${row.method}U, ${id}U, ${literal}, ${site.line}U, ${site.column}U),`);
            id += 1;
            if (id % 256 === 0) {
                group.push("        _ => throw new global::System.InvalidOperationException() };");
                append(parts, shared, group);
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
        append(parts, shared, group);
    }
    header.push("            _ => throw new global::System.InvalidOperationException() };");
    header.push("    }");
    header.push("    internal const uint SiteBase = 0U;");
    header.push("    internal static uint ExternalFault(uint local) => SiteBase + local;");
    header.push(`    internal const uint SiteCount = ${id}U;`);
    append(parts, shared, header);
}

export function printModule(symbols: mut<Symbols>, tree: Tree, types: Struct[], faults: boolean): Part[] {
    let parts: Part[] = [];
    let positions = new Map<uint32, uint32>();
    for (const file of symbols.modules.files) {
        positions.set(file.key, parts.len());
        parts.push(new Part(file.value, symbols.modules.owners[file.key]));
    }
    for (const item of types) {
        const home = symbols.modules.homes.get(item.id);
        if (home !== null) {
            parts[positions[home]].members.push(printType(item));
        }
    }
    const shared = parts.len();
    parts.push(new Part("CompilerServices", "CompilerServices"));
    if (faults) {
        checkSites(parts, tree);
    }
    helpers(symbols, parts, shared, tree);
    const root = symbols.sourceRoot;
    for (const row of tree.methods) {
        if (row.lexical) {
            continue;
        }
        const position = positions[row.sourceModule];
        if (!root.isEmpty()) {
            let prefix = "";
            for (const character of parts[position].path) {
                if (character.code === 47) {
                    prefix += "../";
                }
            }
            symbols.sourceRoot = prefix + root;
        }
        let lines: string[] = [];
        symbols.enter(row);
        method(symbols, lines, row, tree);
        const receiver = row.receiver;
        if (receiver === null || row.explicitReceiver) {
            if (parts[position].lines.len() !== 0) {
                parts[position].lines.push("");
            }
            append(parts, position, lines);
        } else {
            const owner = row.variables[receiver].type.keyword;
            parts[position].members.push(`internal partial struct ${owner}\n{\n${lines.join("\n")}\n}\n`);
        }
    }
    symbols.sourceRoot = root;
    return move(parts);
}

function helpers(symbols: mut<Symbols>, parts: mut<Part[]>, initial: uint32, tree: Tree): void {
    const shared = initial;
    let lines: string[] = [];
    for (const row of tree.methods) {
        if (!row.lexical && row.captures.len() !== 0) {
            environment(lines, row);
        }
    }
    for (const note of tree.notes) {
        lines.push(`    // deprecated ${quoted(note.label)} ${quoted(note.text)}`);
    }
    append(parts, shared, lines);
    for (const item of tree.constants) {
        lines = [];
        const type = symbols.spelling(typeName(item.type));
        lines.push(`    internal static class C${item.id}`);
        lines.push("    {");
        lines.push(`        internal static ${type} Storage;`);
        lines.push(`        static C${item.id}() { Storage = ${operand(symbols, null, item.value)}; }`);
        lines.push("    }");
        append(parts, shared, lines);
    }
    for (const row of tree.policies) {
        lines = [];
        policy(symbols, lines, row);
        append(parts, shared, lines);
    }
    for (const row of tree.environments) {
        lines = [];
        work(symbols, lines, row, true);
        append(parts, shared, lines);
    }
    for (const row of tree.unwind) {
        lines = [];
        work(symbols, lines, row, false);
        append(parts, shared, lines);
    }
    for (const row of tree.adapters) {
        lines = [];
        adapter(symbols, lines, row);
        append(parts, shared, lines);
    }
    const root = tree.root;
    if (root !== null) {
        append(parts, shared, frameMethod(symbols, root));
    }
    let groups: string[][] = [];
    let workers = new Set<uint32>();
    callbacks(groups, tree, workers);
    for (const group of groups) {
        append(parts, shared, group);
    }
    for (const row of tree.dispatches) {
        lines = [];
        dispatch(symbols, lines, row, tree, false);
        if (!row.executor.isEmpty() && workers.contains(row.id) && (row.slot === null || row.slot === 0)) {
            dispatch(symbols, lines, row, tree, true);
        }
        append(parts, shared, lines);
    }
}

function dispatch(symbols: Symbols, lines: mut<string[]>, row: Dispatch, tree: Tree, plain: boolean): void {
    let parameters: string[] = [];
    if (!plain && !row.executor.isEmpty()) {
        parameters.push(row.executor + " executor");
    }
    parameters.push("global::Tsonic.Runtime.Binding target");
    let native: string[] = [];
    for (let i: uint32 = 0; i < row.inputs.len(); i += 1) {
        const input = row.inputs[i];
        const kept = row.kept.contains(i) && input.mode !== "";
        const type = typeName(input.type);
        parameters.push(kept ? `Loan<${type}> a${i}` : `${input.mode}${type} a${i}`);
        native.push(`${input.mode}a${i}${kept ? ".Value" : ""}`);
    }
    const output = typeName(row.result);
    const slot = row.slot;
    const name = slot === null ? `D${row.id}` : `I${row.id}_${slot}`;
    lines.push(`    internal static ${output} ${name}(${parameters.join(", ")})`);
    lines.push("    {");
    if (row.managed) {
        const tail = native.len() === 0 ? "" : ", " + native.join(", ");
        const caller = !row.executor.isEmpty() && native.len() !== 0;
        const invoke = `InvokeDelegate${row.id}(${withCaller(symbols.executor.caller, caller, "target" + tail)});`;
        const action = output === "void" ? invoke + " return;" : "return " + invoke;
        lines.push(`        if (target.Key == global::Tsonic.Runtime.Binding.DelegateTag) { ${action} }`);
    }
    const single = !plain && row.targets.len() + row.adapters.len() === 1;
    if (!single) {
        lines.push("        switch (target.Key)");
        lines.push("        {");
    }
    for (const id of row.adapters) {
        if (plain && symbols.executor.adapters.contains(id)) {
            continue;
        }
        const passed = withCaller(symbols.executor.caller, symbols.executor.adapters.contains(id), native.join(", "));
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
        if (plain && symbols.executor.methods.contains(method)) {
            continue;
        }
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
        // Dispatch uses the location directly only in arms whose formal holds it.
        const routine: borrow<Routine> = tree.methods[symbols.rows[method]];
        const offset = routine.inputs.len() - row.inputs.len();
        let args: string[] = [];
        for (let j: uint32 = 0; j < row.inputs.len(); j += 1) {
            const formal = routine.variables[routine.inputs[offset + j]];
            const retained = row.kept.contains(j) && !row.inputs[j].mode.isEmpty();
            const suffix = retained && !formal.type.address ? ".Value" : "";
            args.push(`${formal.mode}a${j}${suffix}`);
        }
        if (prefix !== "" && args.len() !== 0) {
            prefix += ", ";
        }
        const passed = withCaller(
            symbols.executor.caller,
            symbols.executor.methods.contains(method),
            prefix + args.join(", "),
        );
        const call = `${symbols.qualified(method)}(${passed});`;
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
    lines.push(`    internal partial struct ${name}`);
    lines.push("    {");
    for (let i: uint32 = 0; i < row.captures.len(); i += 1) {
        const slot = row.variables[row.captures[i]];
        const type = typeName(slot.type);
        const field = slot.mode === "" ? type : `Loan<${type}>`;
        lines.push(`        internal ${field} f${i};`);
    }
    lines.push("    }");
}

function localTask(symbols: mut<Symbols>, lines: mut<string[]>, row: Routine, tree: Tree): void {
    const policy = symbols.executor.policy(row.result.policy);
    const result = symbols.spelling(typeName(row.outcome));
    const owner = symbols.spelling(row.result.runner);
    const release = policy.isEmpty() ? "" : ", " + policy;
    lines.push(`        ${owner}? ${row.flow} = null;`);
    lines.push(`        return ${owner}.Start(${row.execute}(), ${row.flow}${release});`);
    lines.push(`        async global::System.Threading.Tasks.Task<${result}> ${row.execute}()`);
    lines.push("        {");
    control(symbols, lines, row, "            ", tree);
    lines.push("        }");
    lines.push("    }");
}
