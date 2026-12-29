/** [lld]
 * Owns: The rows of a body with the numbers that they get once the unused ones are gone
 * Excludes: Which rows are used
 */

import { design } from "../../design.js";
import type { ConstantId } from "../../core/storage/constant.js";
import type { Block } from "../../core/storage/block.js";
import type { BodyRows } from "../../core/bodies/body.js";
import { Capture } from "../../core/operations/build.js";
import type { ScopeId } from "../../core/storage/marks.js";
import { type Operation, type OperationId } from "../../core/operations/operation.js";
import { NamedElement } from "../../core/operations/parts.js";
import { Place, type PlaceId, type Step, type Taken } from "../../core/storage/place.js";
import type { Pool } from "../../core/storage/pool.js";
import type { Run, BodyPool } from "../../core/storage/run.js";
import { Slot, type SlotId } from "../../core/storage/slot.js";
import { type borrow, type mut, type uint32 } from "../../platform/core.js";
import type { Kept } from "./kept.js";
import type { Retained } from "./retained.js";
import type { Uses } from "./uses.js";

export class Renumbering {
    /** [lld] Borrow the final operation widths and selected blocks throughout this numbering. */
    readonly kept: borrow<Kept, kept>;

    /** [lld] Return the selected children that determined these slot and scope numbers. */
    retained(): borrow<Retained, this> {
        design();
    }

    /** [lld] First output id for a surviving operation. Block lists and structural links use this one table. */
    first(id: OperationId): OperationId {
        design();
    }

    /** [lld] Assign dense numbers from the completed use marks. Reserve both destinations of a split input. */
    constructor(rows: BodyRows, uses: Uses, kept: Kept) {
        design();
    }

    /** [lld] Translate a retained Local with the very same slot numbers used by places, inputs and captures. */
    slot(id: SlotId): SlotId {
        design();
    }

    /** [lld] Relocate a retained place identically in statement evidence and operations. */
    place(id: PlaceId): PlaceId {
        design();
    }

    /** [lld] Translate ScopeRow.proof as well as slot scopes. An unmarked scope is an error. */
    scope(id: ScopeId): ScopeId {
        design();
    }

    slotsOf(pool: mut<Pool<BodyPool>>, run: Run<Slot, BodyPool>): Run<Slot, BodyPool> {
        design();
    }

    /** [lld] In order, splice the selected list of each erased fork at its original position.
     * Use an explicit work list. A surviving choice keeps both block references.
     */
    list(result: mut<BodyRows>, list: uint32): Block {
        design();
    }

    step(pool: mut<Pool<BodyPool>>, row: Step): Step {
        design();
    }

    placed(pool: mut<Pool<BodyPool>>, row: Place): Place {
        design();
    }

    input(value: Taken): Taken {
        design();
    }
    captured(row: Capture): Capture {
        design();
    }
    element(row: NamedElement): NamedElement {
        design();
    }

    /** [lld] A retained decided Choose takes its literal and the original selected block.
     * Leave the impossible block empty. Only a dynamic test relocates its old operand.
     */
    operation(result: mut<BodyRows>, id: OperationId, op: Operation, literal: ConstantId | null): Operation {
        design();
    }
}
