import { Id } from "../base/id.js";
import { type Uint32Vector, zeros } from "../base/uint32-vector.js";
import type { Body } from "../core/body.js";
import { Not, Test } from "../core/compute.js";
import { Choose } from "../core/control.js";
import type { Operation, OperationId, OperationRow } from "../core/operation.js";
import { type Operand, Place, type PlaceId, TargetStep } from "../core/place.js";
import { Slot, type SlotId } from "../core/slot.js";
import { Borrow, Write } from "../core/transfer.js";
import { type ImplicitlyCopyable, is, type mut, type uint32 } from "../platform/core.js";
import { named } from "./arms.js";
import { dutyFinish, dutyNothing, type Evidence } from "./evidence.js";
import { idle, loose, type StateId } from "./state.js";
import { wholeSlot } from "./suppliers.js";

function answers(body: Body, operand: Operand, answer: SlotId | null): boolean {
    const slot = is<Id<Place>>(operand) ? wholeSlot(body, operand) : null;
    return slot !== null && answer !== null && slot.same(answer);
}

// The slot without a name into which the answer is written.
function kept(body: Body, row: Write, answer: SlotId | null): SlotId | null {
    const value = row.value;
    if (answer === null || !is<Id<Slot>>(value) || !value.same(answer)) return null;
    const slot = wholeSlot(body, row.place);
    return slot === null || body.rows.slots.at(slot).name !== null ? null : slot;
}

// Whether the place is what this loan refers to.
function behind(body: Body, id: PlaceId, loan: SlotId): boolean {
    const place = body.rows.places.at(id);
    const root = place.root;
    if (!is<Id<Slot>>(root) || place.steps.count !== 1 || !root.same(loan)) return false;
    return is<TargetStep>(body.rows.steps.at(body.rows.pool.at(place.steps, 0)));
}

// The place that a test has asked about, and the state of a value in the arms that are left.
export class Found implements ImplicitlyCopyable {
    readonly place: PlaceId;
    readonly state: StateId;

    constructor(place: PlaceId, state: StateId) {
        this.place = place;
        this.state = state;
    }
}

// What the arms of a union can need that a test leaves in one arm of a choice. The test and the choice follow each other
// directly, so nothing changes the owner in between.
export class Idleness {
    private loan: Borrow | null;
    private test: OperationId | null;
    private place: PlaceId | null;
    // The slot with the answer of the test, or with the opposite of it.
    private answer: SlotId | null;
    private opposite: boolean;
    // For each choice one more than the test, one more than the tested place, and one if the choice asks for the opposite.
    private tests: Uint32Vector;
    private places: Uint32Vector;
    private opposites: Uint32Vector;

    constructor(body: Body) {
        this.loan = null;
        this.test = null;
        this.place = null;
        this.answer = null;
        this.opposite = false;
        this.tests = zeros(body.rows.operations.count());
        this.places = zeros(body.rows.operations.count());
        this.opposites = zeros(body.rows.operations.count());
    }

    follow(this: mut<Idleness>, body: Body, row: Operation, operation: OperationId): void {
        if (is<Not>(row) && answers(body, row.operand, this.answer)) {
            this.answer = row.result;
            this.opposite = !this.opposite;
            return;
        }
        const stored = is<Write>(row) ? kept(body, row, this.answer) : null;
        if (stored !== null) {
            this.answer = stored;
            return;
        }
        if (is<Test>(row)) {
            const loan = this.loan;
            this.test = operation;
            this.place = loan !== null && behind(body, row.place, loan.result) ? loan.place : row.place;
            this.answer = row.result;
            this.opposite = false;
            this.loan = null;
            return;
        }
        if (is<Choose>(row)) {
            const asked = answers(body, row.test, this.answer);
            this.note(asked, operation);
        }
        this.loan = is<Borrow>(row) && !row.access.mutable() ? row : null;
        this.test = null;
        this.place = null;
        this.answer = null;
    }

    private note(this: mut<Idleness>, asked: boolean, choice: OperationId): void {
        const test = asked ? this.test : null;
        const place = this.place;
        this.tests.replace(choice.position, test === null ? 0 : test.position + 1);
        if (place !== null) this.places.replace(choice.position, place.position + 1);
        this.opposites.replace(choice.position, this.opposite ? 1 : 0);
    }

    // Null if somebody has to finish the value in one of the arms that are possible in this arm of the choice.
    without(body: Body, evidence: Evidence, choice: OperationId, taken: boolean): Found | null {
        const position = this.tests.at(choice.position);
        if (position === 0) return null;
        const test = body.rows.operations.at(new Id<OperationRow>(position - 1)).operation;
        if (!is<Test>(test)) return null;
        // Only the instance knows which arms have a shape.
        if (test.shape !== null) return null;
        const holds = taken !== (this.opposites.at(choice.position) !== 0);
        const type = test.view;
        const count = evidence.armCount(type);
        let state = idle();
        for (let next: uint32 = 0; next < count; next += 1) {
            const arm = evidence.arm(type, next);
            if (named(body, test, arm) !== holds) continue;
            const duty = evidence.duty(arm);
            if (duty.same(dutyFinish)) return null;
            if (!duty.same(dutyNothing)) state = loose();
        }
        return count === 0 ? null : new Found(new Id<Place>(this.places.at(choice.position) - 1), state);
    }
}
