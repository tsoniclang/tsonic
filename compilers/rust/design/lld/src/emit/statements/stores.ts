/** [lld]
 * Owns: The replacement cut and the single installation into a prepared place.
 * Excludes: Duplicating installation on an ordinary continuation.
 */

import { Prepared } from "../cleanup/entries.js";
import type { Source } from "../frame/source.js";
import type { Store as WrittenStore, Update as WrittenUpdate } from "@core/bodies/statements";
import type { Event, Use } from "@program/targets/control/events";
import { design } from "../../../design.js";
import type { mut } from "@platform/core";
import type { ExpressionId, Frame } from "../frame/frame.js";

import type { Point } from "@core/bodies/structure";
import type { InstallValue } from "@program/targets/control/cleanup";

/** [lld] Read Outcomes.replacement at the replace event. Enter its local plan with the prepared operands, or write directly at installation when absent. */
export function replace(
    frame: mut<Frame>,
    page: Source,
    node: WrittenStore<Use> | WrittenUpdate<Use>,
    place: ExpressionId,
    value: ExpressionId,
): void {
    design();
}

/** [lld] Move the supplied source into the selected destination at work.at even on the residual failed-end path. A null source consumes the prepared value of the current operation. Consume this duty once. */
export function install(frame: mut<Frame>, page: Source, work: InstallValue, prepared: Prepared | null): void {
    design();
}


/** [lld] Match the existing route number to the innermost Waiting.entry of each supplied native group. Stage the right operand only once. */
function splitReplacement(frame: mut<Frame>, page: Source, event: Event, input: Prepared): boolean {
    design();
}
