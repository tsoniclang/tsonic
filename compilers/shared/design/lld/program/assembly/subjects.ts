/** [lld]
 * Owns: declaration and member positions, suggestions for unknown names
 * Match a written signature against ordinary and operator methods alike.
 * Bare names and name suggestions exclude operators. Reject missing and ambiguous
 * selectors. Attach facts only to the selected declaration.
 * Leaves to others: marker signatures
 */

import { design } from "../../design.js";
import { PairIndex } from "../../base/identity/pair-index.js";
import type { Reports } from "../../diagnostics/reports.js";
import { type DeclarationId } from "../../names/declarations/declaration.js";
import type { Bindings } from "../../names/resolution/scopes.js";
import { type mut } from "../../platform/core.js";
import type { NodeId } from "../../syntax/nodes/node.js";
import { AttributeSubject } from "../rows/attributes.js";

export function subjectOf(bindings: Bindings, id: DeclarationId): AttributeSubject | null {
    design();
}

export function phrase(first: string, middle: string, last: string): string {
    design();
}

export function namedSubject(
    bindings: Bindings,
    subject: AttributeSubject,
    site: NodeId,
    reports: mut<Reports>,
): AttributeSubject | null {
    design();
}

export function subjectLinks(bindings: Bindings): PairIndex {
    design();
}
