/** [lld]
 * Owns: Write a body with the kept rows only, in their old order and with new numbers
 * Excludes: Types, targets
 */

import { design } from "../design.js";
import type { BodyStamps } from "../core/bodies/structure.js";
import type { ConstantId } from "../core/storage/constant.js";
import { Body } from "../core/bodies/body.js";
import { type mut, type owned } from "../platform/core.js";
import { type Kept } from "./retention/kept.js";
import { Uses } from "./retention/uses.js";

/**
 * [lld] Allocate a fresh owner even for an unchanged selection. Build one Renumbering for storage, blocks,
 * scope marks, operations and Structure. Plan Occurrences before the loop. Skip width zero. Pass link(id, 0)
 * to record with the surviving operation. At width two record the second operation with link(id, 1). Give
 * the read its storage type and temporary, preserving the original output, scope and passing rights for Widen.
 * Call sealStructure after writing the destination rows, before the body can be observed.
 */
export function tidy(body: Body, kept: Kept, uses: Uses, stamps: mut<BodyStamps>): Body {
    design();
}

/**
 * [lld] For each decided choice that stays, supply the group literal matching its recorded
 * answer. A missing required literal is an error in formation. Ordinary tidy passes two nulls.
 */
export function trim(
    body: Body,
    kept: Kept,
    uses: Uses,
    stamps: mut<BodyStamps>,
    yes: ConstantId | null,
    no: ConstantId | null,
): Body {
    design();
}

/** [lld] Only moving an already sealed freshly lowered body can retain its stamp. Pass stamps to any tidy. */
export function withoutIdleNames(body: owned<Body>, stamps: mut<BodyStamps>): Body {
    design();
}

/** [lld] Move an unchanged body or reissue all references together under the next project stamp. */
export function withoutIdleRows(body: owned<Body>, kept: Kept, stamps: mut<BodyStamps>): Body {
    design();
}
