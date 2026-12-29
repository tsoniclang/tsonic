// LLD 11 §2. The caller supplies the writable place and ordered actuals.
import type { MachineUnit } from "../../tree/expression.js";

function bits(row: MachineUnit, value: string): string {
    if (row.booleanWord) {
        return "(byte)(" + value + " ? 1 : 0)";
    }
    return row.pointerWord ? value + ".Address" : value;
}

function instruction(row: MachineUnit, args: string[]): string {
    const method = row.method.name;
    const place = "ref " + args[0] + ".Value";
    const interlocked = "global::System.Threading.Interlocked.";
    const ordered = "global::System.Threading.Volatile.";
    if (method === "CompareRead") {
        return interlocked + "CompareExchange(" + place + ", default, default)";
    }
    if (method === "Read") {
        return ordered + "Read(" + place + ")";
    }
    const input = bits(row, args[1]);
    if (method === "Write") {
        return ordered + "Write(" + place + ", " + input + ")";
    }
    if (method === "ExchangeStore" || method === "Exchange") {
        return interlocked + "Exchange(" + place + ", " + input + ")";
    }
    if (method === "CompareExchange") {
        return interlocked + "CompareExchange(" + place + ", " + bits(row, args[2]) + ", " + input + ")";
    }
    return "global::Tsonic.Runtime.Word.FetchAdd(" + place + ", " + input + ")";
}

export function wordCall(row: MachineUnit, args: string[]): string {
    const method = row.method.name;
    if (method === "Create") {
        return "new " + row.owner + "(" + bits(row, args[0]) + ")";
    }
    const access = instruction(row, args);
    if (method === "ExchangeStore" || method === "Write") {
        return access;
    }
    if (row.booleanWord) {
        return "(" + access + " != 0)";
    }
    return row.pointerWord ? "new " + row.element + "(" + access + ")" : access;
}
