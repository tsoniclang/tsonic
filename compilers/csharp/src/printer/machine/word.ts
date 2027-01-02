// LLD 11 §2. The caller supplies the writable place and ordered actuals.
import type { MachineUnit } from "../../tree/expression.js";

function bits(row: MachineUnit, value: string): string {
    return row.pointerWord ? value + ".Address" : value;
}

function instruction(row: MachineUnit, args: string[]): string {
    const method = row.method.name;
    const place = "ref " + args[0] + (row.pointerWord ? ".Value.Address" : ".Value");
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
        return "new " + row.owner + "(" + args[0] + ")";
    }
    if (row.open) {
        const name = method === "ExchangeStore" ? "Exchange" : method === "CompareRead" ? "Read" : method;
        return `global::Tsonic.Runtime.Word.${name}(ref ${args.join(", ")})`;
    }
    const access = instruction(row, args);
    if (method === "ExchangeStore" || method === "Write") {
        return access;
    }
    return row.pointerWord ? "new " + row.element + "(" + access + ")" : access;
}
