import { type borrow, Error, is, type mut } from "@platform/core";
import type { Call } from "@core/bodies/expressions";
import type { Use } from "@program/targets/control/events";
import type { Invocation } from "@program/targets/control/bodies";
import { CallSignature } from "@core/storage/signature";
import type { Expression } from "../../tree/expression.js";
import { IdList } from "@base/identity/list";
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
import type { Carrier } from "@types/rows/carrier";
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
import { intrinsicUInt8, intrinsicUInt16 } from "../../tree/intrinsic.js";
import { operatorGreater } from "../../tree/operator.js";
import { If, Raise, type Statement } from "../../tree/statement.js";
import { runtimeCall, runtimeCall2 } from "../adapters/apply.js";
import { binary, type ExpressionId, integer, invoke1, load, member, method0, typeValue } from "../frame/expression.js";
import type { Frame } from "../frame/frame.js";
import { released } from "../releases/ending.js";
import { valueType } from "../types/typing.js";
import { armOut } from "../values/arm.js";
import { machineList, part, plainCall } from "./list.js";
import { wordCall } from "./word.js";

// LLD 10. The closed target selects the action and the type of its storage.

function exchange(frame: mut<Frame>, operation: Invocation, values: IdList<Expression>): ExpressionId {
    const place = values.at(0);
    const next = values.at(1);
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

function construct(
    frame: mut<Frame>,
    call: Invocation,
    values: IdList<Expression>,
    target: MachineTarget,
): ExpressionId {
    const type = valueType(frame.link, target.type);
    const make = typeValue(frame.link.tree, type);
    const item = values.at(0);
    return invoke1(frame.link.tree, make, item);
}

// A runtime read projects an address. The destination may hold the loan as a whole value.
function readResult(frame: mut<Frame>, call: Invocation, pointer: ExpressionId): ExpressionId {
    const signature = call.signature;
    if (is<CallSignature>(signature) && !signature.content.owned()) {
        return load(frame.link.tree, pointer, signature.content.mutable());
    }
    return pointer;
}
function storage(
    frame: mut<Frame>,
    call: Invocation,
    values: IdList<Expression>,
    row: Storage,
    carrier: Carrier,
): ExpressionId {
    const result = plainCall(frame, values, storageName(row));
    if (row.action.same(storageRead)) {
        return readResult(frame, call, result);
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
function codeUnit(frame: mut<Frame>, first: ExpressionId, byte: boolean): ExpressionId {
    const code = frame.temporary(first, false);
    const limit = integer(frame.link.tree, byte ? 127 : 65535);
    const outside = binary(frame.link.tree, operatorGreater, code, limit);
    const site = frame.link.place(frame.site);
    const failure = runtimeCall(frame.link, runtimeConversion, site);
    let body = new IdList<Statement>();
    body.append(frame.link.tree.addStatement(new Raise(failure)));
    const block = frame.link.tree.block(body);
    frame.statement(new If(outside, block, null));
    const type = frame.link.plain(byte ? intrinsicUInt8 : intrinsicUInt16);
    const make = typeValue(frame.link.tree, type);
    return invoke1(frame.link.tree, make, code);
}

function scalar(frame: mut<Frame>, call: Invocation, values: IdList<Expression>, row: ScalarUnit): ExpressionId {
    const action = row.action;
    if (action.same(scalarCharCode)) {
        return values.at(0);
    }
    if (action.same(scalarCode8) || action.same(scalarCode16)) {
        const code = values.at(0);
        return codeUnit(frame, code, action.same(scalarCode8));
    }
    return plainCall(frame, values, runtimeCheckedscalar);
}

// Finish the expression through the same result slot and failure route used
// by the enclosing Call. The hidden executor fact belongs to the clone edge.
export function machineCall(
    frame: mut<Frame>,
    node: Call<Use, Invocation>,
    values: IdList<Expression>,
    target: MachineTarget,
): ExpressionId | null {
    const call: borrow<Invocation> = node.target;
    const row = target.operation;
    if (is<Atomic>(row)) {
        return wordCall(frame, call, values, row, target.type);
    }
    if (is<Storage>(row) || is<Interior>(row)) {
        const carrier = frame.link.program.types.carrier(target.type);
        if (carrier === null) {
            throw new Error("Missing closed carrier");
        }
        if (is<Storage>(row) && row.action.same(storageAllocate)) {
            return construct(frame, call, values, target);
        }
        if (is<Storage>(row)) {
            return storage(frame, call, values, row, carrier);
        }
        if (row.action.same(interiorEnclose)) {
            return construct(frame, call, values, target);
        }
        if (row.action.same(interiorOpen)) {
            const cell = values.at(0);
            return method0(frame.link.tree, cell, "opencell");
        }
        const address = plainCall(frame, values, interiorName(row));
        return row.action.same(interiorInspect) ? readResult(frame, call, address) : address;
    }
    if (is<ListAction>(row)) {
        return machineList(frame, node, values, row);
    }
    if (is<SliceAction>(row)) {
        return part(frame, node, values);
    }
    if (is<ScalarUnit>(row)) {
        return scalar(frame, call, values, row);
    }
    if (is<ErrorAction>(row)) {
        const value = values.at(0);
        if (row.action.same(errorMessage)) {
            const message = member(frame.link.tree, value, "text");
            return method0(frame.link.tree, message, "copy");
        }
        const place = frame.link.place(frame.site);
        return runtimeCall2(
            frame.link,
            row.action.same(errorNativeError) ? runtimeFromnative : runtimeMakefailure,
            value,
            place,
        );
    }
    const old = exchange(frame, call, values);
    const view = row.view;
    if (view === null || view.same(target.type)) {
        return old;
    }
    return armOut(frame.link, target.type, view, old);
}
