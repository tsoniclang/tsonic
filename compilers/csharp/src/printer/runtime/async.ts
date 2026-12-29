import type { Execution } from "../../tree/routine.js";
import { type Routine, IteratorBody, GatedBody } from "../../tree/routine.js";
import type { Type } from "../../tree/type.js";
import { type Symbols, typeName } from "../types.js";

// Suspended slots are fields of the managed activation itself.
function fields(symbols: Symbols, lines: mut<string[]>, row: Routine): void {
    if (!row.executor.isEmpty()) {
        lines.push(`        internal ${row.executor} __executor;`);
    }
    for (const id of row.inputs) {
        field(symbols, lines, row, id);
    }
    if (row.captures.len() !== 0) {
        lines.push(`        internal ${symbols.support("Binding")} context;`);
    }
    for (let i: uint32 = 0; i < row.captures.len(); i += 1) {
        const index = row.captures[i];
        const slot = row.variables[index];
        const suffix = slot.mode === "" ? "" : ".Value";
        lines.push(
            `        private ref ${typeName(slot.type)} ${symbols.slots[index]} => ref context.Data<E${row.method}>().f${i}${suffix};`,
        );
    }
}

function field(symbols: Symbols, lines: mut<string[]>, row: Routine, i: uint32): void {
    const slot = row.variables[i];
    const name = symbols.spelling(typeName(slot.type));
    if (slot.mode === "") {
        lines.push(`        internal ${name} ${symbols.slots[i]};`);
    } else {
        lines.push(`        internal Loan<${name}> loan${i};`);
        lines.push(`        internal ref ${name} ${symbols.slots[i]} => ref loan${i}.Value;`);
    }
}

export function activation(symbols: Symbols, lines: mut<string[]>, row: Routine, outcome: Type): void {
    const form: borrow<Execution> = row.execution;
    const sequence = is<IteratorBody | GatedBody>(form);
    const asynchronous = is<IteratorBody | GatedBody>(form) && form.asyncRequest;
    const iterator = sequence && !asynchronous;
    const policy = iterator || asynchronous ? "" : symbols.executor.policy(row.result.policy);
    const argument = policy.isEmpty() ? "" : "__executor";
    lines.push(`        var flow = new A${row.method}(${argument});`);
    if (!row.executor.isEmpty()) {
        lines.push("        flow.__executor = __executor;");
    }
    if (row.captures.len() !== 0) {
        lines.push("        flow.context = context;");
    }
    for (const id of row.inputs) {
        if (row.variables[id].mode === "") {
            lines.push(`        flow.${symbols.slots[id]} = ${symbols.slots[id]};`);
        } else {
            lines.push(`        flow.loan${id} = loan${id};`);
        }
    }
    if (sequence) {
        lines.push("        return flow.Start();");
    } else if (row.result.item !== "") {
        lines.push("        return flow.Start(flow.Execute());");
    } else {
        lines.push("        return flow.Attach(flow.Execute());");
    }
    lines.push("    }");
    const base = asynchronous
        ? `AsyncIterator<${row.result.item}>`
        : iterator
          ? `Iterator<${row.result.item}>`
          : row.result.runner;
    const parameter = policy.isEmpty() ? "" : `(${row.executor} caller)`;
    const init = policy.isEmpty() ? "" : `(new M0.R${row.result.policy ?? 0}(caller))`;
    lines.push(`    private sealed class A${row.method}${parameter} : ${symbols.spelling(base)}${init}`);
    lines.push("    {");
    fields(symbols, lines, row);
    if (row.resumeOnClose) {
        closeCurrent(lines, row, asynchronous);
    }
    if (asynchronous) {
        lines.push(
            `        protected override async global::System.Collections.Generic.IAsyncEnumerator<${row.result.item}> Produce()`,
        );
    } else if (iterator) {
        lines.push(
            `        protected override global::System.Collections.Generic.IEnumerator<${row.result.item}> Produce()`,
        );
    } else {
        lines.push(
            `        internal async global::System.Threading.Tasks.Task<${symbols.spelling(typeName(outcome))}> Execute()`,
        );
    }
    lines.push("        {");
    if (row.resumeOnClose && row.unopened === null && iterator) {
        lines.push("            if (Interrupted) yield break;");
    }
}

function closeCurrent(lines: mut<string[]>, row: Routine, asynchronous: boolean): void {
    const enumerator = asynchronous ? "IAsyncEnumerator" : "IEnumerator";
    lines.push("        private bool __resumeClose;");
    lines.push(
        `        protected override void CloseCurrent(global::System.Collections.Generic.${enumerator}<${row.result.item}> active)`,
    );
    lines.push("        {");
    lines.push("            try");
    lines.push("            {");
    lines.push("                if (!__resumeClose) return;");
    lines.push("                __resumeClose = false;");
    if (asynchronous) {
        lines.push("                var next = active.MoveNextAsync();");
        lines.push(
            '                if (!next.IsCompleted) throw new global::System.InvalidOperationException("Suspension during close");',
        );
        lines.push("                bool more = next.GetAwaiter().GetResult();");
    } else {
        lines.push("                bool more = active.MoveNext();");
    }
    lines.push('                if (more) throw new global::System.InvalidOperationException("Yield during close");');
    lines.push("            }");
    lines.push("            finally { base.CloseCurrent(active); }");
    lines.push("        }");
}
