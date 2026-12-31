/** [lld]
 * Owns: Prove when a value stays within an activation
 * Excludes: Selecting a native allocation
 */

import { design } from "../../../design.js";
import { IdList } from "../../../base/identity/list.js";
import type { Body } from "../../../core/bodies/body.js";
import { type Verified } from "../../../core/bodies/verified.js";
import type { OperationId } from "../../../core/operations/operation.js";
import { Slot, type SlotId } from "../../../core/storage/slot.js";
import { type borrow } from "../../../platform/core.js";
import { Outline } from "../../rows/outline.js";
import type { Program } from "../../rows/program.js";

export class Stays {
    readonly outline: Outline;

    constructor(code: Verified) {
        design();
    }

    body(): borrow<Body, this> {
        design();
    }

    inside(program: Program, operation: OperationId): boolean {
        design();
    }

    holders(slot: SlotId): IdList<Slot> {
        design();
    }
}
