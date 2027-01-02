/** [lld]
 * Carry the subject of every decided type test across compaction.
 * Owns: Write a body with the kept rows only, in their old order and with new numbers
 * Retain the path in Template.whole when compacting an application or preparing a body for another proof.
 * Project type identity sites with the same expression selection. Drop a removed
 * site and renumber a survivor without substituting its subject.
 * Excludes: Types, targets
 * When expanding a call output emit the invocation into a fresh result of its projected type. Widen it once to the original slot on normal completion.
 */

import { design } from "../design.js";
import type { BodyStamps } from "../core/bodies/structure.js";
import type { Arena } from "../base/identity/arena.js";
import type { Uint32Vector } from "../base/identity/uint32-vector.js";
import type { DirectRows, Run } from "../core/storage/run.js";
import type { Constant, ConstantId } from "../core/storage/constant.js";
import type { Occurrences } from "./occurrences.js";
import { Body, type BodyRows, type TemplatePositions } from "../core/bodies/body.js";
import { type mut, type owned } from "../platform/core.js";
import { type Kept } from "./retention/kept.js";
import { Uses } from "./retention/uses.js";

/** [lld] Number the selected slots, expressions, statements and bindings in the whole template.
 * Compose with a previous mapping during subsequent trims. Use only the declared prefix. A new
 * home or empty block has no source. A changed count may need a row even when no survivor
 * moved. Allocate a vector only for a changed numbering.
 */
/** [lld] Preserve full-type answers by original point during further compaction. */
export function positions(body: Body, uses: Uses, ids: Occurrences): TemplatePositions {
    design();
}

/** [lld] Cache the two possible predicate literals across the bodies of one group. */
export class PredicateLiterals {
    constructor() {
        design();
    }

    /** [lld] Mark the first matching constant once, only if the retained body needs it. */
    require(
        this: mut<PredicateLiterals>,
        uses: Uses,
        constants: Arena<Constant>,
        range: Run<Constant, DirectRows>,
        marks: mut<Uint32Vector>,
    ): void {
        design();
    }

    /** [lld] The marked literal of this answer, or null if none was required. */
    at(answer: boolean): ConstantId | null {
        design();
    }
}

/** [lld] Finish the compaction using the very same reservation as positions. Accept only
 * a Renumbering of this source to the given fresh rows. Release the plan after sealing. */
export function write(
    body: Body,
    uses: Uses,
    literals: PredicateLiterals | null,
    result: owned<BodyRows>,
    ids: Occurrences,
): Body {
    design();
}

/**
 * [lld] Allocate a fresh owner even for an unchanged selection. Build one Renumbering for storage, blocks,
 * scope marks, operations and Structure. Plan Occurrences before the loop. Skip width zero. Pass link(id, 0)
 * to record with the surviving operation. At width two record the second operation with link(id, 1). Give
 * the read its storage type and temporary, preserving the original output, scope and passing rights for Widen.
 * Call sealStructure after writing the destination rows, before the body can be observed.
 * Retain the open type of every surviving declared row. Use the same retention marks as storage and
 * Occurrences. Advance each ordered choice to the number of operations written before its destination.
 * Pass the group literals for retained choices and null for an ordinary compaction.
 * A chosen predicate without its required literal is a formation error.
 */
export function tidy(
    body: Body,
    kept: Kept,
    uses: Uses,
    stamps: mut<BodyStamps>,
    literals: PredicateLiterals | null,
): Body {
    design();
}

/** [lld] Only moving an already sealed freshly lowered body can retain its stamp. Pass stamps to any tidy. */
export function withoutIdleNames(body: owned<Body>, stamps: mut<BodyStamps>): Body {
    design();
}

/** [lld] Move an unchanged body or reissue all references together under the next project stamp.
 * Project open correspondence once in tidy. Preserve the declared prefixes of slots and steps,
 * pair calls with retained expressions, and move branch destinations with operation boundaries. */
export function withoutIdleRows(body: owned<Body>, kept: Kept, stamps: mut<BodyStamps>): Body {
    design();
}

/** [lld] Copy the chosen form only to verify additional static requirements. Require
 * the full set of rows with identical numbering. Retain declaration and call positions. */
/** [lld] Copy a retained projection at its own numbering for the joined marks.
 * A symbolic projection acquires its declared columns from origins after the copy. */
export function chosenForm(body: Body, stamps: mut<BodyStamps>): Body {
    design();
}
