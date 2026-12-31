import { Id } from "../../base/identity/id.js";
import { IdList } from "../../base/identity/list.js";
import { Uint32Vector, zeros } from "../../base/identity/uint32-vector.js";
import type { Body } from "../../core/bodies/body.js";
import { StatementRef } from "../../core/bodies/structure.js";
import { Begin } from "../../core/operations/build.js";
import { Scope } from "../../core/operations/control.js";
import { filled } from "../../core/bodies/fillers.js";
import { partSlots } from "../../core/bodies/inputs.js";
import { rootScope, type ScopeId } from "../../core/storage/marks.js";
import type { OperationRow } from "../../core/operations/operation.js";
import { Origin, roleClosing } from "../../core/storage/origin.js";
import type { Parts } from "../../core/operations/parts.js";
import { CaptureSlot, isResult, isTemporary, Slot, type SlotId } from "../../core/storage/slot.js";
import { Error, is, type borrow, type mut, type uint32 } from "../../platform/core.js";
import { dutyNothing } from "./evidence.js";
import type { Subject, SubjectId, Subjects } from "./subjects.js";

// The slots of each scope. None of this depends on the path.
export class Scopes {
    // All slots, and those with a release. Both in the order of release.
    private slots: IdList<Subject>;
    private ends: Uint32Vector;
    private owners: IdList<Subject>;
    private ownerEnds: Uint32Vector;
    // The position of each slot among all slots of its scope.
    private ranks: Uint32Vector;
    // One more than the `Scope` operation of each scope, or zero for the root.
    private operations: Uint32Vector;
    // One more than the last operation that fills each slot, or zero.
    private fillers: Uint32Vector;
    // The result is an object that this body builds.
    builds: boolean;
    receiver: SlotId | null;

    constructor(body: Body, subjects: Subjects, consuming: boolean) {
        const scopes = body.rows.scopes.count();
        this.slots = new IdList<Subject>();
        this.ends = zeros(scopes);
        this.owners = new IdList<Subject>();
        this.ownerEnds = new Uint32Vector(scopes);
        this.operations = zeros(scopes);
        this.ranks = zeros(body.rows.slots.count());
        this.fillers = zeros(body.rows.slots.count());
        this.builds = false;
        this.receiver = null;
        // Start each run at its first slot. Each insertion advances it to the next free position.
        for (let position: uint32 = 0; position < body.rows.slots.count(); position += 1) {
            const id = new Id<Slot>(position);
            const scope = body.rows.slots.at(id).scope.position;
            const count = this.ends.at(scope);
            this.ends.replace(scope, count + 1);
            this.slots.append(subjects.slot(id));
        }
        let first: uint32 = 0;
        for (let scope: uint32 = 0; scope < scopes; scope += 1) {
            const count = this.ends.at(scope);
            this.ends.replace(scope, first);
            first += count;
        }
        this.temporaries(body, subjects);
        this.named(body, subjects);
        this.checkBoundaries(body);
        for (let scope: uint32 = 0; scope < scopes; scope += 1) {
            const start = before(this.ends, scope);
            for (let at = start; at < this.ends.at(scope); at += 1) {
                const subject = this.slots.at(at);
                this.ranks.replace(subject.position, at - start);
                if (subjects.duty(subject).same(dutyNothing)) {
                    continue;
                }
                if (consuming || !is<CaptureSlot>(body.rows.slots.at(new Id<Slot>(subject.position)).role)) {
                    this.owners.append(subject);
                }
            }
            this.ownerEnds.append(this.owners.count());
        }
    }

    // The root and an empty block each have a rank run. Only the root
    // lacks an operation. A missing boundary must not impersonate it.
    private checkBoundaries(body: Body): void {
        for (let scope: uint32 = 0; scope < body.rows.scopes.count(); scope += 1) {
            if ((this.operations.at(scope) === 0) !== (scope === rootScope().position)) {
                throw new Error("Scope has no unique boundary");
            }
        }
        if (this.ends.count() === 0 || this.ends.at(this.ends.count() - 1) !== this.slots.count()) {
            throw new Error("Incomplete scope rank runs");
        }
    }

    // The last fill of a slot is the first one seen here. Its operation also gives the release order of temporaries.
    private temporaries(this: mut<Scopes>, body: Body, subjects: Subjects): void {
        for (let row = body.rows.operations.count(); row > 0; row -= 1) {
            const instruction: borrow<OperationRow> = body.rows.operations.at(new Id<OperationRow>(row - 1));
            const operation = instruction.operation;
            if (is<Scope>(operation)) {
                if (this.operations.at(operation.mark.position) !== 0) {
                    throw new Error("Repeated scope boundary");
                }
                this.operations.replace(operation.mark.position, row);
            }
            if (is<Begin>(operation) && isResult(body.rows.slots.at(operation.result))) {
                this.builds = true;
                const tree = body.structure();
                const node = tree.link(new Id<OperationRow>(row - 1)).point.node;
                if (is<StatementRef>(node) && node.position === tree.root.position) {
                    this.receiver = operation.result;
                }
            }
            if (is<Parts>(operation)) {
                const slots = partSlots(body.rows, operation);
                for (let position = slots.count(); position > 0; position -= 1) {
                    this.fill(body, subjects, slots.at(position - 1), row);
                }
            } else {
                const slot = filled(body.rows, instruction.operation);
                if (slot !== null) {
                    this.fill(body, subjects, slot, row);
                }
            }
        }
    }

    private fill(this: mut<Scopes>, body: Body, subjects: Subjects, slot: SlotId, row: uint32): void {
        if (this.fillers.at(slot.position) !== 0) {
            return;
        }
        this.fillers.replace(slot.position, row);
        const known = body.rows.slots.at(slot);
        if (!isTemporary(known)) {
            return;
        }
        this.list(known.scope, subjects.slot(slot));
    }

    // The one that was declared last comes first.
    private named(this: mut<Scopes>, body: Body, subjects: Subjects): void {
        for (let position = body.rows.slots.count(); position > 0; position -= 1) {
            const id = new Id<Slot>(position - 1);
            const slot = body.rows.slots.at(id);
            // A temporary that nothing fills holds nothing.
            if (isTemporary(slot) && this.fillers.at(id.position) !== 0) {
                continue;
            }
            this.list(slot.scope, subjects.slot(id));
        }
    }

    private list(this: mut<Scopes>, scope: ScopeId, slot: SubjectId): void {
        const at = this.ends.at(scope.position);
        this.slots.replace(at, slot);
        this.ends.replace(scope.position, at + 1);
    }

    count(scope: ScopeId): uint32 {
        return this.ends.at(scope.position) - before(this.ends, scope.position);
    }
    at(scope: ScopeId, rank: uint32): SubjectId {
        return this.slots.at(before(this.ends, scope.position) + rank);
    }
    ownerCount(scope: ScopeId): uint32 {
        return this.ownerEnds.at(scope.position) - before(this.ownerEnds, scope.position);
    }
    owner(scope: ScopeId, rank: uint32): SubjectId {
        return this.owners.at(before(this.ownerEnds, scope.position) + rank);
    }

    rank(slot: SlotId): uint32 {
        return this.ranks.at(slot.position);
    }

    // The operation of the scope, which comes after everything in it. Null for the root.
    end(scope: ScopeId): Id<OperationRow> | null {
        const entry = this.operations.at(scope.position);
        return entry === 0 ? null : new Id<OperationRow>(entry - 1);
    }

    // The closing brace of the block. The root scope is left only by operations of its own.
    closing(body: Body, scope: ScopeId): Origin {
        const end = this.end(scope);
        if (end === null) {
            throw new Error("Scope without an operation");
        }
        return new Origin(body.rows.operations.at(end).origin.node, roleClosing);
    }

    filler(slot: SlotId): Id<OperationRow> | null {
        const entry = this.fillers.at(slot.position);
        return entry === 0 ? null : new Id<OperationRow>(entry - 1);
    }
}

function before(ends: Uint32Vector, scope: uint32): uint32 {
    return scope === 0 ? 0 : ends.at(scope - 1);
}
