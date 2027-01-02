import { tagged } from "./code.js";
import { unionMembers } from "./struct.js";
import type { Symbols } from "./types.js";
import type { Notices } from "./attribute.js";
import { frameParameter, sequence } from "./collections.js";
import type { Projection, Publication } from "../tree/publication.js";
import { converted, returned } from "./native.js";

function publicUnion(api: mut<string[]>, shape: Projection, symbols: Symbols): void {
    const name = shape.slot.spelling;
    const contract = shape.unionPattern ? " : global::System.Runtime.CompilerServices.IUnion" : "";
    if (shape.unionPattern) {
        api.push("[global::System.Runtime.CompilerServices.Union]");
    }
    api.push(`public struct ${name}${contract} {`);
    api.push("    internal uint Tag;");
    let types: string[] = [];
    let tags: string[] = [];
    for (let i: uint32 = 0; i < shape.fields.len(); i += 1) {
        const field = shape.fields[i].native;
        const tag = shape.tags[i];
        types.push(field);
        tags.push(symbols.tag(tag));
        api.push(`    internal ${field} a${shape.unionPattern ? i : tag};`);
        if (!shape.unionPattern) {
            api.push(
                `    public static ${name} From${tag}(${field} value) => new() { Tag = ${symbols.tag(tag)}, a${tag} = value };`,
            );
            api.push(`    public readonly bool Is${tag} => Tag == ${symbols.tag(tag)};`);
            api.push(
                `    public readonly ${field} As${tag} => Is${tag} ? a${tag} : throw new global::System.InvalidOperationException();`,
            );
        }
    }
    if (shape.unionPattern) {
        unionMembers(api, name, tags, null, types);
    }
    api.push("}");
}

function importVariant(symbols: Symbols, lines: mut<string[]>, shape: Projection): void {
    const slot = shape.slot;
    const type = slot.type.keyword;
    const pattern = shape.unionPattern;
    const subject = pattern ? "source" : "source.Tag";
    lines.push(`    internal static ${type} Import(${slot.native} source) => ${subject} switch {`);
    if (shape.absent) {
        lines.push(pattern ? "        null => default," : "        0 => default,");
    }
    for (let i: uint32 = 0; i < shape.fields.len(); i += 1) {
        const tag = shape.tags[i];
        const field = shape.fields[i];
        const input = pattern ? "item" : `source.a${tag}`;
        const value = returned(symbols, field, input);
        const match = pattern ? field.native + " item" : `${symbols.tag(tag)}`;
        lines.push(`        ${match} => ${tagged(symbols, slot.type, tag, value)},`);
    }
    if (!shape.absent && pattern) {
        lines.push("        null => throw new global::System.ArgumentException(nameof(source)),");
    }
    lines.push(pattern ? "    };" : "        _ => throw new global::System.ArgumentException(nameof(source)) };");
}

function variant(symbols: Symbols, lines: mut<string[]>, shape: Projection): void {
    if (!shape.slot.exportOnly) {
        importVariant(symbols, lines, shape);
    }
    const type = shape.slot.type.keyword;
    const result = shape.slot.native;
    lines.push(`    internal static ${result} Export(${type} source${frameParameter(shape)}) => source.Tag switch {`);
    if (shape.absent) {
        lines.push("        0 => default,");
    }
    for (let i: uint32 = 0; i < shape.fields.len(); i += 1) {
        const tag = shape.tags[i];
        const value = converted(symbols, shape.fields[i], `source.Data.${symbols.arm(tag)}`);
        const wrapped = shape.unionPattern ? `new ${result}(${value})` : `${result}.From${tag}(${value})`;
        lines.push(`        ${symbols.tag(tag)} => ${wrapped},`);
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
        lines.push(
            `        for (uint i = 0; i < ${extent}U; ++i) ${at} = ${returned(symbols, shape.fields[0], "source[i]")};`,
        );
    } else if (slot.type.block) {
        lines.push(`        foreach (var item in source) value.Add(${returned(symbols, shape.fields[0], "item")});`);
    } else {
        for (let i: uint32 = 0; i < shape.fields.len(); i += 1) {
            const item = returned(symbols, shape.fields[i], "source.@" + shape.names[i]);
            lines.push(`        value.${symbols.field(slot.type.struct(), i)} = ${item};`);
        }
    }
    if (slot.type.storage()) {
        lines.push(
            `        return value${slot.type.operation("Take")}; } finally { value${slot.type.operation("End")}; }`,
        );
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
            `        for (uint i = 0; i < value.Length; i++) value[i] = ${converted(symbols, child, slot.type.inlineStorage.isEmpty() ? "source.Element(i)" : "source.Data[(int)i]")};`,
        );
    } else {
        lines.push(`        var value = new ${slot.native}();`);
        for (let i: uint32 = 0; i < shape.fields.len(); i += 1) {
            const source =
                `source.${symbols.field(slot.type.struct(), i)}` + (shape.fields[i].mode === "loan" ? ".Value" : "");
            lines.push(`        value.@${shape.names[i]} = ${converted(symbols, shape.fields[i], source)};`);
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
            const declared = slot.type.union || (slot.type.item.isEmpty() && !slot.type.block);
            if (declared) {
                const full = slot.native.split("global::")[1];
                const space = full.slice(full.start(), full.findLast(".") ?? full.start());
                api.push(`namespace ${space} {`);
            }
            if (slot.type.union) {
                publicUnion(api, shape, symbols);
            } else if (slot.type.item.isEmpty() && !slot.type.block) {
                api.push(
                    `${notices.types.get(slot.type.keyword) ?? ""}public struct ${slot.spelling.startsWith("@") ? "" : "@"}${slot.spelling} {`,
                );
                for (let i: uint32 = 0; i < shape.fields.len(); i += 1) {
                    const notice = notices.types.get(`${slot.type.keyword}.f${i}`) ?? "";
                    api.push(`    ${notice}public ${shape.fields[i].native} @${shape.names[i]} { get; set; }`);
                }
                api.push("}");
            }
            if (declared) {
                api.push("}");
            }
            lines.push(`internal static class ${slot.conversion} {`);
            if (!slot.type.item.isEmpty()) {
                sequence(symbols, lines, shape);
            } else if (slot.type.union) {
                variant(symbols, lines, shape);
            } else {
                copy(symbols, lines, shape);
            }
            lines.push("}");
        }
    }
}
