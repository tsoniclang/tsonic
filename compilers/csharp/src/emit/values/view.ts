import type { Expression } from "../../tree/expression.js";
import { View, Reference } from "../../tree/expression.js";
import { Declare } from "../../tree/statement.js";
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
    const row: borrow<Expression> = frame.routine.expressions[value];
    if (is<Reference>(row) && !row.constant) {
        const local = row.slot;
        return frame.add(new View(delivery.position, local, node.value.mode.owned(), type, concrete.position));
    }
    const local = frame.temporary(type, source.body.expression(node.value.expression).names);
    frame.emit(new Declare(local, value, false));
    return frame.add(new View(delivery.position, local, node.value.mode.owned(), type, concrete.position));
}
