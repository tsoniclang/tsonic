// Taking, copying and ending a value. A parameter and Maybe<T> do it through the policy of the parameter.
import type { Frame } from "../frame/frame.js";
import { Syntax } from "../../tree/expression.js";
import type { Type } from "../../tree/type.js";

// The operation around the place that it works on.
function around(frame: mut<Frame>, code: string, value: uint32): uint32 {
    const parts = code.split("@");
    return frame.add(new Syntax([parts[0], parts[1]], [value]));
}

export function copied(frame: mut<Frame>, type: Type, value: uint32): uint32 {
    return around(frame, type.copyOf("@"), value);
}

// The place keeps the empty value.
export function taken(frame: mut<Frame>, type: Type, value: uint32): uint32 {
    return around(frame, type.takeOf("@"), value);
}

export function ended(frame: mut<Frame>, type: Type, value: uint32): uint32 {
    return around(frame, type.endOf("@"), value);
}
