/** [lld]
 * Owns: Publish occupancy and field order changes at each start or action
 * Excludes: Establishing order and deciding ownership
 */

import { design } from "../../design.js";
import type { Cut, WorkAt } from "./sections.js";
import { type ActionId, FlagChange, type FlagId, type Work } from "../../core/bodies/release.js";
import type { Facts } from "../../core/bodies/verified.js";
import type { Run, VerifiedPool } from "../../core/storage/run.js";
import { type borrow, type mut, type uint32 } from "../../platform/core.js";
import type { List } from "../../platform/list.js";
import type { Records } from "../places/records.js";
import { type SubjectId } from "../state/subjects.js";
import { type Routes } from "./routes.js";

export class Changes {
    private readonly records: borrow<Records, records>;

    constructor(records: Records) {
        design();
    }

    /** [lld]
     * Sample the old occupant on entry to replacement. Trace demand to
     * earlier changes with the same reaching writes as a release guard.
     */
    observe(this: mut<Changes>, point: uint32, flag: FlagId): void {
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
     * The initial value supplies demand at body entry for a root flag
     * or just before its own Scope for a nested flag. Combine all fresh
     * entries. Resumption stays within the same activation. Without a
     * recorded entry or complete predecessors keep the initial value.
     * For a conditional write also follow the skipped path and demand its
     * unless input before the group. Visit each demanded point and guard
     * once. Demand after a departure enters the last action of every
     * path to its destination, including the return from a choice.
     * At a failed end use its exact cut. Enter the tail of the failure
     * suffix or the failed action itself for an empty suffix. A clear
     * can reach a later sample in a handler or enclosing finalizer even
     * when no action within this transfer reads it. Earlier failures
     * cannot reach a skipped normal clear. Installation on either
     * outcome supplies the next occupant. A change
     * reached by no such path is unobserved.
     *
     * Use only surviving writes to prove assignment. For each read
     * combine incoming paths at the same written site and phase across
     * pending continuations. A native finalizer cannot rely on the
     * saved outcome to imply an earlier assignment. A conditional write
     * cannot establish definite assignment. Do not revive dead writes.
     * Separately, from each surviving write seek an earlier write to
     * that guard on a single checked path in the same activation.
     * Include back edges, action changes and failed ends. Do not count
     * the entry value or combine exclusive exits. A new owner scope
     * stops both searches. Missing evidence permits neither omission
     * of the initial write nor a single-assignment assumption.
     */
    publish(this: mut<Changes>, facts: mut<Facts>, graph: Routes, cuts: List<Cut>): void {
        design();
    }
}
