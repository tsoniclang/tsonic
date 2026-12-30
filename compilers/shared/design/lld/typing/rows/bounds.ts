/** [lld]
 * Responsibility: The one rule for shift widths and the one for fixed indexes
 * Use the operation domain selected when typing the shift or index. Derive finite cases through
 * scalarChoices for an open operation. Keep the ordinary static range and specialization checks.
 */

import { design } from "../../design.js";
import { Finding } from "../../diagnostics/finding.js";
import { type uint32 } from "../../platform/core.js";
import type { NodeId } from "../../syntax/nodes/node.js";
import type { Syntax } from "../../syntax/tree/tree.js";
import { type ScalarSet } from "../../types/builtins/open-numbers.js";
import type { Value } from "./known.js";

export function shiftLimit(
    syntax: Syntax,
    site: NodeId,
    domains: ScalarSet,
    count: Value,
): Finding | null {
    design();
}

export function indexLimit(
    syntax: Syntax,
    base: NodeId,
    index: NodeId,
    size: uint32 | null,
    value: uint32 | null,
): Finding | null {
    design();
}
