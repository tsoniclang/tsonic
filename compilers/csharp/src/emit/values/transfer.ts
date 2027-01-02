// Taking, copying and ending a value. A parameter and Maybe<T> do it through the policy of the parameter.
import type { Frame } from "../frame/frame.js";
import {
    Aggregate,
    Conditional,
    type Expression,
    FieldAccess,
    Invoke,
    Syntax,
    Widening,
} from "../../tree/expression.js";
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

// A value that an operator makes, or a part of the result of a call, has no place.
export function fresh(frame: Frame, value: uint32): boolean {
    const row: borrow<Expression> = frame.routine.expressions[value];
    if (is<FieldAccess>(row)) {
        const owner: borrow<Expression> = frame.routine.expressions[row.receiver];
        const type = frame.routine.expressionTypes[row.receiver];
        return is<Invoke>(owner) ? type.refReturn.isEmpty() && !type.address : fresh(frame, row.receiver);
    }
    return is<Widening | Aggregate>(row) || (is<Conditional>(row) && !row.byRef);
}

// The place keeps the empty value. What has no place has taken its parts already.
export function taken(frame: mut<Frame>, type: Type, value: uint32): uint32 {
    if (fresh(frame, value)) {
        return value;
    }
    const row: borrow<Expression> = frame.routine.expressions[value];
    if (is<Syntax>(row) && !row.moved.isEmpty()) {
        const union = row.children[0];
        return frame.add(new Syntax([row.moved, ")"], [union]));
    }
    return around(frame, type.takeOf("@"), value);
}

export function ended(frame: mut<Frame>, type: Type, value: uint32): uint32 {
    const caller = frame.routine.executor.isEmpty() ? "" : frame.routine.caller;
    return around(frame, type.endOf("@", caller), value);
}
