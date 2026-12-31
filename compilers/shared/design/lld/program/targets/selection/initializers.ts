/** [lld]
 * Owns: Determine the source places of a possible constant declaration loan.
 * Excludes: Owner lifetime checks, consumer demand and target storage.
 */
import { design } from "../../../design.js";
import type { Uint32Vector } from "../../../base/identity/uint32-vector.js";
import type { Fillers } from "../../../core/bodies/fillers.js";
import type { PointUses } from "../../../core/bodies/uses.js";
import type { Verified } from "../../../core/bodies/verified.js";
import type { SlotId } from "../../../core/storage/slot.js";
import type { Program } from "../../rows/program.js";
import type { Facts } from "./facts.js";

/** [lld] Use the verified producers and operand links for the same body. */
export class Initializers {
    constructor(code: Verified, points: PointUses, makers: Fillers) {
        design();
    }
    /** [lld]
     * An owned constant may read one implicit copy or the alternatives of
     * a choice. Require identical text or value aggregate types, a named local
     * or input, one initial target step only for a loan and ordinary value
     * fields thereafter. Return one list of all source places or no permission.
     */
    sources(program: Program, selected: Facts, slot: SlotId): Uint32Vector | null {
        design();
    }
}
