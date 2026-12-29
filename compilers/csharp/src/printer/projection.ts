import type { Symbols } from "./types.js";
import type { Notices } from "./attribute.js";
import { sequence } from "./collections.js";
import type { Projection, Publication } from "../tree/publication.js";
import { converted, returned } from "./native.js";

function importVariant(lines: mut<string[]>, shape: Projection): void {
    const slot = shape.slot;
    const type = slot.type.keyword;
    lines.add(`    internal static ${type} Import(object? source) => source switch {`);
    if (shape.absent) {
        lines.add("        null => default,");
    }
    for (let i: uint32 = 0; i < shape.fields.count; i += 1) {
        const tag = shape.tags[i];
        const field = shape.fields[i];
        const value = returned(field, "item");
        lines.add(
            `        ${field.native} item => new ${type} { Tag = ${tag}U, Data = new ${type}.Payload { a${tag} = ${value} } },`,
        );
    }
    lines.add("        _ => throw new global::System.ArgumentException(nameof(source)) };");
}

function variant(lines: mut<string[]>, shape: Projection): void {
    if (!shape.slot.exportOnly) {
        importVariant(lines, shape);
    }
    const type = shape.slot.type.keyword;
    lines.add(`    internal static object? Export(${type} source) => source.Tag switch {`);
    if (shape.absent) {
        lines.add("        0 => null,");
    }
    for (let i: uint32 = 0; i < shape.fields.count; i += 1) {
        const tag = shape.tags[i];
        const value = converted(shape.fields[i], `source.Data.a${tag}`);
        lines.add(`        ${tag}U => ${value},`);
    }
    lines.add("        _ => throw new global::System.Diagnostics.UnreachableException() };");
}

function importValue(symbols: Symbols, lines: mut<string[]>, shape: Projection): void {
    const slot = shape.slot;
    const type = slot.type.keyword;
    lines.add(`    internal static ${type} Import(${slot.native} source) {`);
    const extent = slot.extent;
    if (slot.type.block) {
        lines.add("        global::System.ArgumentNullException.ThrowIfNull(source);");
    }
    if (extent !== null) {
        lines.add(
            `        if (source.Length != ${extent}U) throw new global::System.ArgumentException(nameof(source));`,
        );
    }
    const init = extent === null ? "default" : `${type}.Create(${extent}U)`;
    lines.add(`        ${type} value = ${init};`);
    if (slot.type.storage()) {
        lines.add("        try {");
    }
    const at = slot.type.inlineStorage.isEmpty ? "value.Element(i)" : "value.Data[(int)i]";
    if (extent !== null) {
        lines.add(`        for (uint i = 0; i < ${extent}U; ++i) ${at} = ${returned(shape.fields[0], "source[i]")};`);
    } else if (slot.type.block) {
        lines.add(`        foreach (var item in source) value.Add(${returned(shape.fields[0], "item")});`);
    } else {
        for (let i: uint32 = 0; i < shape.fields.count; i += 1) {
            const item = returned(shape.fields[i], "source.@" + shape.names[i]);
            lines.add(`        value.${symbols.field(type, i)} = ${item};`);
        }
    }
    if (slot.type.storage()) {
        lines.add("        return value.Take(); } finally { value.End(); }");
    } else {
        lines.add("        return value;");
    }
    lines.add("    }");
}

function copy(symbols: Symbols, lines: mut<string[]>, shape: Projection): void {
    const slot = shape.slot;
    const type = slot.type.keyword;
    if (!slot.exportOnly) {
        importValue(symbols, lines, shape);
    }
    lines.add(`    internal static ${slot.native} Export(${type} source) {`);
    if (slot.type.block) {
        const child = shape.fields[0];
        lines.add(
            `        var value = global::System.GC.AllocateUninitializedArray<${child.native}>(Capacity.Length(source.Count()));`,
        );
        lines.add(
            `        for (uint i = 0; i < value.Length; i++) value[i] = ${converted(child, slot.type.inlineStorage.isEmpty ? "source.Element(i)" : "source.Data[(int)i]")};`,
        );
    } else {
        lines.add(`        var value = new ${slot.native}();`);
        for (let i: uint32 = 0; i < shape.fields.count; i += 1) {
            const source = `source.${symbols.field(type, i)}` + (shape.fields[i].mode === "loan" ? ".Value" : "");
            lines.add(`        value.@${shape.names[i]} = ${converted(shape.fields[i], source)};`);
        }
    }
    lines.add("        return value;");
    lines.add("    }");
}

export function projections(
    symbols: Symbols,
    api: mut<string[]>,
    lines: mut<string[]>,
    rows: Publication[],
    notices: Notices,
): void {
    let seen = new Set<string>();
    for (const row of rows) {
        for (const shape of row.shapes) {
            const slot = shape.slot;
            if (!seen.add(slot.conversion)) {
                continue;
            }
            if (slot.type.item.isEmpty && !slot.type.union && !slot.type.block) {
                api.add(
                    `${notices.types.get(slot.type.keyword) ?? ""}public struct ${slot.spelling.startsWith("@") ? "" : "@"}${slot.spelling} {`,
                );
                for (let i: uint32 = 0; i < shape.fields.count; i += 1) {
                    const notice = notices.types.get(`${slot.type.keyword}.f${i}`) ?? "";
                    api.add(`    ${notice}public ${shape.fields[i].native} @${shape.names[i]} { get; set; }`);
                }
                api.add("}");
            }
            lines.add(`internal static class ${slot.conversion} {`);
            if (!slot.type.item.isEmpty) {
                sequence(lines, shape);
            } else if (slot.type.union) {
                variant(lines, shape);
            } else {
                copy(symbols, lines, shape);
            }
            lines.add("}");
        }
    }
}
