import { Id } from "../../base/identity/id.js";
import { zeros } from "../../base/identity/uint32-vector.js";
import { FirstStore, Possible, Replace } from "../../core/bodies/release.js";
import type { Verified } from "../../core/bodies/verified.js";
import { Begin, Complete } from "../../core/operations/build.js";
import type { OperationId } from "../../core/operations/operation.js";
import { Write } from "../../core/operations/transfer.js";
import { FieldStep } from "../../core/storage/place.js";
import type { Slot, SlotId } from "../../core/storage/slot.js";
import { Error, type ImplicitlyCopyable, is, move, type owned, type uint32 } from "../../platform/core.js";
import { appendRow, createList, type List, rowAt, rowCount } from "../../platform/list.js";
import { type Outline, Spot } from "../rows/outline.js";
import type { Program } from "../rows/program.js";

export class Store implements ImplicitlyCopyable {
    readonly operation: OperationId;
    readonly field: uint32;

    constructor(operation: OperationId, field: uint32) {
        this.operation = operation;
        this.field = field;
    }
}

export class Construction {
    readonly complete: OperationId;
    private readonly stores: List<Store>;

    constructor(complete: OperationId, stores: owned<List<Store>>) {
        this.complete = complete;
        this.stores = move(stores);
    }

    count(): uint32 {
        return rowCount(this.stores);
    }

    at(i: uint32): Store {
        if (i >= this.count()) {
            throw new Error("No such construction store");
        }
        return rowAt(this.stores, i);
    }
}

function first(code: Verified, operation: OperationId): boolean {
    const starts = code.starts(operation);
    let found = false;
    for (let i: uint32 = 0; i < starts.count; i += 1) {
        const start = code.at(starts, i);
        if (!is<Replace>(code.start(start).site) || !is<Possible>(code.answer(start))) {
            continue;
        }
        if (!is<FirstStore>(code.replaced(start))) {
            return false;
        }
        found = true;
    }
    return found;
}

function fieldOf(code: Verified, operation: OperationId, object: SlotId): uint32 | null {
    const write = code.body.row(operation).operation;
    if (!is<Write>(write) || !code.reached(operation)) {
        return null;
    }
    const place = code.body.place(write.place);
    const root = place.root;
    if (!is<Id<Slot>>(root) || !root.same(object) || place.steps.count !== 1) {
        return null;
    }
    const step = code.body.step(code.body.at(place.steps, 0));
    if (!is<FieldStep>(step) || !first(code, operation)) {
        return null;
    }
    return step.position;
}

// Part 24 §3. Look in block order, not in the order of allocation of the operations.
export function construction(
    program: Program,
    code: Verified,
    outline: Outline,
    begin: OperationId,
): Construction | null {
    const open = code.body.row(begin).operation;
    if (!is<Begin>(open) || !code.reached(begin)) {
        return null;
    }
    const fields = program.fieldsOf(open.type);
    if (fields === null) {
        return null;
    }
    const spot = outline.spot(begin);
    const after = spot.position + 1;
    if (outline.size(spot.block) - after <= fields.count) {
        return null;
    }
    const complete = outline.operation(code.body, new Spot(spot.block, after + fields.count));
    const close = code.body.row(complete).operation;
    if (!is<Complete>(close) || !close.object.same(open.result) || !code.reached(complete)) {
        return null;
    }
    let seen = zeros(fields.count);
    let stores = createList<Store>();
    for (let i: uint32 = 0; i < fields.count; i += 1) {
        const id = outline.operation(code.body, new Spot(spot.block, after + i));
        const field = fieldOf(code, id, open.result);
        if (field === null || field >= fields.count || seen.at(field) !== 0) {
            return null;
        }
        seen.replace(field, 1);
        appendRow(stores, new Store(id, field));
    }
    return new Construction(complete, move(stores));
}
