/** [lld]
 * Owns: `BodyList`, one number for each instance and closure, and `SlotSpace`, one number for each slot of each body
 */

import { design } from "../../design.js";
import type { BodyForm } from "../../core/bodies/function.js";
import type { BodyId, ClosureId, InstanceId } from "../../core/storage/key.js";
import { type SlotId } from "../../core/storage/slot.js";
import type { Verified } from "../../core/bodies/verified.js";
import type { borrow, uint32 } from "../../platform/core.js";
import type { Program } from "./program.js";

export class BodyList {
    readonly instances: uint32;
    readonly count: uint32;

    constructor(program: Program) {
        design();
    }

    instance(id: InstanceId): uint32 {
        design();
    }
    closure(id: ClosureId): uint32 {
        design();
    }

    /** [lld] Recover the original instance or closure identity from its number in this list. */
    identity(body: uint32): BodyId {
        design();
    }

    code(program: Program, body: uint32): borrow<Verified, program> {
        design();
    }

    /** [lld] Proof for a written function or arrow. Use the enclosing instance and the
     * declared path of the body. Read the joined proof, or the one complete proof of its family.
     * A path absent in a recorded joined group is an internal error. Preserve an ungrouped body.
     */
    written(program: Program, body: uint32): borrow<Verified, program> {
        design();
    }

    form(program: Program, body: uint32): BodyForm {
        design();
    }
}

export class SlotSpace {
    readonly count: uint32;

    constructor(program: Program, bodies: BodyList) {
        design();
    }

    at(body: uint32, slot: SlotId): uint32 {
        design();
    }

    result(program: Program, bodies: BodyList, body: uint32): uint32 {
        design();
    }

    listed(program: Program, bodies: BodyList, body: uint32, capture: boolean, position: uint32): uint32 {
        design();
    }
}
