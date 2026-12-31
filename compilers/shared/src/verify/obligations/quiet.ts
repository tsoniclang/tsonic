import { Id } from "../../base/identity/id.js";
import type { IdList } from "../../base/identity/list.js";
import { Uint32Vector } from "../../base/identity/uint32-vector.js";
import type { Body } from "../../core/bodies/body.js";
import { ordinaryForm } from "../../core/bodies/function.js";
import { type Build, ClosureBuild } from "../../core/operations/build.js";
import type { Compute } from "../../core/operations/compute.js";
import { type InputRun, resultOf, partSlots } from "../../core/bodies/inputs.js";
import type { Operation, OperationId, OperationRow } from "../../core/operations/operation.js";
import type { Parts } from "../../core/operations/parts.js";
import type { PlaceId } from "../../core/storage/place.js";
import { CaptureSlot, InputSlot, type Slot } from "../../core/storage/slot.js";
import { Borrow, Copy, type Move, Pin, type Write } from "../../core/operations/transfer.js";
import type { Course } from "../effects/course.js";
import { type borrow, is, type mut, type uint32 } from "../../platform/core.js";
import type { Evidence } from "../state/evidence.js";
import type { Fallible } from "./fallible.js";
import { computeFails } from "../effects/outcome.js";

// Whether no operation can use or break a loan with this slot, as long as the body does not lend the slot itself.
function silent(slot: Slot, evidence: Evidence): boolean {
    if (evidence.loanCount(slot.type) !== 0) {
        return false;
    }
    if (slot.content.owned()) {
        return true;
    }
    return is<InputSlot | CaptureSlot>(slot.role) && !slot.content.mutable() && evidence.form().same(ordinaryForm);
}

// Whether the rule for loans has anything to do. The receiver of a `@finish` method has to stay whole.
export function lends(body: Body, evidence: Evidence): boolean {
    if (evidence.terminal()) {
        return true;
    }
    for (let position: uint32 = 0; position < body.rows.slots.count(); position += 1) {
        const slot: Slot = body.rows.slots.at(new Id<Slot>(position));
        if (!silent(slot, evidence)) {
            return true;
        }
    }
    return false;
}

// The operations that the rule for loans has nothing to do with.
export class Quiet {
    // One for each such slot, and for each such operation.
    private slots: Uint32Vector;
    private operations: Uint32Vector;

    // `asked` is false if nobody asks which loans hold when an operation fails.
    constructor(course: Course, fallible: Fallible, asked: boolean) {
        const body: borrow<Body> = course.body;
        this.slots = new Uint32Vector(body.rows.slots.count());
        this.operations = new Uint32Vector(body.rows.operations.count());
        for (let position: uint32 = 0; position < body.rows.slots.count(); position += 1) {
            const slot: Slot = body.rows.slots.at(new Id<Slot>(position));
            this.slots.append(silent(slot, course.evidence) ? 1 : 0);
        }
        for (let row: uint32 = 0; row < body.rows.operations.count(); row += 1) {
            const operation = body.rows.operations.at(new Id<OperationRow>(row)).operation;
            if (is<Borrow>(operation)) {
                this.lend(body, operation.place);
            } else if (is<Pin>(operation)) {
                this.lend(body, operation.place);
            }
        }
        for (let row: uint32 = 0; row < body.rows.operations.count(); row += 1) {
            const id = new Id<OperationRow>(row);
            const operation = body.rows.operations.at(id).operation;
            const failing = asked && (fails(operation) || fallible.at(null, id));
            const quiet = !failing && this.apart(body, operation, course.inputs.of(id));
            this.operations.append(quiet ? 1 : 0);
        }
    }

    at(operation: OperationId): boolean {
        return this.operations.at(operation.position) !== 0;
    }

    private lend(this: mut<Quiet>, body: Body, place: PlaceId): void {
        const root = body.rows.places.at(place).root;
        if (is<Id<Slot>>(root)) {
            this.slots.replace(root.position, 0);
        }
    }

    private plain(slots: IdList<Slot>): boolean {
        for (let position: uint32 = 0; position < slots.count(); position += 1) {
            if (this.slots.at(slots.at(position).position) === 0) {
                return false;
            }
        }
        return true;
    }

    private apart(body: Body, operation: Operation, inputs: InputRun): boolean {
        const whole: borrow<Operation> = operation;
        if (is<ClosureBuild>(operation) || !is<Copy | Move | Write | Compute | Build | Parts>(operation)) {
            return false;
        }
        const result = resultOf(whole);
        if (result !== null && this.slots.at(result.position) === 0) {
            return false;
        }
        for (let position: uint32 = 0; position < inputs.count(); position += 1) {
            if (this.slots.at(inputs.at(position).slot.position) === 0) {
                return false;
            }
        }
        if (is<Parts>(operation)) {
            return this.plain(partSlots(body.rows, operation));
        }
        if (!is<Write>(operation)) {
            return true;
        }
        const root = body.rows.places.at(operation.place).root;
        return !is<Id<Slot>>(root) || this.slots.at(root.position) !== 0;
    }
}

function fails(operation: Operation): boolean {
    return is<Compute>(operation) && computeFails(operation);
}
