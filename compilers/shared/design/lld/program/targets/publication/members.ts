/** [lld]
 * Retain the copy key of a written clone even if no reached member needs a method. The subject itself occupies the signature slot, as for a primitive operation.
 * Map only by verified source path, position and phase. A stamp from a published application
 * never addresses an operation of another proof. Form one list of calls per written occurrence.
 * The executor, effect and loan demands include every surviving use. An occurrence without a
 * use keeps its checked proof and its declaration key. Such a key never requests an application.
 */
import type { RangeEffects } from "../control/exits.js";
import type { BodyId, ExternalId } from "../../../core/storage/key.js";
import { design } from "../../../design.js";
import type { Uint32Vector } from "../../../base/identity/uint32-vector.js";
import type { BodyStamp } from "../../../core/bodies/structure.js";
import type { OperationId } from "../../../core/operations/operation.js";
import type { SlotId } from "../../../core/storage/slot.js";
import type { uint32 } from "../../../platform/core.js";
import type { Program } from "../../rows/program.js";
import type { Invocation } from "../control/bodies.js";
import type { LoanNeeds, StorageNeeds } from "../selection/storage.js";
import type { Selection } from "./select.js";

export class PlaceNeeds {
    address: boolean;
    replaces: boolean;
    backing: boolean;
    escapes: boolean;
    direct: boolean;
    readOnly: boolean;
    loans: LoanNeeds | null;
    list: StorageNeeds | null;
    constructor() {
        design();
    }
}

export class Members implements RangeEffects {
    readonly owner: BodyStamp;
    readonly fails: boolean;
    readonly executor: boolean;
    constructor(program: Program, selected: Selection, first: uint32, next: Uint32Vector) {
        design();
    }
    /** [lld] Join the selected releases of the removed elements at the original
     * call phase. Require a matching checked call even when the answer is total.
     * Executor demand is already joined from the invocation graph. A synchronous
     * end adds no suspension site. Ignore the separate growth clone's failure. */
    rangeFails(id: OperationId): boolean {
        design();
    }
    /** [lld] The strongest failure effect at this phase. No contribution from inserted conversions. */
    operationFails(id: OperationId): boolean {
        design();
    }
    /** [lld] Joined storage and lifetime obligations at the source slot. */
    place(slot: SlotId): PlaceNeeds {
        design();
    }
    /** [lld] Project the written function occurrence into a selected
     * application. Proof-local arrow and instance ids are never program ids. */
    functionValue(expression: uint32): BodyId | ExternalId | null {
        design();
    }
    /** [lld] A native application retains its external target. The open
     * key remains on the corresponding need. The written call at this expression, or null if only the proof has the operation.
     * Its callback sets contain the distinct answers of every reaching member. */
    call(expression: uint32, id: OperationId, inputs: uint32, acknowledged: boolean): Invocation | null {
        design();
    }
}
