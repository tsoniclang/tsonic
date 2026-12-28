import { callbacks } from "./callback.js";
import { activation } from "./async.js";
import { quoted } from "./words.js";
import { attributes, automatic } from "./attribute.js";
import { work, policy } from "./work.js";
import { type Expression, Invoke, Reference, Literal, TextLiteral, DefaultValue } from "../tree/expression.js";
import { invocation, operand } from "./code.js";
import type { Routine } from "../tree/routine.js";
import { Symbols, typeName, localsByType, cell } from "./types.js";
import { type Type } from "../tree/type.js";
import { opensBlock, closesBlock, If, Else, End, type Statement, Background, Park, ReceiveItem, Goto, Label, Passage, Unreachable, Line, Return, Raise, Wait, RequestItem, Assign, Finalize } from "../tree/statement.js";
import { adapter } from "./native.js";
import type { Dispatch, Receiver, Tree } from "../tree/tree.js";
import { label, statement } from "./statement.js";

function forwarded(symbols: Symbols, row: Routine, id: uint32): string {
    const mode = row.slots[id].mode;
    if (row.kept.has(id)) return mode === "" ? `input${id}` : `loan${id}`;
    return `${mode}${symbols.slots[id]}`;
}

// Only an escaping result needs a task and an observation right.
function wrapper(symbols: Symbols, lines: mut<string[]>, row: Routine, result: Type, signature: string): void {
    let args: string[] = [];
    for (const id of row.inputs) args.add(forwarded(symbols, row, id));
    const type = typeName(result);
    const task = "global::System.Threading.Tasks.Task";
    lines.add(`        var flow = new ${row.result.runner}();`);
    lines.add(`        try { return flow.Attach(${task}.FromResult(Ready${row.method}(${args.join(", ")}))); }`);
    lines.add(`        catch (Fault error) { return flow.Attach(${task}.FromException<${type}>(error)); }`);
    lines.add("    }");
    lines.add(`    private static ${type} Ready${row.method}(${signature})`);
    lines.add("    {");
}

// The only common continuation of these two arms is a plain return
// and possibly the single scalar copy that prepares it. Print it twice.
function finalTail(row: Routine): uint32 {
    const count = row.statements.count;
    if (count < 4 || row.outcome !== null || row.captures.count !== 0 || !row.result.scalar || row.result.address) return 0;
    // As in body, line markers do not execute and a terminal return
    // already makes the following unreachable sentinel redundant.
    let stop = count;
    while (stop > 0 && is<Line | Unreachable>(row.statements[stop - 1])) stop -= 1;
    if (stop < 4) return 0;
    const last: borrow<Statement> = row.statements[stop - 1];
    if (!is<Return>(last) || last.slot === null) return 0;
    stop -= 1;
    while (stop > 0 && is<Line>(row.statements[stop - 1])) stop -= 1;
    if (stop < 3) return 0;
    const previous: borrow<Statement> = row.statements[stop - 1];
    if (is<Assign>(previous)) {
        const target: borrow<Reference | null> = previous.target;
        const value: borrow<Expression> = previous.value;
        if (target === null || target.slot !== last.slot || target.fields.count !== 0 || target.constant || target.address) return 0;
        if (!is<Reference>(value) || value.constant || value.fields.count !== 0 || value.address || value.materialize !== null || value.arm !== null) return 0;
        if (!row.slots[value.slot].type.scalar || !row.slots[value.slot].mode.isEmpty || row.omitted.has(target.slot)) return 0;
        if (!row.slots[target.slot].mode.isEmpty || previous.install || previous.bind || previous.collect) return 0;
        stop -= 1;
        while (stop > 0 && is<Line>(row.statements[stop - 1])) stop -= 1;
    }
    if (stop < 3 || !is<End>(row.statements[stop - 1])) return 0;
    let branch = false;
    let other = false;
    for (let i: uint32 = 0; i < stop - 1; i += 1) {
        const item: borrow<Statement> = row.statements[i];
        if (is<Line>(item)) continue;
        if (is<If>(item) && !branch) { branch = true; continue; }
        if (is<Else>(item) && branch && !other) { other = true; continue; }
        if (!is<Assign>(item) || item.bind || item.install || item.collect) return 0;
    }
    return other ? count - stop : 0;
}

function method(symbols: Symbols, lines: mut<string[]>, row: Routine): void {
    let args: string[] = [];
    let inputs = new Set<uint32>();
    if (row.captures.count !== 0) {
        environment(lines, row);
        args.add("Binding context");
    }
    for (const id of row.inputs) {
        inputs.add(id);
        if (row.receiver !== null && row.receiver === id) continue;
        const position: uint32 = row.captures.count === 0 ? args.count : args.count - 1;
        const mode = row.slots[id].mode;
        const name = typeName(row.slots[id].type);
        const retained = row.kept.has(id) && mode !== "";
        const prefix = retained ? `Loan<${name}> loan${id}` : mode + name + " " +
            (row.kept.has(id) ? `input${id}` : symbols.slots[id]);
        args.add(`${attributes(row.attributes, position)}${prefix}`);
    }
    const tail = finalTail(row);
    const receiver = row.receiver;
    const modifier = receiver === null ? "static " : row.slots[receiver].mode === "in " ? "readonly " : "";
    const owner = receiver === null ? "" : row.slots[receiver].type.keyword;
    const signature = row.constructs ? (args.count === 0 ? "public " : "internal ") + owner :
        `internal ${modifier}${typeName(row.result)} ${symbols.method(row.method)}`;
    lines.add(`    ${automatic(row, tail !== 0)}${attributes(row.attributes, null)}${signature}(${args.join(", ")})`);
    lines.add("    {");
    const outcome = row.outcome;
    if (outcome !== null && row.immediate !== null) wrapper(symbols, lines, row, outcome, args.join(", "));
    if (row.directIterator) {
        let names: string[] = [];
        for (const id of row.inputs) names.add(forwarded(symbols, row, id));
        lines.add(`        return ${typeName(row.result)}.Import(Items${row.method}(${names.join(", ")}));`);
        lines.add("    }");
        lines.add(`    private static global::System.Collections.Generic.IEnumerator<${row.result.item}> Items${row.method}(${args.join(", ")})`);
        lines.add("    {");
    }
    if (outcome === null || row.immediate !== null || row.directIterator) locals(symbols, lines, row, inputs);
    else {
        activation(symbols, lines, row, outcome);
        for (const id of row.nativeSlots) inputs.add(id);
        localsByType(symbols, lines, row, inputs);
    }
    body(symbols, lines, row, tail);
    lines.add("#line default");
    if (outcome !== null && row.immediate === null && !row.directIterator)
        lines.add("        }");
    lines.add("    }");
}

function locals(symbols: Symbols, lines: mut<string[]>, row: Routine, inputs: Set<uint32>): void {
    localsByType(symbols, lines, row, inputs);
    for (const id of row.inputs) {
        if (!row.kept.has(id)) continue;
        const type = typeName(row.slots[id].type);
        if (row.slots[id].mode === "") cell(symbols, lines, id, type, `input${id}`);
        else lines.add(`        ref ${type} ${symbols.slots[id]} = ref loan${id}.Value;`);
    }
    for (const local of row.cells) lines.add(`        ${typeName(local.value)}? storage${local.key} = null;`);
    for (let i: uint32 = 0; i < row.captures.count; i += 1) {
        const index = row.captures[i];
        const slot = row.slots[index];
        const access = slot.mode === "in " ? "ref readonly" : "ref";
        const suffix = slot.mode === "" ? "" : ".Value";
        if (row.kept.has(index)) {
            const source = `context.Data<E${row.method}>().f${i}`;
            const hold = slot.mode === "" ? `Loan.Of(() => ref ${source})` : source;
            lines.add(`        var loan${index} = ${hold};`);
        }
        lines.add(`        ${access} ${typeName(slot.type)} ${symbols.slots[index]} = ref context.Data<E${row.method}>().f${i}${suffix};`);
    }
}

function mapped(item: Statement): boolean {
    if (is<Assign>(item)) {
        const value: borrow<Expression> = item.value;
        if (is<Literal | TextLiteral | DefaultValue>(value)) return false;
        if (is<Reference>(value)) return value.materialize !== null || value.arm !== null;
        return true;
    }
    return is<Raise | Wait | RequestItem | Background | Park | ReceiveItem>(item);
}

// C# advances the logical line after every physical line, including braces.
// Reuse a file name, never a stale line number at a second call on the same line.
class Mapping {
    site: Line | null;
    path: string;
    next: uint32;
    constructor() { this.site = null; this.path = "\u0000"; this.next = 0; }

    write(this: mut<Mapping>, lines: mut<string[]>, item: Statement): void {
        const site = this.site;
        if (site !== null && mapped(item)) {
            if (site.hidden) {
                if (!site.path.isEmpty) lines.add(`// source ${site.line} ${quoted(site.path)}`);
                if (this.next !== 0 || this.path !== "") lines.add("#line hidden");
                this.path = "";
            } else if (site.path !== this.path) {
                lines.add(`#line ${site.line} "${site.path}"`);
                this.path = site.path;
            } else if (site.line !== this.next) lines.add(`#line ${site.line}`);
            this.next = site.hidden ? 0 : site.line;
        }
        if (this.next !== 0) this.next += 1;
    }
}

function body(symbols: Symbols, lines: mut<string[]>, row: Routine, tail: uint32): void {
    if (row.fallible) lines.add("        Fault? releaseError = null;");
    if (row.savesFailure) lines.add("        Fault? lastRelease = null;");
    for (const flag of row.flags) lines.add(`        bool flag${flag} = false;`);
    for (const scope of row.selectors) lines.add(`        long case${scope} = -1;`);
    let targets = new Set<string>();
    for (const item of row.statements) {
        if (is<Goto>(item) && !item.round) targets.add(label(item.target));
        if (is<Passage>(item)) targets.add(`finish${item.guard}`);
    }
    let mapping = new Mapping();
    let terminal = false;
    let levels: string[] = ["        "];
    const pairs: borrow<Map<uint32, uint32> | null> = row.immediate;
    const stop = row.statements.count - tail;
    for (let i: uint32 = 0; i < stop; i += 1) {
        const item: borrow<Statement> = row.statements[i];
        if (is<Line>(item)) { mapping.site = item; continue; }
        const wait = pairs === null ? null : pairs.get(i);
        if (wait !== null) {
            const end: borrow<Statement> = row.statements[wait];
            if (!is<Assign>(item) || !is<Invoke>(item.value) || !is<Wait>(end)) throw new Error("Missing direct wait");
            mapping.write(lines, item);
            const target = end.result;
            const prefix = target === null ? "" : `${symbols.slots[target]} = `;
            lines.add(levels[levels.count - 1] + prefix + invocation(symbols, item.value, "Ready") + ";");
            terminal = false;
            i = wait + 3;
            continue;
        }
        if (is<Assign>(item)) {
            const target: borrow<Reference | null> = item.target;
            if (target !== null && !target.constant && row.omitted.has(target.slot) && (item.bind || !row.directPlaces.has(target.slot))) continue;
        }
        if (tail !== 0 && is<Else | End>(item)) {
            for (let j = stop; j < row.statements.count; j += 1) {
                const part: borrow<Statement> = row.statements[j];
                if (is<Line>(part)) { mapping.site = part; continue; }
                if (is<Unreachable>(part)) continue;
                mapping.write(lines, part);
                lines.add(levels[levels.count - 1] + statement(symbols, row, part, false));
            }
        }
        if (closesBlock(item)) levels.pop();
        const indent = levels[levels.count - 1];
        const named = is<Label>(item) ? targets.has(label(item)) : is<Finalize>(item) ? targets.has(`finish${item.id}`) : true;
        if (terminal && is<Unreachable>(item)) continue;
        const code = statement(symbols, row, item, named);
        if (code.isEmpty) continue;
        mapping.write(lines, item);
        terminal = is<Goto>(item) || is<Passage>(item) || is<Raise>(item) || is<Return>(item);
        lines.add(indent + code);
        if (opensBlock(item)) levels.add(indent + "    ");
    }
}

export class Part {
    members: string[];
    readonly source: uint32 | null;
    readonly index: uint32;
    lines: string[];
    constructor(source: uint32 | null, index: uint32) {
        this.source = source;
        this.index = index;
        this.lines = [];
        this.members = [];
    }
    text(): string {
        return "namespace Tsonic.Generated;\n#pragma warning disable CS0162, CS0219\ninternal static partial class M0\n{\n" + this.lines.join("\n") + "\n}\n" + this.members.join("\n");
    }
}

function append(parts: mut<Part[]>, current: uint32, member: string[]): uint32 {
    let position = current;
    if (parts[current].lines.count !== 0 && parts[current].lines.count + member.count > 8184) {
        const source = parts[current].source;
        const index = parts[current].index;
        position = parts.count;
        parts.add(new Part(source, index + 1));
    }
    for (const line of member) parts[position].lines.add(line);
    return position;
}

// The embedded pattern reader has its own module. Reserve its constant
// range first so that the shared runtime can resolve either origin.
function checkSites(parts: mut<Part[]>, initial: uint32, tree: Tree, reader: boolean): uint32 {
    let shared = initial;
    let header: string[] = ["    internal static Fault.Site CheckSite(uint id)", "    {"];
    if (reader) {
        header.add("        if (id < PatternReader.M0.SiteCount) return PatternReader.M0.CheckSite(id);");
    }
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
            group.add(`        ${id}U => new(${row.method}U, ${site.operation}U, ${quoted(site.path)}, ${site.line}U, ${site.column}U),`);
            id += 1;
            if (id % 256 === 0) {
                group.add("        _ => throw new global::System.InvalidOperationException() };");
                shared = append(parts, shared, group);
                group = [];
            }
        }
    }
    if (id === 0) {
        let empty: string[] = ["    internal static Fault.Site CheckSite(uint id) => " +
            (reader ? "PatternReader.M0.CheckSite(id);" : "throw new global::System.InvalidOperationException();")];
        return append(parts, shared, empty);
    }
    if (group.count !== 0) {
        group.add("        _ => throw new global::System.InvalidOperationException() };");
        shared = append(parts, shared, group);
    }
    header.add("            _ => throw new global::System.InvalidOperationException() };");
    header.add("    }");
    header.add(`    internal const uint SiteBase = ${reader ? "PatternReader.M0.SiteCount" : "0U"};`);
    header.add(`    internal const uint SiteCount = ${id}U;`);
    return append(parts, shared, header);
}

export function printModule(symbols: mut<Symbols>, tree: Tree, faults: boolean, reader: boolean): Part[] {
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
    if (faults) shared = checkSites(parts, shared, tree, reader);
    helpers(symbols, parts, shared, tree);
    for (const row of tree.methods) {
        let lines: string[] = [];
        symbols.enter(row);
        method(symbols, lines, row);
        const position = positions.get(row.sourceModule) ?? 0;
        const receiver = row.receiver;
        if (receiver === null) positions.set(row.sourceModule, append(parts, position, lines));
        else {
            const owner = row.slots[receiver].type.keyword;
            parts[position].members.add(`internal partial struct ${owner}\n{\n${lines.join("\n")}\n}\n`);
        }
    }
    return move(parts);
}

function helpers(symbols: Symbols, parts: mut<Part[]>, initial: uint32, tree: Tree): void {
    let shared = initial;
    let lines: string[] = [];
    for (const note of tree.notes) lines.add(`    // deprecated ${quoted(note.label)} ${quoted(note.text)}`);
    shared = append(parts, shared, lines);
    for (const item of tree.constants) {
        lines = [];
        const type = typeName(item.type);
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
    for (const group of groups) shared = append(parts, shared, group);
    for (const row of tree.dispatches) {
        lines = [];
        dispatch(symbols, lines, row);
        shared = append(parts, shared, lines);
    }
}

function dispatch(symbols: Symbols, lines: mut<string[]>, row: Dispatch): void {
    let parameters: string[] = ["Binding target"];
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
        lines.add(`        if (target.Key == Binding.DelegateTag) { ${action} }`);
    }
    const single = row.targets.count + row.adapters.count === 1;
    if (!single) {
        lines.add("        switch (target.Key)");
        lines.add("        {");
    }
    for (const id of row.adapters) {
        const call = `N${id}(${native.join(", ")});`;
        const action = output === "void" ? call + " return;" : "return " + call;
        lines.add(single ? `        ${action}` : `            case Binding.NativeTag | ${id}U: ${action}`);
    }
    for (let i: uint32 = 0; i < row.targets.count; i += 1) {
        const method = row.targets[i];
        let armIndex = method;
        let prefix = row.environments.has(method) ? "target" : "";
        if (slot !== null) {
            const receiver: borrow<Receiver> = row.receivers[i];
            armIndex = receiver.armIndex;
            if (receiver.type.view) prefix = `target.Range<${typeName(receiver.type)}>()`;
            else if (row.receiversKept.has(method) && receiver.mode !== "") prefix = `target.Place<${typeName(receiver.type)}>()`;
            else prefix = receiver.mode === "" ? `target.Consume<${typeName(receiver.type)}>()` :
                `${receiver.mode}target.Data<${typeName(receiver.type)}>()`;
        }
        if (prefix !== "" && args.count !== 0) prefix += ", ";
        const call = `M0.${symbols.method(method)}(${prefix}${args.join(", ")});`;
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
    lines.add(`    private partial struct ${name}`);
    lines.add("    {");
    for (let i: uint32 = 0; i < row.captures.count; i += 1) {
        const slot = row.slots[row.captures[i]];
        const type = typeName(slot.type);
        const field = slot.mode === "" ? type : `Loan<${type}>`;
        lines.add(`        internal ${field} f${i};`);
    }
    lines.add("    }");
}
