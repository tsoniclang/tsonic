/** [lld]
 * Data and work: Typed static literal or a prerequisite
 * Use the expected static domain before forming a text literal. Share the one-scalar
 * check with value conversion. Keep string contents unchanged.
 * Excludes: reading runtime values
 */

import { design } from "../../design.js";
import { type mut } from "../../platform/core.js";
import { type NodeId } from "../../syntax/nodes/node.js";
import { type TypeId } from "../../types/rows/type-rows.js";
import type { Reports } from "../../diagnostics/reports.js";
import type { Syntax } from "../../syntax/tree/tree.js";
import { type Types } from "../../types/formation/formation.js";

export function isStaticLiteral(syntax: Syntax, site: NodeId): boolean {
    design();
}

export function staticLiteral(
    syntax: Syntax,
    types: mut<Types>,
    node: NodeId,
    domain: TypeId,
    reports: mut<Reports>,
): TypeId | null {
    design();
}
