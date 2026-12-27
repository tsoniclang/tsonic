import type { Projection } from "../tree/publication.js";
import type { Transport } from "../tree/binding.js";
import { converted, returned } from "./native.js";

export function read(field: Transport, source: string): string {
    const extent = field.extent;
    if (!field.type.block && extent !== null) {
        return `(${source} < ${extent}U ? ${source} : throw new global::System.ArgumentOutOfRangeException())`;
    }
    return returned(field, source);
}

// Count is a reservation hint. A foreign enumerator or any conversion
// may fail. End the inserted entries and any untransferred text key.
function importTable(lines: mut<string[]>, shape: Projection): void {
    const slot = shape.slot;
    const set = shape.fields.count === 1;
    const key = shape.fields[0];
    const type = slot.type.keyword;
    lines.add(`    internal static ${type} Import(${slot.spelling} source) {`);
    lines.add("        global::System.ArgumentNullException.ThrowIfNull(source);");
    lines.add(`        ${type} result = default;`);
    lines.add("        try {");
    lines.add("            result.Reserve(checked((uint)source.Count));");
    lines.add("            foreach (var pair in source) {");
    const input = read(key, set ? "pair" : "pair.Key");
    if (set) lines.add(`                result.Include(${input});`);
    else {
        lines.add(`                var key = ${input};`);
        const item = read(shape.fields[1], "pair.Value");
        if (key.type.storage()) {
            lines.add("                try {");
            lines.add(`                    var item = ${item};`);
            lines.add("                    result.Put(key.Take(), item);");
            lines.add("                } finally { key.End(); }");
        } else lines.add(`                result.Put(key, ${item});`);
    }
    lines.add("            }");
    lines.add("            return result.Take();");
    lines.add("        } finally { result.End(); }");
    lines.add("    }");
}

export function table(lines: mut<string[]>, shape: Projection): void {
    const slot = shape.slot;
    if (!slot.exportOnly) importTable(lines, shape);
    lines.add(`    internal static ${slot.native} Export(${slot.type.keyword} source) {`);
    lines.add(`        var result = new ${slot.native}(Allocation.Length(source.Count()));`);
    lines.add("        uint scan = 0;");
    lines.add("        while (source.TryNextLive(ref scan, out uint link)) {");
    const key = converted(shape.fields[0], "source.KeyAt(link)");
    if (shape.fields.count === 1) lines.add(`            result.Add(${key});`);
    else {
        const item = converted(shape.fields[1], "source.ValueAt(link)");
        lines.add(`            result.Add(${key}, ${item});`);
    }
    lines.add("        }");
    lines.add("        return result;");
    lines.add("    }");
}

export function sequence(lines: mut<string[]>, shape: Projection): void {
    const slot = shape.slot;
    const item = shape.fields[0];
    const view = `${slot.spelling}<${slot.type.item}, ${slot.type.itemPolicy}, ${item.native}>`;
    const value = converted(item, "item");
    lines.add(`    internal static ${slot.native} Export(${slot.type.keyword} source) =>`);
    lines.add(`        source.Project(static input => new ${view}(input, static item => ${value}));`);
}
