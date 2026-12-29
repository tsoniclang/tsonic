/** [lld]
 * Owns: Native state for a source finalizer with more than one arrival.
 * Excludes: Selecting a continuation from the presence of an exception.
 */

import type { Reading } from "../frame/source.js";
import { design } from "../../../design.js";
import type { mut } from "@platform/core";
import type { Frame } from "../frame/frame.js";
import type { ExpressionId } from "../frame/expression.js";
import type { Pending, Context, Arrival } from "@program/targets/control/events";

/** [lld] Keep the typed value and only a necessary distinguishing tag across a source finalizer. */
export function preserve(frame: mut<Frame>, pending: Pending, context: Context): void {
    design();
}

/** [lld] Resume the indicated transfer after normal completion. A replacement follows its separate payload end. */
export function restore(reading: Reading, frame: mut<Frame>, arrival: Arrival, context: Context): void {
    design();
}
