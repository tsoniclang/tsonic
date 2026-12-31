/** [lld]
 * Owns: What the rule and the releases of one body share
 * Excludes: The walk
 */

import { design } from "../../design.js";
import { type SlotId } from "../../core/storage/slot.js";
import type { ScopeId } from "../../core/storage/marks.js";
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

    /** [lld] Only a direct field of the receiver opened by the root statement can finish its assembly.
     * A generated clone builds its result with Begin but has no constructor receiver.
     */
    receiverAt(place: PlaceId): SubjectId | null {
        design();
    }

    /** [lld] Index only settled releases, once, for both safety walks. Consult the target protocol and
     * the active close of the exact point. Within one release list duties can only disappear. A live
     * value crossing a later wait also crosses the first possible wait on its path. Use both alternatives
     * of a guard and include a displaced result before the scope's own releases. No end creates a frame.
     */
    indexWaits(this: mut<Records>): void {
        design();
    }

    hasEndWait(): boolean {
        design();
    }

    /** [lld] First surviving rank at a possible wait. Null scope denotes a replacement.
     * A missing answer means no possible crossing at this departure.
     */
    waitRank(point: uint32 | null, scope: ScopeId | null): uint32 | null {
        design();
    }

    /** [lld] A displaced return ending separately after a cleanup failure. */
    waitsOnLoss(point: uint32 | null): boolean {
        design();
    }

    /** [lld] Original operation even on a resumed departure or a failed release. */
    waitOperation(point: uint32): OperationId | null {
        design();
    }

    mayWait(operation: OperationId): boolean {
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
