import { typeName } from "./types.js";
import type { Struct } from "../tree/item.js";

export function printTypes(declarations: Struct[]): string {
    let lines: string[] = ["namespace Tsonic.Generated;"];
    for (const item of declarations) {
        lines.add(`internal struct ${item.type.keyword}`);
        lines.add("{");
        for (let i: uint32 = 0; i < item.fields.count; i += 1) {
            lines.add(`    internal ${typeName(item.fields[i])} f${i};`);
        }
        lines.add("}");
    }
    return lines.join("\n") + "\n";
}
