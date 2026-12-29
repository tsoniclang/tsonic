/** [lld]
 * Owns: Construction of a native String.
 * Excludes: Visiting operands or recovering a shared decision.
 */

import { design } from "../../../design.js";
import type { mut } from "@platform/core";
import type { ExpressionId, Frame } from "../frame/frame.js";
import type { IdList } from "@base/identity/list";
import type { Expression } from "../../tree/expression.js";

/** [lld] Append already converted parts in order. Preserve every interpolation site in its preceding conversion. */
export function join(frame: mut<Frame>, parts: IdList<Expression>): ExpressionId {
    design();
}
