/** [lld]
 * Owns: a name that a file and its explicit imports do not explain
 * Excludes: the order of the look-up
 */

import { design } from "../../design.js";
import { Finding } from "../../diagnostics/finding.js";
import type { Reports } from "../../diagnostics/reports.js";
import { type mut } from "../../platform/core.js";
import type { NodeId } from "../../syntax/nodes/node.js";
import type { Syntax } from "../../syntax/tree/tree.js";
import type { Heads } from "../bindings/heads.js";
import type { Links } from "./links.js";
import { type TypeTarget, type ValueBinding } from "../declarations/symbol.js";

export function ambientType(syntax: Syntax, links: Links, heads: Heads, site: NodeId): TypeTarget | null {
    design();
}

export function internalName(syntax: Syntax, site: NodeId): boolean {
    design();
}

export function implicitValue(syntax: Syntax, links: Links, heads: Heads, site: NodeId): ValueBinding | null {
    design();
}
export function ambientValue(syntax: Syntax, links: Links, heads: Heads, site: NodeId): ValueBinding | null {
    design();
}

export function unknownName(
    syntax: Syntax,
    links: Links,
    heads: Heads,
    site: NodeId,
    typeOnly: boolean,
): Finding | null {
    design();
}

/** [lld]
 * Preserve a prior failed import. A native-only import has a known
 * export without a source value. Report it before ambient lookup.
 */
export function missingValue(syntax: Syntax, links: Links, heads: Heads, site: NodeId, reports: mut<Reports>): null {
    design();
}
