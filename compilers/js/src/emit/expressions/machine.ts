import { type List, rowAt, rowCount } from "@platform/list";
import { Call, type ExpressionKind } from "@core/bodies/expressions";
import { ExpressionRef } from "@core/bodies/structure";
import type { Invocation } from "@program/targets/control/bodies";
import type { Event, Suspension, Use } from "@program/targets/control/events";
import { eventAt } from "../frame/events.js";
import { Closed } from "../frame/closed.js";
import { IdList } from "@base/identity/list";
import {
    Atomic,
    ErrorAction,
    Init,
    Interior,
    ListAction,
    type MachineTarget,
    ReplaceValue,
    Resize,
    ScalarUnit,
    SliceAction,
    Storage,
    errorMessage,
    errorNativeError,
    interiorEnclose,
    interiorOpen,
    listAppend,
    listAppendOwned,
    listClear,
    listInsert,
    listLen,
    listPop,
    listPush,
    listRemove,
    listSwap,
    scalarCharCode,
    scalarCode16,
    scalarCode8,
    storageAllocate,
    storageEdit,
    storageEnd,
    storagePut,
    storageRead,
} from "@core/operations/machine";
import type { TypeId } from "@types/rows/type-rows";
import type { Carrier } from "@types/rows/carrier";
import { Error, type borrow, is, move, type mut, type uint32 } from "@platform/core";
import { ListShape } from "../../layout/model/shape.js";
import type { RuntimeFunction } from "../../runtime/catalog.js";
import type { InstanceId } from "@core/storage/key";
import { Binding } from "../../tree/binding.js";
import { Routine } from "../../tree/routine.js";
import { Arrow, Assign, Choice, type Expression } from "../../tree/expression.js";
import { copierOf } from "../values/copy.js";
import { FaultSite, type Frame } from "../frame/frame.js";
import {
    type ExpressionId,
    create,
    invoke2,
    member,
    nothing,
    reference,
    returning,
    text,
} from "../frame/expression.js";
import type { Source } from "../frame/source.js";
import { endAction } from "../cleanup/release.js";
import { atomicArray } from "../values/word.js";
import { Address, Stored } from "../frame/address.js";
import { content } from "../values/place.js";
import { Whole, countOf, sliceOf } from "../values/slice.js";
import { inUnion } from "../values/union.js";
import { declare } from "../frame/declarations.js";
import { declaredBy } from "./places.js";
import { remove } from "./list.js";
import { arrayKind, instruction } from "./instruction.js";
import type { Types } from "@types/formation/formation";

function load(frame: mut<Frame>, item: Stored): ExpressionId {
    const key = item.key;
    return key === null ? item.value : content(frame.link.tree, new Address(item.value, key, null, null));
}

function values(frame: mut<Frame>, inputs: List<Stored>): IdList<Expression> {
    let items = new IdList<Expression>();
    for (let i: uint32 = 0; i < rowCount(inputs); i += 1) {
        items.append(load(frame, rowAt(inputs, i)));
    }
    return move(items);
}

function addressed(frame: mut<Frame>, source: Source, inputs: List<Stored>, helper: RuntimeFunction): Stored {
    const place = rowAt(inputs, 0);
    const key = place.key;
    if (key === null) {
        throw new Error("Missing carrier address");
    }
    let parts = new IdList<Expression>();
    parts.append(place.value);
    parts.append(key);
    for (let i: uint32 = 1; i < rowCount(inputs); i += 1) {
        parts.append(load(frame, rowAt(inputs, i)));
    }
    return new Stored(frame.link.invoke(helper, parts), null);
}

function block(
    frame: mut<Frame>,
    source: Source,
    inputs: List<Stored>,
    target: MachineTarget,
    carrier: Carrier,
): Stored {
    const op = target.operation;
    if (!is<Storage>(op)) {
        throw new Error("Expected a storage action");
    }
    const kind = source.program.types.kind(carrier.element);
    const helper = instruction(target, kind, false);
    let parts = values(frame, inputs);
    if (storageAllocate.same(op.action)) {
        parts.append(text(frame.link.tree, arrayKind(kind)));
    }
    if (storageEnd.same(op.action)) {
        parts.append(endAction(frame.link, new Closed(source.program, source.layout, frame.executor), carrier.element));
    }
    const value = frame.link.invoke(helper, parts);
    if (storageRead.same(op.action) || storageEdit.same(op.action)) {
        return new Stored(value, parts.at(1));
    }
    return new Stored(value, null);
}

function carrierCall(
    frame: mut<Frame>,
    source: Source,
    inputs: List<Stored>,
    target: MachineTarget,
    carrier: Carrier,
): Stored {
    const op = target.operation;
    if (is<Storage>(op)) {
        return block(frame, source, inputs, target, carrier);
    }
    if (is<Interior>(op)) {
        if (!interiorEnclose.same(op.action) && !interiorOpen.same(op.action)) {
            const place = rowAt(inputs, 0);
            const key = place.key;
            if (key === null) {
                throw new Error("Missing interior address");
            }
            return new Stored(place.value, key);
        }
        return new Stored(load(frame, rowAt(inputs, 0)), null);
    }
    if (!is<Atomic>(op)) {
        throw new Error("Expected a word action");
    }
    const across = source.layout.worker;
    if (!across && is<Init>(op.action)) {
        return new Stored(load(frame, rowAt(inputs, 0)), null);
    }
    const helper = instruction(target, source.program.types.kind(carrier.element), across);
    if (is<Init>(op.action)) {
        const value = load(frame, rowAt(inputs, 0));
        let parts = new IdList<Expression>();
        parts.append(frame.link.tree.addExpression(atomicArray(source.layout.shapes.at(carrier.element))));
        parts.append(value);
        return new Stored(frame.link.invoke(helper, parts), null);
    }
    if (!across) {
        return addressed(frame, source, inputs, helper);
    }
    const args = values(frame, inputs);
    return new Stored(frame.link.invoke(helper, args), null);
}

// The resize operation supplies just the seed and calls the clone synchronously.
function cloneAction(frame: mut<Frame>, source: Source, clone: InstanceId): ExpressionId {
    const binding = frame.link.instance(source.program, clone);
    const call = reference(frame.link.tree, binding);
    if (!source.layout.selection.facts.needsExecutor(source.layout.selection.facts.bodies.instance(clone))) {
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
    return frame.link.tree.addExpression(new Arrow(routine, false, false));
}

function list(
    frame: mut<Frame>,
    source: Source,
    event: Event,
    inputs: List<Stored>,
    target: MachineTarget,
): ExpressionId | null {
    const op = target.operation;
    if (!is<ListAction>(op)) {
        throw new Error("Expected a list action");
    }
    const shape = source.layout.shapes.at(target.type);
    let parts = values(frame, inputs);
    const first = parts.at(0);
    if (listLen.same(op.action)) {
        return countOf(frame, source, target.type, first);
    }
    if (listSwap.same(op.action)) {
        const whole = new Whole(frame, source, target.type, first);
        return whole.exchange(frame, parts.at(1), parts.at(2), new FaultSite("Swap", event.site));
    }
    if (!is<ListShape>(shape)) {
        throw new Error("Expected a list shape");
    }
    const packed = shape.packed;
    const helper = instruction(target, source.program.types.kind(target.type), packed);
    if (listAppend.same(op.action) || listAppendOwned.same(op.action)) {
        const node = event.point.node;
        if (!is<ExpressionRef>(node)) {
            throw new Error("List append without an invocation point");
        }
        const call: borrow<ExpressionKind<Use, Invocation, Suspension>> = source.body.expression(node).kind;
        if (!is<Call<Use, Invocation>>(call)) {
            throw new Error("Missing selected list inputs");
        }
        const position: uint32 = call.receiver === null ? 2 : 1;
        const other = source.body.expression(rowAt(call.inputs, position).expression).type;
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
    const node = event.point.node;
    if (listPop.same(op.action) && is<ExpressionRef>(node) && !packed) {
        const union = source.body.expression(node).type;
        if (source.layout.shapes.encloses(union, shape.element)) {
            const item = frame.link.invoke(helper, parts);
            const present = inUnion(frame.link.tree, source.layout, union, shape.element, item);
            const count = member(frame.link.tree, first, "length");
            const empty = nothing(frame.link.tree);
            return frame.link.tree.addExpression(new Choice(count, present, empty));
        }
    }
    return frame.link.invoke(helper, parts);
}

function scalar(
    frame: mut<Frame>,
    source: Source,
    event: Event,
    inputs: List<Stored>,
    target: MachineTarget,
): ExpressionId {
    const op = target.operation;
    let parts = values(frame, inputs);
    if (is<SliceAction>(op)) {
        return sliceOf(frame, source, new FaultSite("Slice", event.site), target.type, parts);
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
    frame.locate(parts, new FaultSite(name, event.site));
    return frame.link.invoke(helper, parts);
}

export function directMachine(source: Source, target: MachineTarget, result: TypeId): boolean {
    const op = target.operation;
    if (!is<ListAction>(op)) {
        return false;
    }
    const shape = source.layout.shapes.at(target.type);
    if (!is<ListShape>(shape)) {
        return false;
    }
    if (listLen.same(op.action)) {
        return true;
    }
    return listPop.same(op.action) && (shape.packed || !source.layout.shapes.encloses(result, shape.element));
}

export function emitMachine(
    frame: mut<Frame>,
    source: Source,
    target: MachineTarget,
    inputs: List<Stored>,
    use: Use,
): Stored {
    const row = source.body.expression(use.expression);
    const call: borrow<ExpressionKind<Use, Invocation, Suspension>> = row.kind;
    if (!is<Call<Use, Invocation>>(call)) {
        throw new Error("Machine invocation outside a call");
    }
    const event = eventAt(source.body, call.invoke);
    const used = !use.discarded || use.save !== null || source.layout.releasing.has(row.type);
    if (is<ReplaceValue>(target.operation)) {
        // Both inputs have been evaluated before handoff. Exchange the
        // occupant without running a replacement end on the returned owner.
        const place = rowAt(inputs, 0);
        const key = place.key;
        // A local without a cell is its own place.
        const destination =
            key === null ? place.value : content(frame.link.tree, new Address(place.value, key, null, null));
        const local = used ? declaredBy(frame, source, use, event) : null;
        let before = nothing(frame.link.tree);
        if (local !== null) {
            declare(frame, source, local, new Stored(destination, null));
            before = frame.homes.value(local);
        } else if (used) {
            before = frame.keep(destination, "previous");
        }
        const replacement = load(frame, rowAt(inputs, 1));
        const write = frame.link.tree.addExpression(new Assign(destination, replacement));
        frame.effect(write);
        return new Stored(before, null);
    }
    const carrier = source.program.types.carrier(target.type);
    if (carrier !== null) {
        return carrierCall(frame, source, inputs, target, carrier);
    }
    if (is<ListAction>(target.operation)) {
        if (listRemove.same(target.operation.action)) {
            const shape = source.layout.shapes.at(target.type);
            if (!is<ListShape>(shape)) {
                throw new Error("Expected a list shape");
            }
            const args = values(frame, inputs);
            const site = new FaultSite("Remove", event.site);
            return new Stored(remove(frame, site, shape.packed, args, used), null);
        }
        const output = list(frame, source, event, inputs, target);
        return new Stored(output === null ? nothing(frame.link.tree) : output, null);
    }
    return new Stored(scalar(frame, source, event, inputs, target), null);
}

// The type of the storage that a built-in operation fills with its input `index`.
// An arm of a union takes the form of this type on its way in.
export function storedInput(types: Types, target: MachineTarget, index: uint32): TypeId | null {
    const operation = target.operation;
    if (is<ReplaceValue>(operation)) {
        return index === 1 ? target.type : null;
    }
    if (is<ListAction>(operation)) {
        const action = operation.action;
        const at: uint32 = is<Resize>(action) || listInsert.same(action) ? 2 : listPush.same(action) ? 1 : 0;
        return at !== 0 && index === at ? types.argument(target.type, 0) : null;
    }
    const put = is<Storage>(operation) && storagePut.same(operation.action) && index === 2;
    const enclose = is<Interior>(operation) && interiorEnclose.same(operation.action) && index === 0;
    if (!put && !enclose) {
        return null;
    }
    const carrier = types.carrier(target.type);
    return carrier === null ? target.type : carrier.element;
}
