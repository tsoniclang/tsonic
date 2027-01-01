/** [lld]
 * Owns: The environment of a function value from its captures.
 * Excludes: The struct of an environment and its end.
 */

import type { CapturedOrigins } from "../expressions/origins.js";
import { design } from "../../../design.js";
import { IdList } from "@base/identity/list";
import type { ClosureId } from "@core/storage/key";
import type { mut } from "@platform/core";
import type { ExpressionId } from "../frame/expression.js";
import type { Frame } from "../frame/frame.js";
import type { Expression } from "../../tree/expression.js";

/** [lld] Build the struct with the captures in their order. A capture that a call takes stands in a filled Keep. */
export function makeEnvironment(
    frame: mut<Frame>,
    id: ClosureId,
    values: IdList<Expression>,
    origins: CapturedOrigins,
): ExpressionId {
    design();
}

/** [lld] Use heldAs and holding to construct exactly the contentType declared for each capture. A borrowed scalar or whole view carries its native value. An address-bearing loan carries the origin-qualified pointer. Wrap an owned capture in Keep only when Environments.kept selects this exact field. Release only a remaining occupant, and use the ordinary field end for all other owners. The stepped release uses the same per-field decision. A materialized host callable with captures owns its typed record through newobject. Never lend a stack record to the returned callable. Bind each loan to the original place supplied by the creator and its supports, even when the loan survives the creator. No allocation for an empty record or a direct function. Move only the prepared captures into the chosen environment and preserve supports through the entire callable lifetime. */
export function settleCaptures(
    frame: mut<Frame>,
    id: ClosureId,
    values: IdList<Expression>,
    origins: CapturedOrigins,
): ExpressionId {
    design();
}
