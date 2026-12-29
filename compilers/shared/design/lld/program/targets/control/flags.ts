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
 * pre-change snapshot. Store and Update retain their separate replacement.
 * Never publish both paths for the same installation.
 */
export class Flags {
    constructor(code: Verified, actions: Actions) {
        design();
    }

    /** [lld] True when normal completion owns the entire initialization. */
    initialization(start: StartId): boolean {
        design();
    }

    flags(scope: ScopeId): borrow<IdList<Flag>, this> {
        design();
    }

    changes(at: StartId | ActionId): borrow<IdList<FlagChange>, this> {
        design();
    }
}
