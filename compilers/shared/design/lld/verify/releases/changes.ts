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

    publish(this: mut<Changes>, facts: mut<Facts>, graph: Routes): void {
        design();
    }
}
