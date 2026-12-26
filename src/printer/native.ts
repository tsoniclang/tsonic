import type { Adapter, Transport } from "../tree/binding.js";
import { typeName } from "./types.js";

function converted(input: Transport, index: uint32): string {
    const name = `a${index}`;
    const kind = input.scalar.keyword;
    if (input.type.block) return `${input.conversion}.Export(${name})`;
    if (kind === "Foreign" && input.tag === 0) return `${name}.As<${input.native}>()`;
    if (input.type.view) return `${name}.${input.conversion}()`;
    if (input.tag === 0) return kind === "Text" ? `Text.Export(${name})` : input.conversion + name;
    const arm = input.type.keyword === "UnionLoan" ? `${name}.As<${kind}>()` : `${name}.Data.a${input.tag}`;
    if (kind === "Foreign") return `(${name}.Tag == 0 ? null : ${arm}.As<${input.native}>())`;
    const present = kind === "Text" ? `Text.Export(${arm})` : `(${kind}?)${arm}`;
    return `(${name}.Tag == 0 ? null : ${present})`;
}

function returned(output: Transport, call: string, fails: boolean): string {
    if (output.type.runner !== "") {
        const type = output.scalar.keyword;
        const convert = type === "void" ? "" : type === "Text" ? "Text.Import, " : "static x => x, ";
        return `${output.type.keyword}.Import(${call}, ${convert}${fails})`;
    }
    if (output.type.block) return `${output.conversion}.Import(${call})`;
    if (output.scalar.keyword === "Foreign") {
        if (output.tag === 0) return `Foreign.Create(${call})`;
        return `${output.type.keyword}.From(Foreign.Optional(${call}))`;
    }
    const text = output.scalar.keyword === "Text";
    if (output.tag === 0) return text ? `Text.Import(${call})` : call;
    return `${output.type.keyword}.From(${text ? `Text.ImportOptional(${call})` : call})`;
}

export function adapter(lines: mut<string[]>, row: Adapter): void {
    let signature: string[] = [];
    let inputs: string[] = [];
    let cleanup: string[] = [];
    for (let i: uint32 = 0; i < row.inputs.count; i += 1) {
        const input = row.inputs[i];
        const type = typeName(input.type);
        signature.add(`${input.mode}${type} a${i}`);
        inputs.add(converted(input, i));
        if (input.type.storage() && input.mode === "") cleanup.add(`a${i}.End();`);
    }
    const result = typeName(row.result.type);
    const call = row.access === "method" ? `${row.name}(${inputs.join(", ")})` :
        row.access === "write" ? `${row.name} = ${inputs[0]}` : row.name;
    const expression = returned(row.result, call, row.fails);
    const statement = result === "void" ? expression : "return " + expression;
    lines.add(`    private static ${result} N${row.id}(${signature.join(", ")})`);
    lines.add("    {");
    if (cleanup.count !== 0 || row.fails) {
        lines.add(`        try { ${statement}; }`);
        if (row.fails) {
            lines.add("        catch (global::System.Exception e) when (e is not global::System.OutOfMemoryException)");
            lines.add("        { throw Text.Snapshot(e); }");
        }
        if (cleanup.count !== 0) {
            lines.add("        finally {");
            for (let i = cleanup.count; i !== 0; i -= 1) lines.add("            " + cleanup[i - 1]);
            lines.add("        }");
        }
    } else lines.add(`        ${statement};`);
    lines.add("    }");
}
