import type { Routine } from "../../tree/routine.js";
import type { Type } from "../../tree/type.js";
import { type Symbols, typeName } from "../types.js";

// Suspended slots are fields of the managed activation itself.
function fields(symbols: Symbols, lines: mut<string[]>, row: Routine): void {
    if (!row.executor.isEmpty()) {
        lines.push(`        internal ${row.executor} __executor;`);
    }
    if (row.hasBlock()) {
        block(symbols, lines, row);
    }
    for (const id of row.inputs) {
        if (!row.nativeSlots.contains(id)) {
            field(symbols, lines, row, id);
        }
    }
    if (row.captures.len() !== 0) {
        lines.push(`        internal ${symbols.support("Binding")} context;`);
    }
    for (let i: uint32 = 0; i < row.captures.len(); i += 1) {
        const index = row.captures[i];
        const slot = row.slots[index];
        const suffix = slot.mode === "" ? "" : ".Value";
        if (row.kept.contains(index)) {
            const origin =
                suffix === ""
                    ? `${symbols.support("Loan")}.Of(() => ref ${symbols.slots[index]})`
                    : `context.Data<E${row.method}>().f${i}`;
            lines.push(`        private Loan<${typeName(slot.type)}> loan${index} => ${origin};`);
        }
        lines.push(
            `        private ref ${typeName(slot.type)} ${symbols.slots[index]} => ref context.Data<E${row.method}>().f${i}${suffix};`,
        );
    }
}

function field(symbols: Symbols, lines: mut<string[]>, row: Routine, i: uint32): void {
    const slot = row.slots[i];
    const name = symbols.spelling(typeName(slot.type));
    if (slot.mode === "") {
        lines.push(`        internal ${name} ${symbols.slots[i]};`);
        if (row.kept.contains(i)) {
            lines.push(
                `        internal Loan<${name}> loan${i} => ${symbols.support("Loan")}.Of(() => ref ${symbols.slots[i]});`,
            );
        }
    } else {
        lines.push(`        internal Loan<${name}> loan${i};`);
        lines.push(`        internal ref ${name} ${symbols.slots[i]} => ref loan${i}.Value;`);
    }
}

function block(symbols: Symbols, lines: mut<string[]>, row: Routine): void {
    for (let i: uint32 = 0; i < row.slots.len(); i += 1) {
        if (!row.nativeSlots.contains(i)) {
            continue;
        }
        field(symbols, lines, row, i);
    }
    for (const cell of row.cells) {
        lines.push(`        private ${symbols.spelling(typeName(cell.value))}? storage${cell.key};`);
    }
}

export function activation(symbols: Symbols, lines: mut<string[]>, row: Routine, outcome: Type): void {
    const policy = row.iterator || row.asyncIterator ? "" : symbols.executor.policy(row.result.policy);
    const argument = policy.isEmpty() ? "" : "__executor";
    lines.push(`        var flow = new A${row.method}(${argument});`);
    if (!row.executor.isEmpty()) {
        lines.push("        flow.__executor = __executor;");
    }
    if (row.captures.len() !== 0) {
        lines.push("        flow.context = context;");
    }
    for (const id of row.inputs) {
        if (row.slots[id].mode === "") {
            lines.push(
                `        flow.${symbols.slots[id]} = ${row.kept.contains(id) ? `input${id}` : symbols.slots[id]};`,
            );
        } else {
            lines.push(`        flow.loan${id} = loan${id};`);
        }
    }
    if (row.iterator) {
        lines.push("        return flow.Start();");
    } else if (row.result.item !== "") {
        lines.push("        return flow.Start(flow.Execute());");
    } else {
        lines.push("        return flow.Attach(flow.Execute());");
    }
    lines.push("    }");
    const base = row.asyncIterator
        ? `AsyncIterator<${row.result.item}>`
        : row.iterator
          ? `Iterator<${row.result.item}>`
          : row.result.runner;
    const parameter = policy.isEmpty() ? "" : `(${row.executor} caller)`;
    const init = policy.isEmpty() ? "" : `(new M0.R${row.result.policy ?? 0}(caller))`;
    lines.push(`    private sealed class A${row.method}${parameter} : ${symbols.spelling(base)}${init}`);
    lines.push("    {");
    fields(symbols, lines, row);
    if (row.asyncIterator) {
        lines.push(
            `        protected override async global::System.Collections.Generic.IAsyncEnumerator<${row.result.item}> Produce()`,
        );
    } else if (row.iterator) {
        lines.push(
            `        protected override global::System.Collections.Generic.IEnumerator<${row.result.item}> Produce()`,
        );
    } else {
        lines.push(
            `        internal async global::System.Threading.Tasks.Task<${symbols.spelling(typeName(outcome))}> Execute()`,
        );
    }
    lines.push("        {");
}
