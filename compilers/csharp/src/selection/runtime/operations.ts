import type { Program } from "@program/rows/program";
import type { External } from "@program/rows/boundary";
import type { TypeId } from "@types/rows/type-rows";
import { sendable } from "@names/declarations/standard";
import { kindCallable, kindError, kindInt32, kindNever, kindString } from "@types/domains/domains";
import { optionalPayload } from "@program/types/type-contents";
import { endpointPayload } from "./endpoint.js";
import { loan, resultType } from "../../layout/loan.js";
import { armTag } from "../../layout/union.js";
import type { Layout } from "../../layout/layout.js";
import { Adapter, DelegateCall, Transport } from "../../tree/binding.js";
import { Type } from "../../tree/type.js";

function action(id: uint32, name: string): DelegateCall {
    const output = new Type("void");
    return new DelegateCall(id, name, new Transport(output, output, 0, "void"));
}

function resume(program: Program, layout: mut<Layout>, register: TypeId, row: mut<Adapter>): boolean {
    const callback = program.types.parameterType(register, 0);
    const optional = program.types.parameterType(callback, 0);
    const error = optionalPayload(program, optional);
    const type = layout.select(program, optional);
    if (type === null || error === null || !program.types.kind(error).same(kindError)) {
        return false;
    }
    let call = action(callback.position, `global::System.Action<${type.keyword}>`);
    let slot = new Transport(type, type, 0, type.keyword);
    slot.conversion = "Descriptor";
    call.inputs.add(slot);
    row.values.add(armTag(program, error));
    row.delegates.add(move(call));
    return true;
}

function failureTags(program: Program, kind: TypeId, code: TypeId, row: mut<Adapter>): boolean {
    const present = optionalPayload(program, kind);
    if (present === null) {
        return false;
    }
    let number: uint32 = 0;
    let text: uint32 = 0;
    for (let i: uint32 = 0; i < program.types.memberCount(code); i += 1) {
        const arm = program.types.member(code, i);
        if (program.types.kind(arm).same(kindInt32)) {
            number = armTag(program, arm);
        }
        if (program.types.kind(arm).same(kindString)) {
            text = armTag(program, arm);
        }
    }
    if (number === 0 || text === 0) {
        return false;
    }
    row.values.add(armTag(program, present));
    row.values.add(number);
    row.values.add(text);
    return true;
}

function supports(key: string): boolean {
    return (
        key === "memory.list" ||
        key === "memory.array" ||
        key === "pointer.view" ||
        key === "pointer.edit" ||
        key === "pointer.address" ||
        key === "pointer.cast" ||
        key === "pointer.heapAllocate" ||
        key === "pointer.freeBlock" ||
        key === "pointer.copyPrefix" ||
        key === "pointer.offset" ||
        key === "pointer.read" ||
        key === "pointer.write" ||
        key === "io.adopt" ||
        key === "io.acquire" ||
        key === "io.file" ||
        key === "io.standard" ||
        key === "io.close" ||
        key === "io.descriptor" ||
        key === "failure.claim" ||
        key === "failure.detail" ||
        key === "failure.host" ||
        key === "failure.damaged" ||
        key === "diagnostics.stack" ||
        key === "loop.idle" ||
        key === "timer.start" ||
        key === "task.background" ||
        key === "task.microtask" ||
        key === "thread.spawn" ||
        key === "thread.join" ||
        key === "task.suspend" ||
        key === "task.uncaught" ||
        key === "task.spawn" ||
        key === "target.linux"
    );
}

// The shared checker proves the signature and effects. Select only the
// closed representation here. No lookup by the spelling of a declaration.
export function runtimeAdapter(program: Program, layout: mut<Layout>, row: External, id: uint32): Adapter | null {
    const effects = row.rules.effects;
    const key = effects.runtime;
    if (key === null || !supports(key)) {
        return null;
    }
    const signature = row.signature;
    const output = layout.select(program, signature.result);
    if (output === null || output.address || (output.indirect && key !== "thread.join")) {
        return null;
    }
    const returned = resultType(output, signature.content.read(), signature.content.owned());
    let result = new Transport(returned, output, 0, output.keyword);
    if (key === "memory.array") {
        const size = program.types.size(program.types.extent(signature.result));
        if (size === null) {
            return null;
        }
        result.extent = size;
    }
    if (key === "task.spawn" || key === "thread.spawn" || key === "thread.join") {
        if (signature.inputs.count !== 1) {
            return null;
        }
        const input = program.input(program.at(signature.inputs, 0));
        if (!input.content.owned()) {
            return null;
        }
        const join = key === "thread.join";
        if (!join && (!program.callableOnce(input.type) || !program.threadQualified(input.type, sendable))) {
            return null;
        }
        const container = join ? input.type : signature.result;
        if (key !== "task.spawn" && program.threadBound(container)) {
            return null;
        }
        const payload = program.types.argument(container, 0);
        const entry = layout.worker(program, payload, key === "task.spawn");
        if (entry === null) {
            return null;
        }
        result.workerOwner = entry.keyword;
        result.taskPart = program.types.kind(payload).same(kindNever)
            ? new Type("void")
            : layout.select(program, payload);
        if (result.taskPart === null) {
            return null;
        }
    }
    let adapter = new Adapter(id, key, result, effects.mayFail, effects.executionMayFail);
    adapter.access = "runtime";
    if (key.startsWith("pointer.")) {
        adapter.pointerOrigin = layout.shapes.table.addressed.origin;
    }
    for (let i: uint32 = 0; i < signature.inputs.count; i += 1) {
        const input = program.input(program.at(signature.inputs, i));
        const type = layout.select(program, input.type);
        if (type === null || type.address || type.indirect) {
            return null;
        }
        const union = loan(program, input.type, input.content.read());
        const carrier = union ? new Type("global::Tsonic.Runtime.UnionLoan") : type;
        let slot = new Transport(carrier, type, 0, carrier.keyword);
        if (input.content.read() && !union) {
            slot.mode = "in ";
        }
        if (input.content.mutable() && !type.view) {
            slot.mode = "ref ";
        }
        if (program.types.kind(input.type).same(kindCallable)) {
            slot.callback = input.type.position;
        }
        if (key === "task.suspend" && i === 0 && !resume(program, layout, input.type, adapter)) {
            return null;
        }
        adapter.inputs.add(slot);
    }
    if ((key === "io.file" || key === "io.adopt") && !endpointPayload(program, layout, row, adapter)) {
        return null;
    }
    if (key.startsWith("pointer.") && key !== "pointer.cast") {
        const pointer =
            key === "pointer.heapAllocate" ? signature.result : program.input(program.at(signature.inputs, 0)).type;
        adapter.values.add(program.types.argument(pointer, 0).position);
    }
    if (key === "failure.host") {
        const kind = program.input(program.at(signature.inputs, 0)).type;
        const code = program.input(program.at(signature.inputs, 1)).type;
        if (!failureTags(program, kind, code, adapter)) {
            return null;
        }
    }
    if (key === "task.background") {
        adapter.delegates.add(action(signature.result.position, "global::System.Action"));
    }
    return move(adapter);
}
