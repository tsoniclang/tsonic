/** [lld]
 * Owns: Mojo branches and joins for the supplied general plan.
 * Excludes: Expanding paths into copies or shipping an action interpreter.
 */

import type { Installation } from "../statements/stores.js";
import type { Reading } from "../frame/source.js";
import { design } from "../../../design.js";
import type { ImplicitlyCopyable, mut } from "@platform/core";
import type { Frame } from "../frame/frame.js";
import type { Block } from "../../tree/block.js";
import type { Action, StepRef } from "@program/targets/control/cleanup";

/** [lld] Select by plan and position. Test the entry snapshot. For an action consume before changes, then work, branching to success or the exact residual failed departure including Install. Carry the resulting vacancy along both outgoing branches of a destructive take. A direct Install without an old end has no such vacancy. Discharge the installation before following its successor. Begin only at the StepRef supplied by the current entry or step. Never invent a step at position zero. */
export function writeStep(reading: Reading, frame: mut<Frame>, at: StepRef, installation: Installation | null): void {
    design();
}

/** [lld] The native arm has already emitted through the end of its general plan. Distinguish this from reaching a join without a pending installation. */
class Finished implements ImplicitlyCopyable {}

type Remaining = Installation | Finished | null;

/** [lld] Compare the whole supplied step identity including the owning body and general. */
function atJoin(step: StepRef, stop: StepRef | null): boolean {
    design();
}

/** [lld] Walk normal successors up to stop. At Guarded pass its supplied join as the stop for each arm. When both arms reach it with the same pending installation and vacancy, emit their common continuation once after the conditional. A null join has no shared successor. Never search the plan for a join or combine failure contexts. */
function writeUntil(
    reading: Reading,
    frame: mut<Frame>,
    start: StepRef | null,
    stop: StepRef | null,
    installation: Installation | null,
): Remaining {
    design();
}

/** [lld] Both arms inherited the very same prepared value. They can discharge it, keep it or vacate the old native cell. Share a successor only when the resulting installation states agree. */
function compatible(yes: Remaining, no: Remaining): boolean {
    design();
}

/** [lld] For unlike states extend the arm that reached the join through the rest of its own normal continuation. Leave a finished arm untouched. Propagate completion to an outer guard. */
function finishArm(reading: Reading, frame: mut<Frame>, body: Block, join: StepRef | null, state: Remaining): Block {
    design();
}

/** [lld] Emit one action with the exact failure departure and return the prepared installation on success. An Install consumes that preparation. Only a destructive native take makes the destination vacant. */
function writeAction(
    reading: Reading,
    frame: mut<Frame>,
    step: Action,
    installation: Installation | null,
): Installation | null {
    design();
}
