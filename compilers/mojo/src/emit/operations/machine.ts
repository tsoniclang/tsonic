import { stepBinding } from "../releases/input.js";
import type { TypeId } from "@types/rows/type-rows";
import { Call } from "@core/bodies/expressions";
import { Use } from "@program/targets/control/events";
import { Id } from "@base/identity/id";
import { InstanceKey } from "@core/storage/key";
import { ExpressionRef } from "@core/bodies/structure";
import { declaredType } from "../types/typing.js";
import { openRelease, boundEnd } from "../releases/ending.js";
import { IdList } from "@base/identity/list";
import {
    projection,
    storageAllocate,
    storageCapacity,
    scalarCharCode,
    scalarCode8,
    scalarCode16,
    storageEdit,
    interiorEnclose,
    storageEnd,
    interiorExclusive,
    storageFree,
    interiorInspect,
    Interior,
    interiorOpen,
    storagePut,
    storageRead,
    ScalarUnit,
    storageSlide,
    Storage,
    storageTransfer,
} from "@core/operations/machine";
import type { MachineTarget } from "@core/operations/machine";
import { Error, is } from "@platform/core";
import type { mut } from "@platform/core";
import type { SourceSite } from "@program/rows/program";
import type { Invocation } from "@program/targets/control/bodies";
import { runtimeCall, runtimeCall2 } from "../adapters/apply.js";
import { binary, integer, invoke1, load, reference, typeValue } from "../frame/expression.js";
import type { ExpressionId } from "../frame/expression.js";
import type { Frame } from "../frame/frame.js";
import { plainCall } from "./list.js";
import { released } from "../releases/ending.js";
import {
    runtimeAccesscell,
    runtimeCheckedscalar,
    runtimeConversion,
    runtimeEditslot,
    runtimeEndvalue,
    runtimeExclusivecell,
    runtimeExchangeplace,
    runtimeInspectcell,
    runtimePutslot,
    runtimeReadslot,
    runtimeSlideslots,
    runtimeSlotcount,
    runtimeTakeslot,
    runtimeTransferslots,
} from "../../runtime/catalog.js";
import type { RuntimeName } from "../../runtime/catalog.js";
import type { Expression } from "../../tree/expression.js";
import { intrinsicUInt8, intrinsicUInt16 } from "../../tree/intrinsic.js";
import { operatorGreater } from "../../tree/operator.js";
import { If, Raise } from "../../tree/statement.js";
import type { Statement } from "../../tree/statement.js";

// LLD 10. The closed target selects the action and the type of its storage.

export function exchange(frame: mut<Frame>, operation: Invocation, values: IdList<Expression>): ExpressionId {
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

// Slots[Row[Self.V]](UInt32(0))
export function construct(
    frame: mut<Frame>,
    node: Call<Use, Invocation>,
    values: IdList<Expression>,
    target: MachineTarget,
): ExpressionId {
    const caller = frame.body.id;
    const at = node.invoke.node;
    const source =
        frame.link.variables !== null && is<Id<InstanceKey>>(caller) && is<ExpressionRef>(at)
            ? frame.link.names.families.source.expression(caller, at)
            : null;
    const type = declaredType(frame.link, source, target.type);
    const make = typeValue(frame.link.tree, type);
    const item = values.at(0);
    return invoke1(frame.link.tree, make, item);
}

// Slot and interior runtime calls return pointers. The shared projection
// identifies which operations provide a place and its precise grant.
export function storage(
    frame: mut<Frame>,
    target: MachineTarget,
    values: IdList<Expression>,
    site: SourceSite,
    element: TypeId | null,
): ExpressionId {
    const carrier = frame.link.program.types.carrier(target.type);
    if (carrier === null) {
        throw new Error("Missing closed carrier");
    }
    const row = target.operation;
    if (!is<Storage>(row)) {
        throw new Error("Expected a storage action");
    }
    const result = plainCall(frame, values, storageName(row), site);
    const grant = projection(target);
    if (grant !== null) {
        return load(frame.link.tree, result, grant.mutable());
    }
    if (!row.action.same(storageEnd)) {
        return result;
    }
    const step = stepBinding(frame.link, element, carrier.element);
    if (step !== null) {
        const callee = reference(frame.link.tree, step);
        return invoke1(frame.link.tree, callee, result);
    }
    if (boundEnd(frame.link, element, carrier.element)) {
        return openRelease(frame.link, carrier.element, result);
    }
    if (!frame.link.layout.releasing.has(carrier.element)) {
        return runtimeCall(frame.link, runtimeEndvalue, result);
    }
    return released(frame.link, carrier.element, result, frame.loop);
}

// LLD 7 §8. Check the full code before narrowing. The failure is at the property read.
function codeUnit(frame: mut<Frame>, first: ExpressionId, byte: boolean, origin: SourceSite): ExpressionId {
    const code = frame.temporary(first, false);
    const limit = integer(frame.link.tree, byte ? 127 : 65535);
    const outside = binary(frame.link.tree, operatorGreater, code, limit);
    const site = frame.link.place(origin);
    const failure = runtimeCall(frame.link, runtimeConversion, site);
    let body = new IdList<Statement>();
    body.append(frame.link.tree.addStatement(new Raise(failure)));
    const block = frame.link.tree.block(body);
    frame.statement(new If(outside, block, null));
    const type = frame.link.plain(byte ? intrinsicUInt8 : intrinsicUInt16);
    const make = typeValue(frame.link.tree, type);
    return invoke1(frame.link.tree, make, code);
}

export function scalar(frame: mut<Frame>, site: SourceSite, values: IdList<Expression>, row: ScalarUnit): ExpressionId {
    const action = row.action;
    if (action.same(scalarCharCode)) {
        return values.at(0);
    }
    if (action.same(scalarCode8) || action.same(scalarCode16)) {
        const code = values.at(0);
        return codeUnit(frame, code, action.same(scalarCode8), site);
    }
    return plainCall(frame, values, runtimeCheckedscalar, site);
}
