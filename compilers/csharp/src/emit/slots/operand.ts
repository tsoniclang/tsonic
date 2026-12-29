import type { Shapes } from "../../layout/size.js";
import { Id } from "@base/identity/id";
import type { Body } from "@core/bodies/body";
import { placeValue } from "../values/place.js";
import { type Constant } from "@core/storage/constant";
import type { Operand, Taken } from "@core/storage/place";
import { constantOperand } from "../values/constant.js";
import { type Operand as Value, Reference } from "../../tree/expression.js";

export function operand(shapes: Shapes, rows: Body, value: Operand): Value | null {
    if (is<Id<Constant>>(value)) {
        return constantOperand(shapes, value);
    }
    return placeValue(shapes, rows, value);
}

export function whole(shapes: Shapes, value: Taken): Value | null {
    if (is<Id<Constant>>(value)) {
        return constantOperand(shapes, value);
    }
    return new Reference(value.position);
}

// A read argument can be the supplier of a returned loan. Only a taken
// constant constructs fresh storage at the call.
export function argumentValue(shapes: Shapes, value: Taken, read: boolean): Value | null {
    if (read && is<Id<Constant>>(value)) {
        let result = new Reference(value.position);
        result.constant = true;
        return move(result);
    }
    return whole(shapes, value);
}
