import { Acquire as AcquirePhase } from "../../core/bodies/structure.js";
import { Id } from "../../base/identity/id.js";
import type { Block } from "../../core/storage/block.js";
import { Origin, roleTemporary } from "../../core/storage/origin.js";
import type { PlaceId, Taken } from "../../core/storage/place.js";
import { Slot } from "../../core/storage/slot.js";
import { Move } from "../../core/operations/transfer.js";
import { is, type mut } from "../../platform/core.js";
import { type List, popRow, rowAt, rowCount } from "../../platform/list.js";
import { readPassing, type PassingMode, type TypeId } from "../../types/rows/type-rows.js";
import type { TypedRows } from "../../typing/rows/body.js";
import {
    Building,
    Choice,
    Element,
    Present,
    Projection,
    Read,
    Required,
    type ExpressionId,
    type TypedExpression,
    View,
} from "../../typing/rows/expressions.js";
import type { Fork } from "../values/conditions.js";
import type { Frame } from "../frame/frame.js";
import { widen } from "../places/unions.js";

// The present arm borrows a named place or takes the payload of an owned temporary.
export function retained(
    rows: TypedRows,
    subject: ExpressionId,
    yes: ExpressionId,
    access: PassingMode,
): PassingMode | null {
    const form = rows.expressions.at(subject).meaning;
    if (is<Required>(form)) {
        return access;
    }
    if (is<Choice>(form)) {
        return access.mutable() && !rows.changes(subject) ? readPassing : access;
    }
    if (!is<Building | Read | Element | Projection | View>(form)) {
        return null;
    }
    const present = rows.expressions.at(yes).meaning;
    return access.mutable() && is<Present>(present) && present.access.writable ? access : readPassing;
}

// The test may have already borrowed exactly the union the destination needs.
export function presentArm(
    frame: mut<Frame>,
    rows: TypedRows,
    row: TypedExpression,
    fork: Fork,
    values: mut<List<Taken | null>>,
): Block | null {
    const yes = fork.yes;
    if (yes === null || !fork.mode.read() || !is<Present>(rows.expressions.at(yes).meaning)) {
        return null;
    }
    const value = rowAt(values, rowCount(values) - 1);
    if (!is<Id<Slot>>(value)) {
        return null;
    }
    const slot = frame.builder.rows.slots.at(value);
    if (!slot.content.read() || !slot.type.same(row.type)) {
        return null;
    }
    frame.arm();
    return fork.arm(frame, row, popRow(values));
}

export function takePresent(frame: mut<Frame>, row: TypedExpression, place: PlaceId, stored: TypeId): Taken | null {
    const result = frame.temporary(stored);
    frame.emit(new Origin(row.node, roleTemporary), new Move(result, place), new AcquirePhase());
    return widen(frame, row, stored, row.type, result);
}
