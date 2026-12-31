/** [lld] Use native addition for exactly two text operands, preserving the reads of both operands. Keep the variadic String constructor for all other sequences. */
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
import type { TypeId } from "@types/rows/type-rows";

/** [lld] Build the text from the prepared parts with shared formatting. Respect ownership and keep the observed prefix alive. */
export function join(frame: mut<Frame>, given: IdList<Expression>, texts: boolean): ExpressionId {
    design();
}

/** [lld] Format one typed interpolation operand using its scalar domain.
 * A character contributes the Unicode scalar as text. Use chr on an Int
 * without changing the representation or making a second read.
 */
export function showPart(frame: mut<Frame>, type: TypeId, given: ExpressionId): ExpressionId {
    design();
}

/** [lld] The parts as a native text reads them: a part that is only read is not transferred. */
export function readParts(frame: mut<Frame>, given: IdList<Expression>): IdList<Expression> {
    design();
}
