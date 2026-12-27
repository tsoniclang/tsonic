import { Id } from "@base/identity/id";
import { IdList } from "@base/identity/list";
import { Uint32Vector, zeros } from "@base/identity/uint32-vector";
import { Begin, Complete } from "@core/operations/build";
import { Leave, ReturnExit } from "@core/operations/control";
import type { Operation, OperationId, OperationRow } from "@core/operations/operation";
import { FieldStep, type PlaceId } from "@core/storage/place";
import { Release, type ReleaseStep } from "@core/bodies/release";
import type { Slot, SlotId } from "@core/storage/slot";
import { Write } from "@core/operations/transfer";
import type { Verified } from "@core/bodies/verified";
import { Inputs } from "@core/bodies/inputs";
import { type borrow, is, type mut, type uint32 } from "@platform/core";
import { written } from "@program/rows/order";
import { slotRoot } from "../../layout/model/place.js";
import type { Exits } from "@program/targets/exits";
import type { Levels } from "./levels.js";
import type { Outline } from "@program/rows/outline";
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

    constructor(source: Source, outline: Outline, exits: Exits, levels: Levels) {
        const code: borrow<Verified> = source.code;
        const slots = code.body.rows.slots.count();
        const allOperations = code.body.rows.operations.count();
        this.parts = zeros(allOperations);
        this.prior = zeros(allOperations);
        this.last = zeros(slots);
        this.done = zeros(slots);
        this.fields = zeros(slots);
        this.open = new IdList<Slot>();
        const needs = new Needs(source, exits);
        const order = written(code.body.rows, code.body.root);
        let inputs = new Inputs();
        for (let position: uint32 = 0; position < order.count(); position += 1) {
            const id = order.at(position);
            const operation = code.body.rows.operations.at(id).operation;
            if (is<Begin>(operation)) {
                this.begin(id, operation, source.layout.shapes.object(operation.type).fields.count);
                continue;
            }
            const kept = this.continued(code, id);
            if (kept !== null && !is<Write>(operation)) this.complete(source, levels, outline, id, kept);
            inputs.read(code.body.rows, operation);
            for (let input: uint32 = 0; input < inputs.count(); input += 1) {
                const slot = inputs.at(input).slot;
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
    private stop(this: mut<Literals>, needs: Needs, id: OperationId): void {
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
        const operation = code.body.rows.operations.at(id).operation;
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
        const place = code.body.rows.places.at(operation.place);
        const root = slotRoot(place);
        if (place.steps.count !== 1 || code.facts.operations.at(id).previous !== null) return null;
        const step = code.body.rows.steps.at(code.body.rows.pool.at(place.steps, 0));
        const next = this.done.at(root.position);
        if (!is<FieldStep>(step) || step.position >= this.fields.at(root.position) || this.last.at(root.position) === 0) return null;
        this.done.replace(root.position, next + 1);
        return root;
    }

    // A name that a write inside a `try` gives to a value is not visible outside of it.
    private complete(this: mut<Literals>, source: Source, levels: Levels, outline: Outline, id: OperationId, object: SlotId): void {
        const code: borrow<Verified> = source.code;
        this.last.replace(object.position, 0);
        if (this.done.at(object.position) !== this.fields.at(object.position) || outline.finalized(code.body.rows, id)) return;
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
            const write = code.body.rows.operations.at(new Id<OperationRow>(part - 1)).operation;
            if (!is<Write>(write)) return;
            const place = code.body.rows.places.at(write.place);
            const field = code.body.rows.steps.at(code.body.rows.pool.at(place.steps, 0));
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

// Which slots the releases of an operation need.
class Needs {
    private readonly source: borrow<Source, source>;
    private readonly exits: borrow<Exits, exits>;
    // By slot one more than its first row, or zero. A row is a list whose first step needs the slot, and the next row.
    private heads: Uint32Vector;
    private lists: Uint32Vector;
    private rest: Uint32Vector;

    constructor(source: Source, exits: Exits) {
        this.source = source;
        this.exits = exits;
        this.heads = zeros(source.code.body.rows.slots.count());
        this.lists = new Uint32Vector(0xffff_ffff);
        this.rest = new Uint32Vector(0xffff_ffff);
        for (let list: uint32 = 1; list < source.releases.lists(); list += 1) this.step(source, list, source.releases.first(list));
    }

    private step(this: mut<Needs>, source: Source, list: uint32, id: Id<ReleaseStep>): void {
        const step = source.code.facts.releases.at(id);
        if (is<Release>(step)) {
            this.place(source, list, step.place);
            return;
        }
        for (let at = source.releases.of(step.first); at !== 0; at = source.releases.rest(at)) this.step(source, list, source.releases.first(at));
        for (let at = source.releases.of(step.second); at !== 0; at = source.releases.rest(at)) this.step(source, list, source.releases.first(at));
    }

    private place(this: mut<Needs>, source: Source, list: uint32, place: PlaceId): void {
        const root = slotRoot(source.place(place));
        const next = this.heads.at(root.position);
        this.lists.append(list);
        this.rest.append(next);
        this.heads.replace(root.position, this.lists.count());
    }

    // Whether an exit of the operation releases something of the slot.
    at(id: OperationId, slot: SlotId): boolean {
        for (let exit = this.exits.first(id); exit !== null; exit = this.exits.after(exit)) {
            const list = this.source.releases.of(this.source.code.facts.exits.at(exit).releases);
            for (let row = this.heads.at(slot.position); row !== 0; row = this.rest.at(row - 1)) {
                if (this.source.releases.ends(this.lists.at(row - 1), list)) return true;
            }
        }
        return false;
    }
}
