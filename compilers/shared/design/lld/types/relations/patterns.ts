/** [lld]
 * Data and work: Possible and certain matches, matched and residual partitions
 * Excludes: flow updates
 */

import { design } from "../../design.js";
import { type TypeId, Partition } from "../rows/type-rows.js";
import { type Reports } from "../../diagnostics/reports.js";
import type { Span } from "../../source/span.js";
import { type ImplicitlyCopyable, type mut } from "../../platform/core.js";
import type { Types } from "../formation/formation.js";

export function includes(types: Types, whole: TypeId, part: TypeId): boolean {
    design();
}

class Match implements ImplicitlyCopyable {
    private readonly answer: boolean | null;

    constructor(answer: boolean | null) {
        this.answer = answer;
    }

    possible(): boolean {
        design();
    }
    certain(): boolean {
        design();
    }
}

export function matchPattern(
    types: Types,
    subject: TypeId,
    pattern: TypeId,
    reports: mut<Reports>,
    site: Span,
): Match | null {
    design();
}

export function partitionAbsence(
    types: mut<Types>,
    source: TypeId,
    reports: mut<Reports>,
    site: Span,
): Partition | null {
    design();
}

export function partition(
    types: mut<Types>,
    source: TypeId,
    pattern: TypeId,
    reports: mut<Reports>,
    site: Span,
): Partition | null {
    design();
}
