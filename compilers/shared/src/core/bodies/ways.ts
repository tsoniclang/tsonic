import { Uint32Vector } from "../../base/identity/uint32-vector.js";
import type { ImplicitlyCopyable, mut, uint32 } from "../../platform/core.js";
import type { OperationId } from "../operations/operation.js";

import type { Id } from "../../base/identity/id.js";
import type { PassingMode, TypeId } from "../../types/rows/type-rows.js";
import type { Block } from "../storage/block.js";
import type { LoopId } from "../storage/marks.js";
import type { SlotId } from "../storage/slot.js";

// A block occurrence has its own identity even when two empty blocks have equal ranges.
export type BlockId = Id<Block>;
export type ProofId = Id<Proof>;

export class Void implements ImplicitlyCopyable {
    constructor() {}
}

export class Value implements ImplicitlyCopyable {
    readonly slot: SlotId;
    readonly type: TypeId;
    readonly mode: PassingMode;

    constructor(slot: SlotId, type: TypeId, mode: PassingMode) {
        this.slot = slot;
        this.type = type;
        this.mode = mode;
    }
}

export type Result = Void | Value;

export class Normal implements ImplicitlyCopyable {
    constructor() {}
}

export class Returning implements ImplicitlyCopyable {
    readonly result: Result;

    constructor(result: Result) {
        this.result = result;
    }
}

export class Raising implements ImplicitlyCopyable {
    readonly error: SlotId;

    constructor(error: SlotId) {
        this.error = error;
    }
}

export class Breaking implements ImplicitlyCopyable {
    readonly loop: LoopId;

    constructor(loop: LoopId) {
        this.loop = loop;
    }
}

export class Continuing implements ImplicitlyCopyable {
    readonly loop: LoopId;

    constructor(loop: LoopId) {
        this.loop = loop;
    }
}

export class ClosingBody implements ImplicitlyCopyable {
    readonly error: SlotId | null;

    constructor(error: SlotId | null) {
        this.error = error;
    }
}

export type Reason = Normal | Returning | Raising | Breaking | Continuing | ClosingBody;

export class Unreachable implements ImplicitlyCopyable {
    constructor() {}
}

export class ExcludedArm implements ImplicitlyCopyable {
    constructor() {}
}

export class ResolvedEffect implements ImplicitlyCopyable {
    constructor() {}
}

export class ProvedCheck implements ImplicitlyCopyable {
    constructor() {}
}

export class NoSuchOutcome implements ImplicitlyCopyable {
    constructor() {}
}

export type Proof = Unreachable | ExcludedArm | ResolvedEffect | ProvedCheck | NoSuchOutcome;

const nothing: uint32 = 0;
const failing: uint32 = 1;
const completing: uint32 = 2;
const reached: uint32 = 4;

// Which operations of a template control can reach, and how it can leave them. A way is missing only if no type can take it.
export class Ways {
    private rows: Uint32Vector;
    // For a `Scope`, one more than the first operation at which leaving it can end with an error. Zero if there is none.
    private exits: Uint32Vector;

    constructor() {
        this.rows = new Uint32Vector(0xffff_ffff);
        this.exits = new Uint32Vector(0xffff_ffff);
    }

    count(): uint32 {
        return this.rows.count();
    }

    // The next operation, which no type can reach.
    skip(this: mut<Ways>): void {
        this.rows.append(nothing);
        this.exits.append(0);
    }

    // The next operation. An error can come from the operation or from what it releases.
    add(this: mut<Ways>, fails: boolean, completes: boolean, exit: uint32): void {
        this.rows.append(reached + (fails ? failing : nothing) + (completes ? completing : nothing));
        this.exits.append(exit);
    }

    // An operation without a way can be reached all the same: a call that never ends.
    reached(id: OperationId): boolean {
        return (this.rows.at(id.position) & reached) !== 0;
    }
    fails(id: OperationId): boolean {
        return (this.rows.at(id.position) & failing) !== 0;
    }
    completes(id: OperationId): boolean {
        return (this.rows.at(id.position) & completing) !== 0;
    }
    exit(id: OperationId): uint32 {
        return this.exits.at(id.position);
    }
}
