import { Id } from "../../base/identity/id.js";
import { IdList } from "../../base/identity/list.js";
import { noMembers, type SetId } from "../../base/identity/sets.js";
import type { Body } from "../../core/bodies/body.js";
import { Protect } from "../../core/operations/control.js";
import type { Edge } from "../../core/bodies/edge.js";
import { rootScope, type ScopeId, type ScopeMark } from "../../core/storage/marks.js";
import type { OperationId, OperationRow } from "../../core/operations/operation.js";
import { Slot, type SlotId } from "../../core/storage/slot.js";
import type { Region } from "../../flow/regions.js";
import { type borrow, is, move, type mut, type uint32 } from "../../platform/core.js";
import { appendRow, createList, type List, rowAt } from "../../platform/list.js";
import { Ledger } from "../places/access.js";
import { Blame } from "./blame.js";
import type { Course } from "../effects/course.js";
import type { Evidence } from "../state/evidence.js";
import { givenBy, returnOf, Returns } from "../state/returns.js";
import type { Scopes } from "../state/scopes.js";
import type { Subject } from "../state/subjects.js";
import type { Lending } from "../state/supports.js";

// Whether the release of a slot can use a loan. Only a function or an interface value itself knows what it owns.
function cleans(slot: Slot, evidence: Evidence): boolean {
    if (!slot.content.owned()) return false;
    for (let position: uint32 = 0; position < evidence.loanCount(slot.type); position += 1) {
        const loan = evidence.loan(slot.type, position);
        if (loan.cleanup || loan.access.owned()) return true;
    }
    return false;
}

// Those of the slots whose release can use a loan.
function cleaning(body: Body, evidence: Evidence, slots: IdList<Subject>): IdList<Slot> {
    let result = new IdList<Slot>();
    for (let position: uint32 = 0; position < slots.count(); position += 1) {
        const slot = new Id<Slot>(slots.at(position).position);
        if (cleans(body.rows.slots.at(slot), evidence)) result.append(slot);
    }
    return move(result);
}

function guards(body: Body): boolean {
    for (let row: uint32 = 0; row < body.rows.operations.count(); row += 1) {
        if (is<Protect>(body.rows.operations.at(new Id<OperationRow>(row)).operation)) return true;
    }
    return false;
}

// What the end of a scope, and a return that waits, do to the loans.
export class Closing {
    private readonly body: borrow<Body, course>;
    private readonly scopes: borrow<Scopes, scopes>;
    // The slots of each scope whose release uses loans, in the order of release.
    private hooks: List<IdList<Slot>>;
    private hooked: boolean;
    // Something can happen between a return and the end of the body. Then the return that waits is known.
    private readonly guarded: boolean;
    private waiting: Returns;

    constructor(course: Course, scopes: Scopes) {
        const body: borrow<Body> = course.body;
        this.body = body;
        this.scopes = scopes;
        this.hooks = createList<IdList<Slot>>();
        this.hooked = false;
        this.guarded = guards(body);
        this.waiting = new Returns(body);
        for (let position: uint32 = 0; position < body.rows.scopes.count(); position += 1) {
            const found = cleaning(body, course.evidence, scopes.all(new Id<ScopeMark>(position)));
            if (found.count() !== 0) this.hooked = true;
            appendRow(this.hooks, move(found));
        }
    }

    // Whether an edge out of a scope can use a loan.
    asked(): boolean { return this.guarded || this.hooked; }

    // The slots end one after the other. The hook of an owner is the last use of its loans. False if no hook uses one.
    leave(ledger: mut<Ledger>, blame: mut<Blame>, held: Lending, scope: ScopeId, edge: Edge): boolean {
        // The caller owns this one.
        const result = givenBy(this.body, edge);
        if (this.guarded && result !== null && scope.same(rootScope())) blame.waited(ledger, held, result, edge.operation);
        if (!this.hooked) return false;
        blame.endings.leave(scope, edge);
        const count = rowAt(this.hooks, scope.position).count();
        ledger.work += count;
        for (let position: uint32 = 0; position < count; position += 1) {
            const slot = rowAt(this.hooks, scope.position).at(position);
            if (result !== null && slot.same(result)) continue;
            blame.endings.until(this.scopes.rank(slot));
            const region = ledger.storage.slot(slot);
            const cells = ledger.cleaned(held, region, this.body.rows.slots.at(slot).type);
            blame.release(ledger, held, slot, cells, edge);
        }
        blame.endings.done();
        return true;
    }

    // The value of a return waits in the slot.
    wait(this: mut<Closing>, slot: SlotId, source: OperationId): void { this.waiting.wait(slot, source); }

    // The result was needed up to this point. False if none waits.
    abandon(ledger: mut<Ledger>, blame: mut<Blame>, held: mut<Lending>, slot: SlotId): boolean {
        const returned = this.waiting.of(slot);
        if (returned === null || this.scopes.builds) return false;
        blame.waited(ledger, held, slot, returned);
        const cells = ledger.storage.ofSlot(slot);
        ledger.clear(held, cells);
        return true;
    }

    // The release of the result is the last use of its loans.
    lose(ledger: mut<Ledger>, blame: mut<Blame>, held: mut<Lending>, slot: SlotId, edge: Edge): void {
        if (this.scopes.builds) return;
        const type = this.body.rows.slots.at(slot).type;
        const region = ledger.storage.slot(slot);
        const cells = ledger.cleaned(held, region, type);
        blame.release(ledger, held, slot, cells, edge);
        const all = ledger.storage.ofSlot(slot);
        ledger.clear(held, all);
    }

    // The result of a return can come from a local loan. The end of its scope does not break it, because the result can depend
    // only on what the caller has lent.
    private outliving(ledger: mut<Ledger>, operation: OperationId): SetId<Region> {
        let kept = noMembers<Region>();
        const exit = returnOf(this.body, operation);
        const result: SlotId | null = exit === null ? null : exit.value;
        if (result === null) return kept;
        const cells = ledger.storage.ofSlot(result);
        for (let position: uint32 = 0; position < cells.count(); position += 1) {
            kept = ledger.supports.cells.add(kept, cells.at(position));
        }
        return kept;
    }

    // What is still lent from the scope is broken.
    quit(ledger: mut<Ledger>, held: mut<Lending>, scope: ScopeId, operation: OperationId): void {
        const kept = this.outliving(ledger, operation);
        ledger.part(held, scope, kept);
    }

    // The slots of the scope hold nothing any more.
    empty(ledger: mut<Ledger>, held: mut<Lending>, scope: ScopeId): void {
        const count = this.scopes.all(scope).count();
        for (let position: uint32 = 0; position < count; position += 1) {
            const slot = this.scopes.all(scope).at(position).position;
            ledger.work += 1;
            for (let cell = ledger.storage.first(slot); cell !== null; cell = ledger.storage.after(cell)) {
                held.set(cell, null);
                ledger.work += 1;
            }
        }
    }
}
