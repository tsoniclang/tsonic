import { siteArgument, type Symbols } from "../types.js";
// LLD 11. Inputs are already evaluated. A retained result keeps the original place.
import type { MachineUnit } from "../../tree/expression.js";
import { wordCall } from "./word.js";

function storage(symbols: Symbols, row: MachineUnit, args: string[], kept: boolean): string {
    const name = row.method.name;
    const block = args[0];
    if (name === "Create") {
        return "new " + symbols.spelling(row.owner) + "(" + block + ", " + (row.instrument ? "true" : "false") + ")";
    }
    if (name === "Element" && kept) {
        return (
            symbols.support("Loan") +
            ".Index<" +
            symbols.spelling(row.owner) +
            ", " +
            symbols.spelling(row.element) +
            ">(" +
            block +
            ", " +
            args[1] +
            ", static (b, i) => ref b.Element(i))"
        );
    }
    if (name === "End") {
        if (!row.endWith.isEmpty()) {
            return `${block}.End(${args[1]}, ${symbols.spelling(symbols.executor.ending(row.endWith))})`;
        }
        const release = row.release;
        if (release === null) {
            return block + ".Take(" + args[1] + ")";
        }
        return block + ".End(" + args[1] + ", " + symbols.executor.delegate(release) + ")";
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

function interior(symbols: Symbols, row: MachineUnit, value: string): string {
    if (row.method.name === "Create") {
        return "new " + symbols.spelling(row.owner) + "(" + value + ")";
    }
    if (row.method.name === "Open") {
        return symbols.support("Place") + ".Exchange(ref " + value + ".Value, default!)";
    }
    if (row.method.name === "Value") {
        return value + ".Value";
    }
    throw new Error("Expected an interior field projection");
}

export function machineCall(symbols: Symbols, row: MachineUnit, args: string[], site: string, kept: boolean): string {
    const owner = row.method.owner;
    const name = row.method.name;
    if (owner === "Place") {
        return symbols.support("Place") + ".Exchange(ref " + args[0] + ", " + args[1] + ")";
    }
    if (owner === "Block") {
        return storage(symbols, row, args, kept);
    }
    if (owner === "Interior") {
        return interior(symbols, row, args[0]);
    }
    if (owner === "Word") {
        return wordCall(row, args);
    }
    if (name === "CharCode") {
        return args[0];
    }
    const tail = owner === "Scalar" || name === "Import" ? siteArgument(site) : "";
    return symbols.support(owner) + "." + name + "(" + args[0] + tail + ")";
}
