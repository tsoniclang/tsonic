import type { Publication } from "../tree/publication.js";

const tasks = "global::System.Threading.Tasks.Task";

function signature(row: Publication): string {
    const result = row.result.keyword === "Text" ? "string" : row.result.keyword;
    if (!row.waits) return result;
    return result === "void" ? tasks : `${tasks}<${result}>`;
}

function method(lines: mut<string[]>, row: Publication, hosted: boolean): void {
    let inputs: string[] = [];
    let args: string[] = [];
    let conversions: string[] = [];
    let ends: string[] = [];
    for (let i: uint32 = 0; i < row.inputs.count; i += 1) {
        const slot = row.inputs[i];
        const text = slot.type.keyword === "Text";
        inputs.add(`${text ? "string" : slot.type.keyword} a${i}`);
        if (text) {
            conversions.add(`            t${i} = Text.Import(a${i});`);
            ends.add(`            t${i}.End();`);
            args.add(slot.mode === "" ? `t${i}.Take()` : `in t${i}`);
        } else args.add(`${slot.mode}a${i}`);
    }
    lines.add(`    public static ${signature(row)} @${row.method}(${inputs.join(", ")})`);
    lines.add("    {");
    if (hosted) lines.add("        _ = Loop.Current;");
    for (let i: uint32 = 0; i < row.inputs.count; i += 1) {
        if (row.inputs[i].type.keyword === "Text") lines.add(`        Text t${i} = default;`);
    }
    if (ends.count !== 0) lines.add("        try {");
    for (const convert of conversions) lines.add(convert);
    const call = `M0.F${row.id}(${args.join(", ")})`;
    const text = row.result.keyword === "Text";
    if (row.waits) lines.add(`            return ${call}.Publish(${text ? "Text.Export" : "static value => value"});`);
    else if (text) {
        lines.add(`            var result = ${call};`);
        lines.add("            try { return Text.Export(result); } finally { result.End(); }");
    } else lines.add(`            ${row.result.keyword === "void" ? "" : "return "}${call};`);
    if (ends.count !== 0) {
        lines.add("        } finally {");
        for (let i = ends.count; i !== 0; i -= 1) lines.add(ends[i - 1]);
        lines.add("        }");
    }
    lines.add("    }");
}

export function library(namespaceName: string, rows: Publication[], hosted: boolean): string {
    let lines: string[] = ["#nullable enable", "using global::Tsonic.Generated;", `namespace ${namespaceName};`];
    if (hosted) {
        lines.add("public static class Host {");
        lines.add(`    public static void Run(global::System.Func<${tasks}> entry) => global::Tsonic.Generated.Host.Run(entry);`);
        lines.add("}");
    }
    let owners = new Set<string>();
    for (const row of rows) {
        if (!owners.add(row.owner)) continue;
        lines.add(`public static class ${row.owner}`);
        lines.add("{");
        for (const item of rows) if (item.owner === row.owner) method(lines, item, hosted);
        lines.add("}");
    }
    return lines.join("\n") + "\n";
}
