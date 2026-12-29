/** [lld]
 * Owns: Recording one implemented outcome at its writer operation.
 * Excludes: Credit for reads and any attempt to infer obligations or change a plan.
 */

import { design } from "../../../design.js";
import type { List } from "@platform/list";
import type { mut } from "@platform/core";
import type { Frame } from "./frame.js";
import type { Reading } from "./source.js";
import type { Signal, Disposition } from "@program/targets/control/bodies";
import type { Event, Outcome } from "@program/targets/control/events";

/** [lld] Record the named outcome on its checked row, or the one native group implemented by this instruction. An explicit active suspension uses its own index. An explicit native arm consumes only its group's representative. */
export function handled(reading: Reading, frame: mut<Frame>, event: Event, signal: Signal, how: Disposition): void {
    design();
}
/** [lld] Distinguish an impossible edge, an explicit departure and direct local continuation. Use nativeSignal for a target transfer with no explicit branch. */
export function disposition(edge: Outcome): Disposition {
    design();
}
/** [lld] At the end of an emitted form account for its inline native sequencing and tests. Only a local successor without cleanup or an impossible continuation is implicit. Explicit work, failure, replacement, exits, suspension and close belong at their own operations. */
export function inlinePhases(reading: Reading, frame: mut<Frame>, events: List<Event>): void {
    design();
}
/** [lld] A target fallthrough or branch to a local point implements a checked continuation only when the projection has no entry work. Never swallow a departure to a handler, a finalizer or the caller. */
function local(reading: Reading, edge: Outcome): boolean {
    design();
}
