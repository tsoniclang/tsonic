import { Call } from "../../core/operations/call.js";
import { invocation, type Invoked } from "../frame/invocation.js";
import { Check as CheckPhase, type Point } from "../../core/bodies/structure.js";
import type { InstanceId } from "../../core/storage/key.js";
import {
    Storage,
    Interior,
    storageAllocate,
    storageCapacity,
    storagePut,
    storageRead,
    storageEdit,
    storageTake,
    storageEnd,
    storageTransfer,
    storageSlide,
    storageFree,
    interiorEnclose,
    interiorOpen,
    interiorExclusive,
    interiorAccess,
    interiorInspect,
    scalarCharCode,
    listClear,
    scalarCode8,
    scalarCode16,
    scalarFromCode,
    listInsert,
    listLen,
    ListAction,
    type ListActionKind,
    MachineTarget,
    ErrorAction,
    errorMessage,
    wordTarget,
    slicePart,
    slicePartToChange,
    listPop,
    listPush,
    listRemove,
    ReplaceValue,
    listReserve,
    Resize,
    ScalarUnit,
    SliceAction,
    listSwap,
} from "../../core/operations/machine.js";
import { Id } from "../../base/identity/id.js";

import { Bound, through as inclusive } from "../../core/operations/compute.js";
import { Origin, roleAcknowledged, roleWritten } from "../../core/storage/origin.js";
import { type Taken } from "../../core/storage/place.js";
import { Slot } from "../../core/storage/slot.js";
import { Error, is, type mut } from "../../platform/core.js";
import { type List, rowAt, rowCount } from "../../platform/list.js";
import {
    builtBlockAllocate,
    builtBlockCapacity,
    builtBlockPut,
    builtBlockRead,
    builtBlockEdit,
    builtBlockTake,
    builtBlockEnd,
    builtBlockTransfer,
    builtBlockSlide,
    builtBlockFree,
    builtCellEnclose,
    builtCellOpen,
    builtCellExclusive,
    builtCellAccess,
    builtCellInspect,
    type BuiltIn,
    builtErrorText,
    builtAdd,
    builtClear,
    builtCount,
    builtExchange,
    builtPart,
    builtPartToChange,
    builtPop,
    builtRemove,
    builtReserve,
    builtResize,
    familyList,
    builtCharacter,
    builtCharCode,
    builtCode8,
    builtCode16,
    builtInsert,
} from "../../types/builtins/operations.js";
import { type TypeId } from "../../types/rows/type-rows.js";
import type { TypedRows } from "../../typing/rows/body.js";
import type { ExpressionId, ResourceCall, TypedExpression } from "../../typing/rows/expressions.js";
import { lengthOf } from "./arrays.js";
import { argumentsOf } from "../calls/calls.js";
import type { Frame } from "../frame/frame.js";
import { through } from "../places/places.js";
import { operand, resultOfExpression } from "../values/values.js";

// A new element can have each position up to the count. Nothing has been taken when this fails, so the value ends with the statement.
function admit(frame: mut<Frame>, row: TypedExpression, call: ResourceCall, values: List<Taken | null>): Point | null {
    const count = rowCount(values);
    const list = rowAt(values, count - 3);
    const position = rowAt(values, count - 2);
    if (position === null || !is<Id<Slot>>(list)) {
        return null;
    }
    const site = new Origin(row.node, roleWritten);
    const place = through(frame, list);
    const length = lengthOf(frame, row.node, place, call.type);
    const index = operand(frame, position);
    const limit = operand(frame, length);
    const check = frame.builder.point(new CheckPhase());
    frame.emitAt(site, new Bound(index, limit, inclusive, true, false), check);
    return check;
}

function listAction(op: BuiltIn, clone: InstanceId | null): ListActionKind {
    if (op.same(builtCount)) {
        return listLen;
    }
    if (op.same(builtExchange)) {
        return listSwap;
    }
    if (op.same(builtAdd)) {
        return listPush;
    }
    if (op.same(builtInsert)) {
        return listInsert;
    }
    if (op.same(builtPop)) {
        return listPop;
    }
    if (op.same(builtRemove)) {
        return listRemove;
    }
    if (op.same(builtClear)) {
        return listClear;
    }
    if (op.same(builtResize)) {
        return new Resize(clone);
    }
    if (op.same(builtReserve)) {
        return listReserve;
    }
    throw new Error("Unknown operation of a list");
}

function carrierTarget(op: BuiltIn, type: TypeId): MachineTarget | null {
    if (op.same(builtBlockAllocate)) {
        return new MachineTarget(new Storage(storageAllocate), type);
    }
    if (op.same(builtBlockCapacity)) {
        return new MachineTarget(new Storage(storageCapacity), type);
    }
    if (op.same(builtBlockPut)) {
        return new MachineTarget(new Storage(storagePut), type);
    }
    if (op.same(builtBlockRead)) {
        return new MachineTarget(new Storage(storageRead), type);
    }
    if (op.same(builtBlockEdit)) {
        return new MachineTarget(new Storage(storageEdit), type);
    }
    if (op.same(builtBlockTake)) {
        return new MachineTarget(new Storage(storageTake), type);
    }
    if (op.same(builtBlockEnd)) {
        return new MachineTarget(new Storage(storageEnd), type);
    }
    if (op.same(builtBlockTransfer)) {
        return new MachineTarget(new Storage(storageTransfer), type);
    }
    if (op.same(builtBlockSlide)) {
        return new MachineTarget(new Storage(storageSlide), type);
    }
    if (op.same(builtBlockFree)) {
        return new MachineTarget(new Storage(storageFree), type);
    }
    if (op.same(builtCellEnclose)) {
        return new MachineTarget(new Interior(interiorEnclose), type);
    }
    if (op.same(builtCellOpen)) {
        return new MachineTarget(new Interior(interiorOpen), type);
    }
    if (op.same(builtCellExclusive)) {
        return new MachineTarget(new Interior(interiorExclusive), type);
    }
    if (op.same(builtCellAccess)) {
        return new MachineTarget(new Interior(interiorAccess), type);
    }
    if (op.same(builtCellInspect)) {
        return new MachineTarget(new Interior(interiorInspect), type);
    }
    return null;
}

export function resourceTarget(call: ResourceCall, clone: InstanceId | null): MachineTarget {
    const op = call.operation;
    const direct = carrierTarget(op, call.type);
    if (direct !== null) {
        return direct;
    }
    if (op.same(builtCharacter)) {
        return new MachineTarget(new ScalarUnit(scalarFromCode), call.type);
    }
    if (op.same(builtCharCode)) {
        return new MachineTarget(new ScalarUnit(scalarCharCode), call.type);
    }
    if (op.same(builtCode8)) {
        return new MachineTarget(new ScalarUnit(scalarCode8), call.type);
    }
    if (op.same(builtCode16)) {
        return new MachineTarget(new ScalarUnit(scalarCode16), call.type);
    }
    const last = call.input;
    const view = last === null ? null : last.view;
    if (op.replaces()) {
        return new MachineTarget(new ReplaceValue(view), call.type);
    }
    if (op.same(builtErrorText)) {
        return new MachineTarget(new ErrorAction(errorMessage), call.type);
    }
    if (op.same(builtPart)) {
        return new MachineTarget(new SliceAction(slicePart), call.type);
    }
    if (op.same(builtPartToChange)) {
        return new MachineTarget(new SliceAction(slicePartToChange), call.type);
    }
    if (op.family.same(familyList)) {
        return new MachineTarget(new ListAction(listAction(op, clone)), call.type);
    }
    return wordTarget(op, call.type, call.orders);
}

export function operate(
    frame: mut<Frame>,
    rows: TypedRows,
    id: ExpressionId,
    call: ResourceCall,
    values: mut<List<Taken | null>>,
): Invoked {
    const row = rows.expressions.at(id);
    const bounds = call.operation.same(builtInsert) ? admit(frame, row, call, values) : null;
    const run = argumentsOf(frame, call.count, values);
    const mode = call.operation.resultMode();
    const result = run === null ? null : resultOfExpression(frame, row.type, mode);
    const target = resourceTarget(call, call.operation.same(builtResize) ? frame.targets.resize(call.type) : null);
    const origin = new Origin(row.node, rows.acknowledged(id) ? roleAcknowledged : roleWritten);
    return invocation(frame, origin, run === null ? target : new Call(result, target, run), bounds);
}
