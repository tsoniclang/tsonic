/** [lld]
 * Owns: The selected native job adapter.
 * Excludes: Visiting operands or recovering a shared decision.
 */

import type { Source } from "../frame/source.js";
import { design } from "../../../design.js";
import type { mut, uint32 } from "@platform/core";
import type { ExpressionId, Frame } from "../frame/frame.js";
import type { Invocation, CallbackSupplier } from "@program/targets/control/bodies";

/** [lld] Use suppliers[input] for this actual only. A null set remains unresolved. An empty set requires no callable bridge. */
export function jobAt(
    frame: mut<Frame>,
    page: Source,
    call: Invocation,
    input: uint32,
    value: ExpressionId,
): ExpressionId {
    design();
}

/** [lld] Use the checked supplier invocation and its separate call and end executor requirements. */
export function jobAdapter(
    frame: mut<Frame>,
    page: Source,
    supplier: CallbackSupplier,
    value: ExpressionId,
): ExpressionId {
    design();
}
