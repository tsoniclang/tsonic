/** [lld]
 * Owns: Dependency checks for late observation inside that view
 * Excludes: a second query
 */

import { design } from "../../design.js";
import type { BodyRows } from "../../core/bodies/body.js";
import type { ScopeId } from "../../core/storage/marks.js";
import { type SlotId } from "../../core/storage/slot.js";
import { type mut } from "../../platform/core.js";
import type { Moment, ReadRule } from "./read-rule.js";
import type { Verified } from "../../core/bodies/verified.js";

export class LateReads implements ReadRule {
    constructor(code: Verified) {
        design();
    }

    nest(this: mut<LateReads>, slot: SlotId): void {
        design();
    }

    settled(body: BodyRows, slot: SlotId, use: Moment): boolean {
        design();
    }

    run(this: mut<LateReads>, body: BodyRows, by: Moment): void {
        design();
    }

    leave(this: mut<LateReads>, body: BodyRows, slot: SlotId, scope: ScopeId): void {
        design();
    }

    fill(this: mut<LateReads>, body: BodyRows, slot: SlotId, by: Moment): void {
        design();
    }
}
