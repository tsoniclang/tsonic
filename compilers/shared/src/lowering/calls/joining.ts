import { Complete as CompletePhase } from "../../core/bodies/structure.js";
import { IdList } from "../../base/identity/list.js";
import { Join } from "../../core/operations/build.js";
import { Origin, roleWritten } from "../../core/storage/origin.js";
import type { Taken } from "../../core/storage/place.js";
import type { SlotId } from "../../core/storage/slot.js";
import { is, move, type mut } from "../../platform/core.js";
import type { List } from "../../platform/list.js";
import type { TypedRows } from "../../typing/rows/body.js";
import { type ExpressionId, Joining, type TypedExpression } from "../../typing/rows/expressions.js";
import { argumentsOf } from "./calls.js";
import type { Frame } from "../frame/frame.js";

// The parts in their order. A text that is joined inside of another one gives its own parts.
export function partsOf(rows: TypedRows, whole: ExpressionId): IdList<TypedExpression> {
    let waiting = new IdList<TypedExpression>();
    let parts = new IdList<TypedExpression>();
    waiting.append(whole);
    while (waiting.count() !== 0) {
        const id = waiting.pop();
        const form = rows.expressions.at(id).meaning;
        if (!is<Joining>(form)) {
            parts.append(id);
        } else {
            for (let left = form.count; left > 0; left -= 1) {
                waiting.append(rows.argument(form.first, left - 1));
            }
        }
    }
    return move(parts);
}

export function join(
    frame: mut<Frame>,
    rows: TypedRows,
    whole: ExpressionId,
    values: mut<List<Taken | null>>,
): SlotId | null {
    const row = rows.expressions.at(whole);
    const count = partsOf(rows, whole).count();
    const parts = argumentsOf(frame, count, values);
    if (parts === null) {
        return null;
    }
    const result = frame.temporary(row.type);
    frame.emit(new Origin(row.node, roleWritten), new Join(result, parts), new CompletePhase());
    return result;
}
