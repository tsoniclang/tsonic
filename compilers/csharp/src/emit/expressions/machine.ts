import type { Generics } from "../../layout/generic/classes.js";
import { expressionType, itemSlot } from "../types/declared.js";
import { type Shapes } from "../../layout/size.js";
import { elementEnd } from "../../layout/typing.js";
import { adapt, Conversion, optionalForm } from "../values/optional.js";
import { deliverValue } from "../values/union.js";
import type { Type } from "../../tree/type.js";
import type { Frame } from "../frame/frame.js";
import type { Source } from "../frame/source.js";
import type { Call } from "@core/bodies/expressions";
import type { Location, Use, Event } from "@program/targets/control/events";
import type { Invocation, Target } from "@program/targets/control/bodies";
import { MachineTarget, ListAction, ReplaceValue, SliceAction, projection } from "@core/operations/machine";
import {
    CheckedElement,
    type Expression,
    FieldAccess,
    Syntax,
    Reference,
    OptionalElement,
    CollectionCall,
    Child,
    placeStep,
    MachineUnit,
} from "../../tree/expression.js";
import { rowAt } from "@platform/list";
import { Declare } from "../../tree/statement.js";
import { indexedMethod, machineMethod } from "../../selection/machine.js";
import { armTag, tagged } from "../../layout/union.js";
import { outsideHolder } from "./places.js";
import { spanType } from "../frame/bindings.js";
import { storage } from "../../layout/shape.js";
import { rolePointer } from "@source/facts";

// The local through which an operation of a list reaches it.
function listPlace(frame: mut<Frame>, source: Source, call: Call<Use, Invocation>, list: uint32): uint32 {
    const receiver: borrow<Expression> = frame.routine.expressions[list];
    if (is<Reference>(receiver) && !receiver.constant) {
        return receiver.slot;
    }
    const use = rowAt(call.inputs, 0);
    const names = source.body.expression(use.expression).names;
    const type = frame.routine.expressionTypes[list];
    if (!use.mode.mutable() || type.view) {
        const home = frame.temporary(type, names);
        frame.emit(new Declare(home, list, false));
        return home;
    }
    const held = frame.hold(list, "ref ", names);
    const reference: borrow<Expression> = frame.routine.expressions[held];
    if (!is<Reference>(reference)) {
        throw new Error("Missing managed list location");
    }
    return reference.slot;
}

// The call can name the list itself. A list that is read twice needs a place without work, a change or a view needs a place.
function reachable(frame: Frame, list: uint32, repeated: boolean, place: boolean): boolean {
    const receiver: borrow<Expression> = frame.routine.expressions[list];
    if (is<Reference>(receiver)) {
        return true;
    }
    if (is<FieldAccess>(receiver)) {
        return !repeated || reachable(frame, receiver.receiver, true, true);
    }
    return !repeated && (!place || is<CheckedElement>(receiver) || (is<Syntax>(receiver) && receiver.projection));
}

// items.Add(value), items.Pop() and the other steps of a list or of a part of one.
function emitListStep(
    frame: mut<Frame>,
    source: Source,
    call: Call<Use, Invocation>,
    values: uint32[],
    op: ListAction | SliceAction,
): uint32 {
    const target: borrow<Target> = call.target.target;
    if (!is<MachineTarget>(target)) {
        throw new Error("Expected a selected machine operation");
    }
    const action = indexedMethod(op);
    if (action.name === "Pop") {
        const home = listPlace(frame, source, call, values[0]);
        const element = source.program.types.argument(target.type, 0);
        const generics: borrow<Generics> = source.layout.shapes.table.generics;
        let item = new OptionalElement(home, null, frame.type, armTag(source.program, generics, element, element));
        if (tagged(source.program, element)) {
            for (let i: uint32 = 0; i < source.program.types.memberCount(element); i += 1) {
                item.tags.push(armTag(source.program, generics, element, source.program.types.member(element, i)));
            }
        }
        return frame.add(move(item));
    }
    const slice = is<SliceAction>(op);
    const repeated =
        action.name === "Reserve" || (slice && frame.routine.expressionTypes[values[0]].listForm === "array");
    let receiver = values[0];
    if (!reachable(frame, receiver, repeated, slice || rowAt(call.inputs, 0).mode.mutable())) {
        const home = listPlace(frame, source, call, receiver);
        const outer = frame.type;
        frame.type = frame.routine.variables[home].type;
        receiver = frame.add(new Reference(home));
        frame.type = outer;
    }
    let methodCall = new CollectionCall(action, receiver);
    const list = frame.routine.expressionTypes[values[0]];
    if (list.listForm === "array" || !list.inlineStorage.isEmpty()) {
        methodCall.view = list.viewItem;
    }
    for (let i: uint32 = 1; i < values.len(); i += 1) {
        methodCall.arguments.push(new Child(values[i]));
    }
    if (slice && (!list.inlineStorage.isEmpty() || list.stackOnly)) {
        const outer = frame.type;
        frame.type = spanType(list, action.name === "Part");
        const result = frame.add(move(methodCall));
        frame.type = outer;
        return result;
    }
    return frame.add(move(methodCall));
}

// The new value has the form of the place: null becomes default(Maybe<T>) for a place of type T | null.
function replacement(
    frame: mut<Frame>,
    source: Source,
    call: Call<Use, Invocation>,
    value: uint32,
    place: Type,
): uint32 {
    const from = source.body.expression(rowAt(call.inputs, 1).expression).type;
    const to = source.body.expression(rowAt(call.inputs, 0).expression).type;
    return from.same(to)
        ? adapt(frame, value, place)
        : deliverValue(frame, source, new Conversion(from, to), value, place);
}

export function emitMachine(
    frame: mut<Frame>,
    source: Source,
    call: Call<Use, Invocation>,
    values: uint32[],
    event: Event,
): uint32 {
    const target: borrow<Target> = call.target.target;
    if (!is<MachineTarget>(target)) {
        throw new Error("Expected a selected machine operation");
    }
    const op = target.operation;
    if (is<ListAction | SliceAction>(op)) {
        return emitListStep(frame, source, call, values, op);
    }
    const method = machineMethod(op);
    const carrier = source.program.types.carrier(target.type);
    const created = method.name === "Create";
    const shapes: borrow<Shapes> = source.layout.shapes;
    const owner =
        carrier === null
            ? null
            : created
              ? frame.type
              : expressionType(shapes, frame.scopes, source.body, rowAt(call.inputs, 0).expression);
    // A stored loan reaches the slot again at each use, with the index of now.
    const reached = frame.storedResult !== null && projection(target) !== null;
    const place: borrow<Location | null> = source.body.place(rowAt(call.inputs, 0));
    const base = reached && place !== null ? outsideHolder(frame, source, place, values[0]) : values[0];
    if (method.owner === "Interior" && method.name === "Value") {
        return frame.add(placeStep(["", ".Value"], [base]));
    }
    let code = new MachineUnit(
        method,
        owner === null ? "" : owner.keyword,
        owner === null ? "" : owner.viewItem,
        source.layout.test,
    );
    if (carrier !== null) {
        const element = carrier.element;
        if (method.owner === "Word") {
            const layout = source.program.classLayout(element);
            code.pointerWord = layout !== null && rolePointer.same(layout.form.runtime);
            code.policy = owner === null ? "" : owner.wordPolicy;
        }
        if (
            method.name === "End" &&
            (source.program.types.open(element) ||
                source.layout.shapes.selected.facts.hasDuty(element) ||
                storage(source.layout.shapes, element))
        ) {
            const item = owner === null ? null : itemSlot(shapes, frame.scopes, owner, element);
            if (item !== null && !item.itemRelease.isEmpty()) {
                code.endWith = elementEnd(shapes, item);
            } else if (source.program.types.open(element)) {
                // No application of the element has an end, so the block only gives its memory back.
                if (item === null || item.storage() || item.retained) {
                    throw new Error("The end of an element without its policy");
                }
            } else {
                code.release = element.position;
                frame.routine.endPolicies.push(element.position);
            }
        }
    }
    const result = frame.type;
    // The exchange has the form of the place: Maybe<string> behind the guard of a Mutex<string | null>.
    const held = values.len() === 0 ? result : frame.routine.expressionTypes[base];
    const exchanged = is<ReplaceValue>(op) && optionalForm(held) && held.optional !== result.optional;
    for (let i: uint32 = 0; i < values.len(); i += 1) {
        let value = i === 0 ? base : values[i];
        if (is<ReplaceValue>(op) && i === 1) {
            value = replacement(frame, source, call, value, held);
        } else if (exchanged && i !== 0) {
            value = adapt(frame, value, held);
        }
        if (reached && i !== 0) {
            frame.type = frame.routine.expressionTypes[value];
            value = frame.keep(value);
        }
        code.arguments.push(new Child(value));
    }
    frame.type = result;
    if (!exchanged) {
        return frame.add(move(code));
    }
    frame.type = held;
    frame.type.refReturn = "";
    const old = frame.add(move(code));
    frame.type = result;
    return adapt(frame, old, result);
}
