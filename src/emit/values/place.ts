import { Id } from "@base/identity/id";
import type { BodyRows } from "@core/bodies/body";
import type { Program } from "@program/rows/program";
import { armTag } from "../../layout/union.js";
import { ScalarConstant } from "@core/storage/constant";
import { PayloadStep, EntryStep, ElementStep, ArmStep, FieldStep, TargetStep, type PlaceId } from "@core/storage/place";
import type { Slot } from "@core/storage/slot";
import { fieldAt } from "../../layout/class.js";
import { Member, Reference } from "../../tree/expression.js";

export function placeValue(program: Program, rows: BodyRows, id: PlaceId): Reference | null {
    const place = rows.places.at(id);
    const root = place.root;
    let value = new Reference(root.position);
    value.constant = !is<Id<Slot>>(root);
    let type = is<Id<Slot>>(root) ? rows.slots.at(root).type : program.rows.moduleConstants.at(root).type;
    for (let i: uint32 = 0; i < place.steps.count; i += 1) {
        const step = rows.steps.at(rows.pool.at(place.steps, i));
        if (is<TargetStep>(step)) {
            if (value.address) {
                value.fields.add(new Member("Value", null));
                value.address = false;
            }
            type = step.type;
            continue;
        }
        if (is<ArmStep>(step)) {
            const tag = armTag(program, step.type);
            if (tag === 0) return null;
            value.fields.add(new Member("Data", null));
            value.fields.add(new Member("a", tag));
            type = step.type;
            continue;
        }
        if (is<PayloadStep>(step)) {
            value.fields.add(new Member("Data", null));
            type = step.type;
            continue;
        }
        if (is<EntryStep>(step)) {
            let access = new Member(step.key ? "KeyAt" : "ValueAt", null);
            access.index = step.entry.position;
            value.fields.add(access);
            type = step.type;
            continue;
        }
        if (is<ElementStep>(step)) {
            const index = step.index;
            let member = new Member(is<Id<Slot>>(index) ? "variable" : "literal", null);
            if (is<Id<Slot>>(index)) member.index = index.position;
            else {
                const constant = program.rows.constants.at(index);
                if (!is<ScalarConstant>(constant)) return null;
                member.index = constant.value.bits.low;
            }
            value.fields.add(member);
            type = step.type;
            continue;
        }
        if (!is<FieldStep>(step)) return null;
        if (program.rows.shared(type)) value.fields.add(new Member("Data", null));
        value.fields.add(new Member("f", step.position));
        value.address = !fieldAt(program, type, step.position).content.owned();
        type = step.type;
    }
    return move(value);
}
