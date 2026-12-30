/** [lld]
 * Project the growth permissions of lists and texts once per selected body, before publishing events.
 * Verification owns the decision. This index only binds its proof to occurrences.
 */

import { design } from "../../../design.js";
import type { BodyStamp, Point, StatementRef } from "../../../core/bodies/structure.js";
import type { Verified } from "../../../core/bodies/verified.js";

/** [lld] Index each certified spread installation, and each certified copy of the first part of a text, with the matching store. */
export class Growth {
    /** [lld]
     * Follow each reached write's verified prefix sources, including both arms of nested
     * choices. Resolve each certified step and its destination through the
     * recorded links. A list append requires the leading AppendRange
     * installation. A copy requires a join whose Interpolate has this copy as
     * its first part, at the observation of that part or at Store.previous.old.
     * A certified copy that no join takes directly publishes nothing: an arm
     * which only gives the old value back does not grow. Require the matching
     * Store installation in this body. Reject broken or conflicting evidence.
     */
    constructor(code: Verified, owner: BodyStamp) {
        design();
    }

    /** [lld]
     * Take the original proof point. At a certified installation or copy return the
     * matching statement in the selected owner. All other local points give null.
     */
    at(point: Point): StatementRef | null {
        design();
    }
}
