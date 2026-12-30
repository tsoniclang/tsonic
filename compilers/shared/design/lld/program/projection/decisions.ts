/** [lld]
 * Owns: Divide the members that are left at a test with the types of one application
 * Excludes: Demanding a layout or an instance
 * Close the predicate and the surviving subject first. Ask prove on each such arm. Append each proven
 * arm to yes and each impossible arm to no. An invalid answer carries its diagnostic. An undecided
 * answer must resume before closure. Return Division without searching the original unconstrained
 * union or demanding layouts. Replace the field-only partition.
 */

import { design } from "../../design.js";
import type { BodyRows } from "../../core/bodies/body.js";
import type { OperationId } from "../../core/operations/operation.js";
import type { Reports } from "../../diagnostics/reports.js";
import { Division, type Question } from "../../instances/question.js";
import type { Bindings } from "../../names/resolution/scopes.js";
import { type mut, type uint32 } from "../../platform/core.js";
import type { Headers } from "../../signatures/contracts/completed.js";
import type { Specialization } from "../../signatures/headers/specialize.js";
import type { Span } from "../../source/span.js";
import type { TypeId } from "../../types/rows/type-rows.js";
import type { Scalar } from "../../types/domains/value.js";

export class Decisions implements Question {
    constructor(bindings: Bindings, headers: mut<Headers>, context: Specialization, site: Span) {
        design();
    }

    close(this: mut<Decisions>, type: TypeId, reports: mut<Reports>): TypeId | null {
        design();
    }

    closed(): boolean {
        design();
    }

    test(
        this: mut<Decisions>,
        rows: BodyRows,
        id: OperationId,
        left: TypeId | null,
        reports: mut<Reports>,
    ): Division | null {
        design();
    }

    term(this: mut<Decisions>, term: TypeId, reports: mut<Reports>): Scalar | string | null {
        design();
    }

    field(type: TypeId, position: uint32): string {
        design();
    }

    single(this: mut<Decisions>, type: TypeId, reports: mut<Reports>): boolean {
        design();
    }

    union(this: mut<Decisions>, left: TypeId, right: TypeId, reports: mut<Reports>): TypeId | null {
        design();
    }

    common(this: mut<Decisions>, path: TypeId, end: TypeId, reports: mut<Reports>): TypeId {
        design();
    }

    admit(work: uint32, reports: mut<Reports>): boolean {
        design();
    }
}
