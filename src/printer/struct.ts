import { typeName } from "./types.js";
import type { Struct } from "../tree/item.js";

export function printTypes(declarations: Struct[]): string {
    let lines: string[] = ["namespace Tsonic.Generated;"];
    for (const item of declarations) {
        lines.add(`internal struct ${item.type.keyword}`);
        lines.add("{");
        if (item.tags.count !== 0) variant(lines, item);
        else for (let i: uint32 = 0; i < item.fields.count; i += 1) {
            lines.add(`    internal ${typeName(item.fields[i])} f${i};`);
        }
        lines.add("}");
    }
    return lines.join("\n") + "\n";
}

function variant(lines: mut<string[]>, item: Struct): void {
    lines.add("    internal uint Tag;");
    lines.add("    internal Payload Data;");
    lines.add("    [global::System.Runtime.InteropServices.StructLayout(global::System.Runtime.InteropServices.LayoutKind.Explicit)]");
    lines.add("    internal struct Payload");
    lines.add("    {");
    for (let i: uint32 = 0; i < item.fields.count; i += 1) {
        lines.add(`        [global::System.Runtime.InteropServices.FieldOffset(0)] internal ${typeName(item.fields[i])} a${item.tags[i]};`);
    }
    lines.add("    }");
}
