import type { Addressed } from "../layout/address.js";
import { addressType } from "./pointer.js";
import { attributes } from "./attribute.js";
import { typeName } from "./types.js";
import type { Placement, Struct } from "../tree/item.js";

export function printTypes(
    declarations: Struct[],
    widths: Set<uint32>,
    rawAddress: boolean,
    views: Addressed,
    compare: boolean,
): string {
    let lines: string[] = ["#pragma warning disable CS0649"];
    if (rawAddress) {
        addressType(lines, views, compare);
    }
    for (const width of widths) {
        if (width !== 0) {
            lines.add(`[global::System.Runtime.CompilerServices.InlineArray(${width})]`);
            lines.add(`internal struct V${width}<T> : Extent<T,V${width}<T>> where T : struct`);
            lines.add("{");
            lines.add("    private T first;");
            lines.add(`    public static uint Length => ${width}U;`);
            lines.add(`    public static global::System.Span<T> Write(ref V${width}<T> source) => source;`);
            lines.add(`    public static global::System.ReadOnlySpan<T> Read(in V${width}<T> source) => source;`);
            lines.add("}");
        }
    }
    for (const item of declarations) {
        const placement: borrow<Placement | null> = item.placement;
        if (placement !== null) {
            const abi = "global::System.Runtime.InteropServices";
            lines.add(
                `[${abi}.StructLayout(${abi}.LayoutKind.Explicit, Size = ${placement.size}, Pack = ${placement.alignment})]`,
            );
        }
        const stored = item.type.retained && item.type.copyMethod();
        const policy = stored ? ` : StoredValue<${item.type.keyword}>` : "";
        const modifier = item.stack ? "ref " : "";
        lines.add(
            `${attributes(item.attributes, null)}internal ${modifier}partial struct ${item.type.keyword}${policy}`,
        );
        lines.add("{");
        if (placement !== null) {
            packedFields(lines, item, placement);
        } else if (item.tags.count !== 0) {
            variant(lines, item);
        } else if (item.type.separate) {
            backing(lines, item);
        } else {
            for (let i: uint32 = 0; i < item.fields.count; i += 1) {
                const prefix = "    " + attributes(item.attributes, i);
                if (item.stack && item.fields[i].address) {
                    lines.add(`${prefix}internal ref ${item.fields[i].keyword} ${item.names[i]};`);
                } else if (item.properties.has(i)) {
                    lines.add(`${prefix}internal ${typeName(item.fields[i])} ${item.names[i]} { get; set; }`);
                } else {
                    lines.add(`${prefix}internal ${typeName(item.fields[i])} ${item.names[i]};`);
                }
            }
        }
        if (placement === null && !item.type.separate && item.alignment > 1) {
            const width = item.alignment === 8 ? "ulong" : item.alignment === 4 ? "uint" : "ushort";
            lines.add(`    private ${width} alignment;`);
        }
        if (stored) {
            const name = item.type.keyword;
            lines.add(`    public static ${name} Duplicate(${name} value) => value.Copy();`);
            lines.add(`    public static void Release(ref ${name} value) => value.End();`);
        }
        if (item.type.retained && item.tags.count === 0) {
            recordStorage(lines, item);
        }
        lines.add("}");
    }
    return lines.join("\n") + "\n";
}

function packedFields(lines: mut<string[]>, item: Struct, placement: Placement): void {
    const offset = "global::System.Runtime.InteropServices.FieldOffset";
    for (let physical: uint32 = 0; physical < placement.order.count; physical += 1) {
        const i = placement.order[physical];
        lines.add(`    [${offset}(${placement.offsets[physical]})]`);
        lines.add(`    ${attributes(item.attributes, i)}internal ${typeName(item.fields[i])} ${item.names[i]};`);
    }
    if (!placement.anchor.isEmpty) {
        const width = placement.alignment === 8 ? "ulong" : placement.alignment === 4 ? "uint" : "ushort";
        lines.add(`    [${offset}(0)] private ${width} ${placement.anchor};`);
    }
}

// Only live data arms have fields. A large payload group is a single
// typed object, with independent storage on a checked copy.
function variant(lines: mut<string[]>, item: Struct): void {
    lines.add("    internal uint Tag;");
    lines.add("    internal Payload Data;");
    lines.add(item.type.separate ? "    internal sealed class Payload" : "    internal struct Payload");
    lines.add("    {");
    for (let i: uint32 = 0; i < item.fields.count; i += 1) {
        lines.add(`        internal ${typeName(item.fields[i])} a${item.tags[i]};`);
    }
    lines.add("    }");
    if (item.type.retained) {
        variantStorage(lines, item);
    }
    materialize(lines, item, true);
    if (item.fields.count === 1) {
        const name = item.type.keyword;
        const armIndex = item.tags[0];
        const field = typeName(item.fields[0]);
        lines.add(
            "    [global::System.Runtime.CompilerServices.MethodImpl(global::System.Runtime.CompilerServices.MethodImplOptions.AggressiveInlining)]",
        );
        lines.add(`    internal static ${name} From(${field}? value) => value.HasValue`);
        lines.add(
            `        ? new ${name} { Tag = ${armIndex}U, Data = new Payload { a${armIndex} = value.Value } } : default;`,
        );
    }
}

function variantStorage(lines: mut<string[]>, item: Struct): void {
    const name = item.type.keyword;
    lines.add(`    internal ${name} Take() { var value = this; this = default; return value; }`);
    lines.add(`    internal void Set(${name} next) { End(); this = next; }`);
    materialize(lines, item, false);
    lines.add("    internal void End()");
    lines.add("    {");
    lines.add("        switch (Tag)");
    lines.add("        {");
    lines.add("            case 0: return;");
    for (let i: uint32 = 0; i < item.fields.count; i += 1) {
        const armIndex = item.tags[i];
        if (item.fields[i].storage()) {
            lines.add(`            case ${armIndex}U: Data.a${armIndex}.End(); break;`);
        }
    }
    lines.add("        }");
    lines.add("        this = default;");
    lines.add("    }");
}

function backing(lines: mut<string[]>, item: Struct): void {
    lines.add("    private sealed class Storage");
    lines.add("    {");
    for (let i: uint32 = 0; i < item.fields.count; i += 1) {
        const type = typeName(item.fields[i]);
        const prefix = attributes(item.attributes, i);
        lines.add(`        ${prefix}internal ${type} ${item.names[i]};`);
    }
    lines.add("    }");
    lines.add("    private Storage data;");
    lines.add(`    public ${item.type.keyword}() { data = new Storage(); }`);
    for (let i: uint32 = 0; i < item.fields.count; i += 1) {
        const type = typeName(item.fields[i]);
        lines.add(`    internal readonly ref ${type} ${item.names[i]} => ref data.${item.names[i]};`);
    }
}

// Skip all field ends together only when every owned field can prove it
// has no work. Even a row of literals must still clear its value fields.
function endCondition(item: Struct): string {
    let tests: string[] = [];
    for (let i: uint32 = 0; i < item.fields.count; i += 1) {
        const type = item.fields[i];
        if (!type.storage()) {
            continue;
        }
        if (type.indirect || item.properties.has(i)) {
            return "";
        }
        if (type.union) {
            tests.add(`${item.names[i]}.Tag != 0`);
        } else if (type.block && type.inlineStorage.isEmpty) {
            tests.add(`${item.names[i]}.HasStorage`);
        } else {
            return "";
        }
    }
    return tests.count > 1 ? tests.join(" | ") : "";
}

function recordStorage(lines: mut<string[]>, item: Struct): void {
    const name = item.type.keyword;
    lines.add(`    internal ${name} Take() { var value = this; this = default; return value; }`);
    lines.add(`    internal void Set(${name} next) { End(); this = next; }`);
    if (item.type.copyMethod()) {
        lines.add(`    internal readonly ${name} Copy()`);
        lines.add("    {");
        if (item.type.separate) {
            lines.add("        if (data == null) return default;");
        }
        lines.add(`        var value = new ${name}();`);
        for (let i: uint32 = 0; i < item.fields.count; i += 1) {
            const copy = item.fields[i].storage() ? ".Copy()" : "";
            lines.add(`        value.${item.names[i]} = this.${item.names[i]}${copy};`);
        }
        lines.add("        return value;");
        lines.add("    }");
    }
    lines.add("    internal void End()");
    lines.add("    {");
    if (item.type.separate) {
        lines.add("        if (data == null) return;");
    } else {
        const condition = endCondition(item);
        if (!condition.isEmpty) {
            lines.add(`        if (!(${condition})) { this = default; return; }`);
        }
    }
    let n = item.fields.count;
    while (n !== 0) {
        n -= 1;
        if (item.fields[n].storage()) {
            lines.add(`        ${item.names[n]}.End();`);
        }
    }
    lines.add("        this = default;");
    lines.add("    }");
}

// Write only the chosen field. Constructing a Payload and then a union
// makes NativeAOT move the largest alternative twice, even for a byte.
function materialize(lines: mut<string[]>, item: Struct, loan: boolean): void {
    const name = item.type.keyword;
    const tag = loan ? "loan.Tag" : "Tag";
    if (loan) {
        lines.add(`    internal static ${name} Read(global::Tsonic.Runtime.UnionLoan loan)`);
    } else {
        lines.add(`    internal readonly ${name} Copy()`);
    }
    lines.add("    {");
    lines.add(`        ${name} result = default;`);
    if (item.type.separate) {
        lines.add(`        if (${tag} != 0) result.Data = new Payload();`);
    }
    lines.add(`        switch (${tag})`);
    lines.add("        {");
    lines.add("            case 0: return result;");
    let reachesTail = false;
    for (let i: uint32 = 0; i < item.fields.count; i += 1) {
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
        lines.add(`            case ${arm}U: result.Data.a${arm} = ${source}${copy}; break;`);
    }
    const error = loan ? "System.InvalidOperationException" : "System.Diagnostics.UnreachableException";
    lines.add(`            default: throw new global::${error}();`);
    lines.add("        }");
    if (reachesTail) {
        lines.add(`        result.Tag = ${tag};`);
        lines.add("        return result;");
    }
    lines.add("    }");
}

export function unionLoans(declarations: Struct[]): string {
    let lines: string[] = [];
    for (const item of declarations) {
        if (item.tags.count === 0) {
            continue;
        }
        if (lines.count === 0) {
            lines.add("namespace Tsonic.Runtime;");
        }
        lend(lines, item);
    }
    return lines.count === 0 ? "" : lines.join("\n") + "\n";
}

function lend(lines: mut<string[]>, item: Struct): void {
    lines.add("internal readonly partial struct UnionLoan");
    lines.add("{");
    lines.add(
        `    internal static UnionLoan From(Loan<global::Tsonic.Generated.${item.type.keyword}> source) => source.Value.Tag switch`,
    );
    lines.add("    {");
    lines.add("        0 => default,");
    for (const tag of item.tags) {
        lines.add(`        ${tag}U => Of(${tag}U, Loan.Field(source, static p => ref p.Value.Data.a${tag})),`);
    }
    lines.add("        _ => throw new global::System.InvalidOperationException()");
    lines.add("    };");
    lines.add("}");
}
