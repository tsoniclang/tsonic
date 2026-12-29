/** [lld]
 * Owns: `Ways` of a template, block ids, reasons, results and proofs shared by checked routes
 * Excludes: finding it
 */

import { design } from "../../design.js";
import type { ImplicitlyCopyable, mut, uint32 } from "../../platform/core.js";
import type { OperationId } from "../operations/operation.js";

import type { Id } from "../../base/identity/id.js";
import type { PassingMode, TypeId } from "../../types/rows/type-rows.js";
import type { Block } from "../storage/block.js";
import type { LoopId } from "../storage/marks.js";
import type { SlotId } from "../storage/slot.js";

export type BlockId = Id<Block>;
export type ProofId = Id<Proof>;

export class Void implements ImplicitlyCopyable {
    constructor() {
        design();
    }
}

export class Value implements ImplicitlyCopyable {
    readonly slot: SlotId;
    readonly type: TypeId;
    readonly mode: PassingMode;

    constructor(slot: SlotId, type: TypeId, mode: PassingMode) {
        design();
    }
}

export type Result = Void | Value;

export class Normal implements ImplicitlyCopyable {
    constructor() {
        design();
    }
}

export class Returning implements ImplicitlyCopyable {
    readonly result: Result;

    constructor(result: Result) {
        design();
    }
}

export class Raising implements ImplicitlyCopyable {
    readonly error: SlotId;

    constructor(error: SlotId) {
        design();
    }
}

export class Breaking implements ImplicitlyCopyable {
    readonly loop: LoopId;

    constructor(loop: LoopId) {
        design();
    }
}

export class Continuing implements ImplicitlyCopyable {
    readonly loop: LoopId;

    constructor(loop: LoopId) {
        design();
    }
}

export class ClosingBody implements ImplicitlyCopyable {
    readonly error: SlotId | null;

    constructor(error: SlotId | null) {
        design();
    }
}

export type Reason = Normal | Returning | Raising | Breaking | Continuing | ClosingBody;

export class Unreachable implements ImplicitlyCopyable {
    constructor() {
        design();
    }
}

export class ExcludedArm implements ImplicitlyCopyable {
    constructor() {
        design();
    }
}

export class ResolvedEffect implements ImplicitlyCopyable {
    constructor() {
        design();
    }
}

export class ProvedCheck implements ImplicitlyCopyable {
    constructor() {
        design();
    }
}

export class NoSuchOutcome implements ImplicitlyCopyable {
    constructor() {
        design();
    }
}

export type Proof = Unreachable | ExcludedArm | ResolvedEffect | ProvedCheck | NoSuchOutcome;
const reached: uint32 = 4;

export class Ways {
    constructor() {
        design();
    }

    count(): uint32 {
        design();
    }

    skip(this: mut<Ways>): void {
        design();
    }

    add(this: mut<Ways>, fails: boolean, completes: boolean, exit: uint32): void {
        design();
    }

    reached(id: OperationId): boolean {
        design();
    }
    fails(id: OperationId): boolean {
        design();
    }
    completes(id: OperationId): boolean {
        design();
    }
    exit(id: OperationId): uint32 {
        design();
    }
}
