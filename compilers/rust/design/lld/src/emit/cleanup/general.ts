/** [lld]
 * Owns: Rust branches and joins for the supplied general plan.
 * Excludes: Expanding paths into copies or shipping an action interpreter.
 */

import type { CleanupInput } from "./entries.js";
import type { Source } from "../frame/source.js";
import { design } from "../../../design.js";
import type { mut } from "@platform/core";
import type { Prepared } from "./entries.js";
import type { ExpressionId, Frame } from "../frame/frame.js";
import type { GeneralRef, StepRef } from "@program/targets/control/cleanup";

/** [lld] Emit the referenced projection once. Name each step before edges use it. Lower guard snapshots and joins to native control with a shared suffix. */
export function writeGeneral(frame: mut<Frame>, page: Source, plan: GeneralRef): void {
    design();
}

/** [lld] Select by plan and position. Test the entry snapshot. For an action consume before changes, then work, branching to success or the exact residual failed departure including Install. Read Entry.install on that action without entering the entry again. End both arms before Guarded.join and write the join once, preserving the enclosing exclusive stop. */
export function writeStep(
    frame: mut<Frame>,
    page: Source,
    at: StepRef,
    input: CleanupInput,
    stop: StepRef | null,
): void {
    design();
}

/** [lld] Use the prepared replacement pair once at a common installation and return the displaced owner. A borrowed destination must stay occupied. An input with a separate vacant slot keeps its slot protocol. */
function exchange(frame: mut<Frame>, input: Prepared): ExpressionId {
    design();
}
