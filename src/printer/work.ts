import type { Routine } from "../tree/routine.js";
import { End, If } from "../tree/statement.js";
import { statement } from "./statement.js";
import { typeName } from "./types.js";

// A top-level action, including a whole tag test, is one resume point.
// A push always ends that action. Advance before it can grow the buffer.
function step(lines: mut<string[]>, row: Routine): void {
    lines.add(`    private static void Step${row.method}(ref Pending pending)`);
    lines.add("    {");
    lines.add(`        ref var v0 = ref pending.Data<${typeName(row.result)}>();`);
    const element = row.element;
    if (element !== null) {
        lines.add(`        if (v0.Count() != 0) pending.Push(${element}U, ref v0.DetachLast());`);
        lines.add("        else { v0.End(); pending.Pop(); }");
        lines.add("    }");
        return;
    }
    lines.add("        switch (pending.Advance())");
    lines.add("        {");
    let next: uint32 = 0;
    let depth: uint32 = 0;
    for (const item of row.statements) {
        if (depth === 0) {
            lines.add(`            case ${next}U:`);
            next += 1;
        }
        lines.add("                " + statement(item, row.result));
        if (is<If>(item)) depth += 1;
        if (is<End>(item)) depth -= 1;
        if (depth === 0) lines.add("                break;");
    }
    lines.add("            default: pending.Pop(); break;");
    lines.add("        }");
    lines.add("    }");
}

export function work(lines: mut<string[]>, steps: Routine[]): void {
    lines.add("    private static void EndGroup<T>(uint kind, ref T value) where T : unmanaged");
    lines.add("    {");
    lines.add("        Pending pending = default;");
    lines.add("        try {");
    lines.add("            pending.Push(kind, ref value);");
    lines.add("            while (pending.More) {");
    lines.add("                switch (pending.Kind) {");
    for (const row of steps) lines.add(`                    case ${row.method}U: Step${row.method}(ref pending); break;`);
    lines.add("                    default: throw new global::System.InvalidOperationException();");
    lines.add("                }");
    lines.add("            }");
    lines.add("        } finally { pending.End(); }");
    lines.add("    }");
    for (const row of steps) step(lines, row);
}

// The same plan releases a list element, map value or final shared payload.
export function policy(lines: mut<string[]>, row: Routine): void {
    const type = typeName(row.result);
    lines.add(`    internal readonly struct R${row.method} : Items<${type}>`);
    lines.add("    {");
    lines.add("        public static bool Releases => true;");
    lines.add(`        public static void End(ref ${type} v0)`);
    lines.add("        {");
    for (const item of row.statements) lines.add("            " + statement(item, row.result));
    lines.add("            v0 = default;");
    lines.add("        }");
    lines.add("    }");
}
