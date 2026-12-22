import { IdList } from "../base/id-list.js";
import { FieldStep, Place, type PlaceId, type Step, TargetStep } from "../core/place.js";
import type { Slot, SlotId } from "../core/slot.js";
import { is, type mut } from "../platform/core.js";
import type { TypedRows } from "../typing/body.js";
import { Building, Projection, type ExpressionId, Read } from "../typing/expressions.js";
import { building } from "./construction.js";
import type { Frame } from "./frame.js";

export function rootOf(rows: TypedRows, leaf: ExpressionId): ExpressionId {
    let current = leaf;
    while (true) {
        const part = rows.expressions.at(current).meaning;
        if (!is<Projection>(part)) return current;
        current = part.base;
    }
}

export function named(frame: Frame, rows: TypedRows, root: ExpressionId): SlotId | null {
    const value = rows.expressions.at(root).meaning;
    if (is<Read>(value)) return frame.slot(value.local);
    return is<Building>(value) ? building(frame) : null;
}

export function through(frame: mut<Frame>, slot: SlotId): PlaceId {
    const row: Slot = frame.builder.rows.slots.at(slot);
    if (row.content.owned()) return frame.builder.place(slot);
    const step = frame.builder.rows.steps.add(new TargetStep(row.type));
    const path = frame.builder.rows.pool.single(step);
    return frame.builder.rows.places.add(new Place(slot, path, row.type));
}

// Build the path backwards. Only the last loan cell itself can be an installation target.
export function projected(frame: mut<Frame>, rows: TypedRows, leaf: ExpressionId, root: SlotId, cell: boolean): PlaceId {
    if (!is<Projection>(rows.expressions.at(leaf).meaning)) return through(frame, root);
    let path = new IdList<Step>();
    let current = leaf;
    while (true) {
        const row = rows.expressions.at(current);
        const part = row.meaning;
        if (!is<Projection>(part)) break;
        if ((!cell || !current.same(leaf)) && !part.rights.content.owned()) {
            path.append(frame.builder.rows.steps.add(new TargetStep(row.type)));
        }
        path.append(frame.builder.rows.steps.add(new FieldStep(part.position, row.type)));
        current = part.base;
    }
    const slot: Slot = frame.builder.rows.slots.at(root);
    if (!slot.content.owned()) path.append(frame.builder.rows.steps.add(new TargetStep(slot.type)));
    path.reverse();
    const steps = frame.builder.rows.pool.run(path);
    return frame.builder.rows.places.add(new Place(root, steps, rows.expressions.at(leaf).type));
}
