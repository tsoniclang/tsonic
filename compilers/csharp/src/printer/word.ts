// LLD 11 §2. The caller supplies the writable place and ordered actuals.
import {
    type Atomic,
    Init,
    Load,
    Store,
    Exchange,
    CompareExchange,
    successOrder,
    validWord,
} from "@core/operations/machine";
import { sequential, MemoryOrder } from "@types/builtins/orders";
import { kindBoolean } from "@types/domains/domains";
import type { Element } from "../layout/carrier.js";

function bits(element: Element, value: string): string {
    if (element.kind.same(kindBoolean)) {
        return "(byte)(" + value + " ? 1 : 0)";
    }
    return element.pointer && !element.managedOrigin ? value + ".Address" : value;
}

function instruction(row: Atomic, element: Element, args: string[]): string {
    const action = row.action;
    if (is<Init>(action)) {
        throw new Error("Expected an atomic access");
    }
    const order = successOrder(action);
    if (!is<MemoryOrder>(order)) {
        throw new Error("Missing atomic order");
    }
    const place = "ref " + args[0] + ".Value";
    const interlocked = "global::System.Threading.Interlocked.";
    const ordered = "global::System.Threading.Volatile.";
    if (is<Load>(row.action)) {
        if (order.same(sequential)) {
            return interlocked + "CompareExchange(" + place + ", default, default)";
        }
        return ordered + "Read(" + place + ")";
    }
    const input = bits(element, args[1]);
    if (is<Store>(row.action) && !order.same(sequential)) {
        return ordered + "Write(" + place + ", " + input + ")";
    }
    if (is<Store>(row.action) || is<Exchange>(row.action)) {
        return interlocked + "Exchange(" + place + ", " + input + ")";
    }
    if (is<CompareExchange>(row.action)) {
        return interlocked + "CompareExchange(" + place + ", " + bits(element, args[2]) + ", " + input + ")";
    }
    return "global::Tsonic.Runtime.Word.FetchAdd(" + place + ", " + input + ")";
}

export function wordCall(row: Atomic, owner: string, element: Element, args: string[]): string {
    if (element.managedOrigin || !validWord(row, element.kind, element.pointer)) {
        throw new Error("Unsupported atomic operation");
    }
    if (is<Init>(row.action)) {
        return "new " + owner + "(" + bits(element, args[0]) + ")";
    }
    const access = instruction(row, element, args);
    if (is<Store>(row.action)) {
        return access;
    }
    if (element.kind.same(kindBoolean)) {
        return "(" + access + " != 0)";
    }
    return element.pointer ? "new " + element.spelling + "(" + access + ")" : access;
}
