/** [lld]
 * Owns: Publish interface requirements with closed signatures in declaration order
 * Excludes: Choosing implementations
 * Resolve a demanded requirement with supplier using the exact owner and method actuals. Preserve
 * closed interface dispatch. For an unapplied constructor require uniformSupplier across its legal
 * domain. No phantom specialization, runtime predicate or missing receiver.
 */

import { design } from "../../design.js";
import type { Reports } from "../../diagnostics/reports.js";
import { type mut } from "../../platform/core.js";
import type { Headers } from "../../signatures/contracts/completed.js";
import type { Span } from "../../source/span.js";
import { type TypeId } from "../../types/rows/type-rows.js";
import type { ProgramRows } from "../rows/program.js";
import type { Bindings } from "../../names/resolution/scopes.js";
import type { Promises } from "../loans/promises.js";
import { type Layouts } from "../types/layouts.js";

export class InterfaceUse {
    constructor(bindings: Bindings, site: Span, type: TypeId) {
        design();
    }

    members(
        headers: mut<Headers>,
        layouts: mut<Layouts>,
        promises: mut<Promises>,
        published: ProgramRows | null,
        reports: mut<Reports>,
    ): boolean {
        design();
    }
}

export function publishInterface(
    bindings: Bindings,
    promises: Promises,
    headers: Headers,
    type: TypeId,
    rows: mut<ProgramRows>,
): void {
    design();
}
