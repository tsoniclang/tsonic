import { leading, trailing } from "./comments.js";
import type { Notes } from "../tree/item.js";
import { tagged } from "./code.js";
import { addressType } from "./machine/pointer.js";
import { attributes, inlineHint } from "./attribute.js";
import { typeName, type Symbols } from "./types.js";
import { distinct, type Placement, type Struct } from "../tree/item.js";

export function printLayouts(widths: Set<uint32>, rawAddress: boolean, views: string, compare: boolean): string {
    let lines: string[] = [];
    if (rawAddress) {
        addressType(lines, views, compare);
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

// Loading the generic type in method signatures is safe. Only its
// appearance in a physical field makes the loader visit the row again.
export function printStored(item: Struct, symbols: Symbols): string {
    const name = item.storageName;
    const logical = symbols.spelling(item.type.keyword);
    let lines: string[] = [];
    lines.push(`internal readonly struct ${name}(${logical} value)`);
    lines.push("{");
    for (let i: uint32 = 0; i < item.fields.len(); i += 1) {
        const field = item.names[i];
        const type = symbols.spelling(typeName(item.fields[i]));
        lines.push(`    private readonly ${type} ${field} = value.${field};`);
    }
    lines.push("");
    lines.push(`    public static implicit operator ${name}(${logical} item) => new(item);`);
    lines.push(`    public static implicit operator ${logical}(${name} item)`);
    lines.push("    {");
    lines.push(`        ${logical} result = default;`);
    for (const field of item.names) {
        lines.push(`        result.${field} = item.${field};`);
    }
    lines.push("        return result;");
    lines.push("    }");
    lines.push("}");
    return lines.join("\n");
}

// The property preserves nominal member lookup and generic argument
// inference. Its field is the only physical occurrence on this edge.
function storedField(item: Struct, index: uint32, symbols: Symbols, indent: string, prefix: string): string {
    const name = item.names[index];
    const type = symbols.spelling(typeName(item.fields[index]));
    const storage = symbols.spelling(item.storedFields[index]);
    let taken = new Set<string>();
    for (const field of item.names) {
        taken.insert(field);
    }
    for (let i: uint32 = 0; i < index; i += 1) {
        if (item.storedFields.containsKey(i)) {
            distinct(item.names[i] + "Storage", taken);
        }
    }
    const backing = distinct(name + "Storage", taken);
    return (
        `${indent}private ${storage} ${backing};\n` +
        `${prefix}internal ${type} ${name} { readonly get => ${backing}; set => ${backing} = value; }`
    );
}

export function printType(item: Struct, members: string[] | null, symbols: Symbols): string {
    let lines: string[] = [];
    leading(lines, item.notes, "", true);
    const placement: borrow<Placement | null> = item.placement;
    if (placement !== null) {
        const abi = "global::System.Runtime.InteropServices";
        lines.push(
            `[${abi}.StructLayout(${abi}.LayoutKind.Explicit, Size = ${placement.size}, Pack = ${placement.alignment})]`,
        );
    }
    const stored = item.type.retained && item.type.copyMethod();
    const policy = stored
        ? ` : StoredValue<${symbols.spelling(item.definition)}>`
        : item.unionPattern
          ? " : global::System.Runtime.CompilerServices.IUnion"
          : "";
    const interfaces: borrow<string[] | null> = symbols.interfaces.get(item.definition);
    const bases = interfaces === null ? policy : policy + (policy.isEmpty() ? " : " : ", ") + interfaces.join(", ");
    if (item.unionPattern) {
        lines.push("[global::System.Runtime.CompilerServices.Union]");
    }
    lines.push(
        `${attributes(item.attributes, null)}internal struct ${symbols.spelling(item.definition)}${bases}${item.constraints}${trailing(item.notes, "")}`,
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
            if (item.storedFields.containsKey(i)) {
                lines.push(storedField(item, i, symbols, "    ", prefix) + after);
            } else if (item.fields[i].cell) {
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
    if (stored) {
        const name = symbols.spelling(item.definition);
        lines.push(
            `    static ${name} StoredValue<${name}>.Duplicate(${name} value) => value${item.type.operation("Copy")};`,
        );
        lines.push(
            `    static void StoredValue<${name}>.Release(ref ${name} value) => value${item.type.operation("End")};`,
        );
    }
    if (item.type.retained && item.tags.len() === 0) {
        recordStorage(lines, item, symbols);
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
    if (symbols.absent.contains(item.type.keyword)) {
        lines.push(`    internal static ${symbols.spelling(item.type.keyword)} Absent => default;`);
    }
    lines.push(item.type.separate ? "    internal abstract class Payload" : "    internal struct Payload");
    lines.push("    {");
    for (let i: uint32 = 0; i < item.fields.len(); i += 1) {
        const tag = item.tags[i];
        const field = symbols.spelling(typeName(item.fields[i]));
        if (item.storedFields.containsKey(i)) {
            lines.push(storedField(item, i, symbols, "        ", "        "));
        } else if (item.type.separate) {
            const required = field === "string" ? "required " : "";
            lines.push(`        internal sealed class Case${tag} : Payload { internal ${required}${field} Item; }`);
            lines.push(`        internal ref ${field} ${item.names[i]} => ref ((Case${tag})this).Item;`);
        } else {
            lines.push(`        internal ${field} ${item.names[i]};`);
        }
    }
    lines.push("    }");
    if (item.type.retained) {
        variantStorage(lines, item, symbols);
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
        unionMembers(lines, symbols.spelling(item.type.keyword), tags, item.names, types);
    }
    armConstructors(lines, item, symbols);
    materialize(lines, item, true, symbols);
    if (item.fields.len() === 1) {
        const name = symbols.spelling(item.type.keyword);
        const armIndex = item.tags[0];
        const field = symbols.spelling(typeName(item.fields[0]));
        lines.push("    " + inlineHint());
        lines.push(`    internal static ${name} From(${field}? value) => value is { } present`);
        lines.push(`        ? ${tagged(symbols, item.type, armIndex, "present")} : default;`);
    }
}

function armConstructors(lines: mut<string[]>, item: Struct, symbols: Symbols): void {
    const name = symbols.spelling(item.definition);
    for (let i: uint32 = 0; i < item.tags.len(); i += 1) {
        const arm = item.tags[i];
        const factory = symbols.constructorsByArm[item.type.keyword][arm];
        const field = symbols.spelling(typeName(item.fields[i]));
        const declaration = factory.isEmpty()
            ? "public static implicit operator " + name
            : "internal static " + name + " " + factory;
        const mode = item.fields[i].scalar || item.unionPattern ? "" : "in ";
        const head = `    ${declaration}(${mode}${field} value) =>`;
        if (item.unionPattern) {
            lines.push(head + " new(value);");
            continue;
        }
        const kind = item.type.separate ? `.Case${arm}` : "";
        const member = item.type.separate ? "Item" : item.names[i];
        const data = `new Payload${kind} { ${member} = value }`;
        const tag = symbols.tag(arm);
        const body = `new() { Tag = ${tag}, Data = ${data} };`;
        if ((head + " " + body).characterCount() <= 120) {
            lines.push(head + " " + body);
        } else {
            lines.push(head);
            lines.push("        " + body);
        }
    }
}

function variantStorage(lines: mut<string[]>, item: Struct, symbols: Symbols): void {
    const name = symbols.spelling(item.type.keyword);
    lines.push(
        `    internal ${name} Take${item.type.storageSuffix}() { var value = this; this = default; return value; }`,
    );
    materialize(lines, item, false, symbols);
    lines.push(`    internal void End${item.type.storageSuffix}()`);
    lines.push("    {");
    lines.push("        switch (Tag)");
    lines.push("        {");
    lines.push("            case 0: return;");
    for (let i: uint32 = 0; i < item.fields.len(); i += 1) {
        const armIndex = item.tags[i];
        if (item.fields[i].storage()) {
            lines.push(
                `            case ${symbols.tag(armIndex)}: Data.${item.names[i]}${item.fields[i].operation("End")}; break;`,
            );
        }
    }
    lines.push("        }");
    lines.push("        this = default;");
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
    lines.push(`    public ${symbols.spelling(item.type.keyword)}() { data = new(); }`);
    for (let i: uint32 = 0; i < item.fields.len(); i += 1) {
        const type = symbols.spelling(typeName(item.fields[i]));
        const after = fieldComment(lines, item, i);
        lines.push(`    internal readonly ref ${type} ${item.names[i]} => ref data.Value.${item.names[i]};${after}`);
    }
}

// Skip all field ends together only when every owned field can prove it
// has no work. Even a row of literals must still clear its value fields.
function endCondition(item: Struct): string {
    let tests: string[] = [];
    for (let i: uint32 = 0; i < item.fields.len(); i += 1) {
        const type = item.fields[i];
        if (!type.storage()) {
            continue;
        }
        if (type.cell || type.indirect || item.properties.contains(i)) {
            return "";
        }
        if (type.union) {
            tests.push(`${item.names[i]}.Tag != 0`);
        } else if (type.block && type.inlineStorage.isEmpty()) {
            tests.push(`${item.names[i]}.HasStorage`);
        } else {
            return "";
        }
    }
    return tests.len() > 1 ? tests.join(" | ") : "";
}

function recordStorage(lines: mut<string[]>, item: Struct, symbols: Symbols): void {
    const name = symbols.spelling(item.definition);
    lines.push(
        `    internal ${name} Take${item.type.storageSuffix}() { var value = this; this = default; return value; }`,
    );
    if (item.type.copyMethod()) {
        lines.push(`    internal readonly ${name} Copy${item.type.storageSuffix}()`);
        lines.push("    {");
        if (item.type.separate) {
            lines.push("        if (data == null) return default;");
        }
        lines.push(`        var value = new ${name}();`);
        for (let i: uint32 = 0; i < item.fields.len(); i += 1) {
            const copy = item.fields[i].storage() ? item.fields[i].operation("Copy") : "";
            lines.push(`        value.${item.names[i]} = this.${item.names[i]}${copy};`);
        }
        lines.push("        return value;");
        lines.push("    }");
    }
    lines.push(`    internal void End${item.type.storageSuffix}()`);
    lines.push("    {");
    if (item.type.separate) {
        lines.push("        if (data == null) return;");
    } else {
        const condition = endCondition(item);
        if (!condition.isEmpty()) {
            lines.push(`        if (!(${condition})) { this = default; return; }`);
        }
    }
    let n = item.fields.len();
    while (n !== 0) {
        n -= 1;
        if (item.fields[n].storage()) {
            const field = item.names[n];
            lines.push(
                item.fields[n].cell
                    ? `        if (${field} != null) ${field}.value${item.fields[n].operation("End")};`
                    : `        ${field}${item.fields[n].operation("End")};`,
            );
        }
    }
    lines.push("        this = default;");
    lines.push("    }");
}

// Write only the chosen field. Constructing a Payload and then a union
// makes NativeAOT move the largest alternative twice, even for a byte.
function materialize(lines: mut<string[]>, item: Struct, loan: boolean, symbols: Symbols): void {
    const name = symbols.spelling(item.type.keyword);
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
        const copy = part.storage() ? part.operation("Copy") : "";
        const store = item.type.separate
            ? `result.Data = new Payload.Case${arm} { Item = ${source}${copy} }`
            : `result.Data.${item.names[i]} = ${source}${copy}`;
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
        const space = symbols.modules.products.get(item.type.keyword) ?? "Tsonic.Generated";
        lend(lines, item, space, false, symbols);
        lend(lines, item, space, true, symbols);
        lines.push("}");
    }
    return lines.len() === 0 ? "" : lines.join("\n") + "\n";
}

function lend(lines: mut<string[]>, item: Struct, space: string, snapshot: boolean, symbols: Symbols): void {
    const name = `global::${space}.${symbols.modules.declared.get(item.type.keyword) ?? item.type.keyword}`;
    const signature = snapshot
        ? `Snapshot(in ${name} source) => source.Tag`
        : `From(Loan<${name}> source) => source.Value.Tag`;
    lines.push(`    internal static UnionLoan ${signature} switch`);
    lines.push("    {");
    lines.push("        0 => default,");
    for (let i: uint32 = 0; i < item.tags.len(); i += 1) {
        const tag = symbols.tag(item.tags[i]);
        const field = item.names[i];
        const place = item.storedFields.containsKey(i)
            ? `Loan.Snapshot(${snapshot ? "source" : "source.Value"}.Data.${field})`
            : !snapshot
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
    let cases: string[] = [];
    for (let i: uint32 = 0; i < tags.len(); i += 1) {
        const tag = tags[i];
        const type = fields[i];
        const field = names === null ? `a${i}` : names[i];
        const slot = prefix + field;
        const set = names !== null ? `Data = new Payload { ${field} = value }` : `${slot} = value`;
        const check = type === "string" ? "global::System.ArgumentNullException.ThrowIfNull(value); " : "";
        lines.push(`    public ${name}(${type} value) { ${check}Tag = ${tag}; ${set}; }`);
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
