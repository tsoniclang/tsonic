/** [lld]
 * Owns: Mojo branches and joins for the supplied general plan.
 * Excludes: Expanding paths into copies or shipping an action interpreter.
 */

import type { Guard } from "@program/targets/control/events";
import type { ExpressionId } from "../frame/expression.js";
import type { Installation } from "../statements/stores.js";
import type { Reading } from "../frame/source.js";
import { design } from "../../../design.js";
import type { mut } from "@platform/core";
import type { Frame } from "../frame/frame.js";
import type { StepRef } from "@program/targets/control/cleanup";

/** [lld] Select by plan and position. Test the entry snapshot. For an action consume before changes, then work, branching to success or the exact residual failed departure including Install. Carry the resulting vacancy along both outgoing branches of a destructive take. A direct Install without an old end has no such vacancy. Discharge the installation before following its successor. Begin only at the StepRef supplied by the current entry or step. Never invent a step at position zero. */
export function writeStep(reading: Reading, frame: mut<Frame>, at: StepRef, installation: Installation | null): void {
    design();
}

/** [lld] Read the latest snapshot of this exact guard, or the live flag for a step with no selected sample. */
function sampled(frame: Frame, key: Guard): ExpressionId {
    design();
}
