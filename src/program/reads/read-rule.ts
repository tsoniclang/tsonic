import type { BodyRows } from "../../core/bodies/body.js";
import type { ScopeId } from "../../core/storage/marks.js";
import type { Operation } from "../../core/operations/operation.js";
import type { SlotId } from "../../core/storage/slot.js";
import type { mut, uint32 } from "../../platform/core.js";

// An operation at its time. `releases` says whether it releases a previous value before it stores.
export class Moment {
    readonly operation: Operation;
    readonly time: uint32;
    readonly releases: boolean;

    constructor(operation: Operation, time: uint32, releases: boolean) {
        this.operation = operation;
        this.time = time;
        this.releases = releases;
    }
}

// When a target reads what a nested expression names.
export interface ReadRule {
    // Whether the expression in the temporary still gives the same value when the operation takes it.
    settled(body: BodyRows, slot: SlotId, use: Moment): boolean;
    // The operation filled this temporary.
    fill(this: mut<this>, body: BodyRows, slot: SlotId, by: Moment): void;
    // The temporary is written at its use.
    nest(this: mut<this>, slot: SlotId): void;
    // What the operation can change, apart from the temporary with its result.
    run(this: mut<this>, body: BodyRows, by: Moment): void;
    // The scope ends, and the expression in the temporary is used after it.
    leave(this: mut<this>, body: BodyRows, slot: SlotId, scope: ScopeId): void;
}
