/** [lld]
 * Use the joined duty of the place for a replacement through a loan.
 * Owns: What one owner contributes to an edge, the release before a write, MOVE02 on an edge, and FINISH02
 * Excludes: When an edge exists
 */

import { design } from "../../design.js";
import { type Edge } from "../../core/bodies/edge.js";
import type { ScopeId } from "../../core/storage/marks.js";
import type { OperationId } from "../../core/operations/operation.js";
import type { Write } from "../../core/operations/transfer.js";
import type { Reports } from "../../diagnostics/reports.js";
import { type mut, type uint32 } from "../../platform/core.js";
import type { Span } from "../../source/span.js";
import { type ListId } from "../places/lists.js";
import type { Holdings, Records } from "../places/records.js";
import { type SubjectId } from "../state/subjects.js";

export class Request {
    readonly scope: ScopeId;
    readonly edge: Edge;
    readonly failedEnd: boolean;
    reports: mut<Reports, reports>;

    constructor(scope: ScopeId, edge: Edge, reports: mut<Reports>, failedEnd: boolean) {
        design();
    }

    site(records: Records): Span {
        design();
    }

    normal(): boolean {
        design();
    }
}

export function admitted(records: Records, work: uint32, call: mut<Request>): boolean {
    design();
}

export function terminal(records: Records, subject: SubjectId): boolean {
    design();
}

export function given(records: Records, subject: SubjectId, edge: Edge): boolean {
    design();
}

export function contribution(
    records: mut<Records>,
    held: Holdings,
    subject: SubjectId,
    call: mut<Request>,
): ListId | null {
    design();
}

export function abandoning(records: mut<Records>, held: Holdings, subject: SubjectId, edge: Edge): ListId {
    design();
}

export function replaced(records: mut<Records>, held: Holdings, subject: SubjectId, operation: OperationId): ListId {
    design();
}

export function replacedPart(records: mut<Records>, row: Write, operation: OperationId): ListId {
    design();
}
