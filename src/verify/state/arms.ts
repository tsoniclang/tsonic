import { Id } from "../../base/identity/id.js";
import { type Uint32Vector, zeros } from "../../base/identity/uint32-vector.js";
import type { Body } from "../../core/bodies/body.js";
import { Test } from "../../core/operations/compute.js";
import { Choose } from "../../core/operations/control.js";
import { wholeSlot } from "../../core/bodies/fillers.js";
import type { OperationId, OperationRow } from "../../core/operations/operation.js";
import type { Place } from "../../core/storage/place.js";
import { isLoop, type Slot, type SlotId, SlotUse, temporarySlot } from "../../core/storage/slot.js";
import { is, type mut, type uint32 } from "../../platform/core.js";
import type { TypeId } from "../../types/rows/type-rows.js";
import type { Evidence } from "./evidence.js";

// Which temporaries hold no loan in one arm of a choice, because the test leaves only arms of the union without loans.
export class Arms {
    // For the result of a test one more than the operation.
    private tests: Uint32Vector;

    constructor(body: Body) { this.tests = zeros(body.rows.slots.count()); }

    tested(this: mut<Arms>, result: SlotId, operation: OperationId): void { this.tests.replace(result.position, operation.position + 1); }

    // The temporary that holds none in the arm of the choice that `taken` names. Null if there is none.
    without(body: Body, evidence: Evidence, choice: OperationId, taken: boolean): SlotId | null {
        const form = body.rows.operations.at(choice).operation;
        if (!is<Choose>(form)) return null;
        const operand = form.test;
        const result = is<Id<Place>>(operand) ? wholeSlot(body.rows, operand) : null;
        if (result === null) return null;
        const position = this.tests.at(result.position);
        if (position === 0) return null;
        const test = body.rows.operations.at(new Id<OperationRow>(position - 1)).operation;
        const slot = is<Test>(test) ? wholeSlot(body.rows, test.place) : null;
        if (slot === null || !is<Test>(test) || !holds(body.rows.slots.at(slot))) return null;
        // Only the instance knows which arms have a shape.
        if (test.shape !== null) return null;
        const type: TypeId = body.rows.slots.at(slot).type;
        const count = evidence.armCount(type);
        for (let next: uint32 = 0; next < count; next += 1) {
            const arm = evidence.arm(type, next);
            if (named(body, test, arm) === taken && evidence.loanCount(arm) !== 0) return null;
        }
        return count === 0 ? null : slot;
    }
}

// Whether two views of one place have an arm in common.
export function meet(evidence: Evidence, first: TypeId, second: TypeId): boolean {
    if (first.same(second)) return true;
    const count = evidence.armCount(first);
    if (count !== 0) {
        for (let next: uint32 = 0; next < count; next += 1) {
            if (within(evidence, evidence.arm(first, next), second)) return true;
        }
        return false;
    }
    return within(evidence, first, second);
}

function within(evidence: Evidence, arm: TypeId, view: TypeId): boolean {
    const count = evidence.armCount(view);
    for (let next: uint32 = 0; next < count; next += 1) {
        if (evidence.arm(view, next).same(arm)) return true;
    }
    return count === 0 && arm.same(view);
}

// Whether the slot is a loan that the source does not name. Its end changes nothing.
export function relays(slot: Slot): boolean { return !slot.content.owned() && (unnamed(slot) || isLoop(slot)); }

// Whether the slot is a value that the source does not name.
function holds(slot: Slot): boolean { return slot.content.owned() && unnamed(slot); }

function unnamed(slot: Slot): boolean {
    const role = slot.role;
    return slot.name === null && is<SlotUse>(role) && role.same(temporarySlot);
}

// Whether the test asks for this arm.
export function named(body: Body, test: Test, arm: TypeId): boolean {
    for (let position: uint32 = 0; position < test.arms.count; position += 1) {
        if (body.rows.pool.at(test.arms, position).same(arm)) return true;
    }
    return false;
}
