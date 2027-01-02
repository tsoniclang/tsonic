// Taking, copying and ending a value. A parameter and Maybe<T> do it through the policy of the parameter.
import type { Frame } from "../frame/frame.js";
import { type Expression, Conditional, Syntax } from "../../tree/expression.js";
import type { Type } from "../../tree/type.js";

// The operation around the place that it works on.
function around(frame: mut<Frame>, code: string, value: uint32): uint32 {
    const parts = code.split("@");
    return frame.add(new Syntax([parts[0], parts[1]], [value]));
}

export function copied(frame: mut<Frame>, type: Type, value: uint32): uint32 {
    const copy = around(frame, type.copyOf("@"), value);
    if (type.variable) {
        frame.copies.set(copy, value);
    }
    return copy;
}

// A comparison ends with the reading of both values, so neither needs a copy of its own.
export function comparedValue(frame: Frame, value: uint32): uint32 {
    return frame.copies.get(value) ?? value;
}

// The place keeps the empty value. A choice between two values is no place, and its arms have taken what they give.
export function taken(frame: mut<Frame>, type: Type, value: uint32): uint32 {
    const row: borrow<Expression> = frame.routine.expressions[value];
    if (is<Conditional>(row) && !row.byRef) {
        return value;
    }
    return around(frame, type.takeOf("@"), value);
}

export function ended(frame: mut<Frame>, type: Type, value: uint32): uint32 {
    const caller = frame.routine.executor.isEmpty() ? "" : frame.routine.caller;
    return around(frame, type.endOf("@", caller), value);
}
