import type { Type } from "../tree/type.js";
import type { Routine } from "../tree/routine.js";

export function typeName(type: Type): string {
    const name = type.indirect ? "Owner" : type.keyword;
    return type.address ? `Address<${name}>` : name;
}

// Uninitialized slots can cross labels. Keep their default initialization
// before control flow, and never mix ref bindings with value declarations.
export function localsByType(lines: mut<string[]>, row: Routine, inputs: Set<uint32>): void {
    let declarations: string[][] = [];
    let positions = new Map<string, uint32>();
    for (let slot: uint32 = 0; slot < row.slots.count; slot += 1) {
        const variable = row.slots[slot];
        if (row.omitted.has(slot) || variable.captured || inputs.has(slot)) continue;
        const type = typeName(variable.type);
        if (variable.mode !== "") {
            const mode = variable.mode === "in " ? "ref readonly" : "ref";
            lines.add(`        scoped ${mode} ${type} v${slot} = ref global::System.Runtime.CompilerServices.Unsafe.NullRef<${type}>();`);
            continue;
        }
        const index = positions.get(type);
        const name = `v${slot} = default!`;
        if (index === null) {
            positions.set(type, declarations.count);
            declarations.add([name]);
        } else declarations[index].add(name);
    }
    for (const entry of positions) lines.add(`        ${entry.key} ${declarations[entry.value].join(", ")};`);
}
