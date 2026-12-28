import type { Routine } from "../tree/routine.js";
import { quoted } from "./words.js";
import { typeName } from "./types.js";

// LLD 10. Only explicit, selected scalar cname exports reach this file.
export function nativeSymbols(rows: Routine[]): string {
    let lines: string[] = [];
    for (const row of rows) {
        const name = row.symbol;
        if (name !== null) nativeSymbol(lines, row, name);
    }
    if (lines.count === 0) return "";
    return "namespace Tsonic.Generated;\ninternal static partial class M0\n{\n" + lines.join("\n") + "\n}\n";
}

function nativeSymbol(lines: mut<string[]>, row: Routine, name: string): void {
    let parameters: string[] = [];
    let args: string[] = [];
    for (const id of row.inputs) {
        const slot = row.slots[id];
        const truth = slot.type.keyword === "bool";
        parameters.add(`${truth ? "byte" : typeName(slot.type)} v${id}`);
        args.add(truth ? `v${id} != 0` : `${slot.mode}v${id}`);
    }
    lines.add(`    [global::System.Runtime.InteropServices.UnmanagedCallersOnly(EntryPoint = ${quoted(name)},`);
    lines.add("        CallConvs = new[] { typeof(global::System.Runtime.CompilerServices.CallConvCdecl) })]");
    const truth = row.result.keyword === "bool";
    const convert = truth ? " ? (byte)1 : (byte)0" : "";
    lines.add(`    public static ${truth ? "byte" : typeName(row.result)} Symbol${row.method}(${parameters.join(", ")}) => F${row.method}(${args.join(", ")})${convert};`);
}
