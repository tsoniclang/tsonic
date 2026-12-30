import type { PlainRow } from "../tree/binding.js";
import { Read } from "@core/bodies/expressions";

function dimensions(lines: mut<string[]>, row: PlainRow): void {
    let align = `${row.alignment}U`;
    let end = row.stride !== 0 ? `${row.stride}U` : row.leaf ? align : "0U";
    const count = row.count;
    if (count !== null) {
        align = `L${row.children[0]}.Alignment`;
        end = count === 0 ? "1U" : `checked(${count}U * L${row.children[0]}.Stride)`;
    } else if (!row.leaf) {
        for (let i: uint32 = 0; i < row.children.len(); i += 1) {
            const nested = `L${row.children[i]}`;
            align = `global::System.Math.Max(${align}, ${nested}.Alignment)`;
            lines.push(`        private static nuint F${i} => Align(${end}, ${nested}.Alignment);`);
            end = `checked(F${i} + ${nested}.Stride)`;
        }
        end = row.children.len() === 0 ? "1U" : `Align(${end}, Alignment)`;
    }
    lines.push(`        internal static uint Alignment => ${align};`);
    lines.push(`        internal static nuint Stride => ${end};`);
}

function read(lines: mut<string[]>, row: PlainRow): void {
    const start = `        internal static ${row.name} Read(nint at)`;
    if (row.leaf) {
        lines.push(`${start} => RawStorage.Load<${row.name}>(at);`);
        return;
    }
    lines.push(start);
    lines.push("        {");
    const count = row.count;
    if (!row.lanes.isEmpty()) {
        const target = row.inline ? row.name + " value = default" : `var value = new ${row.lanes}[${count ?? 0}]`;
        lines.push(`            ${target};`);
        if (count !== null && count !== 0) {
            const leaf = `L${row.children[0]}`;
            lines.push(`            for (int i = 0; i < ${count}; ++i)`);
            lines.push(`                value[i] = ${leaf}.Read(checked(at + i * (nint)${leaf}.Stride));`);
        }
    } else if (count !== null) {
        lines.push(`            var value = ${row.name}.Create(${count}U);`);
        if (count !== 0) {
            const leaf = `L${row.children[0]}`;
            lines.push(`            for (uint i = 0; i < ${count}U; ++i)`);
            lines.push(
                `                value = value.Initial(i, ${leaf}.Read(checked(at + (nint)(i * ${leaf}.Stride))));`,
            );
        }
    } else {
        lines.push(`            var value = new ${row.name}();`);
        for (let i: uint32 = 0; i < row.children.len(); i += 1) {
            lines.push(`            value.${row.names[i]} = L${row.children[i]}.Read(checked(at + (nint)F${i}));`);
        }
    }
    lines.push("            return value;");
    lines.push("        }");
}

function write(lines: mut<string[]>, row: PlainRow): void {
    const start = `        internal static void Write(nint at, in ${row.name} value)`;
    if (row.leaf) {
        lines.push(`${start} => RawStorage.Store(at, value);`);
        return;
    }
    lines.push(start);
    lines.push("        {");
    const count = row.count;
    if (count !== null) {
        if (count !== 0) {
            const item = !row.lanes.isEmpty()
                ? row.inline
                    ? "value[(int)i]"
                    : "value.Span[(int)i]"
                : row.inline
                  ? "value.Data[(int)i]"
                  : "value.Element(i)";
            const leaf = `L${row.children[0]}`;
            lines.push(`            for (uint i = 0; i < ${count}U; ++i)`);
            lines.push(`                ${leaf}.Write(checked(at + (nint)(i * ${leaf}.Stride)), ${item});`);
        }
    } else {
        for (let i: uint32 = 0; i < row.children.len(); i += 1) {
            lines.push(`            L${row.children[i]}.Write(checked(at + (nint)F${i}), value.${row.names[i]});`);
        }
    }
    lines.push("        }");
}

export function plainSource(rows: PlainRow[]): string {
    let lines: string[] = [
        "namespace Tsonic.Generated;\nusing global::Tsonic.Runtime;",
        "internal static class RawLayouts",
        "{",
        "    private static nuint Align(nuint n, uint a) => checked(n + (a - 1U)) & ~(nuint)(a - 1U);",
    ];
    for (const row of rows) {
        lines.push(`    internal static class L${row.id}`);
        lines.push("    {");
        dimensions(lines, row);
        if (row.read) {
            read(lines, row);
        }
        if (row.write) {
            write(lines, row);
        }
        lines.push("    }");
    }
    lines.push("}");
    return lines.join("\n") + "\n";
}
