import type { Adapter } from "../../tree/binding.js";
import type { Type } from "../../tree/type.js";

// Arrays can be inline rows or owned blocks. The packed form shares
// neither the caller's writable array nor an exported snapshot.
function readArray(type: Type, name: string): string {
    return type.inlineStorage.isEmpty()
        ? name + ".Part().ReadOnlySpan()"
        : type.inlineStorage + ".Read(in " + name + ".Data)";
}

function transfer(lines: mut<string[]>, element: string): void {
    const vector = "global::System.Runtime.Intrinsics.Vector128";
    lines.push("        int i = 0;");
    lines.push(`        if (${vector}.IsHardwareAccelerated && ${vector}<${element}>.IsSupported)`);
    lines.push("        {");
    lines.push(`            int step = ${vector}<${element}>.Count;`);
    lines.push("            for (; i <= target.Length - step; i += step)");
    lines.push("            {");
    lines.push(`                var block = ${vector}.Create<${element}>(source.Slice(i, step));`);
    lines.push(`                ${vector}.CopyTo(block, target.Slice(i, step));`);
    lines.push("            }");
    lines.push("        }");
    lines.push("        source.Slice(i).CopyTo(target.Slice(i));");
}

export function printVector(lines: mut<string[]>, row: Adapter): void {
    const count = row.values[0];
    const store = row.operation === "VectorStore";
    const pack = row.operation === "VectorPack";
    const gather = row.operation === "VectorGather";
    const input: borrow<Type> = row.inputs[0].type;
    const result: borrow<Type> = row.result.type;
    const element = store ? input.viewItem : result.viewItem;
    if (count === 0) {
        if (!store) {
            lines.push("        return default;");
        }
        return;
    }

    const read = `global::System.ReadOnlySpan<${element}>`;
    const write = `global::System.Span<${element}>`;
    if (pack) {
        lines.push(`        ${read} source = ${readArray(input, "a0")};`);
    } else if (store || row.operation === "VectorLanes") {
        const value = input.inlineStorage.isEmpty() ? "a0.Span" : input.inlineStorage + ".Read(in a0)";
        lines.push(`        ${read} source = ${value};`);
    } else {
        lines.push(`        ${read} values = a0;`);
        if (gather) {
            const indices = readArray(row.inputs[1].type, "a1");
            lines.push(`        global::System.ReadOnlySpan<uint> indices = ${indices};`);
        } else {
            lines.push(`        var source = values.Slice(checked((int)a1), ${count});`);
        }
    }
    if (store) {
        lines.push(`        ${write} values = a1;`);
        lines.push(`        var target = values.Slice(checked((int)a2), ${count});`);
    } else if (pack && result.inlineStorage.isEmpty()) {
        lines.push(`        var result = new ${element}[${count}];`);
        lines.push(`        ${write} target = result;`);
    } else if (pack) {
        lines.push(`        ${result.keyword} result = default;`);
        lines.push(`        var target = ${result.inlineStorage}.Write(ref result);`);
    } else {
        lines.push(`        var result = ${result.keyword}.Create(${count}U);`);
        const span = result.inlineStorage.isEmpty()
            ? "result.Part().Span()"
            : result.inlineStorage + ".Write(ref result.Data)";
        lines.push(`        var target = ${span};`);
    }
    if (gather) {
        lines.push("        for (int i = 0; i < target.Length; i++)");
        lines.push("        {");
        lines.push("            target[i] = values[checked((int)indices[i])];");
        lines.push("        }");
    } else {
        transfer(lines, element);
    }
    if (!store) {
        lines.push("        return result;");
    }
}
