// LLD 11. Inputs are already evaluated. A retained result keeps the original place.
import type { ExecutorInputs } from "../runtime/executor.js";
import type { MachineUnit } from "../../tree/expression.js";
import { wordCall } from "./word.js";

const runtime = "global::Tsonic.Runtime.";

function storage(executor: ExecutorInputs, row: MachineUnit, args: string[], kept: boolean): string {
    const name = row.method.name;
    const block = args[0];
    if (name === "Create") {
        return "new " + row.owner + "(" + block + ", " + (row.instrument ? "true" : "false") + ")";
    }
    if (name === "Element" && kept) {
        return (
            runtime +
            "Loan.Index<" +
            row.owner +
            ", " +
            row.element +
            ">(" +
            block +
            ", " +
            args[1] +
            ", static (b, i) => ref b.Element(i))"
        );
    }
    if (name === "End") {
        const release = row.release;
        if (release === null) {
            return block + ".Take(" + args[1] + ")";
        }
        return block + ".End(" + args[1] + ", " + executor.delegate(release) + ")";
    }
    let actuals = "";
    for (let i: uint32 = 1; i < args.len(); i += 1) {
        if (i > 1) {
            actuals += ", ";
        }
        actuals += args[i];
    }
    return block + "." + name + "(" + actuals + ")";
}

function interior(row: MachineUnit, value: string, kept: boolean): string {
    if (row.method.name === "Create") {
        return "new " + row.owner + "(" + value + ")";
    }
    if (row.method.name === "Open") {
        return runtime + "Place.Exchange(ref " + value + ".Value, default!)";
    }
    if (kept) {
        return (
            runtime +
            "Loan.Field<" +
            row.owner +
            ", " +
            row.element +
            ">(" +
            value +
            ", static cell => ref cell.Value.Value)"
        );
    }
    return value + ".Value";
}

export function machineCall(
    executor: ExecutorInputs,
    row: MachineUnit,
    args: string[],
    site: string,
    kept: boolean,
): string {
    const owner = row.method.owner;
    const name = row.method.name;
    if (owner === "Place") {
        return runtime + "Place.Exchange(ref " + args[0] + ", " + args[1] + ")";
    }
    if (owner === "Block") {
        return storage(executor, row, args, kept);
    }
    if (owner === "Interior") {
        return interior(row, args[0], kept);
    }
    if (owner === "Word") {
        return wordCall(row, args);
    }
    if (name === "CharCode") {
        return args[0];
    }
    const tail = owner === "Scalar" || name === "Import" ? ", " + site : "";
    return runtime + owner + "." + name + "(" + args[0] + tail + ")";
}
