/** [lld]
 * Owns: Mark retained actions and outgoing work for each projection
 * Excludes: Inventing additional transfers
 */

import { design } from "../../../design.js";
import { type ActionId, type RemainingPartsId } from "../../../core/bodies/release.js";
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
     * capture contributes no EndValue. A retained environment alone is
     * not an end effect. Preserve required guard changes independently.
     * Only a purely physical duty can become ReleaseStorage.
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
    reads(flag: uint32): boolean {
        design();
    }
}
