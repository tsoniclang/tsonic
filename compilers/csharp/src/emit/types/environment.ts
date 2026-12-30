import type { Frame } from "../frame/frame.js";
import { type Expression, Reference } from "../../tree/expression.js";
import { Declare } from "../../tree/statement.js";

export function captureHome(frame: mut<Frame>, value: uint32): uint32 {
    const item: borrow<Expression> = frame.routine.expressions[value];
    const slot =
        is<Reference>(item) &&
        !item.constant &&
        !item.lend &&
        item.arm === null &&
        !item.descriptor &&
        item.materialize === null &&
        !item.borrowed &&
        !item.address &&
        !item.take &&
        !item.retain &&
        item.fields.len() === 0
            ? item.slot
            : null;
    let home: uint32;
    if (slot !== null) {
        home = slot;
    } else {
        const type = frame.routine.expressionTypes[value];
        home = frame.temporary(type, "capture");
        frame.emit(new Declare(home, value, false));
    }
    return home;
}
