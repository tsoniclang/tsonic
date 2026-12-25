import { Id } from "../../base/identity/id.js";
import { IdList } from "../../base/identity/list.js";
import { Uint32Vector, zeros } from "../../base/identity/uint32-vector.js";
import type { Body } from "../../core/bodies/body.js";
import { Begin } from "../../core/operations/build.js";
import { Scope } from "../../core/operations/control.js";
import { filled } from "../../core/bodies/fillers.js";
import { partSlots } from "../../core/bodies/inputs.js";
import type { ScopeId } from "../../core/storage/marks.js";
import type { OperationRow } from "../../core/operations/operation.js";
import { Origin, roleClosing } from "../../core/storage/origin.js";
import type { Parts } from "../../core/operations/parts.js";
import { CaptureSlot, isResult, isTemporary, Slot, type SlotId } from "../../core/storage/slot.js";
import { type borrow, Error, is, type mut, type uint32 } from "../../platform/core.js";
import { appendRow, createList, editRow, type List, rowAt } from "../../platform/list.js";
import { dutyNothing } from "./evidence.js";
import type { Subject, SubjectId, Subjects } from "./subjects.js";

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
        this.operations = zeros(scopes);
        this.ranks = zeros(body.rows.slots.count());
        this.fillers = zeros(body.rows.slots.count());
        this.builds = false;
        for (let scope: uint32 = 0; scope < scopes; scope += 1) {
            appendRow(this.slots, new IdList<Subject>());
            appendRow(this.owners, new IdList<Subject>());
        }
        this.temporaries(body, subjects);
        this.named(body, subjects);
    }

    // The last fill of a slot is the first one seen here. Its operation also gives the release order of temporaries.
    private temporaries(this: mut<Scopes>, body: Body, subjects: Subjects): void {
        for (let row = body.rows.operations.count(); row > 0; row -= 1) {
            const operation = body.rows.operations.at(new Id<OperationRow>(row - 1)).operation;
            if (is<Scope>(operation)) this.operations.replace(operation.mark.position, row);
            if (is<Begin>(operation) && isResult(body.rows.slots.at(operation.result))) this.builds = true;
            if (is<Parts>(operation)) {
                const slots = partSlots(body.rows, operation);
                for (let position = slots.count(); position > 0; position -= 1) {
                    this.fill(body, subjects, slots.at(position - 1), row);
                }
            } else {
                const slot = filled(body.rows, operation);
                if (slot !== null) this.fill(body, subjects, slot, row);
            }
        }
    }

    private fill(this: mut<Scopes>, body: Body, subjects: Subjects, slot: SlotId, row: uint32): void {
        if (this.fillers.at(slot.position) !== 0) return;
        this.fillers.replace(slot.position, row);
        const known = body.rows.slots.at(slot);
        if (!isTemporary(known)) return;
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
        const end = this.end(scope);
        if (end === null) throw new Error("Scope without an operation");
        return new Origin(body.rows.operations.at(end).origin.node, roleClosing);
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
