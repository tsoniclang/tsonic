/** [lld]
 * Owns: The names of the fields that leave a holder at an event.
 * Excludes: Reading and ending a separated field
 */

import { design } from "../../../design.js";
import type { mut } from "@platform/core";
import type { Event } from "@program/targets/control/events";
import type { ExpressionId, Frame } from "../frame/frame.js";
import type { Source } from "../frame/source.js";

/** [lld] Declare Event.separations once, before the first operation of the event. A value already formed for this event is
 * handed in and comes back as a name when its effect changes one of the holders. */
export function separate(
    frame: mut<Frame>,
    page: Source,
    event: Event,
    value: ExpressionId | null,
): ExpressionId | null {
    design();
}
