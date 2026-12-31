import type { Crossings } from "../effects/crossings.js";
import { issueSUSPEND03 } from "../../diagnostics/codes.js";
import { part, suspend } from "../places/conflicts.js";
import { endUses } from "../places/uses.js";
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
import { type borrow, type ImplicitlyCopyable, is, type mut, type uint32 } from "../../platform/core.js";
import { Uint32Vector } from "../../base/identity/uint32-vector.js";
import { Ledger } from "../places/access.js";
import { Blame } from "./blame.js";
import type { Course } from "../effects/course.js";
import type { Evidence } from "../state/evidence.js";
import { givenBy, returnOf, Returns } from "../state/returns.js";
import type { Scopes } from "../state/scopes.js";
import type { Lending } from "../state/supports.js";

// Whether the release of a slot can use a loan. Only a function or an interface value itself knows what it owns.
function cleans(slot: Slot, evidence: Evidence): boolean {
    if (!slot.content.owned()) {
        return false;
    }
    for (let position: uint32 = 0; position < evidence.loanCount(slot.type); position += 1) {
        const loan = evidence.loan(slot.type, position);
        if (loan.cleanup || loan.access.owned()) {
            return true;
        }
    }
    return false;
}

function guards(body: Body): boolean {
    for (let row: uint32 = 0; row < body.rows.operations.count(); row += 1) {
        if (is<Protect>(body.rows.operations.at(new Id<OperationRow>(row)).operation)) {
            return true;
        }
    }
    return false;
}

export class ScopeExit implements ImplicitlyCopyable {
    readonly scope: ScopeId;
    readonly edge: Edge;

    constructor(scope: ScopeId, edge: Edge) {
        this.scope = scope;
        this.edge = edge;
    }
}

// What the end of a scope, and a return that waits, do to the loans.
export class Closing {
    private readonly body: borrow<Body, course>;
    private readonly scopes: borrow<Scopes, scopes>;
    // The slots of each scope whose release uses loans, in the order of release.
    private hooks: IdList<Slot>;
    private ends: Uint32Vector;
    // Something can happen between a return and the end of the body. Then the return that waits is known.
    private readonly guarded: boolean;
    private waiting: Returns;

    constructor(course: Course, scopes: Scopes) {
        const body: borrow<Body> = course.body;
        this.body = body;
        this.scopes = scopes;
        this.hooks = new IdList<Slot>();
        this.ends = new Uint32Vector(body.rows.scopes.count());
        this.guarded = guards(body);
        this.waiting = new Returns(body);
        for (let position: uint32 = 0; position < body.rows.scopes.count(); position += 1) {
            const scope = new Id<ScopeMark>(position);
            const count = scopes.count(scope);
            for (let rank: uint32 = 0; rank < count; rank += 1) {
                const slot = new Id<Slot>(scopes.at(scope, rank).position);
                if (cleans(body.rows.slots.at(slot), course.evidence)) {
                    this.hooks.append(slot);
                }
            }
            this.ends.append(this.hooks.count());
        }
    }

    // Whether an edge out of a scope can use a loan.
    asked(): boolean {
        return this.guarded || this.hooks.count() !== 0;
    }

    // No hook acquires a new lender. Cross at the first possible wait before checking
    // the remaining hooks, including a return that is still waiting for delivery.
    leave(
        ledger: mut<Ledger>,
        blame: mut<Blame>,
        held: mut<Lending>,
        exit: ScopeExit,
        crossings: mut<Crossings>,
    ): boolean {
        const scope = exit.scope;
        const edge = exit.edge;
        const result = givenBy(this.body, edge);
        const waits = ledger.records.hasEndWait();
        if (!waits && this.hooks.count() === 0 && !this.guarded) {
            return false;
        }
        let before = ledger.records.waitRank(ledger.point, scope);
        if (before !== null) {
            ledger.begin(edge.operation);
        }
        blame.endings.leave(scope, edge, this.scopes.end(scope));
        const first: uint32 = scope.position === 0 ? 0 : this.ends.at(scope.position - 1);
        const end = this.ends.at(scope.position);
        ledger.work += end - first;
        // Include the boundary after the last hook, even in a scope without a hook.
        for (let position = first; ; position += 1) {
            const slot = position === end ? null : this.hooks.at(position);
            const rank = slot === null ? this.scopes.count(scope) : this.scopes.rank(slot);
            if (before !== null && rank >= before) {
                blame.endings.until(before);
                suspend(ledger, held, crossings, blame.endings);
                blame.certain(ledger, issueSUSPEND03, edge.operation);
                before = null;
            }
            if (slot === null) {
                break;
            }
            if (result !== null && slot.same(result)) {
                continue;
            }
            blame.endings.until(rank);
            const region = ledger.storage.slot(slot);
            const cells = ledger.cleaned(held, region, this.body.rows.slots.at(slot).type);
            endUses(ledger, held, slot, cells);
            blame.release(ledger, held, slot, cells, edge);
        }
        blame.endings.done();
        if ((this.guarded || waits) && result !== null && scope.same(rootScope())) {
            blame.waited(ledger, held, result, edge.operation);
        }
        return true;
    }

    // The value of a return waits in the slot.
    wait(this: mut<Closing>, slot: SlotId, source: OperationId): void {
        this.waiting.wait(slot, source);
    }

    // The result was needed up to this point. False if none waits.
    abandon(ledger: mut<Ledger>, blame: mut<Blame>, held: mut<Lending>, slot: SlotId): boolean {
        const returned = this.waiting.of(slot);
        if (returned === null || this.scopes.builds) {
            return false;
        }
        blame.waited(ledger, held, slot, returned);
        const cells = ledger.storage.ofSlot(slot);
        endUses(ledger, held, slot, cells);
        ledger.clear(held, cells);
        return true;
    }

    // The release of the result is the last use of its loans.
    lose(ledger: mut<Ledger>, blame: mut<Blame>, held: mut<Lending>, slot: SlotId, edge: Edge): void {
        if (this.scopes.builds) {
            return;
        }
        const type = this.body.rows.slots.at(slot).type;
        const region = ledger.storage.slot(slot);
        const cells = ledger.cleaned(held, region, type);
        endUses(ledger, held, slot, cells);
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
        if (result === null) {
            return kept;
        }
        const cells = ledger.storage.ofSlot(result);
        for (let position: uint32 = 0; position < cells.count(); position += 1) {
            kept = ledger.supports.cells.add(kept, cells.at(position));
        }
        return kept;
    }

    // What is still lent from the scope is broken.
    quit(ledger: mut<Ledger>, held: mut<Lending>, scope: ScopeId, operation: OperationId): void {
        const kept = this.outliving(ledger, operation);
        part(ledger, held, scope, kept);
    }

    // The slots of the scope hold nothing any more.
    empty(ledger: mut<Ledger>, held: mut<Lending>, scope: ScopeId): void {
        const count = this.scopes.count(scope);
        for (let position: uint32 = 0; position < count; position += 1) {
            const slot = this.scopes.at(scope, position).position;
            ledger.work += 1;
            for (let cell = ledger.storage.first(slot); cell !== null; cell = ledger.storage.after(cell)) {
                held.set(cell, null);
                ledger.work += 1;
            }
        }
    }
}
