import type { Routine } from "../tree/routine.js";
import { typeName, local } from "./types.js";
import { Storage, StorageEnd, Try, Catch, Guard, Finalize, When, End, Else, If } from "../tree/statement.js";
import type { Tree } from "../tree/tree.js";
import { statement } from "./statement.js";

function method(lines: mut<string[]>, row: Routine): void {
    let args: string[] = [];
    let inputs = new Set<uint32>();
    for (const id of row.inputs) {
        inputs.add(id);
        args.add(`${row.slots[id].mode}${typeName(row.slots[id].type)} v${id}`);
    }
    lines.add(`    internal static ${typeName(row.result)} F${row.method}(${args.join(", ")})`);
    lines.add("    {");
    for (let slot: uint32 = 0; slot < row.slots.count; slot += 1) {
        if (!inputs.has(slot)) lines.add("        " + local(row.slots[slot], slot));
    }
    let levels: string[] = ["        "];
    for (const item of row.statements) {
        if (is<StorageEnd>(item) || is<End>(item) || is<Else>(item) || is<Catch>(item) || is<Finalize>(item)) levels.pop();
        const indent = levels[levels.count - 1];
        lines.add(indent + statement(item, row.result.indirect));
        if (is<Storage>(item) || is<StorageEnd>(item) || is<If>(item) || is<Else>(item) || is<Try>(item) || is<Catch>(item) || is<Guard>(item) || is<When>(item)) levels.add(indent + "    ");
    }
    lines.add("#line default");
    lines.add("    }");
}

export function printModule(tree: Tree): string {
    let lines: string[] = ["namespace Tsonic.Generated;", "internal static class M0", "{"];
    for (const row of tree.methods) method(lines, row);
    lines.add("}");
    return lines.join("\n") + "\n";
}
