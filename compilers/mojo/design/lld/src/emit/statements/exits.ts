/** [lld]
 * Owns: Mojo transfers out of lexical constructs and through a saved finalizer.
 * Excludes: Replaying guard changes or pending work on arrival.
 */

import type { Reading } from "../frame/source.js";
import { design } from "../../../design.js";
import type { mut } from "@platform/core";
import type { Frame } from "../frame/frame.js";
import type { Departure, Pending, Arrival } from "@program/targets/control/events";

/** [lld] Save the pending payload and destination. Pass the full departure to enterCleanup before applying any changes. Keep the enclosing context across a caught failure. */
export function depart(reading: Reading, frame: mut<Frame>, exit: Departure): void {
    design();
}

/** [lld] Deliver the surviving transfer to its named continuation, handler, finalizer or Finish. An installation already executed cannot recur here. */
export function arrive(reading: Reading, frame: mut<Frame>, arrival: Arrival, pending: Pending): void {
    design();
}

/** [lld] Let Mojo propagate a failure when the selected path has no intervening cleanup, guard changes or pending installation. */
export function passThrough(reading: Reading, departure: Departure): boolean {
    design();
}
