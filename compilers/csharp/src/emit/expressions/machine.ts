import { expressionType, itemSlot } from "../types/declared.js";
import { type Shapes } from "../../layout/size.js";
import { elementEnd } from "../../layout/typing.js";
import type { Frame } from "../frame/frame.js";
import type { Source } from "../frame/source.js";
import type { Call } from "@core/bodies/expressions";
import type { Location, Use, Event } from "@program/targets/control/events";
import type { Invocation, Target } from "@program/targets/control/bodies";
import { MachineTarget, ListAction, SliceAction, projection } from "@core/operations/machine";
import {
    type Expression,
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
import { kindBoolean } from "@types/domains/domains";
import { rolePointer } from "@source/facts";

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
        const receiver: borrow<Expression> = frame.routine.expressions[values[0]];
        const slot = is<Reference>(receiver) && !receiver.constant ? receiver.slot : null;
        let home: uint32;
        if (slot !== null) {
            home = slot;
        } else {
            const type = frame.routine.expressionTypes[values[0]];
            const mutable = rowAt(call.inputs, 0).mode.mutable();
            if (mutable && !type.view) {
                const held = frame.hold(
                    values[0],
                    "ref ",
                    source.body.expression(rowAt(call.inputs, 0).expression).names,
                );
                const reference: borrow<Expression> = frame.routine.expressions[held];
                if (!is<Reference>(reference)) {
                    throw new Error("Missing managed list location");
                }
                home = reference.slot;
            } else {
                home = frame.temporary(type, source.body.expression(rowAt(call.inputs, 0).expression).names);
                frame.emit(new Declare(home, values[0], false));
            }
        }
        const action = indexedMethod(op);
        if (action.name === "Pop") {
            const element = source.program.types.argument(target.type, 0);
            let item = new OptionalElement(home, null, frame.type, armTag(source.program, element));
            if (tagged(source.program, element)) {
                for (let i: uint32 = 0; i < source.program.types.memberCount(element); i += 1) {
                    item.tags.push(armTag(source.program, source.program.types.member(element, i)));
                }
            }
            return frame.add(move(item));
        }
        let methodCall = new CollectionCall(home, "", "");
        methodCall.indexed = action;
        const list = frame.routine.variables[home].type;
        if (list.listForm === "array" || !list.inlineStorage.isEmpty()) {
            methodCall.view = list.viewItem;
        }
        for (let i: uint32 = 1; i < values.len(); i += 1) {
            methodCall.arguments.push(new Child(values[i]));
        }
        if (is<SliceAction>(op) && (!list.inlineStorage.isEmpty() || list.stackOnly)) {
            const outer = frame.type;
            frame.type = spanType(list, action.name === "Part");
            const result = frame.add(move(methodCall));
            frame.type = outer;
            return result;
        }
        return frame.add(move(methodCall));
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
            code.booleanWord = source.program.types.kind(element).same(kindBoolean);
            code.pointerWord = layout !== null && rolePointer.same(layout.form.runtime);
        }
        if (
            method.name === "End" &&
            (source.layout.shapes.selected.facts.hasDuty(element) || storage(source.layout.shapes, element))
        ) {
            const item = owner === null ? null : itemSlot(shapes, frame.scopes, owner, element);
            if (item !== null && !item.itemRelease.isEmpty()) {
                code.endWith = elementEnd(shapes, item);
            } else {
                code.release = element.position;
                frame.routine.endPolicies.push(element.position);
            }
        }
    }
    const result = frame.type;
    for (let i: uint32 = 0; i < values.len(); i += 1) {
        let value = i === 0 ? base : values[i];
        if (reached && i !== 0) {
            frame.type = frame.routine.expressionTypes[value];
            value = frame.keep(value);
        }
        code.arguments.push(new Child(value));
    }
    frame.type = result;
    return frame.add(move(code));
}
