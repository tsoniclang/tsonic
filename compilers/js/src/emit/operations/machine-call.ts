import { Closed } from "../frame/closed.js";
import { IdList } from "@base/identity/list";
import type { Call } from "@core/operations/call";
import {
    type MachineTarget,
    Storage,
    storageAllocate,
    storageRead,
    storageEdit,
    storageEnd,
    Interior,
    interiorEnclose,
    interiorOpen,
    Atomic,
    Init,
    ListAction,
    listAppend,
    listAppendOwned,
    listSwap,
    listLen,
    listPop,
    listRemove,
    listClear,
    Resize,
    SliceAction,
    ScalarUnit,
    scalarCharCode,
    scalarCode8,
    scalarCode16,
    ErrorAction,
    errorMessage,
    errorNativeError,
} from "@core/operations/machine";
import type { OperationId } from "@core/operations/operation";
import type { Taken } from "@core/storage/place";
import type { Carrier } from "@types/rows/carrier";
import { Error, is, move, type mut, type uint32 } from "@platform/core";
import { takenType } from "../../layout/model/place.js";
import { ListShape } from "../../layout/model/shape.js";
import type { RuntimeFunction } from "../../runtime/catalog.js";
import type { InstanceId } from "@core/storage/key";
import { Binding } from "../../tree/binding.js";
import { Routine } from "../../tree/routine.js";
import { Arrow, Choice, type Expression } from "../../tree/expression.js";
import { copierOf } from "../adapters/helper.js";
import type { Frame } from "../frame/frame.js";
import {
    create,
    type ExpressionId,
    invoke2,
    member,
    nothing,
    reference,
    returning,
    text,
} from "../frame/expression.js";
import { faultSite, type Source } from "../frame/source.js";
import { endAction } from "../releases/release.js";
import type { Homes } from "../slots/homes.js";
import { give } from "../slots/result.js";
import { atomicArray } from "../values/word.js";
import { Address, behind, content, incoming, Stored } from "../values/place.js";
import { countOf, sliceOf, Whole } from "../values/slice.js";
import { inUnion } from "../values/union.js";
import { remove } from "./list.js";
import { arrayKind, instruction } from "./machine.js";

function input(source: Source, call: Call, index: uint32): Taken {
    return source.code.body.taken(source.code.body.at(call.inputs, index));
}

function values(frame: mut<Frame>, source: Source, call: Call): IdList<Expression> {
    let items = new IdList<Expression>();
    for (let i: uint32 = 0; i < call.inputs.count; i += 1) {
        items.append(behind(frame, source, input(source, call, i)));
    }
    return move(items);
}

function projected(frame: mut<Frame>, source: Source, call: Call, owner: ExpressionId, key: ExpressionId): Stored {
    const result = call.result;
    if (result === null) {
        throw new Error("A machine projection requires a result");
    }
    if (source.addressed(result)) {
        return new Stored(owner, key);
    }
    return new Stored(content(frame.link.tree, new Address(owner, key, null)), null);
}

function addressed(frame: mut<Frame>, source: Source, call: Call, helper: RuntimeFunction): Stored {
    const place = incoming(frame, source, input(source, call, 0), true);
    const key = place.key;
    if (key === null) {
        throw new Error("Missing carrier address");
    }
    let parts = new IdList<Expression>();
    parts.append(place.value);
    parts.append(key);
    for (let i: uint32 = 1; i < call.inputs.count; i += 1) {
        parts.append(behind(frame, source, input(source, call, i)));
    }
    return new Stored(frame.link.invoke(helper, parts), null);
}

function block(frame: mut<Frame>, source: Source, call: Call, target: MachineTarget, carrier: Carrier): Stored {
    const op = target.operation;
    if (!is<Storage>(op)) {
        throw new Error("Expected a storage action");
    }
    const kind = source.program.types.kind(carrier.element);
    const helper = instruction(target, kind, false);
    let parts = values(frame, source, call);
    if (storageAllocate.same(op.action)) {
        parts.append(text(frame.link.tree, arrayKind(kind)));
    }
    if (storageEnd.same(op.action)) {
        parts.append(endAction(frame.link, new Closed(source.program, source.layout, frame.executor), carrier.element));
    }
    const value = frame.link.invoke(helper, parts);
    if (storageRead.same(op.action) || storageEdit.same(op.action)) {
        return projected(frame, source, call, value, parts.at(1));
    }
    return new Stored(value, null);
}

function carrierCall(frame: mut<Frame>, source: Source, call: Call, target: MachineTarget, carrier: Carrier): Stored {
    const op = target.operation;
    if (is<Storage>(op)) {
        return block(frame, source, call, target, carrier);
    }
    if (is<Interior>(op)) {
        if (!interiorEnclose.same(op.action) && !interiorOpen.same(op.action)) {
            const place = incoming(frame, source, input(source, call, 0), true);
            const key = place.key;
            if (key === null) {
                throw new Error("Missing interior address");
            }
            return projected(frame, source, call, place.value, key);
        }
        return new Stored(behind(frame, source, input(source, call, 0)), null);
    }
    if (!is<Atomic>(op)) {
        throw new Error("Expected a word action");
    }
    const across = source.layout.worker;
    if (!across && is<Init>(op.action)) {
        return new Stored(behind(frame, source, input(source, call, 0)), null);
    }
    const helper = instruction(target, source.program.types.kind(carrier.element), across);
    if (is<Init>(op.action)) {
        const value = behind(frame, source, input(source, call, 0));
        let parts = new IdList<Expression>();
        parts.append(frame.link.tree.expressions.add(atomicArray(source.layout.shapes.at(carrier.element))));
        parts.append(value);
        return new Stored(frame.link.invoke(helper, parts), null);
    }
    if (!across) {
        return addressed(frame, source, call, helper);
    }
    const args = values(frame, source, call);
    return new Stored(frame.link.invoke(helper, args), null);
}

// The resize operation supplies just the seed and calls the clone synchronously.
function cloneAction(frame: mut<Frame>, source: Source, clone: InstanceId): ExpressionId {
    const binding = frame.link.instance(source.program, clone);
    const call = reference(frame.link.tree, binding);
    if (!source.layout.selection.needsExecutor(source.layout.bodies.instance(clone))) {
        return call;
    }
    const seed = frame.link.tree.bindings.add(new Binding("seed"));
    let inputs = new IdList<Binding>();
    inputs.append(seed);
    const value = reference(frame.link.tree, seed);
    const owner = frame.executorValue();
    const result = invoke2(frame.link.tree, call, value, owner);
    const body = returning(frame.link.tree, result);
    const routine = new Routine(frame.link.tree.bindings.run(inputs), body);
    return frame.link.tree.expressions.add(new Arrow(routine, false, false));
}

function list(
    frame: mut<Frame>,
    source: Source,
    id: OperationId,
    call: Call,
    target: MachineTarget,
): ExpressionId | null {
    const op = target.operation;
    if (!is<ListAction>(op)) {
        throw new Error("Expected a list action");
    }
    const shape = source.layout.shapes.at(target.type);
    let parts = values(frame, source, call);
    const first = parts.at(0);
    if (listLen.same(op.action)) {
        return countOf(frame, source, target.type, first);
    }
    if (listSwap.same(op.action)) {
        const whole = new Whole(frame, source, target.type, first);
        return whole.exchange(frame, parts.at(1), parts.at(2), faultSite(source, id, "Swap"));
    }
    if (!is<ListShape>(shape)) {
        throw new Error("Expected a list shape");
    }
    const packed = shape.packed;
    const helper = instruction(target, source.program.types.kind(target.type), packed);
    if (listAppend.same(op.action) || listAppendOwned.same(op.action)) {
        const other = takenType(source.program, source.code.body, input(source, call, 2));
        const whole = new Whole(frame, source, other, parts.at(2));
        let args = whole.behind(frame, first);
        if (packed) {
            args.append(parts.at(1));
        } else {
            args.append(
                listAppendOwned.same(op.action)
                    ? nothing(frame.link.tree)
                    : copierOf(frame.link, source.layout, shape.element),
            );
        }
        return frame.link.invoke(helper, args);
    }
    if (!packed && is<Resize>(op.action)) {
        const clone = op.action.clone;
        if (clone === null) {
            parts.append(copierOf(frame.link, source.layout, shape.element));
        } else {
            parts.append(cloneAction(frame, source, clone));
        }
    }
    if (!packed && (listClear.same(op.action) || is<Resize>(op.action))) {
        parts.append(endAction(frame.link, new Closed(source.program, source.layout, frame.executor), shape.element));
    }
    const result = call.result;
    if (listPop.same(op.action) && result !== null && !packed) {
        const union = source.slot(result).type;
        if (source.layout.shapes.encloses(union, shape.element)) {
            const item = frame.link.invoke(helper, parts);
            const present = inUnion(frame.link.tree, source.layout, union, shape.element, item);
            const count = member(frame.link.tree, first, "length");
            const empty = nothing(frame.link.tree);
            return frame.link.tree.expressions.add(new Choice(count, present, empty));
        }
    }
    return frame.link.invoke(helper, parts);
}

function scalar(frame: mut<Frame>, source: Source, id: OperationId, call: Call, target: MachineTarget): ExpressionId {
    const op = target.operation;
    let parts = values(frame, source, call);
    if (is<SliceAction>(op)) {
        return sliceOf(frame, source, id, target.type, parts);
    }
    if (is<ErrorAction>(op)) {
        if (errorMessage.same(op.action)) {
            return member(frame.link.tree, parts.at(0), "message");
        }
        if (errorNativeError.same(op.action)) {
            return frame.link.nativeError(parts.at(0));
        }
        const helper = instruction(target, source.program.types.kind(target.type), false);
        const binding = frame.link.runtime(helper);
        const error = reference(frame.link.tree, binding);
        parts.append(frame.link.failurePlace());
        return create(frame.link.tree, error, parts);
    }
    if (!is<ScalarUnit>(op)) {
        throw new Error("Unpublished carrier or invalid scalar call");
    }
    if (scalarCharCode.same(op.action)) {
        return parts.at(0);
    }
    const helper = instruction(target, source.program.types.kind(target.type), false);
    const name = scalarCode8.same(op.action) ? "code8" : scalarCode16.same(op.action) ? "code16" : "char";
    frame.locate(parts, faultSite(source, id, name));
    return frame.link.invoke(helper, parts);
}

export function emitMachine(frame: mut<Frame>, source: Source, homes: Homes, id: OperationId, call: Call): void {
    const target = call.target;
    if (!is<MachineTarget>(target)) {
        throw new Error("Expected a machine call");
    }
    const carrier = source.program.types.carrier(target.type);
    let stored: Stored;
    if (carrier !== null) {
        stored = carrierCall(frame, source, call, target, carrier);
    } else if (is<ListAction>(target.operation)) {
        const op = target.operation;
        if (listRemove.same(op.action)) {
            const shape = source.layout.shapes.at(target.type);
            if (!is<ListShape>(shape)) {
                throw new Error("Expected a list shape");
            }
            const result = call.result;
            const used = result !== null && homes.read(result);
            const inputs = values(frame, source, call);
            const site = faultSite(source, id, "Remove");
            stored = new Stored(remove(frame, site, shape.packed, inputs, used), null);
        } else {
            const output = list(frame, source, id, call, target);
            if (output === null) {
                return;
            }
            stored = new Stored(output, null);
        }
    } else {
        stored = new Stored(scalar(frame, source, id, call, target), null);
    }
    const result = call.result;
    if (result === null) {
        frame.effect(stored.value);
    } else {
        give(frame, source, homes, result, stored);
    }
}
