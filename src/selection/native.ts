import type { External } from "@program/rows/boundary";
import type { Program } from "@program/rows/program";
import type { Layout } from "../layout/layout.js";
import { Adapter } from "../tree/binding.js";
import type { Supplier } from "./names.js";
import { argumentsOf, bufferResult } from "./generic.js";
import { outcome, passage } from "./arguments.js";

export function plainAdapter(program: Program, layout: mut<Layout>, row: External, id: uint32, link: Supplier): Adapter | null {
    const sig = row.signature;
    if (!link.supported || sig.receiver || !sig.content.owned()) return null;
    if (link.signature === null && row.application.owner !== null) return null;
    if (link.signature !== null && row.application.actuals.count !== 0) return null;
    const args = argumentsOf(program, layout, row);
    if (args === null) return null;
    const result = args.types.count !== 0 ?
        bufferResult(program, layout, sig.result) ?? outcome(program, layout, sig.result, sig.content) :
        outcome(program, layout, sig.result, sig.content);
    if (result === null) return null;
    let adapter = new Adapter(id, args.method(link.name), result, row.rules.effects.mayFail);
    for (const value of args.values) adapter.values.add(value);
    adapter.access = link.access;
    if (link.access === "read" && sig.inputs.count !== 0 || link.access === "write" && sig.inputs.count !== 1) return null;
    let types: string[] = [];
    for (let i: uint32 = 0; i < sig.inputs.count; i += 1) {
        const input = program.rows.inputs.at(program.rows.pool.at(sig.inputs, i));
        const field = passage(program, layout, input.type, input.content);
        if (field === null || field.type.keyword === "void") return null;
        if (link.signature !== null && (field.type.block || field.scalar.keyword === "Foreign")) return null;
        adapter.inputs.add(field);
        types.add(field.native);
    }
    const expected = link.access === "field" ? "field:" + result.native : `0/0(${types.join(",")}):${result.native}`;
    if (link.signature !== null && link.signature !== expected) {
        if (result.type.runner === "") return null;
        const valueTask = "System.Threading.Tasks.ValueTask" + result.native.split("System.Threading.Tasks.Task")[1];
        if (link.signature !== `0/0(${types.join(",")}):${valueTask}`) return null;
    }
    return move(adapter);
}
