/** [lld]
 * Owns: Recording one implemented outcome at its writer operation.
 * Excludes: Credit for reads and any attempt to infer obligations or change a plan.
 */

import type { Point } from "@core/bodies/structure";
import { design } from "../../../design.js";
import type { mut } from "@platform/core";
import type { Frame } from "./frame.js";
import type { Reading } from "./source.js";
import type { Signal, Disposition } from "@program/targets/control/bodies";
import type { Departure, Event, Outcome } from "@program/targets/control/events";

/** [lld] Read the terminal arrival of the selected departure. A failure through a finalizer leaves the routine only when its continuation ends at Finish. */
export function leavesRoutine(exit: Departure): boolean {
    design();
}

/** [lld] Record the named outcome on its checked row, or the one native group implemented by this instruction. An explicit active suspension uses its own index. An explicit native arm consumes only its group's representative. */
export function handled(reading: Reading, frame: mut<Frame>, event: Event, signal: Signal, how: Disposition): void {
    design();
}

/** [lld] Record the failure of an event through `handled`. A possible failure makes the code that is being written raise. If it arrives at the finish of the body, the body itself raises. */
export function failing(reading: Reading, frame: mut<Frame>, event: Event, how: Disposition): void {
    design();
}

/** [lld] Distinguish an impossible edge, an explicit departure and direct local continuation. Use nativeSignal for a target transfer with no explicit branch. */
export function disposition(edge: Outcome): Disposition {
    design();
}

/** [lld] Record only the yes and no of this native test, using the current row or native group and each checked disposition. Do not grant credit to unrelated events. The enclosing construct owns the normal join. */
export function decide(reading: Reading, frame: mut<Frame>, point: Point | null): void {
    design();
}
