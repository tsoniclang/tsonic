/** [lld]
 * Owns: The native job at an input that ends with its receiver.
 * Excludes: Visiting operands or recovering a shared decision.
 */

import type { Source } from "../frame/source.js";
import { design } from "../../../design.js";
import type { mut, uint32 } from "@platform/core";
import type { ExpressionId, Frame } from "../frame/frame.js";
import type { Call } from "@core/bodies/expressions";
import type { Use } from "@program/targets/control/events";
import type { Invocation } from "@program/targets/control/bodies";

/** [lld] The value of one written input. It becomes a `Job` where the external binds that input to its receiver. */
export function jobAt(
    frame: mut<Frame>,
    page: Source,
    call: Call<Use, Invocation>,
    input: uint32,
    value: ExpressionId,
): ExpressionId {
    design();
}
