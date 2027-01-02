/** [lld]
 * Data and work: Flatten, remove bottom, order and deduplicate arms
 * Excludes: permitting void in a written union
 */

import { design } from "../../design.js";
import type { Arena } from "../../base/identity/arena.js";
import type { Reports } from "../../diagnostics/reports.js";
import { type mut, type uint32 } from "../../platform/core.js";
import type { Span } from "../../source/span.js";
import type { Sequences } from "./sequences.js";
import { type TypeList, type TypeRow } from "./type-rows.js";

export function admitOrdering(count: uint32, reports: mut<Reports>, span: Span): boolean {
    design();
}

/** [lld] Sort already flattened members by type number and keep one copy of each. */
export function distinctArms(flat: TypeList): TypeList {
    design();
}

export function normalized(
    rows: Arena<TypeRow>,
    sequences: Sequences,
    members: TypeList,
    reports: mut<Reports>,
    span: Span,
): TypeList | null {
    design();
}
