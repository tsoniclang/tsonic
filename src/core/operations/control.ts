import type { ImplicitlyCopyable } from "../../platform/core.js";
import type { Block } from "../storage/block.js";
import type { LoopId, ScopeId } from "../storage/marks.js";
import type { Operand, Taken } from "../storage/place.js";
import type { SlotId } from "../storage/slot.js";

// Owns the slots that name it. Every way out releases what is still owned.
export class Scope implements ImplicitlyCopyable {
    readonly mark: ScopeId;
    readonly body: Block;

    constructor(mark: ScopeId, body: Block) {
        this.mark = mark;
        this.body = body;
    }
}

export class Choose implements ImplicitlyCopyable {
    readonly test: Operand;
    readonly yes: Block;
    readonly no: Block;

    constructor(test: Operand, yes: Block, no: Block) {
        this.test = test;
        this.yes = yes;
        this.no = no;
    }
}

// Repeats until a `Leave`. The step runs after the body and after a `ContinueExit`.
export class Loop implements ImplicitlyCopyable {
    readonly mark: LoopId;
    readonly body: Block;
    readonly step: Block;

    constructor(mark: LoopId, body: Block, step: Block) {
        this.mark = mark;
        this.body = body;
        this.step = step;
    }
}

export class Handler implements ImplicitlyCopyable {
    readonly error: SlotId;
    readonly body: Block;

    constructor(error: SlotId, body: Block) {
        this.error = error;
        this.body = body;
    }
}

// `pending` owns an error while the body runs. It belongs to the scope outside, as the result slot does.
export class Finalizer implements ImplicitlyCopyable {
    readonly pending: SlotId;
    readonly body: Block;

    constructor(pending: SlotId, body: Block) {
        this.pending = pending;
        this.body = body;
    }
}

export class Protect implements ImplicitlyCopyable {
    readonly body: Block;
    readonly handler: Handler | null;
    readonly finalizer: Finalizer | null;

    constructor(body: Block, handler: Handler | null, finalizer: Finalizer | null) {
        this.body = body;
        this.handler = handler;
        this.finalizer = finalizer;
    }
}

export class ReturnExit implements ImplicitlyCopyable {
    // The result slot with the value. Null if the body gives nothing.
    readonly value: SlotId | null;

    constructor(value: SlotId | null) { this.value = value; }
}

export class BreakExit implements ImplicitlyCopyable {
    readonly loop: LoopId;

    constructor(loop: LoopId) { this.loop = loop; }
}

export class ContinueExit implements ImplicitlyCopyable {
    readonly loop: LoopId;

    constructor(loop: LoopId) { this.loop = loop; }
}

export class ThrowExit implements ImplicitlyCopyable {
    readonly error: Taken;

    constructor(error: Taken) { this.error = error; }
}

export type Exit = ReturnExit | BreakExit | ContinueExit | ThrowExit;

export class Leave implements ImplicitlyCopyable {
    readonly exit: Exit;

    constructor(exit: Exit) { this.exit = exit; }
}

// The caller owns a sequence before it asks for the first value.
// Closing it here releases the inputs without entering the source body.
export class Start implements ImplicitlyCopyable {
    constructor() {}
}

// The thread owns the result of a call that stands alone. Delivery never suspends this body.
export class Background implements ImplicitlyCopyable {
    readonly value: SlotId;

    constructor(value: SlotId) { this.value = value; }
}

export class Await implements ImplicitlyCopyable {
    readonly result: SlotId | null;
    readonly task: Taken;

    constructor(result: SlotId | null, task: Taken) {
        this.result = result;
        this.task = task;
    }
}

export class Yield implements ImplicitlyCopyable {
    readonly value: Taken;

    constructor(value: Taken) { this.value = value; }
}

// Takes the sequence and asks for the next item. With an item it gives the sequence back. At its end, `end` runs without it
// and leaves. On the other edges the sequence is gone too.
export class Advance implements ImplicitlyCopyable {
    readonly result: SlotId;
    readonly sequence: SlotId;
    readonly end: Block;
    // Whether the body waits for the item. Then it can be closed here, as at an `Await`.
    readonly waits: boolean;

    constructor(result: SlotId, sequence: SlotId, end: Block, waits: boolean) {
        this.result = result;
        this.sequence = sequence;
        this.end = end;
        this.waits = waits;
    }
}

export type Control = Scope | Choose | Loop | Protect | Leave | Start | Background | Await | Yield | Advance;
