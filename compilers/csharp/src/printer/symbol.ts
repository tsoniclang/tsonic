import type { Symbols } from "./types.js";
import type { Routine } from "../tree/routine.js";
import { quoted } from "./machine/words.js";
import { typeName } from "./types.js";

// LLD 10. Only explicit, selected scalar cname exports reach this file.
export function nativeSymbols(symbols: Symbols, rows: Routine[]): string {
    let lines: string[] = [];
    for (const row of rows) {
        const name = row.symbol;
        if (name !== null) {
            nativeSymbol(symbols, lines, row, name);
        }
    }
    if (lines.len() === 0) {
        return "";
    }
    return (
        "namespace Tsonic.Generated;\ninternal static partial class CompilerServices\n{\n" + lines.join("\n") + "\n}\n"
    );
}

function nativeSymbol(symbols: Symbols, lines: mut<string[]>, row: Routine, name: string): void {
    let parameters: string[] = [];
    let args: string[] = [];
    for (const id of row.inputs) {
        const slot = row.variables[id];
        const truth = slot.type.keyword === "bool";
        parameters.push(`${truth ? "byte" : typeName(slot.type)} ${slot.name}`);
        args.push(truth ? `${slot.name} != 0` : `${slot.mode}${slot.name}`);
    }
    lines.push(`    [global::System.Runtime.InteropServices.UnmanagedCallersOnly(EntryPoint = ${quoted(name)},`);
    lines.push("        CallConvs = new[] { typeof(global::System.Runtime.CompilerServices.CallConvCdecl) })]");
    const truth = row.result.keyword === "bool";
    const convert = truth ? " ? (byte)1 : (byte)0" : "";
    lines.push(
        `    public static ${truth ? "byte" : typeName(row.result)} Symbol${row.method}(${parameters.join(", ")}) => ${symbols.qualified(row.method)}(${args.join(", ")})${convert};`,
    );
}
