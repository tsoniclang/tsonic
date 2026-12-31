/** [lld]
 * Owns: The rule: what each operation does to the loans
 * At a possible wait for an AsyncSequence end use the same crossing as
 * the release check. Check live grants and support through the remaining
 * work and continuation on each path, including cleanup-only uses.
 * The two inputs of an exchange and both outputs have the same type.
 * Combine their loan positions once and give that support to both outputs.
 * Preserve release observations before any change. Clearing a collection
 * leaves its possible origins in place until the last demand on it.
 * An assignment installs fresh support on the successful path only.
 * A loan of interior contents retains the exclusive grant on the path
 * to the cell and only a read right on the shared backing.
 * Excludes: The state of owners
 */

import { design } from "../../design.js";
import { Id } from "../../base/identity/id.js";
import type { Edge } from "../../core/bodies/edge.js";
import type { ScopeId } from "../../core/storage/marks.js";
import type { OperationId } from "../../core/operations/operation.js";
import { type SlotId } from "../../core/storage/slot.js";
import type { Reports } from "../../diagnostics/reports.js";
import type { Merge } from "../../flow/paths.js";
import type { Region } from "../../flow/regions.js";
import { type mut, type owned, type uint32 } from "../../platform/core.js";
import { Arena } from "../../base/identity/arena.js";
import type { FieldCut } from "../../core/bodies/verified.js";
import { Blame } from "../obligations/blame.js";
import { type Course } from "../effects/course.js";
import type { Fallible } from "../obligations/fallible.js";
import type { Handover } from "../releases/handover.js";
import type { Recording } from "../state/recording.js";
import type { Suppliers } from "../effects/suppliers.js";
import type { Rule } from "../effects/rule.js";
import type { Records } from "../places/records.js";
import { type Lending, type Support, type SupportId } from "../state/supports.js";
import type { Departing } from "../effects/waiting.js";

export class Loans implements Rule<Region, Support>, Merge<Region, Support> {
    blame: Blame;

    constructor(course: Course, records: Records, handover: mut<Handover>, fallible: Fallible, suppliers: Suppliers) {
        design();
    }

    skips(operation: OperationId): boolean {
        design();
    }

    take(this: mut<Loans>, held: mut<Lending>, operation: OperationId, reports: mut<Reports>): boolean {
        design();
    }

    give(this: mut<Loans>, held: mut<Lending>, operation: OperationId, reports: mut<Reports>): boolean {
        design();
    }

    leave(this: mut<Loans>, held: mut<Lending>, scope: ScopeId, edge: Edge, reports: mut<Reports>): boolean {
        design();
    }

    spills(scope: ScopeId | null, operation: OperationId): boolean {
        design();
    }

    record(this: mut<Loans>, recording: Recording): void {
        design();
    }

    arrive(
        this: mut<Loans>,
        held: mut<Lending>,
        protect: OperationId,
        waiting: Departing,
        reports: mut<Reports>,
    ): boolean {
        design();
    }

    resume(
        this: mut<Loans>,
        held: mut<Lending>,
        protect: OperationId,
        waiting: Departing,
        reports: mut<Reports>,
    ): boolean {
        design();
    }

    abandon(
        this: mut<Loans>,
        held: mut<Lending>,
        scope: ScopeId,
        edge: Edge,
        slot: SlotId,
        reports: mut<Reports>,
    ): boolean {
        design();
    }

    lose(
        this: mut<Loans>,
        held: mut<Lending>,
        scope: ScopeId,
        edge: Edge,
        slot: SlotId,
        reports: mut<Reports>,
    ): boolean {
        design();
    }

    end(key: Id<Region>): OperationId | null {
        design();
    }

    quit(this: mut<Loans>, held: mut<Lending>, scope: ScopeId, operation: OperationId, reports: mut<Reports>): boolean {
        design();
    }

    forget(
        this: mut<Loans>,
        held: mut<Lending>,
        scope: ScopeId,
        operation: OperationId,
        reports: mut<Reports>,
    ): boolean {
        design();
    }

    enter(this: mut<Loans>, held: mut<Lending>, choice: OperationId, taken: boolean): void {
        design();
    }

    /** [lld] Resolve recorded field conflicts after the walk. Charge work and use the existing loan journal for refusals. */
    separations(this: mut<Loans>, reports: mut<Reports>): Arena<FieldCut> | null {
        design();
    }

    finish(this: owned<Loans>): void {
        design();
    }

    mark(): uint32 {
        design();
    }
    rewind(this: mut<Loans>, mark: uint32): void {
        design();
    }

    merge(this: mut<Loans>, key: Id<Region>, left: SupportId | null, right: SupportId | null): SupportId | null {
        design();
    }
}
