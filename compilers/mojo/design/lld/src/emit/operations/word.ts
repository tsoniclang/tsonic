/** [lld]
 * Owns: Atomic instruction and runtime selection.
 * Excludes: Mixing ordinary and atomic access to a published word.
 */

import { design } from "../../../design.js";
import type { mut } from "@platform/core";
import type { Frame } from "../frame/frame.js";
import type { ExpressionId } from "../frame/expression.js";
import type { IdList } from "@base/identity/list";
import type { Expression } from "../../tree/expression.js";
import type { Invocation } from "@program/targets/control/bodies";
import type { Atomic } from "@core/operations/machine";
import type { TypeId } from "@types/rows/type-rows";
import type { RuntimeName } from "../../runtime/catalog.js";

/** [lld] Choose the primitive at the selected width and ordering. */
export function wordName(op: Atomic): RuntimeName {
    design();
}

/** [lld] Respect the separate compare-exchange failure order and return the prior value without rereading. */
export function wordCall(
    frame: mut<Frame>,
    call: Invocation,
    values: IdList<Expression>,
    op: Atomic,
    owner: TypeId,
): ExpressionId | null {
    design();
}
