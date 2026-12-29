import { spanType } from "../values/array.js";
import { armTag, tagged } from "../../layout/union.js";
import { OptionalElement } from "../../tree/expression.js";
import type { Target } from "@program/targets/control/bodies";
import type { Expression } from "../../tree/expression.js";
import { MachineTarget, ListAction, SliceAction } from "@core/operations/machine";
import { rolePointer } from "@source/facts";
import { kindBoolean } from "@types/domains/domains";
import { machineMethod, indexedMethod } from "../../selection/machine.js";
import { carrierValue, storage } from "../../layout/shape.js";
import { Declare } from "../../tree/statement.js";
import { CollectionCall, MachineUnit, Child, Syntax, Reference } from "../../tree/expression.js";
import type { Frame } from "../frame/frame.js";
import type { Source } from "../frame/source.js";
import type { Invocation } from "@program/targets/control/bodies";
import type { Call } from "@core/bodies/expressions";
import { rowAt } from "@platform/list";
import type { Use, Event } from "@program/targets/control/events";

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
                const held = frame.hold(values[0], "ref ");
                const reference: borrow<Expression> = frame.routine.expressions[held];
                if (!is<Reference>(reference)) {
                    throw new Error("Missing managed list location");
                }
                home = reference.slot;
            } else {
                home = frame.temporary(type, "items");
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
    const owner = carrier === null ? null : carrierValue(source.layout.shapes, carrier);
    if (method.owner === "Interior" && method.name === "Value") {
        return frame.add(new Syntax(["", ".Value"], [values[0]]));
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
            code.release = element.position;
            frame.routine.endPolicies.push(element.position);
        }
    }
    for (const value of values) {
        code.arguments.push(new Child(value));
    }
    return frame.add(move(code));
}
