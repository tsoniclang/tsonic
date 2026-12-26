import { Id } from "@base/identity/id";
import type { Place } from "@core/storage/place";
import { FieldStep, SharedStep } from "@core/storage/place";
import type { BodyRows } from "@core/bodies/body";
import type { Slot } from "@core/storage/slot";
import type { Verified } from "@core/bodies/verified";
import { Borrow } from "@core/operations/transfer";
import { BodyList } from "@program/rows/body-list";
import type { Program } from "@program/rows/program";
import type { TypeId } from "@types/rows/type-rows";
import type { Tree } from "../tree/tree.js";

function address(program: Program, rows: BodyRows, place: Place, type: TypeId, field: uint32, borrowing: boolean): boolean {
    const root = place.root;
    let owner = is<Id<Slot>>(root) ? rows.slots.at(root).type : program.rows.moduleConstants.at(root).type;
    for (let i: uint32 = 0; i < place.steps.count; i += 1) {
        const step = rows.steps.at(rows.pool.at(place.steps, i));
        if (is<SharedStep>(step)) {
            for (let j: uint32 = 0; j < step.fields.count; j += 1) {
                const member = rows.members.at(rows.pool.at(step.fields, j));
                const position = member.position;
                if (member.member.same(type) && position !== null && position === field) return true;
            }
        }
        if (is<FieldStep>(step) && owner.same(type) && step.position === field) {
            if (borrowing || i + 1 < place.steps.count) return true;
        }
        owner = step.type;
    }
    return false;
}

// A CLR auto property returns a value. It cannot provide a ref to the
// verified location or support updates of a subfield through that ref.
export function needsAddress(program: Program, tree: Tree, type: TypeId, field: uint32): boolean {
    const bodies = new BodyList(program);
    for (const method of tree.methods) {
        const rows: borrow<BodyRows> = bodies.code(program, method.method).body.rows;
        for (let i: uint32 = 0; i < rows.places.count(); i += 1) {
            const place = rows.places.at(new Id<Place>(i));
            if (address(program, rows, place, type, field, false)) return true;
        }
        const code: borrow<Verified> = bodies.code(program, method.method);
        for (let i = code.nextReached(0); i !== null; i = code.nextReached(i.position + 1)) {
            const op = rows.operations.at(i).operation;
            if (is<Borrow>(op) && address(program, rows, rows.places.at(op.place), type, field, true)) return true;
        }
    }
    return false;
}
