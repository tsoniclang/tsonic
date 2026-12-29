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

export class LoanSources {
    constructor(program: Program, contents: TypeContents, code: Verified) {
        design();
    }

    of(slot: SlotId): IdList<Slot> {
        design();
    }

    lastUses(code: Verified, outline: Outline): Uint32Vector {
        design();
    }

    lastOperations(code: Verified, outline: Outline): Uint32Vector {
        design();
    }
}
