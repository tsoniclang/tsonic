import { Id } from "../base/id.js";
import { IdList } from "../base/id-list.js";
import { Uint32Vector, zeros } from "../base/uint32-vector.js";
import type { Body } from "../core/body.js";
import { Begin } from "../core/build.js";
import { Scope } from "../core/control.js";
import { resultOf, partSlots } from "../core/inputs.js";
import type { ScopeId } from "../core/marks.js";
import type { OperationRow } from "../core/operation.js";
import { Origin, roleClosing } from "../core/origin.js";
import type { Parts } from "../core/parts.js";
import { CaptureSlot, isResult, Slot, type SlotId, temporarySlot, SlotUse } from "../core/slot.js";
import { Write } from "../core/transfer.js";
import { type borrow, Error, is, type mut, type uint32 } from "../platform/core.js";
import { appendRow, createList, editRow, type List, rowAt } from "../platform/list.js";
import { dutyNothing } from "./evidence.js";
import type { Subject, SubjectId, Subjects } from "./subjects.js";

// The operation fills the slots of its parts.
const parts: uint32 = 0xffff_ffff;

// The slot that an operation writes as a whole.
export function filled(body: Body, id: Id<OperationRow>): SlotId | null {
    const operation = body.rows.operations.at(id).operation;
    const result = resultOf(operation);
    if (result !== null || !is<Write>(operation)) return result;
    const place = body.rows.places.at(operation.place);
    const root = place.root;
    return is<Id<Slot>>(root) && place.steps.count === 0 ? root : null;
}

function isTemporary(slot: Slot): boolean {
    const role = slot.role;
    return is<SlotUse>(role) && role.same(temporarySlot);
}

// The slots of each scope. None of this depends on the path.
export class Scopes {
    // All slots, and those with a release. Both in the order of release.
    private slots: List<IdList<Subject>>;
    private owners: List<IdList<Subject>>;
    // The position of each slot among all slots of its scope.
    private ranks: Uint32Vector;
    // One more than the `Scope` operation of each scope, or zero for the root.
    private operations: Uint32Vector;
    // One more than the last operation that fills each slot, or zero.
    private fillers: Uint32Vector;
    // The result is an object that this body builds.
    builds: boolean;

    constructor(body: Body, subjects: Subjects) {
        const scopes = body.rows.scopes.count();
        this.slots = createList<IdList<Subject>>();
        this.owners = createList<IdList<Subject>>();
        this.operations = new Uint32Vector(scopes);
        this.ranks = zeros(body.rows.slots.count());
        this.fillers = new Uint32Vector(body.rows.slots.count());
        this.builds = false;
        for (let scope: uint32 = 0; scope < scopes; scope += 1) {
            appendRow(this.slots, new IdList<Subject>());
            appendRow(this.owners, new IdList<Subject>());
            this.operations.append(0);
        }
        for (let slot: uint32 = 0; slot < body.rows.slots.count(); slot += 1) this.fillers.append(0);
        // One more than the slot that each operation fills, `parts`, or zero.
        let filling = zeros(body.rows.operations.count());
        this.read(body, filling);
        this.temporaries(body, subjects, filling);
        this.named(body, subjects);
    }

    private read(this: mut<Scopes>, body: Body, filling: mut<Uint32Vector>): void {
        for (let row: uint32 = 0; row < body.rows.operations.count(); row += 1) {
            const id = new Id<OperationRow>(row);
            const operation = body.rows.operations.at(id).operation;
            if (is<Scope>(operation)) this.operations.replace(operation.mark.position, row + 1);
            if (is<Begin>(operation) && isResult(body.rows.slots.at(operation.result))) this.builds = true;
            if (is<Parts>(operation)) {
                const slots = partSlots(body.rows, operation);
                for (let position: uint32 = 0; position < slots.count(); position += 1) {
                    this.fillers.replace(slots.at(position).position, row + 1);
                }
                filling.replace(row, parts);
                continue;
            }
            const slot = filled(body, id);
            if (slot === null) continue;
            this.fillers.replace(slot.position, row + 1);
            filling.replace(row, slot.position + 1);
        }
    }

    // The one that was filled last comes first.
    private temporaries(this: mut<Scopes>, body: Body, subjects: Subjects, filling: Uint32Vector): void {
        for (let row = body.rows.operations.count(); row > 0; row -= 1) {
            const entry = filling.at(row - 1);
            if (entry === parts) this.several(body, subjects, new Id<OperationRow>(row - 1));
            else if (entry !== 0) this.temporary(body, subjects, new Id<Slot>(entry - 1), row);
        }
    }

    private several(this: mut<Scopes>, body: Body, subjects: Subjects, id: Id<OperationRow>): void {
        const operation = body.rows.operations.at(id).operation;
        if (!is<Parts>(operation)) throw new Error("Expected an operation with parts");
        const slots = partSlots(body.rows, operation);
        for (let position = slots.count(); position > 0; position -= 1) {
            this.temporary(body, subjects, slots.at(position - 1), id.position + 1);
        }
    }

    // `row` is one more than the operation that fills it.
    private temporary(this: mut<Scopes>, body: Body, subjects: Subjects, slot: SlotId, row: uint32): void {
        const known = body.rows.slots.at(slot);
        if (this.fillers.at(slot.position) !== row || !isTemporary(known)) return;
        this.list(known.scope, subjects.slot(slot));
        this.own(body, slot, subjects);
    }

    // The one that was declared last comes first.
    private named(this: mut<Scopes>, body: Body, subjects: Subjects): void {
        for (let position = body.rows.slots.count(); position > 0; position -= 1) {
            const id = new Id<Slot>(position - 1);
            const slot = body.rows.slots.at(id);
            // A temporary that nothing fills holds nothing.
            if (isTemporary(slot) && this.fillers.at(id.position) !== 0) continue;
            this.list(slot.scope, subjects.slot(id));
            this.own(body, id, subjects);
        }
    }

    private list(this: mut<Scopes>, scope: ScopeId, slot: SubjectId): void {
        this.ranks.replace(slot.position, rowAt(this.slots, scope.position).count());
        appendTo(this.slots, scope, slot);
    }

    private own(this: mut<Scopes>, body: Body, id: SlotId, subjects: Subjects): void {
        const subject = subjects.slot(id);
        if (subjects.duty(subject).same(dutyNothing) || is<CaptureSlot>(body.rows.slots.at(id).role)) return;
        appendTo(this.owners, body.rows.slots.at(id).scope, subject);
    }

    all(scope: ScopeId): borrow<IdList<Subject>, this> { return rowAt(this.slots, scope.position); }
    owning(scope: ScopeId): borrow<IdList<Subject>, this> { return rowAt(this.owners, scope.position); }

    rank(slot: SlotId): uint32 { return this.ranks.at(slot.position); }

    // The operation of the scope, which comes after everything in it. Null for the root.
    end(scope: ScopeId): Id<OperationRow> | null {
        const entry = this.operations.at(scope.position);
        return entry === 0 ? null : new Id<OperationRow>(entry - 1);
    }

    // The closing brace of the block. The root scope is left only by operations of its own.
    closing(body: Body, scope: ScopeId): Origin {
        const entry = this.operations.at(scope.position);
        if (entry === 0) throw new Error("Scope without an operation");
        return new Origin(body.rows.operations.at(new Id<OperationRow>(entry - 1)).origin.node, roleClosing);
    }

    filler(slot: SlotId): Id<OperationRow> | null {
        const entry = this.fillers.at(slot.position);
        return entry === 0 ? null : new Id<OperationRow>(entry - 1);
    }
}

function appendTo(lists: mut<List<IdList<Subject>>>, scope: ScopeId, subject: SubjectId): void {
    let list: mut<IdList<Subject>> = editRow(lists, scope.position);
    list.append(subject);
}
