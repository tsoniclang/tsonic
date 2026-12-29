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
import type { GeneralRef, StepRef } from "@program/targets/control/cleanup";

/** [lld] Emit the referenced projection once. Name each step before edges use it. Lower guard snapshots and joins to native control with a shared suffix. */
export function writeGeneral(reading: Reading, frame: mut<Frame>, plan: GeneralRef): void {
    design();
}

/** [lld] Select by plan and position. Test the entry snapshot. For an action consume before changes, then work, branching to success or the exact residual failed departure including Install. Carry the resulting vacancy along both outgoing branches of a destructive take. A direct Install without an old end has no such vacancy. Discharge the installation before following its successor. */
export function writeStep(reading: Reading, frame: mut<Frame>, at: StepRef, installation: Installation | null): void {
    design();
}

/** [lld] Read the latest snapshot of this exact guard, or the live flag for a step with no selected sample. */
function sampled(frame: Frame, key: Guard): ExpressionId {
    design();
}
