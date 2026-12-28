import { attributes } from "./attribute.js";
import type { Type } from "../tree/type.js";
import { typeName } from "./types.js";
import type { Struct } from "../tree/item.js";

export function printTypes(declarations: Struct[], widths: Set<uint32>): string {
    let lines: string[] = ["namespace Tsonic.Generated;", "#pragma warning disable CS0649"];
    for (const width of widths) {
        if (width !== 0) {
            lines.add(`[global::System.Runtime.CompilerServices.InlineArray(${width})]`);
            lines.add(`internal struct V${width}<T> : Extent<T> where T : struct`);
            lines.add("{");
            lines.add("    private T first;");
            lines.add(`    public static uint Length => ${width}U;`);
            lines.add(`    public void Load(global::System.ReadOnlySpan<T> source) { for (int i=0; i<${width}; ++i) this[i]=source[i]; }`);
            lines.add(`    public void Store(global::System.Span<T> destination) { for (int i=0; i<${width}; ++i) destination[i]=this[i]; }`);
            lines.add("}");
        }
    }
    for (const item of declarations) {
        const stored = item.type.retained && item.type.copyMethod();
        const policy = stored ? ` : StoredValue<${item.type.keyword}>` : "";
        lines.add(`${attributes(item.attributes, null)}internal struct ${item.type.keyword}${policy}`);
        lines.add("{");
        if (item.tags.count !== 0) variant(lines, item);
        else if (item.type.separate) backing(lines, item);
        else for (let i: uint32 = 0; i < item.fields.count; i += 1) {
            const prefix = "    " + attributes(item.attributes, i);
            if (item.properties.has(i)) lines.add(`${prefix}internal ${typeName(item.fields[i])} f${i} { get; set; }`);
            else field(lines, item.fields[i], `f${i}`, prefix, "");
        }
        if (!item.type.separate && item.alignment > 1) {
            const width = item.alignment === 8 ? "ulong" : item.alignment === 4 ? "uint" : "ushort";
            lines.add(`    private ${width} alignment;`);
        }
        if (stored) {
            const name = item.type.keyword;
            lines.add(`    public static ${name} Duplicate(${name} value) => value.Copy();`);
            lines.add(`    public static void Release(ref ${name} value) => value.End();`);
        }
        if (item.type.retained && item.tags.count === 0) recordStorage(lines, item);
        lines.add("}");
    }
    return lines.join("\n") + "\n";
}

// A recursive generic handle can introduce a CLR type-load cycle through
// another value type. Keep the pointer at the same offset and lend its type.
function field(lines: mut<string[]>, type: Type, name: string, indent: string, offset: string): void {
    const value = typeName(type);
    // Only a zero extent removes an inline element edge. A nonempty
    // row may contain an indirect recursive field, erased in that field.
    const empty = type.emptyArray;
    if (!type.erased || (!type.inlineStorage.isEmpty && !empty)) {
        lines.add(`${indent}${offset}internal ${value} ${name};`);
        return;
    }
    // Generic arguments do not affect a collection header. Use a closed
    // nonrecursive instance so the CLR owns its size and alignment.
    const raw = empty ? "byte" : type.block ? "ListBlock<byte, PlainItems<byte>>" :
        type.table ? "MapBlock<uint, uint, ScalarKey<uint>, PlainItems<uint>>" : "nuint";
    lines.add(`${indent}${offset}private ${raw} raw_${name};`);
    // A non-readonly getter on an in receiver would refer to a defensive copy.
    const access = "global::System.Runtime.CompilerServices.Unsafe";
    lines.add(indent + "// Erased and closed fields share the same header. Keep the original receiver address.");
    lines.add(indent + "[global::System.Diagnostics.CodeAnalysis.UnscopedRef]");
    lines.add(`${indent}internal readonly ref ${value} ${name} => ref ${access}.As<${raw}, ${value}>(ref ${access}.AsRef(in raw_${name}));`);
}

function variant(lines: mut<string[]>, item: Struct): void {
    lines.add("    internal uint Tag;");
    lines.add("    internal Payload Data;");
    // A lone erased handle must avoid a CLR layout cycle. All direct
    // payloads share the same explicit ABI, including scalar optionals.
    const explicit = item.fields.count > 1 || (item.fields.count === 1 && !item.fields[0].erased && !item.fields[0].storage());
    if (explicit) lines.add("    [global::System.Runtime.InteropServices.StructLayout(global::System.Runtime.InteropServices.LayoutKind.Explicit)]");
    lines.add("    internal struct Payload");
    lines.add("    {");
    lines.add("        [global::System.Diagnostics.CodeAnalysis.UnscopedRef]");
    lines.add("        // The empty arm names the first byte without reading a payload.");
    lines.add("        internal ref byte a0 => ref global::System.Runtime.CompilerServices.Unsafe.As<Payload, byte>(ref this);");
    for (let i: uint32 = 0; i < item.fields.count; i += 1) {
        const offset = explicit ? "[global::System.Runtime.InteropServices.FieldOffset(0)] " : "";
        field(lines, item.fields[i], `a${item.tags[i]}`, "        ", offset);
    }
    lines.add("    }");
    if (item.type.retained) variantStorage(lines, item);
    materialize(lines, item, true);
    if (item.fields.count === 1) {
        const name = item.type.keyword;
        const armIndex = item.tags[0];
        const field = typeName(item.fields[0]);
        lines.add("    [global::System.Runtime.CompilerServices.MethodImpl(global::System.Runtime.CompilerServices.MethodImplOptions.AggressiveInlining)]");
        lines.add(`    internal static ${name} From(${field}? value) => value.HasValue`);
        lines.add(`        ? new ${name} { Tag = ${armIndex}U, Data = new Payload { a${armIndex} = value.Value } } : default;`);
    }
}

function variantStorage(lines: mut<string[]>, item: Struct): void {
    const name = item.type.keyword;
    lines.add(`    internal ${name} Take() { var value = this; Tag = 0; return value; }`);
    lines.add(`    internal void Set(${name} next) { End(); this = next; }`);
    materialize(lines, item, false);
    lines.add("    internal void End()");
    lines.add("    {");
    lines.add("        switch (Tag)");
    lines.add("        {");
    lines.add("            case 0: return;");
    for (let i: uint32 = 0; i < item.fields.count; i += 1) {
        const armIndex = item.tags[i];
        if (item.fields[i].storage()) lines.add(`            case ${armIndex}U: Data.a${armIndex}.End(); break;`);
    }
    lines.add("        }");
    lines.add("        Tag = 0;");
    lines.add("    }");
}

// Each group of field offsets is calculated by the CLR from the actual
// closed storage types. The payload never appears as one oversized CLR type.
function backing(lines: mut<string[]>, item: Struct): void {
    lines.add("    // The owner keeps the aligned block live through its last field access.");
    lines.add("    private unsafe byte* data;");
    lines.add("    private const nuint O0 = 0;");
    for (let i: uint32 = 0; i < item.fields.count; i += 1) {
        const type = typeName(item.fields[i]);
        lines.add(`    private static readonly nuint O${i + 1} = checked(O${i} + (nuint)global::System.Runtime.CompilerServices.Unsafe.SizeOf<${type}>() + 7) & ~(nuint)7;`);
        const prefix = attributes(item.attributes, i);
        if (item.fieldsOnly.has(i)) {
            // The field lives at offset zero in its own native storage cell.
            // Taking its address does not materialize or copy the payload.
            lines.add(`    private struct Cell${i} { ${prefix}internal ${type} f${i}; }`);
            lines.add(`    internal readonly ref ${type} f${i} { get { unsafe { return ref ((Cell${i}*)(data + O${i}))->f${i}; } } }`);
        } else lines.add(`    ${prefix}internal readonly ref ${type} f${i} { get { unsafe { return ref *(${type}*)(data + O${i}); } } }`);
    }
    if (item.type.indirect) lines.add(`    internal static nuint Bytes => O${item.fields.count};`);
    else if (item.alignment > 8) {
        lines.add(`    public ${item.type.keyword}() { unsafe { data = (byte*)Allocation.Object(O${item.fields.count}, ${item.alignment}U); } }`);
    } else lines.add(`    public ${item.type.keyword}() { unsafe { data = Allocation.Create<byte>(O${item.fields.count}); } }`);
}

// Skip all field ends together only when every owned field can prove it
// has no work. Even a row of literals must still clear its value fields.
function endCondition(item: Struct): string {
    let tests: string[] = [];
    for (let i: uint32 = 0; i < item.fields.count; i += 1) {
        const type = item.fields[i];
        if (!type.storage()) continue;
        if (type.indirect || type.erased || item.properties.has(i)) return "";
        if (type.union) tests.add(`f${i}.Tag != 0`);
        else if (type.table || (type.block && type.inlineStorage.isEmpty)) tests.add(`f${i}.HasStorage`);
        else return "";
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
        if (item.type.separate) lines.add("        unsafe { if (data == null) return default; }");
        lines.add(`        var value = new ${name}();`);
        for (let i: uint32 = 0; i < item.fields.count; i += 1) {
            const copy = item.fields[i].storage() ? ".Copy()" : "";
            lines.add(`        value.f${i} = f${i}${copy};`);
        }
        lines.add("        return value;");
        lines.add("    }");
    }
    lines.add("    internal void End()");
    lines.add("    {");
    if (item.type.separate) lines.add("        unsafe { if (data == null) return; }");
    else {
        const condition = endCondition(item);
        if (!condition.isEmpty) lines.add(`        if (!(${condition})) { this = default; return; }`);
    }
    let n = item.fields.count;
    while (n !== 0) {
        n -= 1;
        if (item.fields[n].storage()) lines.add(`        f${n}.End();`);
    }
    if (item.type.separate) lines.add(item.alignment > 8 ? "        unsafe { Allocation.FreeObject(data); }" : "        unsafe { Allocation.Free(data); }");
    lines.add("        this = default;");
    lines.add("    }");
}

// Write only the chosen field. Constructing a Payload and then a union
// makes NativeAOT move the largest alternative twice, even for a byte.
function materialize(lines: mut<string[]>, item: Struct, loan: boolean): void {
    const name = item.type.keyword;
    const tag = loan ? "loan.Tag" : "Tag";
    if (loan) lines.add(`    internal static ${name} Read(UnionLoan loan)`);
    else lines.add(`    internal readonly ${name} Copy()`);
    lines.add("    {");
    lines.add(`        ${name} result = default;`);
    lines.add(`        switch (${tag})`);
    lines.add("        {");
    lines.add("            case 0: return result;");
    let reachesTail = false;
    for (let i: uint32 = 0; i < item.fields.count; i += 1) {
        const arm = item.tags[i];
        const part = item.fields[i];
        if (!part.copyMethod()) continue;
        reachesTail = true;
        const source = loan ? (part.scalar ? `loan.Read<${typeName(part)}>()` : `loan.As<${typeName(part)}>()`) : `Data.a${arm}`;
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
