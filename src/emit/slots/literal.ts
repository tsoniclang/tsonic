import { Id } from "@base/identity/id";
import { IdList } from "@base/identity/list";
import { Uint32Vector, zeros } from "@base/identity/uint32-vector";
import { Begin, Complete } from "@core/operations/build";
import { Leave, ReturnExit } from "@core/operations/control";
import type { Operation, OperationId, OperationRow } from "@core/operations/operation";
import { FieldStep, type PlaceId } from "@core/storage/place";
import { ActionReads, replaces } from "./actions.js";
import type { Slot, SlotId } from "@core/storage/slot";
import { Write } from "@core/operations/transfer";
import type { Verified } from "@core/bodies/verified";
import { inputSlot } from "../../layout/model/input.js";
import { type borrow, is, type mut, type uint32 } from "@platform/core";
import { written } from "@program/rows/order";
import { slotRoot } from "../../layout/model/place.js";
import type { Levels } from "./levels.js";
import type { Source } from "../frame/source.js";

// The object whose construction ends with the operation, or null. A return ends the one of a constructor. In another
// function it gives the result, which nothing builds.
export function finished(operation: Operation): SlotId | null {
    if (is<Complete>(operation)) return operation.object;
    if (!is<Leave>(operation)) return null;
    const exit = operation.exit;
    return is<ReturnExit>(exit) ? exit.value : null;
}

// Finds the objects that are written as one literal: `Begin`, a single write of each field, and the end.
export class Literals {
    // By operation: is it one of the operations that build a literal.
    private parts: Uint32Vector;
    // By slot while its object is built: one more than the last operation of it, or zero.
    private last: Uint32Vector;
    // By slot: how many fields are written, and how many the class has.
    private done: Uint32Vector;
    private fields: Uint32Vector;
    // By operation: one more than the operation of the same object before it.
    private prior: Uint32Vector;
    // The objects that are built now, the innermost one last. Their parts cannot be mixed.
    private open: IdList<Slot>;

    constructor(source: Source, needs: ActionReads, levels: Levels) {
        const code: borrow<Verified> = source.code;
        const slots = code.body.slotCount();
        const allOperations = code.body.operationCount();
        this.parts = zeros(allOperations);
        this.prior = zeros(allOperations);
        this.last = zeros(slots);
        this.done = zeros(slots);
        this.fields = zeros(slots);
        this.open = new IdList<Slot>();
        const order = written(code.body, code.body.root);
        for (let position: uint32 = 0; position < order.count(); position += 1) {
            const id = order.at(position);
            const operation = code.body.row(id).operation;
            if (is<Begin>(operation)) {
                this.begin(id, operation, source.layout.shapes.object(operation.type).fields.count);
                continue;
            }
            const kept = this.continued(code, id);
            if (kept !== null && !is<Write>(operation)) this.complete(source, levels, id, kept);
            const inputs = code.uses(id);
            for (let input: uint32 = 0; input < inputs.count; input += 1) {
                const slot = inputSlot(code, code.use(code.at(inputs, input)));
                if (slot === null) continue;
                if (kept === null || !slot.same(kept)) this.last.replace(slot.position, 0);
            }
            this.stop(needs, id);
        }
    }

    // Whether the operation is part of a literal.
    has(id: OperationId): boolean { return this.parts.at(id.position) !== 0; }

    // For reordered records only, walk back from the end through the field writes.
    reordered(end: OperationId): boolean { return this.parts.at(end.position) === 2; }
    previous(id: OperationId): OperationId { return new Id<OperationRow>(this.prior.at(id.position) - 1); }

    // The objects that a release needs at this operation are no literals.
    private stop(this: mut<Literals>, needs: ActionReads, id: OperationId): void {
        for (let position = this.open.count(); position > 0; position -= 1) {
            const slot = this.open.at(position - 1);
            if (this.last.at(slot.position) !== 0 && needs.at(id, slot)) this.last.replace(slot.position, 0);
        }
        while (this.open.count() !== 0 && this.last.at(this.open.at(this.open.count() - 1).position) === 0) this.open.pop();
    }

    private begin(this: mut<Literals>, id: OperationId, operation: Begin, fields: uint32): void {
        const slot = operation.result.position;
        this.open.append(operation.result);
        this.last.replace(slot, fields === 0 ? 0 : id.position + 1);
        this.done.replace(slot, 0);
        this.fields.replace(slot, fields);
    }

    // The object that this operation goes on building, or null.
    private continued(this: mut<Literals>, code: Verified, id: OperationId): SlotId | null {
        const operation = code.body.row(id).operation;
        const object = is<Write>(operation) ? this.written(code, id, operation) : finished(operation);
        if (object === null) return null;
        const last = this.last.at(object.position);
        if (last === 0) return null;
        while (!this.open.at(this.open.count() - 1).same(object)) {
            const inner = this.open.pop();
            this.last.replace(inner.position, 0);
        }
        this.prior.replace(id.position, last);
        this.last.replace(object.position, id.position + 1);
        return object;
    }

    // The object if this is the write of its next field.
    private written(this: mut<Literals>, code: Verified, id: OperationId, operation: Write): SlotId | null {
        const place = code.body.place(operation.place);
        const root = slotRoot(place);
        if (place.steps.count !== 1 || replaces(code, id)) return null;
        const step = code.body.step(code.body.at(place.steps, 0));
        const next = this.done.at(root.position);
        if (!is<FieldStep>(step) || step.position >= this.fields.at(root.position) || this.last.at(root.position) === 0) return null;
        this.done.replace(root.position, next + 1);
        return root;
    }

    // A name that a write inside a `try` gives to a value is not visible outside of it.
    private complete(this: mut<Literals>, source: Source, levels: Levels, id: OperationId, object: SlotId): void {
        const code: borrow<Verified> = source.code;
        this.last.replace(object.position, 0);
        if (this.done.at(object.position) !== this.fields.at(object.position) || levels.guardedAt(id)) return;
        const block = levels.operation(id).block;
        const record = source.layout.shapes.object(source.slot(object).type).form === null;
        let remaining = this.fields.at(object.position);
        let seen = zeros(record ? remaining : 0);
        let moved = false;
        for (let part = this.prior.at(id.position); part !== 0; part = this.prior.at(part - 1)) {
            const inside = levels.operation(new Id<OperationRow>(part - 1)).block;
            // `Begin` writes nothing, so a `try` can end after it.
            const begins = this.prior.at(part - 1) === 0;
            if (!levels.opens(inside, block) && !(begins && levels.opens(block, inside))) return;
            if (begins) continue;
            const write = code.body.row(new Id<OperationRow>(part - 1)).operation;
            if (!is<Write>(write)) return;
            const place = code.body.place(write.place);
            const field = code.body.step(code.body.at(place.steps, 0));
            if (!is<FieldStep>(field)) return;
            remaining -= 1;
            if (record) {
                if (seen.at(field.position) !== 0) return;
                seen.replace(field.position, 1);
                if (field.position !== remaining) moved = true;
            } else if (field.position !== remaining) return;
        }
        for (let part = id.position + 1; part !== 0; part = this.prior.at(part - 1)) this.parts.replace(part - 1, 1);
        if (moved) this.parts.replace(id.position, 2);
    }
}
