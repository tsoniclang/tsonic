import {
    roleMemoryArray,
    roleMemoryList,
    roleTaskSuspend,
    roleTaskUncaught,
    roleTargetLinux,
    roleFailureClaim,
    roleFailureHost,
    rolePointerAddress,
    rolePointerCopyPrefix,
    rolePointerOffset,
    rolePointerRead,
    rolePointerWrite,
    rolePointerCast,
} from "@source/facts";
import type { RuntimeRole } from "@source/facts";
import { failureTags } from "./reports.js";
import type { Program } from "@program/rows/program";
import type { External } from "@program/rows/boundary";
import type { TypeId } from "@types/rows/type-rows";
import { kindCallable, kindError } from "@types/domains/domains";
import { optionalPayload } from "@program/types/type-contents";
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
    call.inputs.push(slot);
    row.values.push(armTag(program, error));
    row.delegates.push(move(call));
    return true;
}

function pointer(role: RuntimeRole): boolean {
    return (
        rolePointerAddress.same(role) ||
        rolePointerCopyPrefix.same(role) ||
        rolePointerOffset.same(role) ||
        rolePointerRead.same(role) ||
        rolePointerWrite.same(role) ||
        rolePointerCast.same(role)
    );
}

function supports(role: RuntimeRole): boolean {
    return (
        roleMemoryList.same(role) ||
        roleMemoryArray.same(role) ||
        roleFailureClaim.same(role) ||
        roleFailureHost.same(role) ||
        roleTaskSuspend.same(role) ||
        roleTaskUncaught.same(role) ||
        roleTargetLinux.same(role) ||
        pointer(role)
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
    if (output === null || output.address || output.indirect) {
        return null;
    }
    const returned = resultType(output, signature.content.read(), signature.content.owned());
    let result = new Transport(returned, output, 0, output.keyword);
    if (roleMemoryArray.same(key)) {
        const size = program.types.size(program.types.extent(signature.result));
        if (size === null) {
            return null;
        }
        result.extent = size;
    }
    let adapter = new Adapter(id, key.key, result, effects.mayFail, effects.executionMayFail);
    adapter.role = key;
    adapter.access = "runtime";
    if (pointer(key)) {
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
        if (roleTaskSuspend.same(key) && i === 0 && !resume(program, layout, input.type, adapter)) {
            return null;
        }
        adapter.inputs.push(slot);
    }
    if (pointer(key) && !rolePointerCast.same(key)) {
        const address = program.input(program.at(signature.inputs, 0)).type;
        adapter.values.push(program.types.argument(address, 0).position);
    }
    if (roleFailureHost.same(key)) {
        const kind = program.input(program.at(signature.inputs, 0)).type;
        const code = program.input(program.at(signature.inputs, 1)).type;
        if (!failureTags(program, kind, code, adapter)) {
            return null;
        }
    }
    return move(adapter);
}
