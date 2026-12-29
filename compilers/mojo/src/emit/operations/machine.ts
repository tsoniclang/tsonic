// LLD 10. The closed target selects the action and the type of its storage.
import { IdList } from "@base/identity/list";
import type { Call } from "@core/operations/call";
import {
    storageAllocate,
    Atomic,
    storageCapacity,
    scalarCharCode,
    scalarCode8,
    scalarCode16,
    storageEdit,
    interiorEnclose,
    storageEnd,
    ErrorAction,
    interiorExclusive,
    storageFree,
    interiorInspect,
    Interior,
    ListAction,
    type MachineTarget,
    errorMessage,
    errorNativeError,
    interiorOpen,
    storagePut,
    storageRead,
    ScalarUnit,
    SliceAction,
    storageSlide,
    Storage,
    storageTransfer,
} from "@core/operations/machine";
import type { OperationId } from "@core/operations/operation";
import { Error, is, type mut } from "@platform/core";
import type { Carrier } from "@types/rows/carrier";
import { ownedPassing } from "@types/rows/type-rows";
import {
    type RuntimeName,
    runtimeAccesscell,
    runtimeCheckedscalar,
    runtimeConversion,
    runtimeEditslot,
    runtimeEndvalue,
    runtimeExclusivecell,
    runtimeExchangeplace,
    runtimeFromnative,
    runtimeInspectcell,
    runtimeMakefailure,
    runtimePutslot,
    runtimeReadslot,
    runtimeSlideslots,
    runtimeSlotcount,
    runtimeTakeslot,
    runtimeTransferslots,
} from "../../runtime/catalog.js";
import { intrinsicUInt8, intrinsicUInt16, intrinsicUInt32 } from "../../tree/intrinsic.js";
import { operatorGreater } from "../../tree/operator.js";
import { If, Raise, type Statement } from "../../tree/statement.js";
import { runtimeCall, runtimeCall2 } from "../adapters/apply.js";
import { binary, type ExpressionId, integer, invoke1, load, member, method0, typeValue } from "../frame/expression.js";
import { type Frame, heldAs, heldValue } from "../frame/frame.js";
import type { Source } from "../frame/source.js";
import { released } from "../releases/ending.js";
import { input, plainCall } from "../slots/operand.js";
import { valueType } from "../types/typing.js";
import { lentSpot, Spot } from "../values/place.js";
import { armOut } from "../values/arm.js";
import { machineList, part } from "./list.js";
import { wordCall } from "./word.js";

function exchange(frame: mut<Frame>, source: Source, operation: Call): ExpressionId {
    const place = input(frame, source, operation, 0);
    const next = input(frame, source, operation, 1);
    return runtimeCall2(frame.link, runtimeExchangeplace, place, next);
}

export function storageName(row: Storage): RuntimeName {
    const action = row.action;
    if (action.same(storageCapacity)) {
        return runtimeSlotcount;
    }
    if (action.same(storagePut)) {
        return runtimePutslot;
    }
    if (action.same(storageRead)) {
        return runtimeReadslot;
    }
    if (action.same(storageEdit)) {
        return runtimeEditslot;
    }
    if (action.same(storageTransfer)) {
        return runtimeTransferslots;
    }
    if (action.same(storageSlide)) {
        return runtimeSlideslots;
    }
    if (action.same(storageFree)) {
        return runtimeEndvalue;
    }
    if (action.same(storageAllocate)) {
        throw new Error("Allocate uses the closed block constructor");
    }
    return runtimeTakeslot;
}

export function interiorName(row: Interior): RuntimeName {
    const action = row.action;
    if (action.same(interiorExclusive)) {
        return runtimeExclusivecell;
    }
    if (action.same(interiorInspect)) {
        return runtimeInspectcell;
    }
    if (action.same(interiorEnclose) || action.same(interiorOpen)) {
        throw new Error("Expected an interior projection");
    }
    return runtimeAccesscell;
}

function construct(frame: mut<Frame>, source: Source, call: Call, target: MachineTarget): ExpressionId {
    const type = valueType(frame.link, target.type);
    const make = typeValue(frame.link.tree, type);
    const item = input(frame, source, call, 0);
    return invoke1(frame.link.tree, make, item);
}

// A runtime read projects an address. The destination may hold the loan as a whole value.
function readResult(frame: mut<Frame>, source: Source, call: Call, pointer: ExpressionId): ExpressionId {
    if (call.result === null) {
        return pointer;
    }
    const slot = source.slot(call.result);
    if (!heldAs(frame.link, slot.type, slot.content).same(heldValue)) {
        return pointer;
    }
    const place = load(frame.link.tree, pointer, false);
    return lentSpot(frame.link, new Spot(place, slot.type, ownedPassing), slot.content);
}

function storage(frame: mut<Frame>, source: Source, call: Call, row: Storage, carrier: Carrier): ExpressionId {
    const id = frame.current;
    const result = plainCall(frame, source, id, call, storageName(row));
    if (row.action.same(storageRead)) {
        return readResult(frame, source, call, result);
    }
    if (!row.action.same(storageEnd)) {
        return result;
    }
    if (!frame.link.layout.releasing.has(carrier.element)) {
        return runtimeCall(frame.link, runtimeEndvalue, result);
    }
    return released(frame.link, carrier.element, result, frame.loop);
}

// LLD 7 §8. Check the full code before narrowing. The failure is at the property read.
function codeUnit(
    frame: mut<Frame>,
    source: Source,
    id: OperationId,
    first: ExpressionId,
    byte: boolean,
): ExpressionId {
    const scalar = frame.link.plain(intrinsicUInt32);
    const code = frame.keep(first, scalar);
    const limit = integer(frame.link.tree, byte ? 127 : 65535);
    const outside = binary(frame.link.tree, operatorGreater, code, limit);
    const site = frame.link.place(source.code.body.row(id).origin);
    const failure = runtimeCall(frame.link, runtimeConversion, site);
    let body = new IdList<Statement>();
    body.append(frame.link.tree.addStatement(new Raise(failure)));
    const block = frame.link.tree.block(body);
    frame.statement(new If(outside, block, null));
    const type = frame.link.plain(byte ? intrinsicUInt8 : intrinsicUInt16);
    const make = typeValue(frame.link.tree, type);
    return invoke1(frame.link.tree, make, code);
}

function scalar(frame: mut<Frame>, source: Source, id: OperationId, call: Call, row: ScalarUnit): ExpressionId {
    const action = row.action;
    if (action.same(scalarCharCode)) {
        return input(frame, source, call, 0);
    }
    if (action.same(scalarCode8) || action.same(scalarCode16)) {
        const code = input(frame, source, call, 0);
        return codeUnit(frame, source, id, code, action.same(scalarCode8));
    }
    return plainCall(frame, source, id, call, runtimeCheckedscalar);
}

// Finish the expression through the same result slot and failure route used
// by the enclosing Call. The hidden executor fact belongs to the clone edge.
export function machineCall(
    frame: mut<Frame>,
    source: Source,
    id: OperationId,
    call: Call,
    target: MachineTarget,
): ExpressionId {
    const carrier = source.program.types.carrier(target.type);
    const row = target.operation;
    if (is<Storage>(row) || is<Interior>(row) || is<Atomic>(row)) {
        if (carrier === null) {
            throw new Error("Missing closed carrier");
        }
        if (is<Storage>(row) && row.action.same(storageAllocate)) {
            return construct(frame, source, call, target);
        }
        if (is<Storage>(row)) {
            return storage(frame, source, call, row, carrier);
        }
        if (is<Atomic>(row)) {
            return wordCall(frame, source, call, row, carrier, target.type);
        }
        if (row.action.same(interiorEnclose)) {
            return construct(frame, source, call, target);
        }
        if (row.action.same(interiorOpen)) {
            const cell = input(frame, source, call, 0);
            return method0(frame.link.tree, cell, "opencell");
        }
        const address = plainCall(frame, source, id, call, interiorName(row));
        return row.action.same(interiorInspect) ? readResult(frame, source, call, address) : address;
    }
    if (is<ListAction>(row)) {
        return machineList(frame, source, id, call, row);
    }
    if (is<SliceAction>(row)) {
        return part(frame, source, id, call);
    }
    if (is<ScalarUnit>(row)) {
        return scalar(frame, source, id, call, row);
    }
    if (is<ErrorAction>(row)) {
        const value = input(frame, source, call, 0);
        if (row.action.same(errorMessage)) {
            const message = member(frame.link.tree, value, "text");
            return method0(frame.link.tree, message, "copy");
        }
        const place = frame.link.place(source.code.body.row(id).origin);
        return runtimeCall2(
            frame.link,
            row.action.same(errorNativeError) ? runtimeFromnative : runtimeMakefailure,
            value,
            place,
        );
    }
    const old = exchange(frame, source, call);
    const view = row.view;
    if (view === null || view.same(target.type)) {
        return old;
    }
    return armOut(frame.link, target.type, view, old);
}
