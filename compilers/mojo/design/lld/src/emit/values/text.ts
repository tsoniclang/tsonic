/** [lld]
 * Owns: String assembly.
 * Excludes: Finding appends by tracking writes to a local.
 */

import { design } from "../../../design.js";
import type { mut } from "@platform/core";
import type { Frame } from "../frame/frame.js";
import type { ExpressionId } from "../frame/expression.js";
import type { IdList } from "@base/identity/list";
import type { Expression } from "../../tree/expression.js";

/** [lld] Build the text from the prepared parts with shared formatting. Respect ownership and keep the observed prefix alive. */
export function join(frame: mut<Frame>, parts: IdList<Expression>): ExpressionId {
    design();
}
