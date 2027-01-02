/** [lld]
 * A joined proof keeps the ordinary exit of a mixed background operation.
 * Only the task alternative transfers that result. The ordinary alternative
 * ends the same temporary on the successful path out of the expression.
 * Preserve the same possible failure of a displaced part in a covering
 * walk even when a refused store has no replacement list.
 * Owns: The rule: what each operation does to the state, and LOCAL01, MOVE02, FIELD01, FIELD03, FIELD05.
 * Register a possible element failure at the completed shortening operation.
 * Include the joined range obligation before scheduling its continuation.
 * Excludes: Emitting the releases
 */

import { design } from "../../design.js";
import { Id } from "../../base/identity/id.js";
import { type Edge } from "../../core/bodies/edge.js";
import type { Fillers } from "../../core/bodies/fillers.js";
import { type ScopeId } from "../../core/storage/marks.js";
import type { OperationId } from "../../core/operations/operation.js";
import { type SlotId } from "../../core/storage/slot.js";
import type { Reports } from "../../diagnostics/reports.js";
import type { Merge } from "../../flow/paths.js";
import { type borrow, type mut, type origins, type uint32 } from "../../platform/core.js";
import type { Span } from "../../source/span.js";
import type { Conditions } from "../places/conditions.js";
import type { Course } from "../effects/course.js";
import type { Fallible } from "../obligations/fallible.js";
import { Escapes } from "../effects/escapes.js";
import type { Recording } from "../state/recording.js";
import { type Holdings, Records } from "../places/records.js";
import type { Rule } from "../effects/rule.js";
import { type State } from "../state/state.js";
import { type Subject, type SubjectId } from "../state/subjects.js";
import type { Departing } from "../effects/waiting.js";

export class Ownership implements Rule<Subject, State>, Merge<Subject, State> {
    records: origins<Records, course>;
    fallible: mut<Fallible, fallible>;
    escapes: origins<Escapes, course>;
    readonly conditions: borrow<Conditions, conditions>;

    constructor(
        course: Course,
        fallible: mut<Fallible>,
        conditions: Conditions,
        fillers: Fillers,
        request: Span | null,
    ) {
        design();
    }

    begin(this: mut<Ownership>, held: mut<Holdings>): void {
        design();
    }

    skips(operation: OperationId): boolean {
        design();
    }

    /** [lld]
     * Moving or consuming an installed value leaves its subject vacated
     * for the rest of this lifetime, including across joins and loop
     * back edges. Keep this distinction in Replacement.before even
     * when the old value needs no end. Forget it on leaving the scope.
     * A fresh declaration on reentry starts over. An incoming parameter
     * is already filled. Only a successful installation counts, including
     * one required on failure of the displaced occupant's end.
     */
    take(this: mut<Ownership>, held: mut<Holdings>, operation: OperationId, reports: mut<Reports>): boolean {
        design();
    }

    /** [lld]
     * At each direct receiver field installation record the incoming field state
     * before filling it. A join may admit both a whole and a split receiver.
     * Record whether the filled receiver now passes the whole-loan check. Include trivial fields. A failing old end also passes this installation.
     * Provisional loop walks issue no observations.
     */
    give(this: mut<Ownership>, held: mut<Holdings>, operation: OperationId, reports: mut<Reports>): boolean {
        design();
    }

    leave(this: mut<Ownership>, held: mut<Holdings>, scope: ScopeId, edge: Edge, reports: mut<Reports>): boolean {
        design();
    }

    spills(scope: ScopeId | null, operation: OperationId): boolean {
        design();
    }

    record(this: mut<Ownership>, recording: Recording): void {
        design();
    }

    /** [lld] Record the ownership log position at finalizer entry with any pending payload installed. */
    arrive(
        this: mut<Ownership>,
        held: mut<Holdings>,
        protect: OperationId,
        waiting: Departing,
        reports: mut<Reports>,
    ): boolean {
        design();
    }

    resume(
        this: mut<Ownership>,
        held: mut<Holdings>,
        protect: OperationId,
        waiting: Departing,
        reports: mut<Reports>,
    ): boolean {
        design();
    }

    abandon(
        this: mut<Ownership>,
        held: mut<Holdings>,
        scope: ScopeId,
        edge: Edge,
        slot: SlotId,
        reports: mut<Reports>,
    ): boolean {
        design();
    }

    lose(
        this: mut<Ownership>,
        held: mut<Holdings>,
        scope: ScopeId,
        edge: Edge,
        slot: SlotId,
        reports: mut<Reports>,
    ): boolean {
        design();
    }

    end(key: SubjectId): OperationId | null {
        design();
    }

    quit(
        this: mut<Ownership>,
        held: mut<Holdings>,
        scope: ScopeId,
        operation: OperationId,
        reports: mut<Reports>,
    ): boolean {
        design();
    }

    forget(
        this: mut<Ownership>,
        held: mut<Holdings>,
        scope: ScopeId,
        operation: OperationId,
        reports: mut<Reports>,
    ): boolean {
        design();
    }

    enter(this: mut<Ownership>, held: mut<Holdings>, choice: OperationId, taken: boolean): void {
        design();
    }

    mark(): uint32 {
        design();
    }
    rewind(this: mut<Ownership>, mark: uint32): void {
        design();
    }

    merge(this: mut<Ownership>, key: SubjectId, left: Id<State> | null, right: Id<State> | null): Id<State> | null {
        design();
    }
}
