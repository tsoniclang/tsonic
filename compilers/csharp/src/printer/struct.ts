import type { ImplicitlyCopyable } from "@platform/core";
import { type Routine } from "../tree/routine.js";
import { leading, trailing } from "./comments.js";
import type { Notes } from "../tree/notes.js";
import { tagged } from "./code.js";
import { addressType } from "./machine/pointer.js";
import { attributes, inlineHint } from "./attribute.js";
import { typeName, type Symbols } from "./types.js";
import { slotName } from "../tree/type.js";
import { type Placement, type Struct, type UnionPart } from "../tree/item.js";

export function printLayouts(
    widths: Set<uint32>,
    rawAddress: boolean,
    views: string,
    compare: boolean,
    words: boolean,
): string {
    let lines: string[] = [];
    if (rawAddress) {
        addressType(lines, views, compare, words);
    }
    for (const width of widths) {
        if (width !== 0) {
            lines.push(`[global::System.Runtime.CompilerServices.InlineArray(${width})]`);
            lines.push(`internal struct V${width}<T> : Extent<T,V${width}<T>>`);
            lines.push("{");
            lines.push("    private T first;");
            lines.push(`    public static uint Length => ${width}U;`);
            lines.push(`    public static global::System.Span<T> Write(ref V${width}<T> source) => source;`);
            lines.push(`    public static global::System.ReadOnlySpan<T> Read(in V${width}<T> source) => source;`);
            lines.push("}");
        }
    }
    return lines.len() === 0 ? "" : lines.join("\n") + "\n";
}

// The length of a list on the heap as a type: LongList<int, Length1000>.
// A type function whose identity an argument carries is a type without a value.
export function printLengths(lengths: Set<uint32>, functions: uint32[]): string {
    let lines: string[] = [];
    for (const length of lengths) {
        lines.push(`internal struct Length${length} : Number<uint> { public uint Value => ${length}U; }`);
    }
    for (const row of functions) {
        lines.push(`internal struct TypeFunction${row};`);
    }
    return lines.len() === 0 ? "" : lines.join("\n") + "\n";
}

// Only the program constructs such a struct. The runtime fills none of its fields.
function plainRecord(item: Struct): boolean {
    return (
        item.parameters.len() === 0 &&
        item.tags.len() === 0 &&
        item.attributes.len() === 0 &&
        item.alignment <= 1 &&
        !item.type.separate &&
        !item.type.indirect &&
        item.placement === null
    );
}

export function printType(item: Struct, members: string[] | null, symbols: Symbols): string {
    let lines: string[] = [];
    // The program uses the type and never constructs it, so nothing assigns its fields.
    const idle =
        (item.constructs || plainRecord(item)) &&
        item.fields.len() !== 0 &&
        !(item.type.retained && item.type.copyMethod()) &&
        !symbols.constructed.contains(item.type.struct());
    if (idle) {
        lines.push("#pragma warning disable CS0649");
    }
    leading(lines, item.notes, "", true);
    const placement: borrow<Placement | null> = item.placement;
    if (placement !== null) {
        const abi = "global::System.Runtime.InteropServices";
        lines.push(
            `[${abi}.StructLayout(${abi}.LayoutKind.Explicit, Size = ${placement.size}, Pack = ${placement.alignment})]`,
        );
    }
    const name = symbols.spelling(item.definition());
    const end: borrow<Routine | null> = item.end;
    let bases: string[] = [];
    if (item.type.retained) {
        bases.push(`${symbols.support("IStored")}<${name}>`);
    }
    if (item.handle !== null && end !== null) {
        bases.push(`${symbols.support("OwnedValue")}<${name}>`);
    }
    if (end !== null && end.stepped) {
        bases.push(symbols.support("PendingAction"));
    }
    if (item.unionPattern) {
        bases.push("global::System.Runtime.CompilerServices.IUnion");
    }
    if (item.answers) {
        bases.push(`${symbols.support("IVariant")}<${name}>`);
        for (const field of item.fields) {
            bases.push(`${symbols.support("IArm")}<${name}, ${symbols.spelling(slotName(field))}>`);
        }
        for (const part of item.parts) {
            bases.push(`${symbols.support("IArm")}<${name}, ${symbols.spelling(slotName(part.type))}>`);
        }
    }
    if (item.nested !== null) {
        bases.push(`${symbols.support("IAlternatives")}<${name}>`);
    }
    for (const contract of symbols.natives.contracts) {
        bases.push(contract);
    }
    const answered = bases.len() === 0 ? "" : " : " + bases.join(", ");
    if (item.unionPattern) {
        lines.push("[global::System.Runtime.CompilerServices.Union]");
    }
    lines.push(
        `${attributes(item.attributes, null)}internal struct ${name}${answered}${symbols.spelling(item.constraints)}${trailing(item.notes, "")}`,
    );
    lines.push("{");
    if (placement !== null) {
        packedFields(lines, item, placement, symbols);
    } else if (item.tags.len() !== 0) {
        variant(lines, item, symbols);
    } else if (item.type.separate) {
        backing(lines, item, symbols);
    } else {
        for (let i: uint32 = 0; i < item.fields.len(); i += 1) {
            const after = fieldComment(lines, item, i);
            const prefix = "    " + attributes(item.attributes, i);
            if (item.fields[i].cell) {
                lines.push(
                    `${prefix}internal global::Tsonic.Runtime.Cell<${symbols.spelling(item.fields[i].keyword)}> ${item.names[i]};${after}`,
                );
            } else if (item.properties.contains(i)) {
                lines.push(
                    `${prefix}internal ${symbols.spelling(typeName(item.fields[i]))} ${item.names[i]} { get; set; }${after}`,
                );
            } else {
                lines.push(`${prefix}internal ${symbols.spelling(typeName(item.fields[i]))} ${item.names[i]};${after}`);
            }
        }
    }
    if (placement === null && !item.type.separate && item.alignment > 1) {
        const width = item.alignment === 8 ? "ulong" : item.alignment === 4 ? "uint" : "ushort";
        lines.push(`    private ${width} alignment;`);
    }
    if (item.type.retained) {
        stored(lines, item, name);
        if (item.tags.len() === 0 && item.type.copyMethod()) {
            recordCopy(lines, item, symbols);
        }
    }
    const own: borrow<string[] | null> = symbols.ends.get(item.type.struct());
    if (own !== null) {
        for (const line of own) {
            lines.push(line);
        }
    }
    if (item.type.retained) {
        const copy = item.type.copyMethod()
            ? `value${item.type.operation("Copy")}`
            : `${symbols.support("Ask")}.Moved<${name}>()`;
        const caller = end === null || end.executor.isEmpty() ? "" : `(${end.executor})caller!`;
        const owner = `${symbols.support("IStored")}<${name}>`;
        lines.push(`    readonly ${name} ${owner}.Copy(in ${name} value) => ${copy};`);
        lines.push(
            `    readonly void ${owner}.Release(ref ${name} value, object? caller) => value.End${item.type.storageSuffix}(${caller});`,
        );
    }
    for (const line of symbols.natives.lines) {
        lines.push(line);
    }
    if (members !== null) {
        for (const body of members) {
            if (lines[lines.len() - 1] !== "{") {
                lines.push("");
            }
            lines.push(body);
        }
    }
    lines.push("}");
    if (idle) {
        lines.push("#pragma warning restore CS0649");
    }
    return lines.join("\n") + "\n";
}

function fieldComment(lines: mut<string[]>, item: Struct, index: uint32): string {
    const notes: borrow<Notes | null> = item.fieldNotes.get(index);
    if (notes === null) {
        return "";
    }
    leading(lines, notes, "    ", true);
    return trailing(notes, "    ");
}

function packedFields(lines: mut<string[]>, item: Struct, placement: Placement, symbols: Symbols): void {
    const offset = "global::System.Runtime.InteropServices.FieldOffset";
    for (let physical: uint32 = 0; physical < placement.order.len(); physical += 1) {
        const i = placement.order[physical];
        const after = fieldComment(lines, item, i);
        lines.push(`    [${offset}(${placement.offsets[physical]})]`);
        lines.push(
            `    ${attributes(item.attributes, i)}internal ${symbols.spelling(typeName(item.fields[i]))} ${item.names[i]};${after}`,
        );
    }
    if (!placement.anchor.isEmpty()) {
        const width = placement.alignment === 8 ? "ulong" : placement.alignment === 4 ? "uint" : "ushort";
        lines.push(`    [${offset}(0)] private ${width} ${placement.anchor};`);
    }
}

// Only the active arm occupies an indirect payload. Project its field
// by reference so loans and in-place changes keep the same place.
function variant(lines: mut<string[]>, item: Struct, symbols: Symbols): void {
    let copyable = false;
    for (const part of item.fields) {
        copyable = copyable || part.copyMethod();
    }
    const access = " { readonly get; set; }";
    lines.push("    internal uint Tag" + (copyable ? ";" : access));
    lines.push("    internal Payload Data" + (!copyable && item.type.separate ? access : ";"));
    if (symbols.absent.contains(item.type.struct())) {
        lines.push(`    internal static ${symbols.spelling(item.definition())} Absent => default;`);
    }
    lines.push(item.type.separate ? "    internal abstract class Payload" : "    internal struct Payload");
    lines.push("    {");
    for (let i: uint32 = 0; i < item.fields.len(); i += 1) {
        const tag = item.tags[i];
        const field = symbols.spelling(typeName(item.fields[i]));
        if (item.type.separate) {
            const required = field === "string" ? "required " : "";
            lines.push(`        internal sealed class Case${tag} : Payload { internal ${required}${field} Item; }`);
            lines.push(`        internal ref ${field} ${item.names[i]} => ref ((Case${tag})this).Item;`);
        } else {
            lines.push(`        internal ${field} ${item.names[i]};`);
        }
    }
    lines.push("    }");
    if (item.type.retained && item.type.copyMethod()) {
        materialize(lines, item, false, symbols);
    }
    if (item.unionPattern) {
        let types: string[] = [];
        for (const field of item.fields) {
            types.push(symbols.spelling(typeName(field)));
        }
        let tags: string[] = [];
        for (const tag of item.tags) {
            tags.push(symbols.tag(tag));
        }
        unionMembers(lines, symbols.spelling(item.definition()), tags, item.names, types);
    }
    armConstructors(lines, item, symbols);
    if (item.answers) {
        armAnswers(lines, item, symbols);
        for (const part of item.parts) {
            partAnswers(lines, item, part, symbols);
        }
    }
    const nested = item.nested;
    if (nested !== null) {
        alternatives(lines, item, nested, symbols);
    }
    materialize(lines, item, true, symbols);
    if (item.fields.len() === 1) {
        const name = symbols.spelling(item.definition());
        const armIndex = item.tags[0];
        const field = symbols.spelling(typeName(item.fields[0]));
        lines.push("    " + inlineHint());
        lines.push(`    internal static ${name} From(${field}? value) => value is { } present`);
        lines.push(`        ? ${tagged(symbols, item.type, armIndex, "present")} : default;`);
    }
}

function armAnswers(lines: mut<string[]>, item: Struct, symbols: Symbols): void {
    const name = symbols.spelling(item.definition());
    const loan = symbols.support("UnionLoan");
    const variant = `${symbols.support("IVariant")}<${name}>`;
    lines.push(`    readonly uint ${variant}.Tag => Tag;`);
    lines.push(`    static ${loan} ${variant}.From(${symbols.support("Loan")}<${name}> place) => ${loan}.From(place);`);
    lines.push(`    static ${loan} ${variant}.Snapshot(in ${name} value) => ${loan}.Snapshot(in value);`);
    for (let i: uint32 = 0; i < item.fields.len(); i += 1) {
        const field = symbols.spelling(slotName(item.fields[i]));
        const arm = `${symbols.support("IArm")}<${name}, ${field}>`;
        const place = `union.Data.${item.names[i]}`;
        lines.push(`    static bool ${arm}.Has(in ${name} union) => union.Tag == ${symbols.tag(item.tags[i])};`);
        lines.push(`    static ref ${field} ${arm}.Item(ref ${name} union) => ref ${place};`);
        lines.push(`    static ref readonly ${field} ${arm}.Read(in ${name} union) => ref ${place};`);
        lines.push(
            `    static ${name} ${arm}.Of(${field} item) => ${tagged(symbols, item.type, item.tags[i], "item")};`,
        );
    }
}

// The argument LostOrTorn stands for two alternatives of LostOrTornOrString. Reading it makes a view of the one that is there.
function partAnswers(lines: mut<string[]>, item: Struct, part: UnionPart, symbols: Symbols): void {
    const name = symbols.spelling(item.definition());
    const inside = symbols.spelling(slotName(part.type));
    const arm = `${symbols.support("IArm")}<${name}, ${inside}>`;
    if (part.whole) {
        lines.push(`    static bool ${arm}.Has(in ${name} union) => ${part.absent ? "true" : "union.Tag != 0U"};`);
        lines.push(`    static ref ${inside} ${arm}.Item(ref ${name} union) => ref union;`);
        lines.push(`    static ref readonly ${inside} ${arm}.Read(in ${name} union) => ref union;`);
        lines.push(`    static ${name} ${arm}.Of(${inside} item) => item;`);
        return;
    }
    const take = symbols.support("Transfer") + ".Take(ref ";
    let numbers: string[] = part.absent ? ["0U"] : [];
    let views: string[] = [];
    let moves: string[] = [];
    let made: string[] = [];
    for (let i: uint32 = 0; i < part.fields.len(); i += 1) {
        const at = part.fields[i];
        const number = symbols.tag(item.tags[at]);
        const place = `union.Data.${item.names[at]}`;
        numbers.push(number);
        views.push(`${number} => ${tagged(symbols, part.type, part.tags[i], place)}`);
        moves.push(`${number} => ${tagged(symbols, part.type, part.tags[i], take + place + ")")}`);
        const held = part.type.optional ? "item.Value" : `item.Data.${symbols.arm(part.tags[i])}`;
        const value = tagged(symbols, item.type, item.tags[at], held);
        made.push(part.type.optional ? value : `${symbols.tag(part.tags[i])} => ${value}`);
    }
    const view = `ref new ${symbols.support("Cell")}<${inside}>(union.Tag switch { ${views.join(", ")}, _ => default }).Value`;
    const from = part.type.optional
        ? `item.HasValue ? ${made[0]} : default`
        : `item.Tag switch { ${made.join(", ")}, _ => default }`;
    lines.push(`    static bool ${arm}.Has(in ${name} union) => union.Tag is ${numbers.join(" or ")};`);
    lines.push(`    static ref ${inside} ${arm}.Item(ref ${name} union) => ${view};`);
    lines.push(`    static ref readonly ${inside} ${arm}.Read(in ${name} union) => ${view};`);
    lines.push(
        `    static ${inside} ${arm}.Take(ref ${name} union) => union.Tag switch { ${moves.join(", ")}, _ => default };`,
    );
    lines.push(`    static ${name} ${arm}.Of(${inside} item) => ${from};`);
}

// The union as the argument for one alternative of another one: a loan is asked for each alternative in turn.
function alternatives(lines: mut<string[]>, item: Struct, absent: boolean, symbols: Symbols): void {
    const name = symbols.spelling(item.definition());
    const loan = symbols.support("UnionLoan");
    const owner = `${symbols.support("IAlternatives")}<${name}>`;
    let tests: string[] = absent ? ["union.Tag == 0U"] : [];
    let view = "default";
    for (let i: uint32 = item.fields.len(); i !== 0; i -= 1) {
        const field = symbols.spelling(slotName(item.fields[i - 1]));
        const value = tagged(symbols, item.type, item.tags[i - 1], `union.Read<${field}>()`);
        view = `union.Holds<${field}>() ? ${value} : ${view}`;
    }
    for (const field of item.fields) {
        tests.push(`union.Holds<${symbols.spelling(slotName(field))}>()`);
    }
    lines.push(`    readonly bool ${owner}.Has(${loan} union) => ${tests.join(" || ")};`);
    lines.push(`    readonly ${loan} ${owner}.Lend(${symbols.support("Loan")}<${name}> place) => ${loan}.From(place);`);
    lines.push(`    readonly ${name} ${owner}.View(${loan} union) => ${view};`);
}

function armConstructors(lines: mut<string[]>, item: Struct, symbols: Symbols): void {
    const name = symbols.spelling(item.definition());
    for (let i: uint32 = 0; i < item.tags.len(); i += 1) {
        const arm = item.tags[i];
        const factory = symbols.constructorsByArm[item.type.struct()][arm];
        const field = symbols.spelling(typeName(item.fields[i]));
        const declaration = factory.isEmpty()
            ? "public static implicit operator " + name
            : "internal static " + name + " " + factory;
        const mode = item.fields[i].scalar || item.unionPattern ? "" : "in ";
        const inputs = `    ${declaration}(${mode}${field} value)`;
        const head = inputs + " =>";
        if (item.unionPattern) {
            lines.push(head + " new(value);");
            continue;
        }
        const kind = item.type.separate ? `.Case${arm}` : "";
        const member = item.type.separate ? "Item" : item.names[i];
        const data = `new Payload${kind} { ${member} = value }`;
        const tag = symbols.tag(arm);
        const body = `new() { Tag = ${tag}, Data = ${data} };`;
        const merges: borrow<uint32[] | null> = item.merges.get(i);
        if (merges !== null) {
            mergingArm(lines, item, symbols, new Merging(inputs, body, field), merges);
            continue;
        }
        if ((head + " " + body).characterCount() <= 120) {
            lines.push(head + " " + body);
        } else {
            lines.push(head);
            lines.push("        " + body);
        }
    }
}

class Merging implements ImplicitlyCopyable {
    readonly head: string;
    readonly body: string;
    readonly field: string;

    constructor(head: string, body: string, field: string) {
        this.head = head;
        this.body = body;
        this.field = field;
    }
}

// The runtime compiles one of the branches for each argument.
function mergingArm(lines: mut<string[]>, item: Struct, symbols: Symbols, row: Merging, targets: uint32[]): void {
    lines.push(row.head);
    lines.push("    {");
    for (const target of targets) {
        const field = symbols.spelling(typeName(item.fields[target]));
        const value = tagged(symbols, item.type, item.tags[target], `(${field})(object)value!`);
        lines.push(`        if (typeof(${row.field}) == typeof(${field})) return ${value};`);
    }
    for (const inside of item.inside) {
        const union = symbols.spelling(slotName(inside.type));
        const test = inside.type.optional ? "inside.HasValue" : `inside.Tag == ${symbols.tag(inside.tag)}`;
        const part = inside.type.optional ? "inside.Value" : `inside.Data.${symbols.arm(inside.tag)}`;
        const value = tagged(symbols, item.type, item.tags[inside.field], part);
        lines.push(`        if (typeof(${row.field}) == typeof(${union}))`);
        lines.push("        {");
        lines.push(`            var inside = (${union})(object)value!;`);
        lines.push(`            if (${test}) return ${value};`);
        lines.push("        }");
    }
    lines.push(`        return ${row.body}`);
    lines.push("    }");
}

function backing(lines: mut<string[]>, item: Struct, symbols: Symbols): void {
    lines.push("    private struct Storage");
    lines.push("    {");
    for (let i: uint32 = 0; i < item.fields.len(); i += 1) {
        const type = symbols.spelling(typeName(item.fields[i]));
        const prefix = attributes(item.attributes, i);
        lines.push(`        ${prefix}internal ${type} ${item.names[i]};`);
    }
    lines.push("    }");
    lines.push("    private global::System.Runtime.CompilerServices.StrongBox<Storage> data;");
    lines.push(
        `    public ${item.parameters.len() === 0 ? symbols.spelling(item.definition()) : item.stem}() { data = new(); }`,
    );
    for (let i: uint32 = 0; i < item.fields.len(); i += 1) {
        const type = symbols.spelling(typeName(item.fields[i]));
        const after = fieldComment(lines, item, i);
        lines.push(`    internal readonly ref ${type} ${item.names[i]} => ref data.Value.${item.names[i]};${after}`);
    }
}

function stored(lines: mut<string[]>, item: Struct, name: string): void {
    lines.push(
        `    internal ${name} Take${item.type.storageSuffix}() { var value = this; this = default; return value; }`,
    );
}

function recordCopy(lines: mut<string[]>, item: Struct, symbols: Symbols): void {
    const name = symbols.spelling(item.definition());
    lines.push(`    internal readonly ${name} Copy${item.type.storageSuffix}()`);
    const clone = item.clone;
    if (clone !== null) {
        lines[lines.len() - 1] += ` => this.${symbols.method(clone)}();`;
        return;
    }
    lines.push("    {");
    if (item.type.separate) {
        lines.push("        if (data == null) return default;");
    }
    lines.push(`        var value = new ${name}();`);
    for (let i: uint32 = 0; i < item.fields.len(); i += 1) {
        const part = "this." + item.names[i];
        const copy = item.fields[i].storage() ? symbols.spelling(item.fields[i].copyOf(part)) : part;
        lines.push(`        value.${item.names[i]} = ${copy};`);
    }
    lines.push("        return value;");
    lines.push("    }");
}

// Write only the chosen field. Constructing a Payload and then a union
// makes NativeAOT move the largest alternative twice, even for a byte.
function materialize(lines: mut<string[]>, item: Struct, loan: boolean, symbols: Symbols): void {
    const name = symbols.spelling(item.definition());
    const tag = loan ? "loan.Tag" : "Tag";
    if (loan) {
        lines.push(`    internal static ${name} Read(global::Tsonic.Runtime.UnionLoan loan)`);
    } else {
        lines.push(`    internal readonly ${name} Copy${item.type.storageSuffix}()`);
    }
    lines.push("    {");
    lines.push(`        ${name} result = default;`);
    lines.push(`        switch (${tag})`);
    lines.push("        {");
    lines.push("            case 0: return result;");
    let reachesTail = false;
    for (let i: uint32 = 0; i < item.fields.len(); i += 1) {
        const arm = item.tags[i];
        const part = item.fields[i];
        if (!part.copyMethod()) {
            continue;
        }
        reachesTail = true;
        const source = loan
            ? part.scalar
                ? `loan.Read<${symbols.spelling(typeName(part))}>()`
                : `loan.As<${symbols.spelling(typeName(part))}>()`
            : `Data.${item.names[i]}`;
        const copy = part.storage() ? symbols.spelling(part.copyOf(source)) : source;
        const store = item.type.separate
            ? `result.Data = new Payload.Case${arm} { Item = ${copy} }`
            : `result.Data.${item.names[i]} = ${copy}`;
        lines.push(`            case ${symbols.tag(arm)}: ${store}; break;`);
    }
    const error = loan ? "System.InvalidOperationException" : "System.Diagnostics.UnreachableException";
    lines.push(`            default: throw new global::${error}();`);
    lines.push("        }");
    if (reachesTail) {
        lines.push(`        result.Tag = ${tag};`);
        lines.push("        return result;");
    }
    lines.push("    }");
}

export function unionLoans(declarations: Struct[], symbols: Symbols): string {
    let lines: string[] = [];
    for (const item of declarations) {
        if (item.tags.len() === 0) {
            continue;
        }
        if (lines.len() === 0) {
            lines.push("namespace Tsonic.Runtime;");
        }
        lines.push("internal readonly partial struct UnionLoan");
        lines.push("{");
        lend(lines, item, false, symbols);
        lend(lines, item, true, symbols);
        lines.push("}");
    }
    return lines.len() === 0 ? "" : lines.join("\n") + "\n";
}

function lend(lines: mut<string[]>, item: Struct, snapshot: boolean, symbols: Symbols): void {
    const name = symbols.modules.qualified(item.definition());
    const parameters = item.parameters.len() === 0 ? "" : `<${item.parameters.join(", ")}>`;
    const where = symbols.modules.qualified(item.constraints);
    const signature = snapshot
        ? `Snapshot${parameters}(in ${name} source)${where} => source.Tag`
        : `From${parameters}(Loan<${name}> source)${where} => source.Value.Tag`;
    lines.push(`    internal static UnionLoan ${signature} switch`);
    lines.push("    {");
    lines.push("        0 => default,");
    for (let i: uint32 = 0; i < item.tags.len(); i += 1) {
        const tag = symbols.tag(item.tags[i]);
        const field = item.names[i];
        const place = !snapshot
            ? `Loan.Field(source, static p => ref p.Value.Data.${field})`
            : item.type.separate
              ? `Loan.From(source.Data, static p => ref p.${field})`
              : `Loan.Snapshot(source.Data.${field})`;
        lines.push(`        ${tag} => Of(${tag}, ${place}),`);
    }
    lines.push("        _ => throw new global::System.InvalidOperationException()");
    lines.push("    };");
}

export function unionMembers(
    lines: mut<string[]>,
    name: string,
    tags: string[],
    names: string[] | null,
    fields: string[],
): void {
    const prefix = names === null ? "this." : "Data.";
    const constructor = name.split("<")[0];
    let cases: string[] = [];
    for (let i: uint32 = 0; i < tags.len(); i += 1) {
        const tag = tags[i];
        const type = fields[i];
        const field = names === null ? `a${i}` : names[i];
        const slot = prefix + field;
        const set = names !== null ? `Data = new Payload { ${field} = value }` : `${slot} = value`;
        const check = type === "string" ? "global::System.ArgumentNullException.ThrowIfNull(value); " : "";
        lines.push(`    public ${constructor}(${type} value) { ${check}Tag = ${tag}; ${set}; }`);
        lines.push(
            `    public readonly bool TryGetValue(out ${type} value) { value = ${slot}; return Tag == ${tag}; }`,
        );
        cases.push(`${tag} => ${slot}`);
    }
    lines.push("    public readonly bool HasValue => Tag != 0;");
    lines.push("    public readonly object? Value => Tag switch");
    lines.push("    {");
    for (const arm of cases) {
        lines.push(`        ${arm},`);
    }
    lines.push("        _ => null");
    lines.push("    };");
}
