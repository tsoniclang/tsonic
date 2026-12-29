import { IdList } from "@base/identity/list";
import type { Call } from "@core/operations/call";
import {
    type MachineTarget,
    Storage,
    Allocate,
    Read,
    Edit,
    End,
    Interior,
    Enclose,
    Open,
    Atomic,
    Init,
    ListAction,
    Append,
    AppendOwned,
    Swap,
    Len,
    Pop,
    Remove,
    Clear,
    Resize,
    SliceAction,
    ScalarUnit,
    CharCode,
    Code8,
    Code16,
    ErrorAction,
    NativeError,
} from "@core/operations/machine";
import type { OperationId } from "@core/operations/operation";
import type { Taken } from "@core/storage/place";
import type { Carrier } from "@types/rows/carrier";
import { Error, is, move, type mut, type uint32 } from "@platform/core";
import { takenType } from "../../layout/model/place.js";
import { ListShape } from "../../layout/model/shape.js";
import type { RuntimeFunction } from "../../runtime/catalog.js";
import { Choice, type Expression } from "../../tree/expression.js";
import { copierOf } from "../adapters/helper.js";
import type { Frame } from "../frame/frame.js";
import { create, type ExpressionId, member, nothing, reference, text } from "../frame/expression.js";
import { faultSite, type Source } from "../frame/source.js";
import { releaser } from "../releases/release.js";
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

function addressed(frame: mut<Frame>, source: Source, call: Call, helper: RuntimeFunction, project: boolean): Stored {
    const place = incoming(frame, source, input(source, call, 0), true);
    const key = place.key;
    if (key === null) {
        throw new Error("Missing carrier address");
    }
    if (project) {
        return projected(frame, source, call, place.value, key);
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
    const helper = instruction(target, carrier, kind, call.inputs.count, false);
    let parts = values(frame, source, call);
    if (is<Allocate>(op.action)) {
        parts.append(text(frame.link.tree, arrayKind(kind)));
    }
    if (is<End>(op.action)) {
        parts.append(releaser(frame.link, source.program, source.layout, carrier.element));
    }
    const value = frame.link.invoke(helper, parts);
    if (is<Read>(op.action) || is<Edit>(op.action)) {
        return projected(frame, source, call, value, parts.at(1));
    }
    return new Stored(value, null);
}

function carrierCall(frame: mut<Frame>, source: Source, call: Call, target: MachineTarget, carrier: Carrier): Stored {
    const op = target.operation;
    if (is<Storage>(op)) {
        return block(frame, source, call, target, carrier);
    }
    const kind = source.program.types.kind(carrier.element);
    const across = is<Atomic>(op) && source.layout.worker;
    const helper = instruction(target, carrier, kind, call.inputs.count, across);
    if (is<Interior>(op)) {
        if (!is<Enclose>(op.action) && !is<Open>(op.action)) {
            return addressed(frame, source, call, helper, true);
        }
        return new Stored(behind(frame, source, input(source, call, 0)), null);
    }
    if (!is<Atomic>(op)) {
        throw new Error("Expected a word action");
    }
    if (is<Init>(op.action)) {
        const value = behind(frame, source, input(source, call, 0));
        if (!across) {
            return new Stored(value, null);
        }
        let parts = new IdList<Expression>();
        parts.append(frame.link.tree.expressions.add(atomicArray(source.layout.shapes.at(carrier.element))));
        parts.append(value);
        return new Stored(frame.link.invoke(helper, parts), null);
    }
    if (!across) {
        return addressed(frame, source, call, helper, false);
    }
    const args = values(frame, source, call);
    return new Stored(frame.link.invoke(helper, args), null);
}

function list(
    frame: mut<Frame>,
    source: Source,
    homes: Homes,
    id: OperationId,
    call: Call,
    target: MachineTarget,
): ExpressionId | null {
    const op = target.operation;
    if (!is<ListAction>(op)) {
        throw new Error("Expected a list action");
    }
    const shape = source.layout.shapes.at(target.type);
    const packed = is<ListShape>(shape) && shape.packed;
    const kind = source.program.types.kind(target.type);
    const helper = instruction(target, null, kind, call.inputs.count, packed);
    let parts = values(frame, source, call);
    const first = parts.at(0);
    if (is<Len>(op.action)) {
        return countOf(frame, source, target.type, first);
    }
    if (is<Swap>(op.action)) {
        const whole = new Whole(frame, source, target.type, first);
        return whole.exchange(frame, parts.at(1), parts.at(2), faultSite(source, id, "Swap"));
    }
    if (!is<ListShape>(shape)) {
        throw new Error("Expected a list shape");
    }
    if (is<Append>(op.action) || is<AppendOwned>(op.action)) {
        const other = takenType(source.program, source.code.body, input(source, call, 2));
        const whole = new Whole(frame, source, other, parts.at(2));
        let args = whole.behind(frame, first);
        if (packed) {
            args.append(parts.at(1));
        } else {
            args.append(
                is<AppendOwned>(op.action)
                    ? nothing(frame.link.tree)
                    : copierOf(frame.link, source.layout, shape.element),
            );
        }
        return frame.link.invoke(helper, args);
    }
    if (is<Remove>(op.action)) {
        const removed = call.result;
        return remove(frame, source, id, packed, parts, removed !== null && homes.read(removed));
    }
    if (!packed && is<Resize>(op.action)) {
        const clone = op.clone;
        if (clone === null) {
            parts.append(copierOf(frame.link, source.layout, shape.element));
        } else {
            const binding = frame.link.instance(source.program, clone);
            parts.append(reference(frame.link.tree, binding));
        }
    }
    if (!packed && (is<Clear>(op.action) || is<Resize>(op.action))) {
        parts.append(releaser(frame.link, source.program, source.layout, shape.element));
    }
    const result = call.result;
    if (is<Pop>(op.action) && result !== null && !packed) {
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
    const helper = instruction(target, null, source.program.types.kind(target.type), call.inputs.count, false);
    let parts = values(frame, source, call);
    if (is<SliceAction>(op)) {
        return sliceOf(frame, source, id, target.type, parts);
    }
    if (is<ErrorAction>(op)) {
        if (is<NativeError>(op.action)) {
            return frame.link.nativeError(parts.at(0));
        }
        const binding = frame.link.runtime(helper);
        const error = reference(frame.link.tree, binding);
        parts.append(frame.link.failurePlace());
        return create(frame.link.tree, error, parts);
    }
    if (!is<ScalarUnit>(op)) {
        throw new Error("Unpublished carrier or invalid scalar call");
    }
    if (is<CharCode>(op.action)) {
        return parts.at(0);
    }
    const name = is<Code8>(op.action) ? "code8" : is<Code16>(op.action) ? "code16" : "char";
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
        const output = list(frame, source, homes, id, call, target);
        if (output === null) {
            return;
        }
        stored = new Stored(output, null);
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
