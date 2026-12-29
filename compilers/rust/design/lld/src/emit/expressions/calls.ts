/** [lld]
 * Owns: The native call boundary after child evaluation.
 * Excludes: Choosing suppliers or repeating argument preparation.
 */

import type { Source } from "../frame/source.js";
import { design } from "../../../design.js";
import type { ClosureId } from "@core/storage/key";
import type { mut, uint32 } from "@platform/core";
import type { ExpressionId, Frame } from "../frame/frame.js";

import type { Call } from "@core/bodies/expressions";
import type { Use } from "@program/targets/control/events";
import type { Expression as SelectedExpression, Invocation } from "@program/targets/control/bodies";
import type { IdList } from "@base/identity/list";
import type { Expression } from "../../tree/expression.js";

/** [lld] Bind the native destination and prepare arguments through each named deferred child before borrowing its place. The Rust provider has already excluded kernel demand. Perform all fallible adapter preparation while the caller still owns the values. */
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

/** [lld] At Call.invoke enter the already bound routine with the prepared arguments, including any selected executor. Use the declaration ABI for direct, uniform and requirement calls. Leave the selected failure edge and task admission to rawCall. */
export function invoke(
    frame: mut<Frame>,
    page: Source,
    call: Call<Use, Invocation>,
    target: ExpressionId,
    values: IdList<Expression>,
): ExpressionId | null {
    design();
}

/** [lld] Start a direct producer once unless the surrounding Wait consumes the future. Retain the resulting task only if selected. Preserve a synchronous producer’s Result for its owning failure interval. Retention itself returns a task, including on admission refusal. */
export function rawCall(
    frame: mut<Frame>,
    page: Source,
    call: Call<Use, Invocation>,
    future: boolean,
): ExpressionId | null {
    design();
}

/** [lld] Look up only a concrete capture record registered by its declaration. A known supplier behind a uniform value still uses the uniform ABI. */
function directClosure(frame: Frame, page: Source, call: Call<Use, Invocation>): ClosureId | null {
    design();
}

/** [lld] Return the selected body number only when the called Rust item itself produces a future. Use it for executor ownership and payload release. */
export function taskBody(frame: Frame, page: Source, call: Call<Use, Invocation>): uint32 | null {
    design();
}
