import { assemblyAdapter } from "./assembly.js";
import type { External } from "@program/rows/boundary";
import type { Program } from "@program/rows/program";
import type { Layout } from "../layout/layout.js";
import { Adapter } from "../tree/binding.js";
import type { Supplier } from "./names.js";
import { inlineCount, nativeHandle, platformOwner } from "../layout/class.js";
import { className } from "../layout/platform.js";
import { kindSlice } from "@types/domains/domains";
import { unmanaged, argumentsOf, bufferResult, range, direct } from "./generic.js";
import { outcome, passage } from "./arguments.js";

export function plainAdapter(program: Program, layout: mut<Layout>, row: External, id: uint32, link: Supplier): Adapter | null {
    if (!link.supported) return null;
    if (link.signature !== null) return assemblyAdapter(program, layout, row, id, link);
    const sig = row.signature;
    const owner = row.application.owner;
    const method = sig.receiver && owner !== null;
    if (sig.receiver && !method) return null;
    const width = owner === null ? null : inlineCount(program, owner);
    const construct = owner !== null && !sig.receiver && width !== null;
    if (method && owner !== null && width === null && !nativeHandle(program, owner) && !platformOwner(program, owner)) return null;
    if (!method && !construct && owner !== null) return null;
    const generic = method || construct || row.application.actuals.count !== 0;
    if (!sig.content.owned() && !(generic && program.types.kind(sig.result).same(kindSlice))) return null;
    const args = argumentsOf(program, layout, row);
    if (args === null) return null;
    const element = owner !== null && nativeHandle(program, owner) && program.types.argumentCount(owner) === 1 ?
        program.types.argument(owner, 0) : null;
    const result = element !== null && element.same(sig.result) ? direct(program, layout, sig.result, sig.content) : generic ? bufferResult(program, layout, sig.result) ?? range(program, layout, sig.result) ??
        outcome(program, layout, sig.result, sig.content) ?? direct(program, layout, sig.result, sig.content) :
        outcome(program, layout, sig.result, sig.content);
    if (result === null || (result.type.block && result.conversion === "Range")) return null;
    const name = construct ? "new " + result.type.keyword : args.method(method ? className(row.name) : link.name);
    let adapter = new Adapter(id, name, result, row.rules.effects.mayFail);
    if (!method && nativeHandle(program, sig.result) && program.types.argumentCount(sig.result) === 1) {
        const item = unmanaged(program, layout, program.types.argument(sig.result, 0));
        if (item === null) return null;
        if (item.storage()) adapter.elementPolicy = item.keyword;
    }
    if (width !== null) adapter.values.add(width);
    for (const value of args.values) adapter.values.add(value);
    adapter.access = method ? "instance" : link.access;
    for (let i: uint32 = 0; i < sig.inputs.count; i += 1) {
        const input = program.rows.inputs.at(program.rows.pool.at(sig.inputs, i));
        let field = element !== null && element.same(input.type) ? direct(program, layout, input.type, input.content) : generic ? range(program, layout, input.type) ?? passage(program, layout, input.type, input.content) ??
            direct(program, layout, input.type, input.content) : passage(program, layout, input.type, input.content);
        if (field === null || field.type.keyword === "void") return null;
        if (field.type.block && field.conversion === "Range") {
            if (input.content.mutable()) field.mode = "ref ";
            else if (input.content.read()) field.mode = "in ";
        }
        adapter.inputs.add(field);
    }
    return move(adapter);
}
