/** [lld]
 * Owns: for each body, which flags a start or action changes and which flags belong to a scope. The flags of the
 *   running bodies.
 */

import { design } from "../../design.js";
import type { ScopeId } from "../../core/storage/marks.js";
import type { StartId, ActionId, FlagId } from "../../core/bodies/release.js";
import type { Verified } from "../../core/bodies/verified.js";
import { type mut, type uint32 } from "../../platform/core.js";
import { type CodeId, type Frame } from "./frame.js";

export class Flags {
    constructor() {
        design();
    }

    enter(this: mut<Flags>, id: CodeId, code: Verified): uint32 {
        design();
    }

    leave(this: mut<Flags>, frame: Frame): void {
        design();
    }

    isSet(frame: Frame, flag: FlagId): boolean {
        design();
    }

    open(this: mut<Flags>, frame: Frame, scope: ScopeId): void {
        design();
    }

    pass(this: mut<Flags>, frame: Frame, site: StartId | ActionId): void {
        design();
    }
}
