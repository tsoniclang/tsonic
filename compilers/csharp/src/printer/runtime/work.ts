import type { Routine } from "../../tree/routine.js";
import { control, actions } from "../control.js";
import { typeName, type Symbols, movesOnly } from "../types.js";

// The executor and the names of this body, outside of every method.
function begin(symbols: mut<Symbols>, row: Routine, home: uint32 | null): void {
    symbols.enter(row);
    symbols.active = home;
    symbols.host = "";
}

// A top-level action, including a whole tag test, is one resume point.
// A push always ends that action. Advance before it can grow the buffer.
export function work(symbols: mut<Symbols>, lines: mut<string[]>, row: Routine): void {
    begin(symbols, row, null);
    lines.push(`    internal readonly struct Unwind${row.authored} : ${symbols.support("PendingAction")}`);
    lines.push("    {");
    lines.push(`    public static void Step(ref ${symbols.support("Pending")} pending)`);
    lines.push("    {");
    body(symbols, lines, row);
    lines.push("    }");
    lines.push("    }");
}

function body(symbols: mut<Symbols>, lines: mut<string[]>, row: Routine): void {
    if (!row.executor.isEmpty()) {
        lines.push(`        var executor = pending.Caller<${row.executor}>();`);
    }
    lines.push(`        ref var value = ref pending.Data<${symbols.spelling(typeName(row.result))}>();`);
    const element = row.element;
    if (element !== null) {
        const action = row.elementBinding
            ? symbols.support("Binding")
            : `CompilerServices.Unwind${symbols.executor.endNames[element]}`;
        const push = row.elementCallable ? symbols.support("Callable") : `${symbols.support("Work")}<${action}>`;
        lines.push(`        if (value.Count() != 0) ${push}.Push(ref pending, ref value.DetachLast());`);
        lines.push(`        else { value.End(${symbols.spelling(symbols.executor.of(row.result))}); pending.Pop(); }`);
        return;
    }
    if (row.stepped && row.result.separate && !row.result.indirect) {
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

// The same plan releases a list element, map value or final shared payload.
export function policy(symbols: mut<Symbols>, lines: mut<string[]>, row: Routine): void {
    begin(symbols, row, null);
    const type = typeName(row.result);
    const demanded = !row.executor.isEmpty();
    const owner = demanded ? `(${row.executor} caller)` : "";
    const input = demanded ? `${row.executor} executor, ` : "";
    lines.push(
        `    internal ${demanded ? "" : "readonly "}struct Release${row.authored}${owner} : ${symbols.support("Items")}<${type}>`,
    );
    lines.push("    {");
    lines.push("        public bool Releases => true;");
    const copied = row.result.storage() ? row.result.copyOf("value") : "value";
    const copy = row.result.copyMethod() ? copied : movesOnly;
    lines.push(`        public ${type} Copy(${type} value) => ${copy};`);
    lines.push(`        public bool Called => ${demanded ? "true" : "false"};`);
    if (demanded) {
        lines.push(`        private ${row.executor}? owner = caller;`);
        lines.push(`        public void Enter(object caller) => owner = (${row.executor})caller;`);
    } else {
        lines.push("        public void Enter(object caller) { }");
    }
    const actual = demanded
        ? 'owner ?? throw new global::System.InvalidOperationException("Release without its executor"), '
        : "";
    lines.push(`        public void Release(ref ${type} value) => End(${actual}ref value);`);
    lines.push(`        public static void End(${input}ref ${type} value)`);
    lines.push("        {");
    steps(symbols, lines, row, "            ", "value");
    lines.push("        }");
    lines.push("    }");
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

// The End of a generic struct.
export function ending(symbols: mut<Symbols>, row: Routine, home: uint32 | null): string[] {
    let lines: string[] = [];
    begin(symbols, row, home);
    const shared = row.result.indirect;
    const place = shared ? "value" : "this";
    const demanded = !row.executor.isEmpty();
    const end = shared
        ? `    static void ${symbols.support("OwnedValue")}.Release(ref ${symbols.support("Owner")} value, object? caller)`
        : `    internal void End${row.result.storageSuffix}(${demanded ? `${row.executor} ${row.caller} = null!` : ""})`;
    const given = shared ? `(${row.executor})caller!` : row.caller;
    if (row.stepped) {
        const own = symbols.spelling(row.result.keyword);
        lines.push(end + ` => ${symbols.support("Work")}<${own}>.Run(${demanded ? given + ", " : ""}ref ${place});`);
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
