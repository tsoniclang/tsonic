import type { Routine } from "../tree/routine.js";
import type { Type } from "../tree/type.js";
import { typeName } from "./types.js";

// Slots that can supply an address live outside the movable managed frame.
// Each ref property reacquires the location at the point of use.
function fields(lines: mut<string[]>, row: Routine): void {
    if (row.hasBlock()) block(lines, row);
    for (const id of row.inputs) {
        if (!row.nativeSlots.has(id)) lines.add(`        internal ${typeName(row.slots[id].type)} v${id};`);
    }
    if (row.captures.count !== 0) lines.add("        internal Binding context;");
    for (let i: uint32 = 0; i < row.captures.count; i += 1) {
        const index = row.captures[i];
        const slot = row.slots[index];
        const suffix = slot.mode === "" ? "" : ".Value";
        lines.add(`        private ref ${typeName(slot.type)} v${index} => ref context.Data<E${row.method}>().f${i}${suffix};`);
    }
}

function block(lines: mut<string[]>, row: Routine): void {
    lines.add("        private struct Slots {");
    for (let i: uint32 = 0; i < row.slots.count; i += 1) {
        const slot = row.slots[i];
        if (!row.nativeSlots.has(i)) continue;
        const name = typeName(slot.type);
        const storage = slot.mode === "" ? name : `Address<${name}>`;
        lines.add(`            internal ${storage} f${i};`);
    }
    for (const cell of row.cells) lines.add(`            internal ${typeName(cell.value)} storage${cell.key};`);
    lines.add("        }");
    lines.add("        private Owner slots = Owner.Create<Slots>();");
    for (let i: uint32 = 0; i < row.slots.count; i += 1) {
        const slot = row.slots[i];
        if (!row.nativeSlots.has(i)) continue;
        const name = typeName(slot.type);
        const place = `slots.Data<Slots>().f${i}`;
        const suffix = slot.mode === "" ? "" : ".Value";
        if (slot.mode !== "") lines.add(`        internal ref Address<${name}> loan${i} => ref ${place};`);
        lines.add(`        internal ref ${name} v${i} => ref ${place}${suffix};`);
    }
    for (const cell of row.cells) lines.add(`        private ref ${typeName(cell.value)} storage${cell.key} => ref slots.Data<Slots>().storage${cell.key};`);
}

export function activation(lines: mut<string[]>, row: Routine, outcome: Type): void {
    lines.add(`        var flow = new A${row.method}();`);
    if (row.captures.count !== 0) lines.add("        flow.context = context;");
    for (const id of row.inputs) {
        if (row.slots[id].mode === "") lines.add(`        flow.v${id} = v${id};`);
        else lines.add(`        flow.loan${id} = Address.Of(in v${id});`);
    }
    if (row.iterator) lines.add("        return flow.Start();");
    else if (row.result.item !== "") lines.add("        return flow.Start(flow.Execute());");
    else lines.add("        return flow.Attach(flow.Execute());");
    lines.add("    }");
    const base = row.asyncIterator ? `AsyncIterator<${row.result.item}>` : row.iterator ? `Iterator<${row.result.item}>` : row.result.runner;
    lines.add(`    private sealed class A${row.method} : ${base}`);
    lines.add("    {");
    fields(lines, row);
    if (row.asyncIterator) lines.add(`        protected override async global::System.Collections.Generic.IAsyncEnumerator<${row.result.item}> Produce()`);
    else if (row.iterator) lines.add(`        protected override global::System.Collections.Generic.IEnumerator<${row.result.item}> Produce()`);
    else lines.add(`        internal async global::System.Threading.Tasks.Task<${typeName(outcome)}> Execute()`);
    lines.add("        {");
    if (row.hasBlock()) lines.add("        try {");
}
