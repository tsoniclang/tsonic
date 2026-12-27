import { Id } from "@base/identity/id";
import { IdList } from "@base/identity/list";
import { type Uint32Vector, zeros } from "@base/identity/uint32-vector";
import { Begin, Complete } from "@core/operations/build";
import type { OperationId, OperationRow } from "@core/operations/operation";
import { Write } from "@core/operations/transfer";
import type { Field } from "@core/storage/layout";
import { FieldStep } from "@core/storage/place";
import type { Slot, SlotId } from "@core/storage/slot";
import { type borrow, Error, is, type mut, type uint32 } from "@platform/core";
import type { Outline } from "@program/rows/outline";
import { fieldRun } from "../../layout/class.js";
import type { Source } from "../frame/source.js";

// Except for a constructor, Begin, the field writes in source order and Complete make one call.
export class Literals {
    // One past the position of the field of a write, or of the first field for Begin and Complete. Zero elsewhere.
    private starts: Uint32Vector;
    private order: IdList<Field>;

    constructor(source: Source, outline: Outline) {
        const allOperations = source.code.body.rows.operations.count();
        this.starts = zeros(allOperations);
        this.order = new IdList<Field>();
        for (let position: uint32 = 0; position < allOperations; position += 1) {
            const id = new Id<OperationRow>(position);
            const operation = source.code.body.rows.operations.at(id).operation;
            if (!is<Begin>(operation)) continue;
            const object = source.object;
            if (object === null || !operation.result.same(object)) this.object(source, outline, id, operation.result);
        }
    }

    private object(this: mut<Literals>, source: Source, outline: Outline, begin: OperationId, object: SlotId): void {
        const fields = fieldRun(source.program, source.slot(object).type);
        const start = this.order.count() + 1;
        this.starts.replace(begin.position, start);
        let previous = begin;
        for (let position: uint32 = 0; position < fields.count; position += 1) {
            const id = following(source, outline, previous);
            const index = fieldOf(source, id, object);
            this.starts.replace(id.position, start + position);
            this.order.append(source.program.rows.pool.at(fields, index));
            previous = id;
        }
        const last = following(source, outline, previous);
        const end = source.code.body.rows.operations.at(last).operation;
        if (!is<Complete>(end) || !end.object.same(object)) throw new Error("Expected the end of the object");
        this.starts.replace(last.position, start);
    }

    has(id: OperationId): boolean { return this.starts.at(id.position) !== 0; }

    // At a write use offset zero. At Complete take the fields of the call in order.
    field(source: Source, id: OperationId, offset: uint32): borrow<Field, source> {
        const field = this.order.at(this.starts.at(id.position) - 1 + offset);
        return source.program.rows.fields.at(field);
    }
}

function following(source: Source, outline: Outline, id: OperationId): OperationId {
    const next = outline.following(source.code.body.rows, id);
    if (next === null) throw new Error("Expected a complete object in one block");
    return next;
}

function fieldOf(source: Source, id: OperationId, object: SlotId): uint32 {
    const operation = source.code.body.rows.operations.at(id).operation;
    if (!is<Write>(operation)) throw new Error("Expected a write in an object");
    const place = source.place(operation.place);
    const root = place.root;
    if (!is<Id<Slot>>(root) || !root.same(object) || place.steps.count !== 1) throw new Error("Expected a field of this object");
    const step = source.code.body.rows.steps.at(source.code.body.rows.pool.at(place.steps, 0));
    if (!is<FieldStep>(step)) throw new Error("Expected a field");
    return step.position;
}
