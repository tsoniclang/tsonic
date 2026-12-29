/** [lld]
 * Owns: Rust transfers out of lexical constructs and through a saved finalizer.
 * Excludes: Replaying guard changes or pending work on arrival.
 */

import type { Source } from "../frame/source.js";
import { design } from "../../../design.js";
import type { mut } from "@platform/core";
import type { Frame } from "../frame/frame.js";
import type { Departure, Pending, Arrival } from "@program/targets/control/events";

/** [lld] Save the pending payload and destination. Pass the full departure to enterCleanup before applying any changes. Keep the enclosing context across a caught failure. */
export function depart(frame: mut<Frame>, page: Source, exit: Departure): void {
    design();
}

/** [lld] Deliver the surviving transfer to its named continuation, handler, finalizer or Finish. An installation already executed cannot recur here. */
export function arrive(frame: mut<Frame>, page: Source, arrival: Arrival, pending: Pending): void {
    design();
}

/** [lld] Finish the native interval once using writer §4. Prefer a direct result, then consecutive unit calls, a labelled block or a contained Result closure. */
export function finishInterval(frame: mut<Frame>, page: Source, exit: Departure): void {
    design();
}
