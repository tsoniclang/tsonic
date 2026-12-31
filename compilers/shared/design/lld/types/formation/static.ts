/** [lld]
 * Check static domain compatibility independently of the availability
 * of the value. Relate a mismatched domain to its binder where known.
 * For an exact fit which closes later, report overflow at the written
 * use with the application which fixed its value as related context.
 * Data and work: Fits known integers into the required domain of a static input and retains open conversions
 * Excludes: ordinary conversion or overload selection
 * Fit a quoted literal in context. Require one Unicode scalar for char. Preserve exact text for
 * string including zero code units, escapes and supplementary characters. A typed argument keeps its
 * domain. Keep integral range checks, boolean identity and explicit conversions. Reject floats and
 * conversions from text to a number.
 */

import { design } from "../../design.js";
import { type ImplicitlyCopyable, type mut } from "../../platform/core.js";
import type { Reports } from "../../diagnostics/reports.js";
import type { Span } from "../../source/span.js";
import { type TypeId } from "../rows/type-rows.js";
import type { Types } from "./formation.js";

export class FitSite implements ImplicitlyCopyable {
    readonly written: Span | null;
    readonly related: Span;

    constructor(written: Span | null, related: Span) {
        design();
    }
}

export function compatibleDomain(types: Types, actual: TypeId | null, expected: TypeId | null): boolean {
    design();
}

export function fit(
    types: mut<Types>,
    term: TypeId,
    domain: TypeId | null,
    site: Span | FitSite,
    reports: mut<Reports>,
): TypeId | null {
    design();
}
