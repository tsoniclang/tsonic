/** [lld]
 * Owns: FIELD04: the name, the type of the value, and what to write if a list, a present value or one member of the
 *   union has it
 * Excludes: Looking for the member
 */

import { design } from "../../design.js";
import { Finding } from "../../diagnostics/finding.js";
import type { Span } from "../../source/span.js";
import type { NodeId } from "../../syntax/nodes/node.js";
import type { Syntax } from "../../syntax/tree/tree.js";
import type { TypeId } from "../../types/rows/type-rows.js";
import type { Context } from "../context/context.js";

export function lacks(context: Context, type: TypeId, name: NodeId, related: Span | null): Finding {
    design();
}

export function unknownName(syntax: Syntax, name: NodeId, related: Span | null): Finding {
    design();
}

export function unasked(syntax: Syntax, owner: NodeId, name: NodeId): Finding | null {
    design();
}
