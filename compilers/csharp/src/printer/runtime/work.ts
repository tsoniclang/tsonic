import type { Routine } from "../../tree/routine.js";
import { slotName } from "../../tree/type.js";
import { control, actions } from "../control.js";
import { type Symbols } from "../types.js";

// The executor and the names of this body, outside of every method.
function begin(symbols: mut<Symbols>, row: Routine, home: uint32 | null): void {
    symbols.enter(row);
    symbols.active = home;
    symbols.host = "";
}

// A top-level action, including a whole tag test, is one resume point.
// A push always ends that action. Advance before it can grow the buffer.
function body(symbols: mut<Symbols>, lines: mut<string[]>, row: Routine): void {
    if (!row.executor.isEmpty()) {
        lines.push(`        var ${row.caller} = pending.Caller<${row.executor}>();`);
    }
    lines.push(`        ref var value = ref pending.Data<${symbols.spelling(slotName(row.result))}>();`);
    if (row.result.separate && !row.result.indirect) {
        lines.push("        if (value.data == null) { pending.Pop(); return; }");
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

// Every end runs, and the first failure leaves when the place is empty.
function steps(symbols: mut<Symbols>, lines: mut<string[]>, row: Routine, indent: string, place: string): void {
    if (row.collecting) {
        lines.push(`${indent}${symbols.support("Fault")}? releaseError = null;`);
    }
    control(symbols, lines, row, indent, null);
    lines.push(`${indent}${place} = default;`);
    if (row.collecting) {
        lines.push(`${indent}if (releaseError != null) throw releaseError;`);
    }
}

// The End of a struct, or that of the object behind a handle.
export function ending(symbols: mut<Symbols>, row: Routine, home: uint32 | null): string[] {
    let lines: string[] = [];
    begin(symbols, row, home);
    const shared = row.result.indirect;
    const place = shared ? "value" : "this";
    const demanded = !row.executor.isEmpty();
    const end = shared
        ? `    readonly void ${symbols.support("OwnedValue")}<${symbols.spelling(row.result.keyword)}>.Release(ref ${symbols.spelling(slotName(row.result))} value, object? caller)`
        : `    internal void End${row.result.storageSuffix}(${demanded ? `${row.executor} ${row.caller} = null!` : ""})`;
    const given = shared ? `(${row.executor})caller!` : row.caller;
    if (row.stepped) {
        const own = symbols.spelling(row.result.keyword);
        lines.push(
            end +
                ` => ${symbols.support("Work")}<${own}>.Run(${demanded ? given : shared ? "caller" : "null"}, ref ${place});`,
        );
        lines.push(
            `    static void ${symbols.support("PendingAction")}.Step(ref ${symbols.support("Pending")} pending)`,
        );
        lines.push("    {");
        body(symbols, lines, row);
        lines.push("    }");
        return move(lines);
    }
    lines.push(end);
    lines.push("    {");
    if (row.result.separate && !shared) {
        lines.push("        if (data == null) return;");
    }
    if (shared && demanded) {
        lines.push(`        var ${row.caller} = ${given};`);
    }
    steps(symbols, lines, row, "        ", place);
    lines.push("    }");
    return move(lines);
}
