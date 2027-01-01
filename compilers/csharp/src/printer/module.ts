import { leading, trailing } from "./comments.js";
import type { Notes } from "../tree/item.js";
import type { Struct } from "../tree/item.js";
import { printStored, printType } from "./struct.js";
import type { Execution } from "../tree/routine.js";
import { frameMethod } from "./runtime/frame.js";
import { withCaller } from "./runtime/executor.js";
import { callbacks } from "./callback.js";
import { activation } from "./runtime/async.js";
import { quoted } from "./machine/words.js";
import { attributes, methodAttributes } from "./attribute.js";
import { work, policy } from "./runtime/work.js";
import { operand, parameterList } from "./code.js";
import { type Routine, Direct, ReadyTask, IteratorBody, GatedBody } from "../tree/routine.js";
import { Symbols, typeName } from "./types.js";
import { adapter } from "./native.js";
import type { Contract, Dispatch, Receiver, Tree } from "../tree/tree.js";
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
        const name = symbols.spelling(storage.keyword);
        const initial = storage.indirect
            ? `${symbols.support("Owner")}.Create<${name}>()`
            : storage.separate
              ? `new ${name}()`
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

function methodModifiers(symbols: Symbols, row: Routine): string {
    const receiver = row.receiver;
    if (receiver === null || row.explicitReceiver) {
        return "internal static ";
    }
    const visibility = symbols.implementations.contains(row.method) ? "public " : "internal ";
    return row.variables[receiver].mode === "in " ? visibility + "readonly " : visibility;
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
        const prefix = symbols.extensions.contains(row.method) ? "this " : "";
        args.push(
            prefix +
                (local.scoped ? "scoped " : "") +
                local.mode +
                symbols.spelling(typeName(local.type)) +
                " " +
                local.name,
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
        args.push(parameter(argument, row.inputNotes.get(id)));
        names.push(slot.mode + slot.name);
    }
    const type = symbols.spelling(typeName(row.result));
    const ctor = member && row.constructs;
    const modifiers = methodModifiers(symbols, row);
    const signature =
        ctor && receiver !== null
            ? (args.len() === 0 ? "public " : "internal ") +
              (row.constructorName.isEmpty()
                  ? symbols.spelling(row.variables[receiver].type.keyword)
                  : row.constructorName)
            : `${modifiers}${type} ${symbols.method(row.method)}${row.parameters}`;
    const backing = ctor && receiver !== null && row.variables[receiver].type.separate ? " : this()" : "";
    methodAttributes(lines, row);
    const head = "    " + signature;
    const tail = backing + row.constraints + trailing(row.notes, "    ");
    lines.push(methodHeader(head, args, tail));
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
        lines.push(methodHeader(`    private static ${result} Ready${row.method}`, args, ""));
        lines.push("    {");
    } else if (is<IteratorBody>(form) && !form.asyncRequest && row.unopened === null) {
        lines.push(`        return ${type}.Import(Items${row.method}(${names.join(", ")}));`);
        lines.push("    }");
        lines.push(
            methodHeader(
                `    private static global::System.Collections.Generic.IEnumerator<${row.result.item}> Items${row.method}`,
                args,
                "",
            ),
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
    transferHelper(lines, row);
    control(symbols, lines, row, "        ", tree);
    if (row.constructs && row.explicitReceiver && receiver !== null && !row.blocks[0].departs) {
        lines.push(`        return ${symbols.slots[receiver]};`);
    }
    lines.push("    }");
}

function transferHelper(lines: mut<string[]>, row: Routine): void {
    if (!row.transfer.isEmpty()) {
        lines.push(`        static V ${row.transfer}<V>(ref V home) where V : struct`);
        lines.push("        {");
        lines.push("            var value = home;");
        lines.push("            home = default;");
        lines.push("            return value;");
        lines.push("        }");
        lines.push("");
    }
}

export function programScope(runtime: boolean): string {
    return runtime ? "using global::Tsonic.Runtime;\nnamespace Tsonic.Generated;\n" : "namespace Tsonic.Generated;\n";
}

export class Part {
    members: string[];
    readonly header: string;
    readonly path: string;
    readonly owner: string;
    lines: string[];
    constructor(path: string, owner: string, header: string) {
        this.header = header;
        this.path = path;
        this.owner = owner;
        this.lines = [];
        this.members = [];
    }
    text(): string {
        let text = this.header;
        if (this.lines.len() !== 0) {
            const modifier = this.owner === "CompilerServices" ? "partial " : "";
            text += "internal static " + modifier + "class " + this.owner + "\n{\n" + this.lines.join("\n") + "\n}\n";
        }
        return text + (this.lines.len() !== 0 && this.members.len() !== 0 ? "\n" : "") + this.members.join("\n");
    }
}

function append(parts: mut<Part[]>, current: uint32, member: string[]): void {
    for (const line of member) {
        parts[current].lines.push(line);
    }
}

export function printModule(symbols: mut<Symbols>, tree: Tree, types: Struct[]): Part[] {
    let parts: Part[] = [];
    let positions = new Map<uint32, uint32>();
    for (const file of symbols.modules.files) {
        positions.set(file.key, parts.len());
        const header = symbols.imports[file.key].header(symbols.modules.spaces[file.key], symbols.runtime);
        parts.push(new Part(file.value, symbols.modules.owners[file.key], header));
    }
    const shared = parts.len();
    parts.push(
        new Part("CompilerServices", "CompilerServices", programScope(symbols.runtime) + symbols.supportImports),
    );
    for (const item of tree.constants) {
        const home = item.module;
        if (home === null) {
            continue;
        }
        symbols.active = home;
        const position = positions[home];
        const name = symbols.constants[item.id];
        const type = symbols.spelling(typeName(item.type));
        const value = operand(symbols, null, item.value);
        if (parts[position].lines.len() !== 0) {
            parts[position].lines.push("");
        }
        if (symbols.constantCells.contains(item.id)) {
            const cell = symbols.support("Cell");
            parts[position].lines.push(`    internal static readonly ${cell}<${type}> ${name} = new(${value});`);
        } else if (
            item.type.scalar &&
            (type === "int" ||
                type === "uint" ||
                type === "bool" ||
                type === "long" ||
                type === "ulong" ||
                type === "byte" ||
                type === "short" ||
                type === "sbyte" ||
                type === "ushort")
        ) {
            parts[position].lines.push(`    internal const ${type} ${name} = ${value};`);
        } else {
            parts[position].lines.push(`    internal static readonly ${type} ${name} = ${value};`);
        }
    }
    symbols.active = null;
    contracts(symbols, parts[shared], tree);
    helpers(symbols, parts, shared, tree);
    const root = symbols.sourceRoot;
    for (const row of tree.methods) {
        if (row.lexical || row.representative !== row.method) {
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
            const receiverType = row.variables[receiver].type;
            const owner = receiverType.parameter.isEmpty() ? receiverType.keyword : receiverType.parameter;
            if (!symbols.bodies.containsKey(owner)) {
                let methods: string[] = [];
                symbols.bodies.set(owner, move(methods));
            }
            symbols.bodies[owner].push(lines.join("\n"));
        }
    }
    for (const item of types) {
        const storage = item.storageHome;
        if (storage !== null) {
            symbols.active = storage;
            parts[positions[storage]].members.push(printStored(item, symbols));
        }
        const home = symbols.modules.homes.get(item.id);
        if (home !== null && !item.duplicate) {
            symbols.active = home;
            const members: borrow<string[] | null> = symbols.bodies.get(item.definition);
            parts[positions[home]].members.push(printType(item, members, symbols));
        }
    }
    symbols.active = null;
    symbols.host = "";
    symbols.sourceRoot = root;
    return move(parts);
}

function requirementMember(symbols: Symbols, row: Routine, owner: string, contract: string): string {
    const receiver = row.receiver;
    if (receiver === null) {
        throw new Error("Missing selected C# interface receiver");
    }
    const self = row.variables[receiver];
    const exact = self.mode === "in ";
    const declaration = owner.isEmpty();
    let inputs: string[] = [];
    let args: string[] = [];
    if (exact) {
        inputs.push((self.scoped ? "scoped " : "") + "in " + (declaration ? "TSelf" : owner) + " " + self.name);
    }
    for (const id of row.inputs) {
        if (id !== receiver) {
            const input = row.variables[id];
            inputs.push((input.scoped ? "scoped " : "") + input.mode + typeName(input.type) + " " + input.name);
            args.push(input.mode + input.name);
        }
    }
    const name = symbols.method(row.method);
    const modifier = declaration ? (exact ? "static abstract " : "") : "static ";
    const target = declaration ? name : contract + "." + name;
    const head = "    " + modifier + typeName(row.result) + " " + target;
    const tail = declaration ? ";" : " => " + self.name + "." + name + "(" + args.join(", ") + ");";
    return methodHeader(head, inputs, tail);
}

function contracts(symbols: mut<Symbols>, shared: mut<Part>, tree: Tree): void {
    for (const entry of tree.contracts) {
        const contract: borrow<Contract> = entry.value;
        const name = contract.name;
        const declaration = contract.exact ? name + "<TSelf> where TSelf : struct, " + name + "<TSelf>" : name;
        let lines: string[] = ["internal interface " + declaration, "{"];
        for (const member of contract.members) {
            const sample: borrow<Routine> = tree.methods[symbols.rows[member.value]];
            lines.push(requirementMember(symbols, sample, "", ""));
        }
        lines.push("}");
        shared.members.push(lines.join("\n"));
        let owners = new Set<string>();
        for (const witness of contract.witnesses) {
            const row: borrow<Routine> = tree.methods[symbols.rows[witness.key]];
            const receiver = row.receiver;
            if (receiver === null) {
                throw new Error("Missing selected C# interface receiver");
            }
            const owner = row.variables[receiver].type.keyword;
            const declared = symbols.modules.declared.get(owner) ?? owner;
            const applied = contract.exact ? name + "<" + declared + ">" : name;
            if (owners.insert(owner)) {
                if (!symbols.interfaces.containsKey(owner)) {
                    let bases: string[] = [];
                    symbols.interfaces.set(owner, move(bases));
                }
                symbols.interfaces[owner].push(applied);
            }
            if (row.variables[receiver].mode === "in ") {
                if (!symbols.bodies.containsKey(owner)) {
                    let body: string[] = [];
                    symbols.bodies.set(owner, move(body));
                }
                const forward = requirementMember(symbols, row, declared, applied);
                symbols.bodies[owner].push(forward);
            } else {
                symbols.implementations.insert(row.method);
            }
        }
    }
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
        if (item.module !== null) {
            continue;
        }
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
    callbacks(symbols, groups, tree, workers);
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
    const binding = symbols.support("Binding");
    parameters.push(binding + " target");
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
    lines.push(methodHeader(`    internal static ${output} ${name}`, parameters, ""));
    lines.push("    {");
    if (row.managed) {
        const tail = native.len() === 0 ? "" : ", " + native.join(", ");
        const caller = !row.executor.isEmpty() && native.len() !== 0;
        const invoke = `InvokeDelegate${row.id}(${withCaller(symbols.executor.caller, caller, "target" + tail)});`;
        const action = output === "void" ? invoke + " return;" : "return " + invoke;
        lines.push(`        if (target.Key == ${binding}.DelegateTag) { ${action} }`);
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
        lines.push(single ? `        ${action}` : `            case ${binding}.NativeTag | ${id}U: ${action}`);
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

function methodHeader(head: string, inputs: string[], tail: string): string {
    return head + parameterList(head, inputs, tail, "    ") + tail;
}

function parameter(argument: string, note: Notes | null): string {
    if (note === null) {
        return argument;
    }
    let before: string[] = [];
    leading(before, note, "", false);
    before.push(argument);
    const after = trailing(note, "        ");
    return before.join("\n        ") + after + (after.isEmpty() ? "" : "\n        ");
}
