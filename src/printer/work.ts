import type { Routine } from "../tree/routine.js";
import { End, If } from "../tree/statement.js";
import { statement } from "./statement.js";
import { typeName, type Symbols } from "./types.js";

// A top-level action, including a whole tag test, is one resume point.
// A push always ends that action. Advance before it can grow the buffer.
export function work(symbols: Symbols, lines: mut<string[]>, row: Routine, environment: boolean): void {
    const action = environment ? `partial struct E${row.method}` : `readonly struct S${row.method}`;
    lines.add(`    private ${action} : PendingAction`);
    lines.add("    {");
    lines.add("    public static void Step(ref Pending pending)");
    lines.add("    {");
    body(symbols, lines, row);
    lines.add("    }");
    lines.add("    }");
}

function body(symbols: Symbols, lines: mut<string[]>, row: Routine): void {
    lines.add(`        ref var v0 = ref pending.Data<${typeName(row.result)}>();`);
    const element = row.element;
    const action = row.elementBinding ? "Binding" : `S${element ?? 0}`;
    if (element !== null && row.result.handle !== "") {
        lines.add("        if (pending.Advance() == 0) {");
        lines.add(`            if (v0.BeginLast()) Work<${action}>.Push(ref pending, ref v0.LastValue);`);
        lines.add("            else pending.Pop();");
        lines.add("        } else { v0.FinishLast(); pending.Pop(); }");
        return;
    }
    if (element !== null) {
        if (row.result.table) lines.add("        if (pending.Advance() != 0) v0.FinishLastKey();");
        lines.add(`        if (v0.Count() != 0) Work<${action}>.Push(ref pending, ref v0.DetachLast());`);
        lines.add("        else { v0.End(); pending.Pop(); }");
        return;
    }
    if (row.collecting) lines.add("        ref var releaseError = ref pending.Error;");
    lines.add("        switch (pending.Advance())");
    lines.add("        {");
    let next: uint32 = 0;
    let depth: uint32 = 0;
    for (const item of row.statements) {
        if (depth === 0) {
            lines.add(`            case ${next}U:`);
            next += 1;
        }
        lines.add("                " + statement(symbols, row, item, true));
        if (is<If>(item)) depth += 1;
        if (is<End>(item)) depth -= 1;
        if (depth === 0) lines.add("                break;");
    }
    lines.add("            default: pending.Pop(); break;");
    lines.add("        }");
}

// The same plan releases a list element, map value or final shared payload.
export function policy(symbols: Symbols, lines: mut<string[]>, row: Routine): void {
    const type = typeName(row.result);
    lines.add(`    internal readonly struct R${row.method} : Items<${type}>`);
    lines.add("    {");
    lines.add("        public static bool Releases => true;");
    if (row.result.copyMethod()) {
        const copy = row.result.storage() ? "value.Copy()" : "value";
        lines.add(`        public static ${type} Copy(${type} value) => ${copy};`);
    }
    lines.add(`        public static void End(ref ${type} v0)`);
    lines.add("        {");
    if (row.collecting) lines.add("            Fault? releaseError = null;");
    for (const item of row.statements) lines.add("            " + statement(symbols, row, item, true));
    lines.add("            v0 = default;");
    if (row.collecting) lines.add("            if (releaseError != null) throw releaseError;");
    lines.add("        }");
    lines.add("    }");
}
