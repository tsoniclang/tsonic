import type { Program } from "@program/rows/program";
import type { External } from "@program/rows/boundary";
import type { TypeId } from "@types/rows/type-rows";
import { kindCallable, kindError } from "@types/domains/domains";
import { optionalPayload } from "@program/types/type-contents";
import { armTag } from "../layout/union.js";
import type { Layout } from "../layout/layout.js";
import { Adapter, DelegateCall, Transport } from "../tree/binding.js";
import { Type } from "../tree/type.js";

function action(id: uint32, name: string): DelegateCall {
    const output = new Type("void");
    return new DelegateCall(id, name, new Transport(output, output, 0, "void"));
}

function resume(program: Program, layout: mut<Layout>, register: TypeId, row: mut<Adapter>): boolean {
    const callback = program.types.parameterType(register, 0);
    const optional = program.types.parameterType(callback, 0);
    const error = optionalPayload(program, optional);
    const type = layout.select(program, optional);
    if (type === null || error === null || !program.types.kind(error).same(kindError)) return false;
    let call = action(callback.position, `global::System.Action<${type.keyword}>`);
    let slot = new Transport(type, type, 0, type.keyword);
    slot.conversion = "Descriptor";
    call.inputs.add(slot);
    row.values.add(armTag(program, error));
    row.delegates.add(move(call));
    return true;
}

function supports(key: string): boolean {
    return key === "diagnostics.stack" || key === "loop.idle" || key === "loop.slot"
        || key === "timer.start" || key === "task.background" || key === "task.microtask"
        || key === "task.suspend" || key === "task.uncaught" || key === "task.spawn" || key === "target.linux";
}

// The shared checker proves the signature and effects. Select only the
// closed representation here. No lookup by the spelling of a declaration.
export function runtimeAdapter(program: Program, layout: mut<Layout>, row: External, id: uint32): Adapter | null {
    const effects = row.rules.effects;
    const key = effects.runtime;
    if (key === null || !supports(key)) return null;
    const signature = row.signature;
    const output = layout.select(program, signature.result);
    if (output === null || output.address || output.indirect) return null;
    const result = new Transport(output, output, 0, output.keyword);
    let adapter = new Adapter(id, key, result, effects.mayFail, effects.executionMayFail);
    adapter.access = "runtime";
    for (let i: uint32 = 0; i < signature.inputs.count; i += 1) {
        const input = program.input(program.at(signature.inputs, i));
        const type = layout.select(program, input.type);
        if (type === null || type.address || type.indirect) return null;
        let slot = new Transport(type, type, 0, type.keyword);
        if (input.content.read()) slot.mode = "in ";
        if (program.types.kind(input.type).same(kindCallable)) slot.callback = input.type.position;
        if (key === "task.suspend" && i === 0 && !resume(program, layout, input.type, adapter)) return null;
        adapter.inputs.add(slot);
    }
    if (key === "loop.slot") adapter.values.add(program.types.argument(signature.result, 0).position);
    if (key === "task.background") adapter.delegates.add(action(signature.result.position, "global::System.Action"));
    return move(adapter);
}
