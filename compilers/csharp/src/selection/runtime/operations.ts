import {
    roleMemoryArray,
    roleSimdPacked,
    roleSimdPack,
    roleSimdLanes,
    roleSimdLoad,
    roleSimdStore,
    roleSimdGather,
    roleMemoryList,
    roleTaskSuspend,
    roleTaskBackground,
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
import { inlineCount } from "../../layout/class.js";
import { failureTags } from "./reports.js";
import type { Selection } from "@program/targets/publication/select";
import type { Program } from "@program/rows/program";
import type { External } from "@program/rows/boundary";
import { kindArray, kindCallable, kindError, kindUInt32, kindSlice, kindVoid } from "@types/domains/domains";
import { optionalPayload } from "@program/types/type-contents";
import { loan, resultType } from "../../layout/loan.js";
import { armTag } from "../../layout/union.js";
import type { Layout } from "../../layout/layout.js";
import { Adapter, DelegateCall, Subscription, Transport } from "../../tree/binding.js";
import { Type } from "../../tree/type.js";

function action(id: uint32, name: string): DelegateCall {
    const output = new Type("void");
    return new DelegateCall(id, name, new Transport(output, output, 0, "void"));
}

function subscription(program: Program, selected: Selection, layout: mut<Layout>, row: mut<Adapter>): boolean {
    const install = selected.facts.driver.install;
    if (install === null) {
        return false;
    }
    const signature = program.instance(install).signature;
    const question = program.input(program.at(signature.inputs, 2)).type;
    const present = optionalPayload(program, question);
    const carrier = layout.select(program, question);
    if (present === null || carrier === null) {
        return false;
    }
    row.subscription = new Subscription(
        selected.facts.bodies.instance(install),
        signature.result.position,
        carrier,
        armTag(program, present),
    );
    const callback = program.input(program.at(signature.inputs, 3)).type;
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

function vectorWidth(program: Program, row: External, operation: string): uint32 | null {
    const sig = row.signature;
    const pack = operation === "VectorPack";
    const store = operation === "VectorStore";
    const gather = operation === "VectorGather";
    const lanes = operation === "VectorLanes";
    const count: uint32 = pack || lanes ? 1 : store ? 3 : 2;
    if (sig.inputs.count !== count) {
        return null;
    }
    const first = program.input(program.at(sig.inputs, 0)).type;
    const array = pack ? first : sig.result;
    const packed = pack ? sig.result : first;
    let width: uint32 | null = null;
    if (pack || lanes || store) {
        const head = program.classLayout(packed);
        if (head === null || !roleSimdPacked.same(head.form.runtime)) {
            return null;
        }
        width = inlineCount(program, packed);
        if (width === null) {
            return null;
        }
    }
    if (!store) {
        if (!program.types.kind(array).same(kindArray)) {
            return null;
        }
        const size = program.types.size(program.types.extent(array));
        if (size === null || (width !== null && size !== width)) {
            return null;
        }
        width = size;
    } else if (!program.types.kind(sig.result).same(kindVoid)) {
        return null;
    }
    const part = program.types.argument(store ? packed : array, 0);
    if (!program.types.kind(part).numeric() || ((pack || lanes) && !program.types.argument(packed, 0).same(part))) {
        return null;
    }
    if (!pack && !lanes) {
        const range = program.input(program.at(sig.inputs, store ? 1 : 0));
        if (
            !program.types.kind(range.type).same(kindSlice) ||
            !program.types.argument(range.type, 0).same(part) ||
            range.content.mutable() !== store
        ) {
            return null;
        }
        const at = program.input(program.at(sig.inputs, count - 1)).type;
        if (gather) {
            if (!program.types.kind(at).same(kindArray)) {
                return null;
            }
            const positions = program.types.size(program.types.extent(at));
            if (
                positions === null ||
                width === null ||
                positions !== width ||
                !program.types.kind(program.types.argument(at, 0)).same(kindUInt32)
            ) {
                return null;
            }
        } else if (!program.types.kind(at).same(kindUInt32)) {
            return null;
        }
    }
    return width;
}

function runtimeMethod(role: RuntimeRole): string | null {
    if (roleSimdPack.same(role)) {
        return "VectorPack";
    }
    if (roleSimdLanes.same(role)) {
        return "VectorLanes";
    }
    if (roleSimdLoad.same(role)) {
        return "VectorLoad";
    }
    if (roleSimdStore.same(role)) {
        return "VectorStore";
    }
    if (roleSimdGather.same(role)) {
        return "VectorGather";
    }
    if (roleMemoryArray.same(role)) {
        return "ArrayCreate";
    }
    if (roleMemoryList.same(role)) {
        return "ListCreate";
    }
    if (roleFailureHost.same(role)) {
        return "HostFault";
    }
    if (roleFailureClaim.same(role)) {
        return "ClaimFault";
    }
    if (roleTaskBackground.same(role)) {
        return "Background";
    }
    if (roleTaskSuspend.same(role)) {
        return "Suspend";
    }
    if (roleTargetLinux.same(role)) {
        return "IsLinux";
    }
    if (rolePointerAddress.same(role)) {
        return "Pin";
    }
    if (rolePointerCopyPrefix.same(role)) {
        return "CopyPrefix";
    }
    if (rolePointerCast.same(role)) {
        return "CastAddress";
    }
    if (rolePointerRead.same(role)) {
        return "Load";
    }
    if (rolePointerWrite.same(role)) {
        return "Store";
    }
    if (rolePointerOffset.same(role)) {
        return "Offset";
    }
    return null;
}

// The shared checker proves the signature and effects. Select only the
// closed representation here. No lookup by the spelling of a declaration.
export function runtimeAdapter(
    program: Program,
    selected: Selection,
    layout: mut<Layout>,
    row: External,
    id: uint32,
): Adapter | null {
    const effects = row.rules.effects;
    const key = effects.runtime;
    if (key === null) {
        return null;
    }
    const method = runtimeMethod(key);
    if (method === null) {
        return null;
    }
    const signature = row.signature;
    const output = layout.select(program, signature.result);
    if (output === null || output.address || output.indirect) {
        return null;
    }
    const returned = resultType(output, signature.content.read(), signature.content.owned(), true);
    let result = new Transport(returned, output, 0, output.keyword);
    if (roleMemoryArray.same(key)) {
        const size = program.types.size(program.types.extent(signature.result));
        if (size === null) {
            return null;
        }
        result.extent = size;
    }
    let adapter = new Adapter(id, key.key, result, effects.mayFail, effects.executionMayFail);
    adapter.operation = method;
    adapter.access = "runtime";
    if (method.startsWith("Vector")) {
        const width = vectorWidth(program, row, method);
        if (width === null) {
            return null;
        }
        adapter.values.push(width);
    }
    const pointer =
        rolePointerAddress.same(key) ||
        rolePointerCopyPrefix.same(key) ||
        rolePointerOffset.same(key) ||
        rolePointerRead.same(key) ||
        rolePointerWrite.same(key);
    if (pointer || rolePointerCast.same(key)) {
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
        adapter.inputs.push(slot);
    }
    if (roleTaskSuspend.same(key) && !subscription(program, selected, layout, adapter)) {
        return null;
    }
    if (pointer) {
        const address = rolePointerAddress.same(key)
            ? signature.result
            : program.input(program.at(signature.inputs, 0)).type;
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
