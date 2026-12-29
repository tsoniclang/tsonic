// One account of whole function values for thread transfers and fixed kernel inputs.
import { Id } from "../../base/identity/id.js";
import type { BodyRows } from "../../core/bodies/body.js";
import { functionOrigin, type Fillers } from "../../core/bodies/fillers.js";
import { ClosureBuild } from "../../core/operations/build.js";
import type { Call } from "../../core/operations/call.js";
import type { OperationId, OperationRow } from "../../core/operations/operation.js";
import { CallableConstant, type ConstantId } from "../../core/storage/constant.js";
import type { InstanceId, InstanceKey, ModuleConstantKey } from "../../core/storage/key.js";
import type { Taken } from "../../core/storage/place.js";
import type { Slot, SlotId } from "../../core/storage/slot.js";
import { Error, is, type uint32 } from "../../platform/core.js";
import type { ProgramRows } from "./program.js";

export function argument(rows: BodyRows, call: Call, position: uint32): Taken {
    return rows.taken.at(rows.pool.at(call.inputs, position));
}

// A slot known to the caller, a function input or capture, a closure build or a named function.
export type FunctionSource = SlotId | OperationId | InstanceId;

export function functionSource(
    program: ProgramRows,
    rows: BodyRows,
    fillers: Fillers,
    value: Taken,
    known: ((slot: SlotId) => boolean) | null,
): FunctionSource | null {
    const source = functionOrigin(rows, fillers, value, known);
    if (source === null) {
        return null;
    }
    if (is<Id<Slot>>(source)) {
        return source;
    }
    if (is<Id<OperationRow>>(source)) {
        return source;
    }
    const id = is<Id<ModuleConstantKey>>(source) ? program.moduleConstants.at(source).value : source;
    return namedFunction(program, id);
}

export function namedFunction(program: ProgramRows, id: ConstantId): InstanceId | null {
    const constant = program.constants.at(id);
    if (!is<CallableConstant>(constant)) {
        return null;
    }
    const target = constant.target;
    return is<Id<InstanceKey>>(target) ? target : null;
}

export function buildAt(rows: BodyRows, id: OperationId): ClosureBuild {
    const operation = rows.operations.at(id).operation;
    if (!is<ClosureBuild>(operation)) {
        throw new Error("Expected the build of a function");
    }
    return operation;
}
