import { Origin, roleTemporary } from "../core/origin.js";
import type { PlaceId, Taken } from "../core/place.js";
import { Move } from "../core/transfer.js";
import { is, type mut } from "../platform/core.js";
import { readPassing, type PassingMode, type TypeId } from "../types/type-rows.js";
import { Building, Choice, Element, Projection, Read, type TypedExpression, View } from "../typing/expressions.js";
import type { Frame } from "./frame.js";
import { widen } from "./unions.js";

// The present arm borrows a named place or takes the payload of an owned temporary.
export function retained(source: TypedExpression, access: PassingMode): PassingMode | null {
    if (is<Choice>(source.meaning)) return access;
    return is<Building | Read | Element | Projection | View>(source.meaning) ? readPassing : null;
}

export function takePresent(frame: mut<Frame>, row: TypedExpression, place: PlaceId, stored: TypeId): Taken | null {
    const result = frame.temporary(stored);
    frame.emit(new Origin(row.node, roleTemporary), new Move(result, place));
    return widen(frame, row, stored, row.type, result);
}
