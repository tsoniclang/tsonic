import { Id } from "@base/identity/id";
import type { BodyRows } from "@core/bodies/body";
import type { Program } from "@program/rows/program";
import { FieldStep, TargetStep, type PlaceId } from "@core/storage/place";
import type { Slot } from "@core/storage/slot";
import { Reference } from "../../tree/expression.js";

export function placeValue(program: Program, rows: BodyRows, id: PlaceId): Reference | null {
    const place = rows.places.at(id);
    const root = place.root;
    if (!is<Id<Slot>>(root)) return null;
    let value = new Reference(root.position);
    for (let i: uint32 = 0; i < place.steps.count; i += 1) {
        const step = rows.steps.at(rows.pool.at(place.steps, i));
        if (is<TargetStep>(step)) continue;
        if (program.rows.shared(rows.slots.at(root).type)) value.through = true;
        if (!is<FieldStep>(step)) return null;
        value.fields.add(step.position);
    }
    return move(value);
}
