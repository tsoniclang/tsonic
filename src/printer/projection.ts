import type { Projection, Publication } from "../tree/publication.js";
import type { Transport } from "../tree/binding.js";
import { converted, returned } from "./native.js";

function read(field: Transport, source: string): string {
    const extent = field.extent;
    if (!field.type.block && extent !== null) {
        return `(${source} < ${extent}U ? ${source} : throw new global::System.ArgumentOutOfRangeException())`;
    }
    return returned(field, source);
}

function importVariant(lines: mut<string[]>, shape: Projection): void {
    const slot = shape.slot;
    const type = slot.type.keyword;
    lines.add(`    internal static ${type} Import(object? source) => source switch {`);
    if (shape.absent) lines.add("        null => default,");
    for (let i: uint32 = 0; i < shape.fields.count; i += 1) {
        const tag = shape.tags[i];
        const field = shape.fields[i];
        const value = read(field, "item");
        lines.add(`        ${field.native} item => new ${type} { Tag = ${tag}U, Data = new ${type}.Payload { a${tag} = ${value} } },`);
    }
    lines.add("        _ => throw new global::System.ArgumentException(nameof(source)) };");
}

function variant(lines: mut<string[]>, shape: Projection): void {
    if (!shape.slot.exportOnly) importVariant(lines, shape);
    const type = shape.slot.type.keyword;
    lines.add(`    internal static object? Export(${type} source) => source.Tag switch {`);
    if (shape.absent) lines.add("        0 => null,");
    for (let i: uint32 = 0; i < shape.fields.count; i += 1) {
        const tag = shape.tags[i];
        const value = converted(shape.fields[i], `source.Data.a${tag}`);
        lines.add(`        ${tag}U => ${value},`);
    }
    lines.add("        _ => throw new global::System.Diagnostics.UnreachableException() };");
}

function importValue(lines: mut<string[]>, shape: Projection): void {
    const slot = shape.slot;
    const type = slot.type.keyword;
    lines.add(`    internal static ${type} Import(${slot.native} source) {`);
    const extent = slot.extent;
    if (slot.type.block) lines.add("        global::System.ArgumentNullException.ThrowIfNull(source);");
    if (extent !== null) lines.add(`        if (source.Length != ${extent}U) throw new global::System.ArgumentException(nameof(source));`);
    const init = extent === null ? "default" : `${type}.Create(${extent}U)`;
    lines.add(`        ${type} value = ${init};`);
    if (slot.type.storage()) lines.add("        try {");
    if (extent !== null) lines.add(`        for (uint i = 0; i < ${extent}U; ++i) value.Element(i) = ${read(shape.fields[0], "source[i]")};`);
    else if (slot.type.block) lines.add(`        foreach (var item in source) value.Add(${read(shape.fields[0], "item")});`);
    else for (let i: uint32 = 0; i < shape.fields.count; i += 1) {
        const item = read(shape.fields[i], "source.@" + shape.names[i]);
        lines.add(`        value.f${i} = ${item};`);
    }
    if (slot.type.storage()) lines.add("        return value.Take(); } finally { value.End(); }");
    else lines.add("        return value;");
    lines.add("    }");
}

function copy(lines: mut<string[]>, shape: Projection): void {
    const slot = shape.slot;
    const type = slot.type.keyword;
    if (!slot.exportOnly) importValue(lines, shape);
    lines.add(`    internal static ${slot.native} Export(${type} source) {`);
    if (slot.type.block) {
        const child = shape.fields[0];
        lines.add(`        var value = global::System.GC.AllocateUninitializedArray<${child.native}>(checked((int)source.Count()));`);
        lines.add(`        for (uint i = 0; i < value.Length; i++) value[i] = ${converted(child, "source.At(i)")};`);
    } else {
        lines.add(`        var value = new ${slot.native}();`);
        for (let i: uint32 = 0; i < shape.fields.count; i += 1) {
            const source = `source.f${i}` + (shape.fields[i].mode === "loan" ? ".Value" : "");
            lines.add(`        value.@${shape.names[i]} = ${converted(shape.fields[i], source)};`);
        }
    }
    lines.add("        return value;");
    lines.add("    }");
}

export function projections(lines: mut<string[]>, rows: Publication[]): void {
    let seen = new Set<string>();
    for (const row of rows) for (const shape of row.shapes) {
        const slot = shape.slot;
        if (!seen.add(slot.conversion)) continue;
        if (!slot.type.union && !slot.type.block) {
            lines.add(`public struct ${slot.native} {`);
            for (let i: uint32 = 0; i < shape.fields.count; i += 1) {
                lines.add(`    public ${shape.fields[i].native} @${shape.names[i]} { get; set; }`);
            }
            lines.add("}");
        }
        lines.add(`internal static class ${slot.conversion} {`);
        if (slot.type.union) variant(lines, shape);
        else copy(lines, shape);
        lines.add("}");
    }
}
