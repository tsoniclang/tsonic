/** [lld]
 * Owns: Selected foreign-call adaptation.
 * Excludes: An adapter making a task, launch or supplier decision.
 */

import { design } from "../../../design.js";
import type { mut } from "@platform/core";
import type { Frame } from "../frame/frame.js";
import type { IdList } from "@base/identity/list";
import type { Expression } from "../../tree/expression.js";
import type { Expression as SelectedExpression } from "@program/targets/control/bodies";
import type { ExternalId } from "@core/storage/key";

/** [lld] Before handoff prepare the selected submission adapters. A failure leaves cleanup with the caller. Only foreignCall chooses an archive, runtime or module callee and builds its arguments. */
export function prepareLibrary(
    frame: mut<Frame>,
    values: mut<IdList<Expression>>,
    target: ExternalId,
    expression: SelectedExpression,
): void {
    design();
}
