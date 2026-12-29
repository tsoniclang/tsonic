/** [lld]
 * Owns: What the rule and the releases of one body share
 * Excludes: The walk
 */

import { design } from "../../design.js";
import { type SlotId } from "../../core/storage/slot.js";
import type { PlaceId } from "../../core/storage/place.js";
import type { Body } from "../../core/bodies/body.js";
import type { Edge } from "../../core/bodies/edge.js";
import type { OperationId } from "../../core/operations/operation.js";
import type { DiagnosticCode } from "../../diagnostics/detail.js";
import type { Facts } from "../../flow/facts.js";
import { type borrow, type mut, type origins, type uint32 } from "../../platform/core.js";
import type { Span } from "../../source/span.js";
import { type Evidence } from "../state/evidence.js";
import { type Entry, Journal, Misuse } from "./journal.js";
import { Comparisons } from "./demands.js";
import { Lists } from "./lists.js";
import { Points, type Recording } from "../state/recording.js";
import { Returns } from "../state/returns.js";
import { Scopes } from "../state/scopes.js";
import type { State } from "../state/state.js";
import { type Subject, type SubjectId, Subjects } from "../state/subjects.js";

export type Holdings = Facts<Subject, State>;

export class Records {
    readonly body: borrow<Body, body>;
    readonly evidence: borrow<Evidence, evidence>;
    subjects: origins<Subjects, body | evidence>;
    readonly scopes: Scopes;
    readonly judges: boolean;
    readonly request: Span | null;
    points: Points;
    comparisons: Comparisons;
    lists: Lists;
    journal: Journal;
    holed: Edge | null;
    recording: Recording;
    spilled: Span | null;
    returns: Returns;

    constructor(body: Body, evidence: Evidence, judges: boolean, request: Span | null) {
        design();
    }

    /** [lld] Only a direct field of the constructor's own receiver can finish its assembly. */
    receiverAt(place: PlaceId): SubjectId | null {
        design();
    }

    /** [lld]
     * Bind a settled observation to its after-operation point. With several visits to
     * one point retain whether any lacked the field and whether all are now whole.
     */
    installed(this: mut<Records>, missing: boolean, whole: boolean): void {
        design();
    }
    /** [lld] Require an observation for this receiver write. No evidence is not a negative answer. */
    completesReceiver(point: uint32): boolean {
        design();
    }

    needsFrame(id: SlotId): boolean {
        design();
    }

    blame(this: mut<Records>, entry: Misuse): void {
        design();
    }
    note(this: mut<Records>, entry: Entry): void {
        design();
    }

    span(operation: OperationId): Span {
        design();
    }

    declaration(subject: SubjectId, site: Span): Span {
        design();
    }

    source(subject: SubjectId, site: Span): Span {
        design();
    }

    misuse(this: mut<Records>, code: DiagnosticCode, site: Span, subject: SubjectId): void {
        design();
    }

    rewind(this: mut<Records>, mark: uint32): void {
        design();
    }
}
