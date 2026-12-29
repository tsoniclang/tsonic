/** [lld]
 * Owns: The native call boundary after child evaluation.
 * Excludes: Choosing suppliers or repeating argument preparation.
 */

import { design } from "../../../design.js";
import type { mut } from "@platform/core";
import type { Frame } from "../frame/frame.js";
import type { ExpressionId } from "../frame/expression.js";
import type { Call } from "@core/bodies/expressions";
import type { Use } from "@program/targets/control/events";
import type { Invocation } from "@program/targets/control/bodies";
import type { IdList } from "@base/identity/list";
import type { Expression } from "../../tree/expression.js";

/** [lld] Exercise simultaneous or deferred rights at the supplied cut. Convert owned arguments to moves here, after the last successful child. */
export function handoff(frame: mut<Frame>, call: Call<Use, Invocation>, values: mut<IdList<Expression>>): void {
    design();
}

/** [lld] Invoke once at invoke using the selected direct, external, device, dispatch, callable or machine target. For each formal use its selected suppliers and launch, including forwarding. Pass the demanded executor and attach retention on success. */
export function invoke(
    frame: mut<Frame>,
    call: Call<Use, Invocation>,
    values: IdList<Expression>,
): ExpressionId | null {
    design();
}
