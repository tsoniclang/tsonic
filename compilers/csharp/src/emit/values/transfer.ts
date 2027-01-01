// Taking, copying and ending a value. A parameter and Maybe<T> do it through the policy of the parameter.
import type { Frame } from "../frame/frame.js";
import { Syntax } from "../../tree/expression.js";
import type { Type } from "../../tree/type.js";

function throughPolicy(type: Type): boolean {
    return type.variable || type.optional;
}

// KItems.Copy(key), or key.Copy() for a type that is known here.
export function copied(frame: mut<Frame>, type: Type, value: uint32): uint32 {
    return frame.add(
        throughPolicy(type)
            ? new Syntax([`${type.itemRelease}.Copy(`, ")"], [value])
            : new Syntax(["", type.operation("Copy")], [value]),
    );
}

// Transfer.Take(ref key) leaves the empty value in the place.
export function taken(frame: mut<Frame>, type: Type, value: uint32): uint32 {
    return frame.add(
        throughPolicy(type)
            ? new Syntax(["global::Tsonic.Runtime.Transfer.Take(ref ", ")"], [value])
            : new Syntax(["", type.operation("Take")], [value]),
    );
}

export function ended(frame: mut<Frame>, type: Type, value: uint32): uint32 {
    return frame.add(
        throughPolicy(type)
            ? new Syntax([`global::Tsonic.Runtime.Transfer.End<${type.keyword}, ${type.itemRelease}>(ref `, ")"], [value])
            : new Syntax(["", type.operation("End")], [value]),
    );
}
