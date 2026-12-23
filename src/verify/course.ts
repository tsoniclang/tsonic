import { Id } from "../base/id.js";
import type { Body } from "../core/body.js";
import { type Call, SlotTarget, ValueTarget } from "../core/call.js";
import type { Taken } from "../core/place.js";
import type { Slot } from "../core/slot.js";
import { type borrow, is, type uint32 } from "../platform/core.js";
import type { TypeId } from "../types/type-rows.js";
import type { Effects } from "./effects.js";
import type { Evidence } from "./evidence.js";

// What a walk reads and nothing changes.
export class Course {
    readonly body: borrow<Body, body>;
    readonly effects: borrow<Effects, effects>;
    readonly evidence: borrow<Evidence, evidence>;

    constructor(body: Body, effects: Effects, evidence: Evidence) {
        this.body = body;
        this.effects = effects;
        this.evidence = evidence;
    }
}

export function inputOf(body: Body, row: Call, position: uint32): Taken {
    return body.rows.taken.at(body.rows.pool.at(row.inputs, position));
}

// The type of a function value or of an interface. A function that is a constant is always known.
export function calleeOf(body: Body, row: Call): TypeId | null {
    const target = row.target;
    let value: Taken | null = null;
    if (is<ValueTarget>(target)) value = target.callee;
    else if (is<SlotTarget>(target)) value = inputOf(body, row, 0);
    return is<Id<Slot>>(value) ? body.rows.slots.at(value).type : null;
}
