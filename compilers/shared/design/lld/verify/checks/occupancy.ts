/** [lld]
 * Owns: Replay the occupancy of owners, flag cuts and exit intervals over the published rows of part 0
 * Excludes: Deciding which cleanup to generate
 */

import { design } from "../../design.js";
import { type BodyForm } from "../../core/bodies/function.js";
import { type Verified } from "../../core/bodies/verified.js";
import { type SlotId } from "../../core/storage/slot.js";
import { type mut, type uint32 } from "../../platform/core.js";
import { type ConditionFacts, type Conditions } from "../places/conditions.js";

export class ReplayDuties {
    constructor(code: Verified, form: BodyForm, fields: uint32) {
        design();
    }

    field(this: mut<ReplayDuties>, position: uint32, owned: boolean): void {
        design();
    }

    owner(this: mut<ReplayDuties>, id: SlotId, plain: boolean, consuming: boolean): void {
        design();
    }

    /** [lld]
     * At a conditional edge the saved answer may outlive the tested temporary.
     * Restrict a duty only for an owner still definitely present at that edge.
     * A fact never establishes occupancy. Reads, installs and ends retain their own checks.
     */
    replay(facts: ConditionFacts | null, conditions: Conditions | null): boolean {
        design();
    }
}
