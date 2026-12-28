// LLD 11 §2. The actuals have already been evaluated in source order.
import { type Atomic, Init, Load, Store, Exchange, CompareExchange, validWord } from "@core/operations/machine";
import { sequential } from "@types/builtins/orders";
import type { Element } from "../layout/carrier.js";

function synchronized(row: Atomic, pointer: boolean, args: string[]): string {
    const receiver = args[0];
    if (is<Load>(row.action)) return receiver + ".Load()";
    if (is<Store>(row.action)) return receiver + ".Store(" + args[1] + ")";
    if (is<Exchange>(row.action)) return receiver + ".Exchange(" + args[1] + ")";
    const equal = pointer ? "a.Same(b)" : "a == b";
    return receiver + ".CompareExchange(" + args[1] + ", " + args[2] + ", static (a, b) => " + equal + ")";
}

export function wordCall(row: Atomic, owner: string, element: Element, args: string[]): string {
    if (!validWord(row, element.kind, element.pointer)) throw new Error("Unsupported atomic operation");
    if (is<Init>(row.action)) return "new " + owner + "(" + args[0] + ")";
    const order = row.order;
    if (order === null) throw new Error("Missing atomic order");
    if (element.synchronized()) return synchronized(row, element.pointer, args);
    const place = "ref " + args[0] + ".Value";
    const interlocked = "global::System.Threading.Interlocked.";
    const ordered = "global::System.Threading.Volatile.";
    if (is<Load>(row.action)) {
        if (order.same(sequential)) return interlocked + "CompareExchange(" + place + ", default, default)";
        return ordered + "Read(" + place + ")";
    }
    if (is<Store>(row.action) && !order.same(sequential)) return ordered + "Write(" + place + ", " + args[1] + ")";
    if (is<Store>(row.action) || is<Exchange>(row.action)) return interlocked + "Exchange(" + place + ", " + args[1] + ")";
    if (is<CompareExchange>(row.action)) return interlocked + "CompareExchange(" + place + ", " + args[2] + ", " + args[1] + ")";
    return "global::Tsonic.Runtime.Word.FetchAdd(" + place + ", " + args[1] + ")";
}
