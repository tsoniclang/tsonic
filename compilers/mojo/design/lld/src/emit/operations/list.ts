/** [lld]
 * Owns: Native collection primitives with already evaluated inputs.
 * Excludes: Finding a preceding build or a following assignment.
 */

import { design } from "../../../design.js";
import type { mut } from "@platform/core";
import type { Frame } from "../frame/frame.js";
import type { ExpressionId } from "../frame/expression.js";
import type { IdList } from "@base/identity/list";
import type { Expression } from "../../tree/expression.js";
import type { Invocation } from "@program/targets/control/bodies";
import type { ListAction } from "@core/operations/machine";

/** [lld] Use the selected method and Resize.clone. Publish a shortened length before its selected EndRange. */
export function machineList(
    frame: mut<Frame>,
    call: Invocation,
    values: IdList<Expression>,
    row: ListAction,
): ExpressionId | null {
    design();
}

/** [lld] Create the typed span from the supplied subrange and retain its originating owner. */
export function part(frame: mut<Frame>, call: Invocation, values: IdList<Expression>): ExpressionId {
    design();
}
