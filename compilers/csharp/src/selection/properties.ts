import type { Operation } from "@core/operations/operation";
import { Id } from "@base/identity/id";
import type { Place } from "@core/storage/place";
import { FieldStep, SharedStep } from "@core/storage/place";
import type { Body } from "@core/bodies/body";
import type { Slot } from "@core/storage/slot";
import type { Verified } from "@core/bodies/verified";
import { Borrow } from "@core/operations/transfer";
import { BodyList } from "@program/rows/body-list";
import type { Program } from "@program/rows/program";
import type { TypeId } from "@types/rows/type-rows";
import type { Tree } from "../tree/tree.js";

class Field {
    readonly type: TypeId;
    readonly index: uint32;
    constructor(type: TypeId, index: uint32) {
        this.type = type;
        this.index = index;
    }
}

function address(program: Program, rows: Body, place: Place, target: Field, borrowing: boolean): boolean {
    const root = place.root;
    let owner = is<Id<Slot>>(root) ? rows.slot(root).type : program.constant(root).type;
    for (let i: uint32 = 0; i < place.steps.count; i += 1) {
        const step = rows.step(rows.at(place.steps, i));
        if (is<SharedStep>(step)) {
            for (let j: uint32 = 0; j < step.fields.count; j += 1) {
                const member = rows.member(rows.at(step.fields, j));
                const position = member.position;
                if (member.member.same(target.type) && position !== null && position === target.index) {
                    return true;
                }
            }
        }
        if (is<FieldStep>(step) && owner.same(target.type) && step.position === target.index) {
            if (borrowing || i + 1 < place.steps.count) {
                return true;
            }
        }
        owner = step.type;
    }
    return false;
}

// A CLR auto property returns a value. It cannot provide a ref to the
// verified location or support updates of a subfield through that ref.
export function needsAddress(program: Program, bodies: BodyList, tree: Tree, type: TypeId, field: uint32): boolean {
    const target = new Field(type, field);
    for (const method of tree.methods) {
        const rows: borrow<Body> = bodies.code(program, method.method).body;
        for (let i: uint32 = 0; i < rows.placeCount(); i += 1) {
            const place = rows.place(new Id<Place>(i));
            if (address(program, rows, place, target, false)) {
                return true;
            }
        }
        const code: borrow<Verified> = bodies.code(program, method.method);
        for (let i = code.nextReached(0); i !== null; i = code.nextReached(i.position + 1)) {
            const op: Operation = rows.row(i).operation;
            if (is<Borrow>(op) && address(program, rows, rows.place(op.place), target, true)) {
                return true;
            }
        }
    }
    return false;
}
