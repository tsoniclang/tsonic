/** [lld]
 * Resolve the physical owner and its fields through the binding correspondence.
 * Keep the written binding for order, address, modes and generic obligations.
 * Owns: The names of the fields that leave a holder at an event. Empty the whole option on all paths before its field slots cross a block.
 * Excludes: Reading and ending a separated field
 */

import { design } from "../../../design.js";
import type { Point, StatementRef } from "@core/bodies/structure";
import type { mut } from "@platform/core";
import type { Event } from "@program/targets/control/events";
import type { ExpressionId, Frame } from "../frame/frame.js";
import type { Source } from "../frame/source.js";

/** [lld] Declare Event.separations once, before the first operation of the event. A value already formed for this event is
 * handed in and comes back as a name when its effect changes one of the holders.
 * From releaseFrom onward require layout.ends for a field. For a guarded holder use one optional slot per
 * retained field from Frame.separateField and populate all slots on the same present branch, taking the holder once. */
export function separate(
    frame: mut<Frame>,
    page: Source,
    event: Event,
    value: ExpressionId | null,
): ExpressionId | null {
    design();
}

/** [lld] Separate at a test: the value of the test is formed first, then the fields leave their holder, and then the native
 * choice stands. The result is the value or its name. Also record the native edges of the test. */
export function tested(frame: mut<Frame>, page: Source, at: Point | null, value: ExpressionId): ExpressionId {
    design();
}

/** [lld] Separate before the first round of a loop, after its initializer and its source. */
export function separateRounds(frame: mut<Frame>, page: Source, loop: StatementRef): void {
    design();
}
