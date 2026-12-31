import type { Adapter, Transport } from "../tree/binding.js";
import { typeName } from "./types.js";

function mode(input: Transport): string {
    return input.conversion === "Span" ? "ref " : "in ";
}

function declaration(lines: mut<string[]>, row: Adapter): void {
    let parameters: string[] = [];
    for (let i: uint32 = 0; i < row.inputs.len(); i += 1) {
        const input = row.inputs[i];
        const type = input.extent === null ? typeName(input.type) : mode(input) + "byte";
        parameters.push(`${type} a${i}`);
    }
    lines.push(
        "    [global::System.Runtime.InteropServices.DefaultDllImportSearchPaths(global::System.Runtime.InteropServices.DllImportSearchPath.AssemblyDirectory)]",
    );
    lines.push(
        `    [global::System.Runtime.InteropServices.DllImport("${row.image}", EntryPoint = "${row.name}", ExactSpelling = true, CallingConvention = global::System.Runtime.InteropServices.CallingConvention.Winapi)]`,
    );
    lines.push(`    private static extern ${typeName(row.result.type)} Foreign${row.id}(${parameters.join(", ")});`);
}

export function foreignCalls(rows: Adapter[]): string {
    let lines: string[] = [];
    for (const row of rows) {
        if (row.access === "foreign") {
            declaration(lines, row);
        }
    }
    if (lines.len() === 0) {
        return "";
    }
    return (
        "namespace Tsonic.Generated;\ninternal static partial class CompilerServices\n{\n" + lines.join("\n") + "\n}\n"
    );
}

function validate(lines: mut<string[]>, row: Adapter, position: uint32, count: uint32): void {
    const name = `a${position}`;
    lines.push(
        `        if (a${count} != ${name}.Count()) global::System.Environment.FailFast("Foreign byte count disagrees with the slice");`,
    );
    for (let j: uint32 = 0; j < position; j += 1) {
        const previous = row.inputs[j];
        if (previous.extent === null) {
            continue;
        }
        if (previous.conversion !== "Span" && row.inputs[position].conversion !== "Span") {
            continue;
        }
        const overlaps = `global::System.MemoryExtensions.Overlaps<byte>(a${j}.ReadOnlySpan(), ${name}.ReadOnlySpan())`;
        lines.push(
            `        if (${overlaps}) global::System.Environment.FailFast("Overlapping exclusive foreign buffers");`,
        );
    }
    lines.push(`        byte empty${position} = 0;`);
    lines.push(
        `        ref byte first${position} = ref (a${count} == 0 ? ref empty${position} : ref ${name}.Element(0));`,
    );
}

export function printForeign(lines: mut<string[]>, row: Adapter): void {
    let parameters: string[] = [];
    let actual: string[] = [];
    for (let i: uint32 = 0; i < row.inputs.len(); i += 1) {
        const input = row.inputs[i];
        parameters.push(`${input.mode}${typeName(input.type)} a${i}`);
        actual.push(input.extent === null ? `a${i}` : `${mode(input)}first${i}`);
    }
    const result = typeName(row.result.type);
    lines.push(`    internal static ${result} N${row.id}(${parameters.join(", ")})`);
    lines.push("    {");
    for (let i: uint32 = 0; i < row.inputs.len(); i += 1) {
        const count = row.inputs[i].extent;
        if (count !== null) {
            validate(lines, row, i, count);
        }
    }
    const keyword = result === "void" ? "" : "return ";
    lines.push(`        ${keyword}Foreign${row.id}(${actual.join(", ")});`);
    lines.push("    }");
}
