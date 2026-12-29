import { Id } from "../../base/identity/id.js";
import { Fillers } from "../../core/bodies/fillers.js";
import { producer } from "./suppliers.js";
import { OperationInputs } from "../../core/bodies/inputs.js";
import type { Body } from "../../core/bodies/body.js";
import { bodyOfTarget, externalOfTarget, type Call, SlotTarget, ValueTarget } from "../../core/operations/call.js";
import type { BodyId } from "../../core/storage/key.js";
import type { Taken } from "../../core/storage/place.js";
import type { Slot, SlotId } from "../../core/storage/slot.js";
import { type borrow, type ImplicitlyCopyable, type origins, is, type uint32 } from "../../platform/core.js";
import type { TypeId } from "../../types/rows/type-rows.js";
import type { Effects } from "./effects.js";
import type { Evidence } from "../state/evidence.js";

// Why a body is walked.
export class Asking implements ImplicitlyCopyable {
    private readonly label: string;

    constructor(label: string) {
        this.label = label;
    }
    same(other: Asking): boolean {
        return this.label === other.label;
    }
}

// Whether the body is right. Only here do the findings count.
export const askRight = new Asking("right");
// Which errors leave the body. The effects are not known yet, so every call of a function leads to the handler around it.
export const askEffects = new Asking("effects");
// What some type can do, and not only what is certain without the open types.
export const askWays = new Asking("ways");
// Which errors leave the body with every type. Something that only some types do does not count.
export const askAlways = new Asking("always");
// The same for a body in which closed types can answer a test or give a number. So the walk ends at the first branch, and no
// number fails.
export const askBefore = new Asking("before");

// What a walk reads and nothing changes.
export class Course {
    readonly inputs: OperationInputs;
    readonly fillers: origins<Fillers, body>;
    readonly body: borrow<Body, body>;
    readonly effects: borrow<Effects, effects>;
    readonly evidence: borrow<Evidence, evidence>;
    private readonly asking: Asking;

    constructor(body: Body, effects: Effects, evidence: Evidence, asking: Asking) {
        this.body = body;
        this.inputs = new OperationInputs(body.rows);
        this.fillers = new Fillers(body.rows);
        this.effects = effects;
        this.evidence = evidence;
        this.asking = asking;
    }

    // Whether a refused operation is a finding. In the other walks it can be right in the program: the way to it does not
    // exist, or a type does not take it. So nothing may follow from it.
    judges(): boolean {
        return this.asking.same(askRight);
    }
    // Whether the release of a value of an open type counts as one that can fail.
    opens(): boolean {
        return this.asking.same(askWays);
    }

    // Whether only what every type does counts.
    always(): boolean {
        return this.asking.same(askAlways) || this.before();
    }
    before(): boolean {
        return this.asking.same(askBefore);
    }

    fails(body: BodyId): boolean {
        return this.leaks(body) || ((this.asking.same(askEffects) || this.always()) && !this.effects.contained(body));
    }
    // A body returning someone else's task does not itself supply the
    // delayed contract. An unresolved producer cannot exclude either way.
    private delayed(slot: SlotId, close: boolean): boolean {
        const call = producer(this.body.rows, this.fillers, slot);
        if (call === null) {
            return true;
        }
        const external = externalOfTarget(call.target);
        if (external !== null) {
            return close ? this.evidence.closeMayFail(external) : this.evidence.executionMayFail(external);
        }
        const body = bodyOfTarget(call.target);
        if (body === null || !this.effects.contained(body)) {
            return true;
        }
        // A contained producer's inferred effects can grow when its types close.
        if (this.asking.same(askEffects) || this.always() || this.opens()) {
            return true;
        }
        return close ? this.effects.closeMayFail(body) : this.effects.executionMayFail(body);
    }

    executionMayFail(slot: SlotId): boolean {
        return this.delayed(slot, false);
    }
    closeMayFail(slot: SlotId): boolean {
        return this.delayed(slot, true);
    }

    // Whether a cleanup method lets an error out.
    leaks(hook: BodyId): boolean {
        return this.effects.fails(hook) || (this.opens() && this.effects.doubtful(hook));
    }
}

export function inputOf(body: Body, row: Call, position: uint32): Taken {
    return body.rows.taken.at(body.rows.pool.at(row.inputs, position));
}

// The type of a function value or of an interface. A function that is a constant is always known.
export function calleeOf(body: Body, row: Call): TypeId | null {
    const target = row.target;
    let value: Taken | null = null;
    if (is<ValueTarget>(target)) {
        value = target.callee;
    } else if (is<SlotTarget>(target)) {
        value = inputOf(body, row, 0);
    }
    return is<Id<Slot>>(value) ? body.rows.slots.at(value).type : null;
}
