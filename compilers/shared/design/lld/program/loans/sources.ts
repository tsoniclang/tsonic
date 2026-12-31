/** [lld]
 * Owns: `LoanSources`: what the loans of one body refer to, and the last use of each slot
 * Excludes: the order of the operations
 */

import { design } from "../../design.js";
import { IdList } from "../../base/identity/list.js";
import { Uint32Vector } from "../../base/identity/uint32-vector.js";
import { type Slot, type SlotId } from "../../core/storage/slot.js";
import { type Verified } from "../../core/bodies/verified.js";
import type { Outline } from "../rows/outline.js";
import type { Program } from "../rows/program.js";
import type { TypeContents } from "../types/type-contents.js";

/** [lld]
 * Keep the local loan graph and its uses in the original slot domain.
 * Propagate lending separately from passing an already borrowed value.
 */
export class LoanSources {
    /** [lld]
     * For each reached use connect the direct subject and PointUses.supporting
     * to the consumer. Use the original verified Use id to include selector,
     * prefix and intermediate support through conversions and the final take.
     * Count cleanup and resumed owners too. Never recover a source or a
     * delayed read from expression nesting, placement or an erased operation.
     */
    constructor(program: Program, contents: TypeContents, code: Verified) {
        design();
    }

    /** [lld] Follow passing edges to the roots lent to this slot, including inputs and captures. */
    of(slot: SlotId): IdList<Slot> {
        design();
    }

    /** [lld] Count through the last use in the declaring scope, including a dependent end at scope exit. */
    lastUses(code: Verified, outline: Outline): Uint32Vector {
        design();
    }

    /** [lld] Return one plus the last operation id, or zero if no single operation is last. */
    lastOperations(code: Verified, outline: Outline): Uint32Vector {
        design();
    }
}
