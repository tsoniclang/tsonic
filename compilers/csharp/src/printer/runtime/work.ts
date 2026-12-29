import type { Routine } from "../../tree/routine.js";
import { control, actions } from "../control.js";
import { typeName, type Symbols } from "../types.js";

// A top-level action, including a whole tag test, is one resume point.
// A push always ends that action. Advance before it can grow the buffer.
export function work(symbols: mut<Symbols>, lines: mut<string[]>, row: Routine, environment: boolean): void {
    const action = environment ? `partial struct E${row.method}` : `readonly struct S${row.method}`;
    const access = environment ? "internal" : "private";
    lines.push(`    ${access} ${action} : global::Tsonic.Runtime.PendingAction`);
    lines.push("    {");
    lines.push("    public static void Step(ref global::Tsonic.Runtime.Pending pending)");
    lines.push("    {");
    body(symbols, lines, row);
    lines.push("    }");
    lines.push("    }");
}

function body(symbols: mut<Symbols>, lines: mut<string[]>, row: Routine): void {
    if (!row.executor.isEmpty()) {
        lines.push(`        var __executor = pending.Caller<${row.executor}>();`);
    }
    lines.push(`        ref var v0 = ref pending.Data<${typeName(row.result)}>();`);
    if (row.consumesEnvironment) {
        lines.push("        if (v0.entered) { pending.Pop(); return; }");
    }
    const element = row.element;
    const action = row.elementBinding ? "global::Tsonic.Runtime.Binding" : `S${element ?? 0}`;
    if (element !== null) {
        lines.push(`        if (v0.Count() != 0) Work<${action}>.Push(ref pending, ref v0.DetachLast());`);
        lines.push(`        else { v0.End(${symbols.executor.policy(row.result.policy)}); pending.Pop(); }`);
        return;
    }
    if (row.collecting) {
        lines.push("        ref var releaseError = ref pending.Error;");
    }
    lines.push("        switch (pending.Advance())");
    lines.push("        {");
    actions(symbols, lines, row);
    lines.push("            default: pending.Pop(); break;");
    lines.push("        }");
}

// The same plan releases a list element, map value or final shared payload.
export function policy(symbols: mut<Symbols>, lines: mut<string[]>, row: Routine): void {
    const type = typeName(row.result);
    const demanded = !row.executor.isEmpty();
    const owner = demanded ? `(${row.executor} caller)` : "";
    const input = demanded ? `${row.executor} __executor, ` : "";
    lines.push(`    internal readonly struct R${row.method}${owner} : Items<${type}>`);
    lines.push("    {");
    lines.push("        public static bool Releases => true;");
    if (row.result.copyMethod()) {
        const copy = row.result.storage() ? "value.Copy()" : "value";
        lines.push(`        public static ${type} Copy(${type} value) => ${copy};`);
    }
    if (demanded) {
        lines.push(`        private readonly ${row.executor}? owner = caller;`);
    }
    const actual = demanded
        ? 'owner ?? throw new global::System.InvalidOperationException("Release without its executor"), '
        : "";
    lines.push(`        public void Release(ref ${type} value) => End(${actual}ref value);`);
    lines.push(`        public static void End(${input}ref ${type} v0)`);
    lines.push("        {");
    if (row.collecting) {
        lines.push("            global::Tsonic.Runtime.Fault? releaseError = null;");
    }
    control(symbols, lines, row, "            ", null);
    lines.push("            v0 = default;");
    if (row.collecting) {
        lines.push("            if (releaseError != null) throw releaseError;");
    }
    lines.push("        }");
    lines.push("    }");
}
