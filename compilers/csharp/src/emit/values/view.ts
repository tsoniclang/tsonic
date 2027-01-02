import type { Expression } from "../../tree/expression.js";
import { View, Reference } from "../../tree/expression.js";
import { Declare } from "../../tree/statement.js";
import { slotName } from "../../tree/type.js";
import { actionOf, EndStack } from "../cleanup/step.js";
import type { Frame } from "../frame/frame.js";
import type { Source } from "../frame/source.js";
import type { Cast } from "@core/bodies/expressions";
import type { Use } from "@program/targets/control/events";

export function view(frame: mut<Frame>, source: Source, node: Cast<Use>, value: uint32): uint32 {
    const delivery = node.delivery;
    if (delivery === null) {
        throw new Error("Missing interface delivery");
    }
    const concrete = source.program.delivery(delivery).concrete;
    const type = frame.routine.expressionTypes[value];
    const own = node.value.mode.owned();
    let action = "";
    if (own && !type.view) {
        action = actionOf(new EndStack(source.layout, frame.scopes), type, concrete);
        action = action.isEmpty() ? `global::Tsonic.Runtime.EndStep<${slotName(type)}>` : action;
    }
    const row: borrow<Expression> = frame.routine.expressions[value];
    if (is<Reference>(row) && !row.constant) {
        const local = row.slot;
        return frame.add(new View(delivery.position, local, own, type, action));
    }
    const local = frame.temporary(type, source.body.expression(node.value.expression).names);
    frame.emit(new Declare(local, value, false));
    return frame.add(new View(delivery.position, local, own, type, action));
}
