import type { Id } from "@base/identity/id";
import { type Uint32Vector, zeros } from "@base/identity/uint32-vector";
import type { SlotId } from "@core/storage/slot";
import { type borrow, Error, type ImplicitlyCopyable, move, type mut, type uint32 } from "@platform/core";
import { appendRow, createList, type List, rowAt, rowCount } from "@platform/list";
import { TakenNames } from "../../selection/taken.js";
import type { Type } from "../../tree/type.js";
import type { ExpressionId } from "../frame/expression.js";

// A field of the frame of a body that waits, and what it begins with.
export class FrameField implements ImplicitlyCopyable {
    readonly name: string;
    // As the struct writes it.
    readonly type: Id<Type>;
    readonly value: ExpressionId;

    constructor(name: string, type: Id<Type>, value: ExpressionId) {
        this.name = name;
        this.type = type;
        this.value = value;
    }
}

export class FrameFields {
    // The place of the frame in the function with the code. Null for a body that does not wait, which has no fields.
    frame: ExpressionId | null;
    private rows: List<FrameField>;
    private names: TakenNames;
    // By slot: one more than its field, or zero.
    private slots: Uint32Vector;

    constructor(slots: uint32) {
        this.frame = null;
        this.slots = zeros(slots);
        this.rows = createList<FrameField>();
        let names = new TakenNames();
        // The receiver of the fieldwise initializer and the runtime members.
        names.take(0, "self");
        names.take(0, "base");
        names.take(0, "awaited");
        names.take(0, "step");
        names.take(0, "drop");
        names.take(0, "Executor");
        names.take(0, "StepInput");
        this.names = move(names);
    }

    // The name of the new field.
    add(this: mut<FrameFields>, wanted: string, type: Id<Type>, value: ExpressionId): string {
        const name = this.names.free(0, wanted);
        appendRow(this.rows, new FrameField(name, type, value));
        return name;
    }

    // The field that was added last stores this slot.
    stores(this: mut<FrameFields>, slot: SlotId): void {
        this.slots.replace(slot.position, rowCount(this.rows));
    }

    // The name of the field of a slot.
    slot(slot: SlotId): string {
        const position = this.slots.at(slot.position);
        if (position === 0) {
            throw new Error("A slot without a field");
        }
        return this.row(position - 1).name;
    }

    count(): uint32 {
        return rowCount(this.rows);
    }
    row(position: uint32): borrow<FrameField, this> {
        return rowAt(this.rows, position);
    }
}
