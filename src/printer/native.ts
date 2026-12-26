import type { Adapter } from "../tree/binding.js";
import { typeName } from "./types.js";

export function adapter(lines: mut<string[]>, row: Adapter): void {
    let signature: string[] = [];
    let inputs: string[] = [];
    let cleanup: string[] = [];
    for (let i: uint32 = 0; i < row.inputs.count; i += 1) {
        const input = row.inputs[i];
        const type = typeName(input.type);
        signature.add(`${input.mode}${type} a${i}`);
        inputs.add(type === "Text" ? `Text.Export(a${i})` : `a${i}`);
        if (type === "Text" && input.mode === "") cleanup.add(`a${i}.End();`);
    }
    const result = typeName(row.result);
    const call = `${row.name}(${inputs.join(", ")})`;
    const expression = result === "Text" ? `Text.Import(${call})` : call;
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
