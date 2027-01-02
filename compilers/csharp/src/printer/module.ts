import type { CallableFamily, FunctionClass } from "../tree/callable.js";
import type { Struct } from "../tree/item.js";
import type { Notes } from "../tree/notes.js";
import {
    Direct,
    type Execution,
    GatedBody,
    givesUnit,
    IteratorBody,
    ReadyTask,
    type Routine,
} from "../tree/routine.js";
import type { Dispatch, Receiver, Tree } from "../tree/tree.js";
import { attributes, methodAttributes } from "./attribute.js";
import { callbacks } from "./callback.js";
import { operand, parameterList } from "./code.js";
import { leading, trailing } from "./comments.js";
import { control, unopened } from "./control.js";
import { quoted } from "./machine/words.js";
import { adapter } from "./native.js";
import { activation, Generics } from "./runtime/async.js";
import { arrowClass, formOf, functionClass } from "./runtime/callable.js";
import { withCaller } from "./runtime/executor.js";
import { frameMethod } from "./runtime/frame.js";
import { memberAnswer, memberInterface, nativeMembers } from "./runtime/items.js";
import { ending, policy, work } from "./runtime/work.js";
import { printType } from "./struct.js";
import { NativeMembers, Symbols, typeName } from "./types.js";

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
    const owner = row.variables[receiver].type.struct();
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

// Where a method takes the executor. An arrow takes it as the class of its type says, also if it does not use it.
class ExecutorInput {
    readonly type: string;
    readonly name: string;
    readonly first: boolean;
    readonly last: boolean;

    constructor(symbols: Symbols, row: Routine) {
        if (row.base.isEmpty()) {
            this.type = row.executor;
            this.name = row.caller;
            this.first = !row.executor.isEmpty() && !row.optionalExecutor;
            this.last = row.optionalExecutor;
            return;
        }
        const form = formOf(symbols, row.base);
        const family: borrow<CallableFamily> = symbols.callables.families[form.family];
        this.type = symbols.callables.executor;
        this.name = row.caller;
        this.first = family.first();
        this.last = family.last();
    }
}

// C# admits no reference among the inputs of an iterator.
function byValue(inputs: string[]): string[] {
    let result: string[] = [];
    for (const input of inputs) {
        const space = input.startsWith("in ") ? input.find(" ") : null;
        result.push(space === null ? input : input.slice(input.next(space) ?? input.end(), input.end()));
    }
    return move(result);
}

function method(symbols: mut<Symbols>, lines: mut<string[]>, row: Routine, tree: Tree): void {
    leading(lines, row.notes, "    ", true);
    let args: string[] = [];
    let names: string[] = [];
    const arrow = !row.base.isEmpty();
    const executor = new ExecutorInput(symbols, row);
    if (executor.first) {
        args.push(executor.type + " " + executor.name);
        names.push(executor.name);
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
    if (executor.last) {
        args.push(`${executor.type} ${executor.name} = null!`);
        names.push(executor.name);
    }
    const type = givesUnit(row) ? symbols.support("Unit") : symbols.spelling(typeName(row.result));
    const ctor = member && row.constructs;
    // The class of an arrow has the parameters and their bounds, so nothing in it repeats them.
    const parameters = arrow ? "" : symbols.arguments(row.method, row.ownerParameters, row.ownParameters);
    const where = arrow ? "" : symbols.spelling((member ? "" : row.ownerConstraints) + row.ownConstraints);
    // The second method or the class of a function that waits or yields has the same type parameters.
    const helper = `${row.method}${parameters}`;
    const modifiers = methodModifiers(symbols, row);
    const signature =
        ctor && receiver !== null
            ? (args.len() === 0 ? "public " : "internal ") + symbols.structOf(row.method)
            : arrow
              ? `internal override ${type} Invoke`
              : `${modifiers}${type} ${symbols.method(row.method)}${parameters}`;
    // An arrow is an object, and its helpers reach the captures through it.
    const scope = arrow ? "private " : "private static ";
    const backing = ctor && receiver !== null && row.variables[receiver].type.separate ? " : this()" : "";
    methodAttributes(lines, row);
    const head = "    " + signature;
    const tail = backing + where + trailing(row.notes, "    ");
    lines.push(methodHeader(head, args, tail));
    lines.push("    {");
    const form: borrow<Execution> = row.execution;
    if (is<ReadyTask>(form)) {
        const result = symbols.spelling(typeName(row.outcome));
        const task = "global::System.Threading.Tasks.Task";
        const policy = symbols.spelling(symbols.executor.of(row.result));
        const release = policy.isEmpty() ? "" : ", " + policy;
        lines.push(`        try { return new(${task}.FromResult(Ready${helper}(${names.join(", ")}))${release}); }`);
        lines.push(
            `        catch (${symbols.support("Fault")} error) { return new(${task}.FromException<${result}>(error)${release}); }`,
        );
        lines.push("    }");
        lines.push(methodHeader(`    ${scope}${result} Ready${helper}`, args, where));
        lines.push("    {");
    } else if (is<IteratorBody>(form) && !form.asyncRequest && row.unopened === null) {
        lines.push(`        return ${type}.Import(Items${helper}(${byValue(names).join(", ")}));`);
        lines.push("    }");
        lines.push(
            methodHeader(
                `    ${scope}global::System.Collections.Generic.IEnumerator<${symbols.spelling(row.result.item)}> Items${helper}`,
                byValue(args),
                where,
            ),
        );
        lines.push("    {");
    } else if (!row.flow.isEmpty()) {
        localTask(symbols, lines, row, tree);
        return;
    } else if (!is<Direct>(form)) {
        activation(symbols, lines, row, row.outcome, new Generics(parameters, where));
        control(symbols, lines, row, "            ", tree);
        lines.push("        }");
        const initial = row.unopened;
        if (initial !== null && is<IteratorBody | GatedBody>(form) && form.asyncRequest) {
            unopened(symbols, lines, row, initial, tree);
        }
        lines.push("    }");
        return;
    }
    if (row.constructs && receiver !== null) {
        constructorStorage(symbols, lines, row, receiver, type);
    }
    control(symbols, lines, row, "        ", tree);
    if (row.constructs && row.explicitReceiver && receiver !== null && !row.blocks[0].departs) {
        lines.push(`        return ${symbols.slots[receiver]};`);
    }
    if (givesUnit(row) && !row.blocks[0].departs) {
        lines.push("        return default;");
    }
    lines.push("    }");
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
        if (!row.base.isEmpty()) {
            lines = arrowClass(symbols, row, lines, tree);
        }
        const receiver = row.receiver;
        if (receiver === null || row.explicitReceiver) {
            if (parts[position].lines.len() !== 0) {
                parts[position].lines.push("");
            }
            append(parts, position, lines);
        } else {
            const owner = symbols.holder(row.method);
            if (!symbols.bodies.containsKey(owner)) {
                let methods: string[] = [];
                symbols.bodies.set(owner, move(methods));
            }
            symbols.bodies[owner].push(lines.join("\n"));
        }
    }
    for (const item of types) {
        const end: borrow<Routine | null> = item.end;
        if (end !== null) {
            const lines = ending(symbols, end, symbols.modules.homes.get(item.id));
            symbols.ends.set(item.type.struct(), move(lines));
        }
    }
    for (const item of types) {
        const home = symbols.modules.homes.get(item.id);
        if (home !== null) {
            symbols.active = home;
            symbols.natives = nativeMembers(symbols, tree.answers, item.type.struct());
            const members: borrow<string[] | null> = symbols.bodies.get(item.stem);
            parts[positions[home]].members.push(printType(item, members, symbols));
        }
    }
    symbols.natives = new NativeMembers();
    symbols.active = null;
    symbols.host = "";
    symbols.sourceRoot = root;
    return move(parts);
}

function helpers(symbols: mut<Symbols>, parts: mut<Part[]>, initial: uint32, tree: Tree): void {
    const shared = initial;
    let lines: string[] = [];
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
    for (const row of tree.interfaces) {
        append(parts, shared, memberInterface(symbols, row));
    }
    for (const row of tree.answers) {
        if (row.home !== null) {
            continue;
        }
        append(parts, shared, memberAnswer(symbols, row));
    }
    for (const row of tree.policies) {
        lines = [];
        policy(symbols, lines, row);
        append(parts, shared, lines);
    }
    for (const row of tree.unwind) {
        lines = [];
        work(symbols, lines, row);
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
        if (!row.executor.isEmpty() && workers.contains(row.id) && row.slot === 0) {
            dispatch(symbols, lines, row, tree, true);
        }
        append(parts, shared, lines);
    }
    let adapters = new Map<uint32, uint32>();
    for (let i: uint32 = 0; i < tree.adapters.len(); i += 1) {
        adapters.set(tree.adapters[i].id, i);
    }
    let named: FunctionClass[] = [];
    for (const row of symbols.classes) {
        named.push(row.value);
    }
    for (const row of named) {
        const lines = functionClass(symbols, row, tree, adapters);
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
    const name = `I${row.id}_${slot}`;
    lines.push(methodHeader(`    internal static ${output} ${name}`, parameters, ""));
    lines.push("    {");
    if (row.managed) {
        const tail = native.len() === 0 ? "" : ", " + native.join(", ");
        const caller = !row.executor.isEmpty() && native.len() !== 0;
        const invoke = `InvokeDelegate${row.id}(${withCaller(symbols.executor.caller, caller, "target" + tail)});`;
        const action = output === "void" ? invoke + " return;" : "return " + invoke;
        lines.push(`        if (target.Key == ${binding}.DelegateTag) { ${action} }`);
    }
    const single = !plain && row.targets.len() === 1;
    if (!single) {
        lines.push("        switch (target.Key)");
        lines.push("        {");
    }
    for (let i: uint32 = 0; i < row.targets.len(); i += 1) {
        const method = row.targets[i];
        if (plain && symbols.takesExecutor(method)) {
            continue;
        }
        const receiver: borrow<Receiver> = row.receivers[i];
        const armIndex = receiver.armIndex;
        const own = typeName(receiver.type);
        let prefix = receiver.type.view
            ? `target.Range<${own}>()`
            : row.receiversKept.contains(method) && receiver.mode !== ""
              ? `target.Place<${own}>()`
              : receiver.mode === ""
                ? `target.Consume<${own}>()`
                : `${receiver.mode}target.Data<${own}>()`;
        // Dispatch uses the location directly only in arms whose formal holds it.
        const routine: borrow<Routine> = tree.methods[symbols.rows[symbols.body(method)]];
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
        const passed = symbols.passed(method, prefix + args.join(", "));
        const call = `${symbols.applied(method)}(${passed});`;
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

function localTask(symbols: mut<Symbols>, lines: mut<string[]>, row: Routine, tree: Tree): void {
    const policy = symbols.spelling(symbols.executor.of(row.result));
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
