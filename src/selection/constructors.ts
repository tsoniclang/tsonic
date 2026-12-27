import type { Releasing } from "@program/targets/releasing";
import type { Program } from "@program/rows/program";
import { Borrow, Copy, Move, Write } from "@core/operations/transfer";
import type { Slot } from "@core/storage/slot";
import type { ImplicitlyCopyable } from "@platform/core";
import { Id } from "@base/identity/id";
import type { Body } from "@core/bodies/body";
import { Begin } from "@core/operations/build";
import type { OperationRow } from "@core/operations/operation";
import { isResult, type SlotId } from "@core/storage/slot";
import { is, type uint32 } from "@platform/core";
// A constructor begins the object that it gives.
function constructed(body: Body): SlotId | null {
    const allOperations = body.rows.operations.count();
    for (let position: uint32 = 0; position < allOperations; position += 1) {
        const operation = body.rows.operations.at(new Id<OperationRow>(position)).operation;
        if (is<Begin>(operation) && isResult(body.rows.slots.at(operation.result))) return operation.result;
    }
    return null;
}

export class ConstructionPlan implements ImplicitlyCopyable {
    readonly object: SlotId | null;
    readonly fields: uint32;
    readonly assembled: boolean;

    constructor(body: Body, program: Program, releasing: Releasing) {
        const object = constructed(body);
        this.object = object;
        const count = object === null ? null : separate(body, program, releasing, object);
        this.assembled = count !== null;
        this.fields = count === null ? 0 : count;
    }
}

// A field projection can already use its final local. A receiver passed as
// a whole needs contiguous storage. Planned releases can likewise consume
// the entire receiver on the edge immediately after its last field write.
function separate(body: Body, program: Program, releasing: Releasing, object: SlotId): uint32 | null {
    const type = body.rows.slots.at(object).type;
    if (releasing.has(type)) return null;
    const fields = program.rows.fieldsOf(type);
    if (fields === null) return null;
    const allOperations = body.rows.operations.count();
    for (let i: uint32 = 0; i < allOperations; i += 1) {
        const op = body.rows.operations.at(new Id<OperationRow>(i)).operation;
        if (!is<Borrow>(op) && !is<Copy>(op) && !is<Move>(op) && !is<Write>(op)) continue;
        const id = is<Borrow>(op) ? op.place : is<Copy>(op) ? op.place : is<Move>(op) ? op.place : op.place;
        const path = body.rows.places.at(id);
        const root = path.root;
        if (is<Id<Slot>>(root) && root.same(object) && path.steps.count === 0) return null;
    }
    return fields.count;
}
