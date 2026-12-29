import type { Routine } from "../../tree/routine.js";
import type { Type } from "../../tree/type.js";
import { type Symbols, typeName } from "../types.js";

// Suspended slots are fields of the managed activation itself.
function fields(symbols: Symbols, lines: mut<string[]>, row: Routine): void {
    if (row.hasBlock()) {
        block(symbols, lines, row);
    }
    for (const id of row.inputs) {
        if (!row.nativeSlots.has(id)) {
            field(symbols, lines, row, id);
        }
    }
    if (row.captures.count !== 0) {
        lines.add(`        internal ${symbols.support("Binding")} context;`);
    }
    for (let i: uint32 = 0; i < row.captures.count; i += 1) {
        const index = row.captures[i];
        const slot = row.slots[index];
        const suffix = slot.mode === "" ? "" : ".Value";
        if (row.kept.has(index)) {
            const origin =
                suffix === ""
                    ? `${symbols.support("Loan")}.Of(() => ref ${symbols.slots[index]})`
                    : `context.Data<E${row.method}>().f${i}`;
            lines.add(`        private Loan<${typeName(slot.type)}> loan${index} => ${origin};`);
        }
        lines.add(
            `        private ref ${typeName(slot.type)} ${symbols.slots[index]} => ref context.Data<E${row.method}>().f${i}${suffix};`,
        );
    }
}

function field(symbols: Symbols, lines: mut<string[]>, row: Routine, i: uint32): void {
    const slot = row.slots[i];
    const name = symbols.spelling(typeName(slot.type));
    if (slot.mode === "") {
        lines.add(`        internal ${name} ${symbols.slots[i]};`);
        if (row.kept.has(i)) {
            lines.add(
                `        internal Loan<${name}> loan${i} => ${symbols.support("Loan")}.Of(() => ref ${symbols.slots[i]});`,
            );
        }
    } else {
        lines.add(`        internal Loan<${name}> loan${i};`);
        lines.add(`        internal ref ${name} ${symbols.slots[i]} => ref loan${i}.Value;`);
    }
}

function block(symbols: Symbols, lines: mut<string[]>, row: Routine): void {
    for (let i: uint32 = 0; i < row.slots.count; i += 1) {
        if (!row.nativeSlots.has(i)) {
            continue;
        }
        field(symbols, lines, row, i);
    }
    for (const cell of row.cells) {
        lines.add(`        private ${symbols.spelling(typeName(cell.value))}? storage${cell.key};`);
    }
}

export function activation(symbols: Symbols, lines: mut<string[]>, row: Routine, outcome: Type): void {
    lines.add(`        var flow = new A${row.method}();`);
    if (row.captures.count !== 0) {
        lines.add("        flow.context = context;");
    }
    for (const id of row.inputs) {
        if (row.slots[id].mode === "") {
            lines.add(`        flow.${symbols.slots[id]} = ${row.kept.has(id) ? `input${id}` : symbols.slots[id]};`);
        } else {
            lines.add(`        flow.loan${id} = loan${id};`);
        }
    }
    if (row.iterator) {
        lines.add("        return flow.Start();");
    } else if (row.result.item !== "") {
        lines.add("        return flow.Start(flow.Execute());");
    } else {
        lines.add("        return flow.Attach(flow.Execute());");
    }
    lines.add("    }");
    const base = row.asyncIterator
        ? `AsyncIterator<${row.result.item}>`
        : row.iterator
          ? `Iterator<${row.result.item}>`
          : row.result.runner;
    lines.add(`    private sealed class A${row.method} : ${symbols.spelling(base)}`);
    lines.add("    {");
    fields(symbols, lines, row);
    if (row.asyncIterator) {
        lines.add(
            `        protected override async global::System.Collections.Generic.IAsyncEnumerator<${row.result.item}> Produce()`,
        );
    } else if (row.iterator) {
        lines.add(
            `        protected override global::System.Collections.Generic.IEnumerator<${row.result.item}> Produce()`,
        );
    } else {
        lines.add(
            `        internal async global::System.Threading.Tasks.Task<${symbols.spelling(typeName(outcome))}> Execute()`,
        );
    }
    lines.add("        {");
}
