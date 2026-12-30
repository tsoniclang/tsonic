import { addressType } from "./machine/pointer.js";
import { attributes } from "./attribute.js";
import { typeName } from "./types.js";
import type { Placement, Struct } from "../tree/item.js";

export function printTypes(
    declarations: Struct[],
    widths: Set<uint32>,
    rawAddress: boolean,
    views: string,
    compare: boolean,
): string {
    let lines: string[] = ["#pragma warning disable CS0649"];
    if (rawAddress) {
        addressType(lines, views, compare);
    }
    for (const width of widths) {
        if (width !== 0) {
            lines.push(`[global::System.Runtime.CompilerServices.InlineArray(${width})]`);
            lines.push(`internal struct V${width}<T> : Extent<T,V${width}<T>> where T : struct`);
            lines.push("{");
            lines.push("    private T first;");
            lines.push(`    public static uint Length => ${width}U;`);
            lines.push(`    public static global::System.Span<T> Write(ref V${width}<T> source) => source;`);
            lines.push(`    public static global::System.ReadOnlySpan<T> Read(in V${width}<T> source) => source;`);
            lines.push("}");
        }
    }
    for (const item of declarations) {
        const placement: borrow<Placement | null> = item.placement;
        if (placement !== null) {
            const abi = "global::System.Runtime.InteropServices";
            lines.push(
                `[${abi}.StructLayout(${abi}.LayoutKind.Explicit, Size = ${placement.size}, Pack = ${placement.alignment})]`,
            );
        }
        const stored = item.type.retained && item.type.copyMethod();
        const policy = stored
            ? ` : StoredValue<${item.type.keyword}>`
            : item.unionPattern
              ? " : global::System.Runtime.CompilerServices.IUnion"
              : "";
        if (item.unionPattern) {
            lines.push("[global::System.Runtime.CompilerServices.Union]");
        }
        const modifier = item.stack ? "ref " : "";
        lines.push(
            `${attributes(item.attributes, null)}internal ${modifier}partial struct ${item.type.keyword}${policy}`,
        );
        lines.push("{");
        if (placement !== null) {
            packedFields(lines, item, placement);
        } else if (item.tags.len() !== 0) {
            variant(lines, item);
        } else if (item.type.separate) {
            backing(lines, item);
        } else {
            for (let i: uint32 = 0; i < item.fields.len(); i += 1) {
                const prefix = "    " + attributes(item.attributes, i);
                if (item.stack && item.fields[i].address) {
                    lines.push(`${prefix}internal ref ${item.fields[i].keyword} ${item.names[i]};`);
                } else if (item.properties.contains(i)) {
                    lines.push(`${prefix}internal ${typeName(item.fields[i])} ${item.names[i]} { get; set; }`);
                } else {
                    lines.push(`${prefix}internal ${typeName(item.fields[i])} ${item.names[i]};`);
                }
            }
        }
        if (placement === null && !item.type.separate && item.alignment > 1) {
            const width = item.alignment === 8 ? "ulong" : item.alignment === 4 ? "uint" : "ushort";
            lines.push(`    private ${width} alignment;`);
        }
        if (stored) {
            const name = item.type.keyword;
            lines.push(`    public static ${name} Duplicate(${name} value) => value.Copy();`);
            lines.push(`    public static void Release(ref ${name} value) => value.End();`);
        }
        if (item.type.retained && item.tags.len() === 0) {
            recordStorage(lines, item);
        }
        lines.push("}");
    }
    return lines.join("\n") + "\n";
}

function packedFields(lines: mut<string[]>, item: Struct, placement: Placement): void {
    const offset = "global::System.Runtime.InteropServices.FieldOffset";
    for (let physical: uint32 = 0; physical < placement.order.len(); physical += 1) {
        const i = placement.order[physical];
        lines.push(`    [${offset}(${placement.offsets[physical]})]`);
        lines.push(`    ${attributes(item.attributes, i)}internal ${typeName(item.fields[i])} ${item.names[i]};`);
    }
    if (!placement.anchor.isEmpty()) {
        const width = placement.alignment === 8 ? "ulong" : placement.alignment === 4 ? "uint" : "ushort";
        lines.push(`    [${offset}(0)] private ${width} ${placement.anchor};`);
    }
}

// Only live data arms have fields. A large payload group is a single
// typed object, with independent storage on a checked copy.
function variant(lines: mut<string[]>, item: Struct): void {
    lines.push("    internal uint Tag;");
    lines.push("    internal Payload Data;");
    lines.push(item.type.separate ? "    internal sealed class Payload" : "    internal struct Payload");
    lines.push("    {");
    for (let i: uint32 = 0; i < item.fields.len(); i += 1) {
        lines.push(`        internal ${typeName(item.fields[i])} a${item.tags[i]};`);
    }
    lines.push("    }");
    if (item.type.retained) {
        variantStorage(lines, item);
    }
    if (item.unionPattern) {
        let types: string[] = [];
        for (const field of item.fields) {
            types.push(typeName(field));
        }
        unionMembers(lines, item.type.keyword, item.tags, types, true);
    }
    materialize(lines, item, true);
    if (item.fields.len() === 1) {
        const name = item.type.keyword;
        const armIndex = item.tags[0];
        const field = typeName(item.fields[0]);
        lines.push(
            "    [global::System.Runtime.CompilerServices.MethodImpl(global::System.Runtime.CompilerServices.MethodImplOptions.AggressiveInlining)]",
        );
        lines.push(`    internal static ${name} From(${field}? value) => value is { } present`);
        lines.push(
            `        ? new ${name} { Tag = ${armIndex}U, Data = new Payload { a${armIndex} = present } } : default;`,
        );
    }
}

function variantStorage(lines: mut<string[]>, item: Struct): void {
    const name = item.type.keyword;
    lines.push(`    internal ${name} Take() { var value = this; this = default; return value; }`);
    lines.push(`    internal void Set(${name} next) { End(); this = next; }`);
    materialize(lines, item, false);
    lines.push("    internal void End()");
    lines.push("    {");
    lines.push("        switch (Tag)");
    lines.push("        {");
    lines.push("            case 0: return;");
    for (let i: uint32 = 0; i < item.fields.len(); i += 1) {
        const armIndex = item.tags[i];
        if (item.fields[i].storage()) {
            lines.push(`            case ${armIndex}U: Data.a${armIndex}.End(); break;`);
        }
    }
    lines.push("        }");
    lines.push("        this = default;");
    lines.push("    }");
}

function backing(lines: mut<string[]>, item: Struct): void {
    lines.push("    private sealed class Storage");
    lines.push("    {");
    for (let i: uint32 = 0; i < item.fields.len(); i += 1) {
        const type = typeName(item.fields[i]);
        const prefix = attributes(item.attributes, i);
        lines.push(`        ${prefix}internal ${type} ${item.names[i]};`);
    }
    lines.push("    }");
    lines.push("    private Storage data;");
    lines.push(`    public ${item.type.keyword}() { data = new Storage(); }`);
    for (let i: uint32 = 0; i < item.fields.len(); i += 1) {
        const type = typeName(item.fields[i]);
        lines.push(`    internal readonly ref ${type} ${item.names[i]} => ref data.${item.names[i]};`);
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
        if (type.indirect || item.properties.contains(i)) {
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

function recordStorage(lines: mut<string[]>, item: Struct): void {
    const name = item.type.keyword;
    lines.push(`    internal ${name} Take() { var value = this; this = default; return value; }`);
    lines.push(`    internal void Set(${name} next) { End(); this = next; }`);
    if (item.type.copyMethod()) {
        lines.push(`    internal readonly ${name} Copy()`);
        lines.push("    {");
        if (item.type.separate) {
            lines.push("        if (data == null) return default;");
        }
        lines.push(`        var value = new ${name}();`);
        for (let i: uint32 = 0; i < item.fields.len(); i += 1) {
            const copy = item.fields[i].storage() ? ".Copy()" : "";
            lines.push(`        value.${item.names[i]} = this.${item.names[i]}${copy};`);
        }
        lines.push("        return value;");
        lines.push("    }");
    }
    lines.push("    internal void End()");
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
            lines.push(`        ${item.names[n]}.End();`);
        }
    }
    lines.push("        this = default;");
    lines.push("    }");
}

// Write only the chosen field. Constructing a Payload and then a union
// makes NativeAOT move the largest alternative twice, even for a byte.
function materialize(lines: mut<string[]>, item: Struct, loan: boolean): void {
    const name = item.type.keyword;
    const tag = loan ? "loan.Tag" : "Tag";
    if (loan) {
        lines.push(`    internal static ${name} Read(global::Tsonic.Runtime.UnionLoan loan)`);
    } else {
        lines.push(`    internal readonly ${name} Copy()`);
    }
    lines.push("    {");
    lines.push(`        ${name} result = default;`);
    if (item.type.separate) {
        lines.push(`        if (${tag} != 0) result.Data = new Payload();`);
    }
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
                ? `loan.Read<${typeName(part)}>()`
                : `loan.As<${typeName(part)}>()`
            : `Data.a${arm}`;
        const copy = part.storage() ? ".Copy()" : "";
        lines.push(`            case ${arm}U: result.Data.a${arm} = ${source}${copy}; break;`);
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

export function unionLoans(declarations: Struct[]): string {
    let lines: string[] = [];
    for (const item of declarations) {
        if (item.tags.len() === 0) {
            continue;
        }
        if (lines.len() === 0) {
            lines.push("namespace Tsonic.Runtime;");
        }
        lend(lines, item);
    }
    return lines.len() === 0 ? "" : lines.join("\n") + "\n";
}

function lend(lines: mut<string[]>, item: Struct): void {
    lines.push("internal readonly partial struct UnionLoan");
    lines.push("{");
    lines.push(
        `    internal static UnionLoan From(Loan<global::Tsonic.Generated.${item.type.keyword}> source) => source.Value.Tag switch`,
    );
    lines.push("    {");
    lines.push("        0 => default,");
    for (const tag of item.tags) {
        lines.push(`        ${tag}U => Of(${tag}U, Loan.Field(source, static p => ref p.Value.Data.a${tag})),`);
    }
    lines.push("        _ => throw new global::System.InvalidOperationException()");
    lines.push("    };");
    lines.push("}");
}

export function unionMembers(
    lines: mut<string[]>,
    name: string,
    tags: uint32[],
    fields: string[],
    nested: boolean,
): void {
    const prefix = nested ? "Data." : "";
    let cases: string[] = [];
    for (let i: uint32 = 0; i < tags.len(); i += 1) {
        const tag = tags[i];
        const type = fields[i];
        const slot = `${prefix}a${tag}`;
        const set = nested ? `Data = new Payload { a${tag} = value }` : `${slot} = value`;
        const check = type === "string" ? "global::System.ArgumentNullException.ThrowIfNull(value); " : "";
        lines.push(`    public ${name}(${type} value) { ${check}Tag = ${tag}U; ${set}; }`);
        lines.push(
            `    public readonly bool TryGetValue(out ${type} value) { value = ${slot}; return Tag == ${tag}U; }`,
        );
        cases.push(`${tag}U => ${slot}`);
    }
    lines.push("    public readonly bool HasValue => Tag != 0;");
    lines.push(`    public readonly object? Value => Tag switch { ${cases.join(", ")}, _ => null };`);
}
