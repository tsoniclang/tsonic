import type { Dispatch, Tree } from "../tree/tree.js";

function managed(keyword: string): string {
    return keyword === "Text" ? "string" : keyword;
}

function invocation(lines: mut<string[]>, row: Dispatch): void {
    let signature: string[] = [];
    let values: string[] = ["binding"];
    let releases: string[] = [];
    for (let i: uint32 = 0; i < row.inputs.count; i += 1) {
        const input = row.inputs[i];
        signature.add(`${managed(input.type.keyword)} a${i}`);
        values.add(input.mode + (input.type.keyword === "Text" ? `t${i}` : `a${i}`));
    }
    lines.add(`        internal ${managed(row.result.keyword)} Invoke(${signature.join(", ")}) {`);
    lines.add("            Enter();");
    lines.add("            try {");
    for (let i: uint32 = 0; i < row.inputs.count; i += 1) {
        const input = row.inputs[i];
        if (input.type.keyword !== "Text") continue;
        lines.add(`                var t${i} = Text.Import(a${i});`);
        if (input.mode !== "") {
            lines.add("                try {");
            releases.add(`                } finally { t${i}.End(); }`);
        }
    }
    const call = `D${row.id}(${values.join(", ")})`;
    if (row.result.keyword === "Text") {
        lines.add(`                var result = ${call};`);
        lines.add("                try { return Text.Export(result); } finally { result.End(); }");
    } else lines.add(`                ${row.result.keyword === "void" ? "" : "return "}${call};`);
    for (let i = releases.count; i !== 0; i -= 1) lines.add(releases[i - 1]);
    lines.add("            } finally { Leave(); }");
    lines.add("        }");
}

export function callbacks(lines: mut<string[]>, tree: Tree): void {
    let ids = new Set<uint32>();
    for (const adapter of tree.adapters) for (const slot of adapter.inputs) {
        const id = slot.callback;
        if (id !== null) ids.add(id);
    }
    for (const row of tree.dispatches) {
        if (row.slot !== null || !ids.has(row.id)) continue;
        lines.add(`    private sealed class Callback${row.id}(Binding value, bool owns) : CallbackOwner(value, owns) {`);
        invocation(lines, row);
        lines.add("    }");
    }
}
