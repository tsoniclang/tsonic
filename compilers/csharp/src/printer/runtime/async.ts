import type { Execution } from "../../tree/routine.js";
import { type Routine, IteratorBody, GatedBody } from "../../tree/routine.js";
import type { Type } from "../../tree/type.js";
import { type Symbols, typeName } from "../types.js";

// Suspended slots are fields of the managed activation itself.
function fields(symbols: Symbols, lines: mut<string[]>, row: Routine): void {
    if (!row.executor.isEmpty()) {
        lines.push(`        internal ${row.executor} ${row.caller} = default!;`);
    }
    for (const id of row.inputs) {
        field(symbols, lines, row, id);
    }
    if (row.captures.len() !== 0) {
        lines.push(`        internal ${symbols.method(row.method)} self = default!;`);
    }
    for (const index of row.captures) {
        const slot = row.variables[index];
        const type = symbols.spelling(typeName(slot.type));
        const loan = !slot.backing.isEmpty();
        const name = loan ? slot.backing : slot.name;
        const written = loan ? `${symbols.support("Loan")}<${type}>` : type;
        lines.push(`        private ref ${written} ${name} => ref self.${name};`);
    }
}

function field(symbols: Symbols, lines: mut<string[]>, row: Routine, i: uint32): void {
    const slot = row.variables[i];
    const name = symbols.spelling(typeName(slot.type));
    const reference = slot.type.variable || name === "string" || name === "object";
    lines.push(`        internal ${name} ${slot.name}${reference ? " = default!" : ""};`);
}

// The type parameters of a function with their conditions, as they stand after a name.
export class Generics {
    readonly parameters: string;
    readonly where: string;
    constructor(parameters: string, where: string) {
        this.parameters = parameters;
        this.where = where;
    }
}

export function activation(
    symbols: Symbols,
    lines: mut<string[]>,
    row: Routine,
    outcome: Type,
    generics: Generics,
): void {
    const item = symbols.spelling(row.result.item);
    const form: borrow<Execution> = row.execution;
    const sequence = is<IteratorBody | GatedBody>(form);
    const asynchronous = is<IteratorBody | GatedBody>(form) && form.asyncRequest;
    const iterator = sequence && !asynchronous;
    const policy = iterator || asynchronous ? "" : symbols.spelling(symbols.executor.of(row.result));
    const argument = policy.isEmpty() ? "" : row.caller;
    lines.push(`        var flow = new A${row.method}${generics.parameters}(${argument});`);
    if (!row.executor.isEmpty()) {
        lines.push(`        flow.${row.caller} = ${row.caller};`);
    }
    if (row.captures.len() !== 0) {
        lines.push("        flow.self = this;");
    }
    for (const id of row.inputs) {
        lines.push(`        flow.${row.variables[id].name} = ${row.variables[id].name};`);
    }
    if (sequence) {
        lines.push("        return flow.Start();");
    } else if (row.result.item !== "") {
        lines.push("        return flow.Start(flow.Execute());");
    } else {
        lines.push("        return flow.Attach(flow.Execute());");
    }
    lines.push("    }");
    const base = asynchronous ? `AsyncIterator<${item}>` : iterator ? `Iterator<${item}>` : row.result.runner;
    const parameter = policy.isEmpty() ? "" : `(${row.executor} caller)`;
    const init = policy.isEmpty()
        ? ""
        : row.result.elementEnd.isEmpty()
          ? `(new CompilerServices.Release${symbols.executor.endNames[row.result.policy ?? 0]}(caller))`
          : `(${symbols.spelling("global::Tsonic.Runtime.Transfer")}.For<${symbols.spelling(row.result.elementEnd)}>(caller))`;
    lines.push(
        `    private sealed class A${row.method}${generics.parameters}${parameter} : ${symbols.spelling(base)}${init}${generics.where}`,
    );
    lines.push("    {");
    fields(symbols, lines, row);
    if (asynchronous) {
        lines.push(
            `        protected override async global::System.Collections.Generic.IAsyncEnumerator<${item}> Produce()`,
        );
    } else if (iterator) {
        lines.push(`        protected override global::System.Collections.Generic.IEnumerator<${item}> Produce()`);
    } else {
        lines.push(
            `        internal async global::System.Threading.Tasks.Task<${symbols.spelling(typeName(outcome))}> Execute()`,
        );
    }
    lines.push("        {");
}
