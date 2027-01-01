import { BindingRef } from "@core/bodies/structure";
import { type ExpressionKind, Read } from "@core/bodies/expressions";
import { type borrow, is, type mut } from "@platform/core";
import type { Invocation } from "@program/targets/control/bodies";
import { Lend, type Location, MoveValue, SelectOnly, type Suspension, type Use } from "@program/targets/control/events";
import { SliceAction } from "@core/operations/machine";
import { Address, Grown, Instruction, Variable } from "../../tree/expression.js";
import { projectionPlace } from "../expressions/places.js";
import type { ExpressionId, Frame } from "../frame/frame.js";
import type { Source } from "../frame/source.js";

// Nothing is read by a selection alone, unless a store follows it.
export function reachPlace(frame: mut<Frame>, page: Source, use: Use, value: ExpressionId): void {
    if (is<SelectOnly>(use.access) && use.mode.read()) {
        return;
    }
    const place: borrow<Location | null> = projectionPlace(page, use);
    if (place !== null) {
        if (is<BindingRef>(place.root)) {
            frame.reachArms(place, is<MoveValue>(use.access) ? null : value, is<Lend>(use.access) ? use.mode : null);
        }
        return;
    }
    const kind: borrow<ExpressionKind<Use, Invocation, Suspension>> = page.body.expression(use.expression).kind;
    if (is<Read>(kind) && is<BindingRef>(kind.root)) {
        frame.reachWhole(kind.root);
    }
}

// A future cannot take a value and a loan of it together. Before the cut of an async body the loan of a complete list
// in a local is therefore written where it is read, inside the future.
function carried(frame: Frame, value: ExpressionId): boolean {
    const row = frame.tree.expressionAt(value);
    if (frame.boundary === null || !is<Instruction>(row) || !is<SliceAction>(row.operation) || row.inputs.count !== 1) {
        return false;
    }
    const list = frame.tree.expressionAt(frame.tree.expressions.item(row.inputs, 0));
    const owner = is<Address>(list) ? frame.tree.expressionAt(list.place) : list;
    return is<Variable>(owner) && frame.tree.bindings.at(owner.name).capture === null;
}

// A growth plan represents its destination's write. A future builds its own view inside the boundary.
export function atDestination(frame: Frame, value: ExpressionId): boolean {
    return is<Grown>(frame.tree.expressionAt(value)) || carried(frame, value);
}
