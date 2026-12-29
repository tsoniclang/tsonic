/** [lld]
 * Owns: The native call boundary after child evaluation.
 * Excludes: Choosing suppliers or repeating argument preparation.
 */

import type { Source } from "../frame/source.js";
import { design } from "../../../design.js";
import type { mut } from "@platform/core";
import type { ExpressionId, Frame } from "../frame/frame.js";

import type { Call } from "@core/bodies/expressions";
import type { Use } from "@program/targets/control/events";
import type { Expression as SelectedExpression, Invocation } from "@program/targets/control/bodies";
import type { IdList } from "@base/identity/list";
import type { Expression } from "../../tree/expression.js";

/** [lld] Bind the native destination and prepare the observed arguments. The Rust provider has already excluded kernel demand. Perform all fallible adapter preparation while the caller still owns the values. */
export function prepareCall(
    frame: mut<Frame>,
    page: Source,
    call: Call<Use, Invocation>,
    values: mut<IdList<Expression>>,
): ExpressionId {
    design();
}

/** [lld] Exercise the specified simultaneous or deferred rights at their cuts. Commit the prepared transfers at Call.handoff once. No conversion, launch selection or failing preparation remains. */
export function handoff(
    frame: mut<Frame>,
    page: Source,
    call: Call<Use, Invocation>,
    values: mut<IdList<Expression>>,
): void {
    design();
}

/** [lld] At Call.invoke enter the already bound routine with the prepared arguments, including any selected executor. Use only its own failed outcome. Attach retention on success. */
export function invoke(
    frame: mut<Frame>,
    page: Source,
    call: Call<Use, Invocation>,
    target: ExpressionId,
    values: IdList<Expression>,
): ExpressionId | null {
    design();
}

/** [lld] Evaluate a selected invocation once, leaving its native Result for the owning failure interval. */
export function rawCall(frame: mut<Frame>, page: Source, call: Call<Use, Invocation>): ExpressionId | null {
    design();
}

/** [lld] Use a selected task body’s owned executor ABI both at declaration and invocation. Keep that choice independent of admission as a retained task. */
export function taskBody(page: Source, invocation: Invocation): boolean {
    design();
}
