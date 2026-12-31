/** [lld] Construct a list in the type declared by its selected receiver, preserving the scope of an element parameter. */
/** [lld]
 * Owns: Native fixed storage.
 * Excludes: Inventing a fill operand or evaluating a source extent.
 */

import { design } from "../../../design.js";
import type { mut } from "@platform/core";
import type { Frame } from "../frame/frame.js";
import type { ExpressionId } from "../frame/expression.js";
import type { TypeId } from "@types/rows/type-rows";

/** [lld] Build the closed shape from zero-valued elements, including nested and empty arrays. */
export function filled(frame: mut<Frame>, type: TypeId, source: TypeId | null): ExpressionId {
    design();
}
