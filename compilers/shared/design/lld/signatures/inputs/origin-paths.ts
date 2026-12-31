/** [lld]
 * A hidden parameter held by the result itself contributes an opaque subtree at the class itself.
 * Use its slot in the class layout and its actual or default at a use. Preserve
 * the path to the containing class. A constructor names only declared fields.
 * Data and work: Discover loan leaves in ordered stored paths and actuals
 * Index record field names and their written positions before any bound or alias
 * reads a record. Derive class loan paths only after binder conditions establish
 * loanless parameters. Neither step repeats the other.
 * Excludes: deciding a flow origin
 */

import { design } from "../../design.js";
import { type mut, type uint32 } from "../../platform/core.js";
import type { Types } from "../../types/formation/formation.js";
import { type TypeId } from "../../types/rows/type-rows.js";
import { LoanPath, type OriginLayouts } from "../../types/rows/origins.js";
import { type DeclarationId } from "../../names/declarations/declaration.js";
import type { Bindings } from "../../names/resolution/scopes.js";
import type { NodeId } from "../../syntax/nodes/node.js";
import type { Reports } from "../../diagnostics/reports.js";
import type { Span } from "../../source/span.js";
import { type List } from "../../platform/list.js";

export function loanPaths(
    bindings: Bindings,
    annotation: NodeId,
    constructing: DeclarationId | null,
    layouts: OriginLayouts,
    reports: mut<Reports>,
): List<LoanPath> | null {
    design();
}

export function closeOrigins(
    types: mut<Types>,
    node: NodeId,
    type: TypeId,
    reports: mut<Reports>,
    site: Span,
): boolean {
    design();
}

export function declareRecords(bindings: Bindings, types: mut<Types>, first: uint32, reports: mut<Reports>): boolean {
    design();
}

export function declareLayouts(bindings: Bindings, types: mut<Types>, reports: mut<Reports>): boolean {
    design();
}
