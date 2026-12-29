/** [lld]
 * Owns: Mark retained actions and outgoing work for each projection
 * Excludes: Inventing additional transfers
 */

import type { Flags } from "./flags.js";
import { design } from "../../../design.js";
import type { Uint32Vector } from "../../../base/identity/uint32-vector.js";
import { type ActionId, type RemainingPartsId, type StartId } from "../../../core/bodies/release.js";
import type { Verified } from "../../../core/bodies/verified.js";
import { type PlaceId } from "../../../core/storage/place.js";
import { type uint32 } from "../../../platform/core.js";
import { type List } from "../../../platform/list.js";
import { type TypeId } from "../../../types/rows/type-rows.js";
import type { Program } from "../../rows/program.js";
import type { Facts } from "../selection/facts.js";

export type Retained = TypeId | PlaceId | RemainingPartsId | ActionId;

export class Actions {
    constructor(program: Program, code: Verified, kept: List<Retained>, selected: Facts | null) {
        design();
    }

    /** [lld]
     * Classify using the selected end supplier, effect and duty before native
     * retention. A required install or observable end survives every layout.
     * A closure with no observable end of its own or of any selected
     * capture contributes no observable end. A retained environment alone is
     * not an end effect. Preserve required guard changes independently.
     * Only physical work can become ReleaseStorage or a storageOnly EndValue.
     */
    semantic(id: ActionId): boolean {
        design();
    }

    work(id: ActionId): boolean {
        design();
    }
    fails(id: ActionId): boolean {
        design();
    }
    suffix(id: ActionId): boolean {
        design();
    }
    /** [lld] An unobserved change demands neither its unless test nor its arm. */
    reads(flag: uint32): boolean {
        design();
    }
}

/** [lld]
 * Compare verified cleanup paths by effect. Distinct ends may prove the
 * same ordered release of the same place. Compare scope boundaries,
 * guards and changes, both successor paths and the residual work and
 * destination on failed cleanup. Equal installations require the same
 * verified write, with each arm checked by the installation owner.
 * Compare retained guard changes in verified order at each start, action
 * and failed end, including the guard on which a write depends.
 * Refuse sharing on uncertain equality.
 */
export function sameExit(code: Verified, failed: Uint32Vector, flags: Flags, left: StartId, right: StartId): boolean {
    design();
}

/** [lld]
 * Compare the outward transfer of two starts at the same explicit leave
 * or verified failure edge. Follow each newly entered finalizer through its saved
 * transfer. Require the same payload, protect operations and destination
 * with no incoming wait or close surviving the transfer.
 */
export function sameEscape(code: Verified, left: StartId, right: StartId): boolean {
    design();
}
