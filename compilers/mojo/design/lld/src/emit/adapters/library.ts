/** [lld]
 * Owns: Selected foreign-call adaptation.
 * Excludes: An adapter making a task, launch or supplier decision.
 */

import { design } from "../../../design.js";
import type { mut } from "@platform/core";
import type { Frame } from "../frame/frame.js";
import type { ExpressionId } from "../frame/expression.js";
import type { IdList } from "@base/identity/list";
import type { Expression } from "../../tree/expression.js";
import type { Expression as SelectedExpression, Invocation } from "@program/targets/control/bodies";
import type { ExternalId } from "@core/storage/key";

/** [lld] Before handoff bind the native function and prepare formal conversions and callback or submission adapters. A failure leaves cleanup with the caller. Return the callee expression without invoking it. */
export function prepareLibrary(
    frame: mut<Frame>,
    call: Invocation,
    values: mut<IdList<Expression>>,
    target: ExternalId,
    expression: SelectedExpression,
): ExpressionId {
    design();
}
