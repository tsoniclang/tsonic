import type { PlainRow } from "../tree/binding.js";

function dimensions(lines: mut<string[]>, row: PlainRow): void {
    let align = `${row.alignment}U`;
    let end = row.stride !== 0 ? `${row.stride}U` : row.leaf ? align : "0U";
    const count = row.count;
    if (count !== null) {
        align = `L${row.children[0]}.Alignment`;
        end = count === 0 ? "1U" : `checked(${count}U * L${row.children[0]}.Stride)`;
    } else if (!row.leaf) {
        for (let i: uint32 = 0; i < row.children.count; i += 1) {
            const nested = `L${row.children[i]}`;
            align = `global::System.Math.Max(${align}, ${nested}.Alignment)`;
            lines.add(`        private static nuint F${i} => Align(${end}, ${nested}.Alignment);`);
            end = `checked(F${i} + ${nested}.Stride)`;
        }
        end = row.children.count === 0 ? "1U" : `Align(${end}, Alignment)`;
    }
    lines.add(`        internal static uint Alignment => ${align};`);
    lines.add(`        internal static nuint Stride => ${end};`);
}

function read(lines: mut<string[]>, row: PlainRow): void {
    const start = `        internal static ${row.name} Read(nint at)`;
    if (row.leaf) {
        lines.add(`${start} => RawStorage.Load<${row.name}>(at);`);
        return;
    }
    lines.add(start);
    lines.add("        {");
    const count = row.count;
    if (count !== null) {
        lines.add(`            var value = ${row.name}.Create(${count}U);`);
        if (count !== 0) {
            const leaf = `L${row.children[0]}`;
            lines.add(`            for (uint i = 0; i < ${count}U; ++i)`);
            lines.add(
                `                value = value.Initial(i, ${leaf}.Read(checked(at + (nint)(i * ${leaf}.Stride))));`,
            );
        }
    } else {
        lines.add(`            var value = new ${row.name}();`);
        for (let i: uint32 = 0; i < row.children.count; i += 1) {
            lines.add(`            value.${row.names[i]} = L${row.children[i]}.Read(checked(at + (nint)F${i}));`);
        }
    }
    lines.add("            return value;");
    lines.add("        }");
}

function write(lines: mut<string[]>, row: PlainRow): void {
    const start = `        internal static void Write(nint at, in ${row.name} value)`;
    if (row.leaf) {
        lines.add(`${start} => RawStorage.Store(at, value);`);
        return;
    }
    lines.add(start);
    lines.add("        {");
    const count = row.count;
    if (count !== null) {
        if (count !== 0) {
            const item = row.inline ? "value.Data[(int)i]" : "value.Element(i)";
            const leaf = `L${row.children[0]}`;
            lines.add(`            for (uint i = 0; i < ${count}U; ++i)`);
            lines.add(`                ${leaf}.Write(checked(at + (nint)(i * ${leaf}.Stride)), ${item});`);
        }
    } else {
        for (let i: uint32 = 0; i < row.children.count; i += 1) {
            lines.add(`            L${row.children[i]}.Write(checked(at + (nint)F${i}), value.${row.names[i]});`);
        }
    }
    lines.add("        }");
}

export function plainSource(rows: PlainRow[]): string {
    let lines: string[] = [
        "namespace Tsonic.Generated;\nusing global::Tsonic.Runtime;",
        "internal static class RawLayouts",
        "{",
        "    private static nuint Align(nuint n, uint a) => checked(n + (a - 1U)) & ~(nuint)(a - 1U);",
    ];
    for (const row of rows) {
        lines.add(`    internal static class L${row.id}`);
        lines.add("    {");
        dimensions(lines, row);
        if (row.read) {
            read(lines, row);
        }
        if (row.write) {
            write(lines, row);
        }
        lines.add("    }");
    }
    lines.add("}");
    return lines.join("\n") + "\n";
}
