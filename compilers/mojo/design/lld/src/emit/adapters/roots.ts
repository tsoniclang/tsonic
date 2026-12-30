/** [lld]
 * Owns: Native root admission and retirement.
 * Excludes: Discovering retention from subsequent waits or using a second scheduler.
 */

import { design } from "../../../design.js";
import type { mut } from "@platform/core";
import type { Frame } from "../frame/frame.js";
import type { ExpressionId } from "../frame/expression.js";
import type { Link } from "../frame/link.js";
import type { TypeId } from "@types/rows/type-rows";
import type { Invocation } from "@program/targets/control/bodies";

/** [lld] Use the selected frame registration once. Preserve the same root across transfer and the selected admission failure behavior. */
export function handoff(
    link: mut<Link>,
    task: TypeId,
    value: ExpressionId,
    loop: ExpressionId | null,
    discard: boolean,
): ExpressionId {
    design();
}

/** [lld] Only a successful call marked retainsTask registers a still pending task without a root. Retire its wake before transfer or close. When admission is refused, release the registration inputs once, retain the failed task and continue the caller. Its wait observes the error. Forwarding that task never adds an admission or reports it as a background failure. */
export function retained(frame: mut<Frame>, call: Invocation, type: TypeId, value: ExpressionId): ExpressionId {
    design();
}
