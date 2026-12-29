/** [lld]
 * Owns: Publish occupancy and field order changes at each start or action
 * Excludes: Establishing order and deciding ownership
 */

import { design } from "../../design.js";
import type { WorkAt } from "./sections.js";
import { type ActionId, FlagChange, type FlagId, type Work } from "../../core/bodies/release.js";
import type { Facts } from "../../core/bodies/verified.js";
import type { Run, VerifiedPool } from "../../core/storage/run.js";
import { type borrow, type mut, type uint32 } from "../../platform/core.js";
import type { Records } from "../places/records.js";
import { type SubjectId } from "../state/subjects.js";
import { type Routes } from "./routes.js";

export class Changes {
    private readonly records: borrow<Records, records>;

    constructor(records: Records) {
        design();
    }

    flag(this: mut<Changes>, subject: SubjectId): FlagId {
        design();
    }

    associate(this: mut<Changes>, place: uint32, subject: SubjectId): void {
        design();
    }

    cleared(point: uint32, place: uint32): uint32 | null {
        design();
    }

    atAction(
        this: mut<Changes>,
        facts: mut<Facts>,
        point: uint32,
        id: ActionId,
        work: Work,
        plan: WorkAt,
    ): Run<FlagChange, VerifiedPool> {
        design();
    }

    /** [lld] Include each use of a shared end at its own settled point. */
    reuse(this: mut<Changes>, facts: Facts, point: uint32, id: ActionId): void {
        design();
    }

    /** [lld]
     * Start at each pre-change sample of a choice or guarded end. Follow
     * settled predecessors backwards, including failed ends, handlers,
     * finalizers, loop backs and close. A fresh scope starts a new guard.
     * A reaching write supplies the sample. Stop at a definite overwrite.
     * For a conditional write also follow the skipped path and demand its
     * unless input before the group. Visit each demanded point and guard
     * once. Within cleanup, a consumption can affect only its remaining
     * actions. Follow normal tails, returns from choices and the exact
     * failure suffix. A failed earlier end bypasses later normal clears.
     * Installation on either outcome supplies the next occupant. A change
     * reached by no such path is unobserved.
     */
    publish(this: mut<Changes>, facts: mut<Facts>, graph: Routes): void {
        design();
    }
}
