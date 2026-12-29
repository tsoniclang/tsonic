/** [lld]
 * Owns: Retain observed flags and their changes
 * Excludes: Deciding occupancy
 */

import { design } from "../../../design.js";
import { IdList } from "../../../base/identity/list.js";
import type { Verified } from "../../../core/bodies/verified.js";
import { type ActionId, Flag, FlagChange, type StartId } from "../../../core/bodies/release.js";
import type { ScopeId } from "../../../core/storage/marks.js";
import { type borrow } from "../../../platform/core.js";
import type { Actions } from "./exits.js";

/** [lld]
 * For a plain first initialization with one immediate Install and no
 * displaced work, assign its writes to the matching completed edge in
 * the same waiting and closing context. Preserve verified order and the
 * pre-change snapshot. Only the destination identified by replacementAt
 * retains the separate Store or Update replacement. Apply the same plain
 * initialization rule to every staging write within that statement.
 * Never publish both paths for the same installation.
 */
export class Initializations {
    constructor(code: Verified) {
        design();
    }

    /** [lld] The exact completion owning this start or action, or null for a separate replacement. */
    owner(at: StartId | ActionId): StartId | null {
        design();
    }
}

/** [lld]
 * Flags owns the answer for every target. Retain the initial value of
 * each sampled guard. Publish a change only for a retained guard and
 * only if verification has not proved that write unobserved. Place it
 * once at its supplied completion or its separate start or action.
 * The snapshot precedes the changes it guards. A final clear cannot
 * justify itself by the test that selected its end.
 */
export class Flags {
    constructor(code: Verified, actions: Actions, initial: Initializations) {
        design();
    }

    flags(scope: ScopeId): borrow<IdList<Flag>, this> {
        design();
    }

    changes(at: StartId | ActionId): borrow<IdList<FlagChange>, this> {
        design();
    }
}
