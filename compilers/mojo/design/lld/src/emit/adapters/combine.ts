/** [lld]
 * Owns: Native device input packing.
 * Excludes: Finding the function tracked by a verification operation.
 */

import { design } from "../../../design.js";
import type { mut, uint32 } from "@platform/core";
import type { Frame } from "../frame/frame.js";
import type { ExpressionId } from "../frame/expression.js";
import type { Invocation } from "@program/targets/control/bodies";

/** [lld] Bind the selected formal capture using its closed payload type and provider contract. */
export function combine(frame: mut<Frame>, call: Invocation, input: uint32, value: ExpressionId): ExpressionId {
    design();
}
