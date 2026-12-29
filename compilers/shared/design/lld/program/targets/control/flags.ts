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

export class Flags {
    constructor(code: Verified, actions: Actions) {
        design();
    }

    flags(scope: ScopeId): borrow<IdList<Flag>, this> {
        design();
    }

    changes(at: StartId | ActionId): borrow<IdList<FlagChange>, this> {
        design();
    }
}
