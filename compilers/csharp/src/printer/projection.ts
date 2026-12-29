import type { Symbols } from "./types.js";
import type { Notices } from "./attribute.js";
import { frameParameter, sequence } from "./collections.js";
import type { Projection, Publication } from "../tree/publication.js";
import { converted, returned } from "./native.js";

function importVariant(lines: mut<string[]>, shape: Projection): void {
    const slot = shape.slot;
    const type = slot.type.keyword;
    lines.push(`    internal static ${type} Import(object? source) => source switch {`);
    if (shape.absent) {
        lines.push("        null => default,");
    }
    for (let i: uint32 = 0; i < shape.fields.len(); i += 1) {
        const tag = shape.tags[i];
        const field = shape.fields[i];
        const value = returned(field, "item");
        lines.push(
            `        ${field.native} item => new ${type} { Tag = ${tag}U, Data = new ${type}.Payload { a${tag} = ${value} } },`,
        );
    }
    lines.push("        _ => throw new global::System.ArgumentException(nameof(source)) };");
}

function variant(lines: mut<string[]>, shape: Projection): void {
    if (!shape.slot.exportOnly) {
        importVariant(lines, shape);
    }
    const type = shape.slot.type.keyword;
    lines.push(`    internal static object? Export(${type} source${frameParameter(shape)}) => source.Tag switch {`);
    if (shape.absent) {
        lines.push("        0 => null,");
    }
    for (let i: uint32 = 0; i < shape.fields.len(); i += 1) {
        const tag = shape.tags[i];
        const value = converted(shape.fields[i], `source.Data.a${tag}`);
        lines.push(`        ${tag}U => ${value},`);
    }
    lines.push("        _ => throw new global::System.Diagnostics.UnreachableException() };");
}

function importValue(symbols: Symbols, lines: mut<string[]>, shape: Projection): void {
    const slot = shape.slot;
    const type = slot.type.keyword;
    lines.push(`    internal static ${type} Import(${slot.native} source) {`);
    const extent = slot.extent;
    if (slot.type.block) {
        lines.push("        global::System.ArgumentNullException.ThrowIfNull(source);");
    }
    if (extent !== null) {
        lines.push(
            `        if (source.Length != ${extent}U) throw new global::System.ArgumentException(nameof(source));`,
        );
    }
    const init = extent === null ? "default" : `${type}.Create(${extent}U)`;
    lines.push(`        ${type} value = ${init};`);
    if (slot.type.storage()) {
        lines.push("        try {");
    }
    const at = slot.type.inlineStorage.isEmpty() ? "value.Element(i)" : "value.Data[(int)i]";
    if (extent !== null) {
        lines.push(`        for (uint i = 0; i < ${extent}U; ++i) ${at} = ${returned(shape.fields[0], "source[i]")};`);
    } else if (slot.type.block) {
        lines.push(`        foreach (var item in source) value.Add(${returned(shape.fields[0], "item")});`);
    } else {
        for (let i: uint32 = 0; i < shape.fields.len(); i += 1) {
            const item = returned(shape.fields[i], "source.@" + shape.names[i]);
            lines.push(`        value.${symbols.field(type, i)} = ${item};`);
        }
    }
    if (slot.type.storage()) {
        lines.push("        return value.Take(); } finally { value.End(); }");
    } else {
        lines.push("        return value;");
    }
    lines.push("    }");
}

function copy(symbols: Symbols, lines: mut<string[]>, shape: Projection): void {
    const slot = shape.slot;
    const type = slot.type.keyword;
    if (!slot.exportOnly) {
        importValue(symbols, lines, shape);
    }
    lines.push(`    internal static ${slot.native} Export(${type} source${frameParameter(shape)}) {`);
    if (slot.type.block) {
        const child = shape.fields[0];
        lines.push(
            `        var value = global::System.GC.AllocateUninitializedArray<${child.native}>(Capacity.Length(source.Count()));`,
        );
        lines.push(
            `        for (uint i = 0; i < value.Length; i++) value[i] = ${converted(child, slot.type.inlineStorage.isEmpty() ? "source.Element(i)" : "source.Data[(int)i]")};`,
        );
    } else {
        lines.push(`        var value = new ${slot.native}();`);
        for (let i: uint32 = 0; i < shape.fields.len(); i += 1) {
            const source = `source.${symbols.field(type, i)}` + (shape.fields[i].mode === "loan" ? ".Value" : "");
            lines.push(`        value.@${shape.names[i]} = ${converted(shape.fields[i], source)};`);
        }
    }
    lines.push("        return value;");
    lines.push("    }");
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
            if (!seen.insert(slot.conversion)) {
                continue;
            }
            if (slot.type.item.isEmpty() && !slot.type.union && !slot.type.block) {
                api.push(
                    `${notices.types.get(slot.type.keyword) ?? ""}public struct ${slot.spelling.startsWith("@") ? "" : "@"}${slot.spelling} {`,
                );
                for (let i: uint32 = 0; i < shape.fields.len(); i += 1) {
                    const notice = notices.types.get(`${slot.type.keyword}.f${i}`) ?? "";
                    api.push(`    ${notice}public ${shape.fields[i].native} @${shape.names[i]} { get; set; }`);
                }
                api.push("}");
            }
            lines.push(`internal static class ${slot.conversion} {`);
            if (!slot.type.item.isEmpty()) {
                sequence(lines, shape);
            } else if (slot.type.union) {
                variant(lines, shape);
            } else {
                copy(symbols, lines, shape);
            }
            lines.push("}");
        }
    }
}
