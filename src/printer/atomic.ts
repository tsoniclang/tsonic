// LLD 5a. Save the operand as a parameter, including across failed narrow CAS attempts.
import { AtomicAccess, type Expression } from "../tree/expression.js";
import { Assign } from "../tree/statement.js";
import type { Tree } from "../tree/tree.js";

function fetchAdd(lines: mut<string[]>, domain: string): void {
    const wide = domain === "long" || domain === "ulong";
    const word = wide ? "long" : "int";
    const api = "global::System.Threading.Interlocked";
    lines.add(`    internal static ${word} FetchAdd_${domain}(ref ${word} word, ${word} increment)`);
    if (wide || domain === "uint" || domain === "int") {
        lines.add(`        => unchecked(${api}.Add(ref word, increment) - increment);`);
        return;
    }
    lines.add("    {");
    lines.add("        int seen = global::System.Threading.Volatile.Read(ref word);");
    lines.add("        while (true)");
    lines.add("        {");
    lines.add(`            int next = unchecked((${domain})(seen + increment));`);
    lines.add(`            int observed = ${api}.CompareExchange(ref word, next, seen);`);
    lines.add("            if (observed == seen) return observed;");
    lines.add("            seen = observed;");
    lines.add("        }");
    lines.add("    }");
}

export function atomicHelpers(lines: mut<string[]>, tree: Tree): void {
    let seen = new Set<string>();
    for (const routine of tree.methods) {
        for (const node of routine.nodes) {
            if (!is<Assign>(node)) continue;
            const value: borrow<Expression> = node.value;
            if (!is<AtomicAccess>(value)) continue;
            if (value.action === "FetchAdd" && seen.add(value.type.atomic)) fetchAdd(lines, value.type.atomic);
        }
    }
}
