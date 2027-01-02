/** [lld]
 * Owns: Structured control, suspension and traversal
 */

import { design } from "../../design.js";
import type { ImplicitlyCopyable } from "../../platform/core.js";
import type { Block } from "../storage/block.js";
import type { LoopId, ScopeId } from "../storage/marks.js";
import type { Operand, Taken } from "../storage/place.js";
import type { SlotId } from "../storage/slot.js";

export class Scope implements ImplicitlyCopyable {
    readonly mark: ScopeId;
    readonly body: Block;

    constructor(mark: ScopeId, body: Block) {
        design();
    }
}

export class Choose implements ImplicitlyCopyable {
    readonly test: Operand;
    readonly yes: Block;
    readonly no: Block;

    constructor(test: Operand, yes: Block, no: Block) {
        design();
    }
}

export class Loop implements ImplicitlyCopyable {
    readonly mark: LoopId;
    readonly body: Block;
    readonly step: Block;

    constructor(mark: LoopId, body: Block, step: Block) {
        design();
    }
}

export class Handler implements ImplicitlyCopyable {
    readonly error: SlotId;
    readonly body: Block;

    constructor(error: SlotId, body: Block) {
        design();
    }
}

export class Finalizer implements ImplicitlyCopyable {
    readonly pending: SlotId;
    readonly body: Block;

    constructor(pending: SlotId, body: Block) {
        design();
    }
}

export class Protect implements ImplicitlyCopyable {
    readonly body: Block;
    readonly handler: Handler | null;
    readonly finalizer: Finalizer | null;

    constructor(body: Block, handler: Handler | null, finalizer: Finalizer | null) {
        design();
    }
}

export class ReturnExit implements ImplicitlyCopyable {
    readonly value: SlotId | null;

    constructor(value: SlotId | null) {
        design();
    }
}

export class BreakExit implements ImplicitlyCopyable {
    readonly loop: LoopId;

    constructor(loop: LoopId) {
        design();
    }
}

export class ContinueExit implements ImplicitlyCopyable {
    readonly loop: LoopId;

    constructor(loop: LoopId) {
        design();
    }
}

export class ThrowExit implements ImplicitlyCopyable {
    readonly error: Taken;

    constructor(error: Taken) {
        design();
    }
}

export type Exit = ReturnExit | BreakExit | ContinueExit | ThrowExit;

export class Leave implements ImplicitlyCopyable {
    readonly exit: Exit;

    constructor(exit: Exit) {
        design();
    }
}

export class Start implements ImplicitlyCopyable {
    constructor() {
        design();
    }
}

/** [lld] A mixed handoff delegates the whole consumption to one supplier.
 * Retain that property across renumbering and closed proof reuse. */
export class Background implements ImplicitlyCopyable {
    readonly value: SlotId;
    readonly mixed: boolean;

    constructor(value: SlotId, mixed: boolean) {
        design();
    }
}

export class Await implements ImplicitlyCopyable {
    readonly result: SlotId | null;
    readonly task: Taken;

    constructor(result: SlotId | null, task: Taken) {
        design();
    }
}

export class Yield implements ImplicitlyCopyable {
    readonly value: Taken;

    constructor(value: Taken) {
        design();
    }
}

export class Element implements ImplicitlyCopyable {
    readonly at: SlotId;
    constructor(at: SlotId) {
        design();
    }
}

export class Scalar implements ImplicitlyCopyable {
    readonly value: SlotId;
    constructor(value: SlotId) {
        design();
    }
}

export class Produce implements ImplicitlyCopyable {
    readonly value: SlotId;
    readonly waits: boolean;

    constructor(value: SlotId, waits: boolean) {
        design();
    }
}

export type Item = Element | Scalar | Produce;

export class Advance implements ImplicitlyCopyable {
    readonly source: SlotId;
    readonly item: Item;
    readonly end: Block;

    constructor(source: SlotId, item: Item, end: Block) {
        design();
    }
}

export type Control = Scope | Choose | Loop | Protect | Leave | Start | Background | Await | Yield | Advance;
